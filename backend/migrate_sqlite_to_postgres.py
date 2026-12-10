"""Script de migration sécurisée de SQLite (backend/shop.db) vers PostgreSQL.

Lit `backend/shop.db` strictement en lecture seule, vérifie la base cible
Render (`takemore_db_vrzc`) via SSL (`sslmode=require`), transfère les 8 tables
avec contrôle explicite des colonnes et des relations, réinitialise les
séquences IDENTITY avant le commit final et produit un rapport détaillé.
"""

from getpass import getpass
from pathlib import Path
import re
import sqlite3
import sys
import psycopg2

BASE_DIR = Path(__file__).resolve().parent
SQLITE_DB = BASE_DIR / "shop.db"
EXPECTED_DATABASE = "takemore_db_vrzc"

TABLES = [
    "users",
    "products",
    "categories",
    "carousel",
    "pages",
    "reviews",
    "orders",
    "order_items",
]

IDENTITY_TABLES = [
    "users",
    "products",
    "categories",
    "carousel",
    "reviews",
    "orders",
    "order_items",
]


def format_safe_error(exc: Exception) -> str:
    """Formate une exception en masquant toute URL ou mot de passe éventuel."""
    message = str(exc)
    message = re.sub(r"postgres(?:ql)?://\S+", "[URL MASQUÉE]", message)
    message = re.sub(r"(?i)(password\s*=\s*)\S+", r"\1[MASQUÉ]", message)
    return f"{type(exc).__name__}: {message}" if message else type(exc).__name__


def prompt_database_url() -> str:
    """Demande l'External Database URL Render sans l'afficher à l'écran."""
    db_url = getpass("External Database URL Render (saisie masquée) : ").strip()
    if not db_url:
        raise ValueError("Aucune URL de base de données fournie.")
    if not db_url.startswith(("postgres://", "postgresql://")):
        raise ValueError(
            "L'URL doit commencer par 'postgres://' ou 'postgresql://'."
        )
    return db_url


def open_sqlite_readonly(db_path: Path) -> sqlite3.Connection:
    """Ouvre la base SQLite strictement en lecture seule."""
    if not db_path.is_file():
        raise FileNotFoundError(f"Base SQLite introuvable : {db_path}")
    sqlite_uri = f"{db_path.resolve().as_uri()}?mode=ro"
    conn = sqlite3.connect(sqlite_uri, uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def get_sqlite_columns(sqlite_conn: sqlite3.Connection, table: str) -> list[str]:
    """Inspecte et retourne la liste réelle des colonnes d'une table SQLite."""
    rows = sqlite_conn.execute(f"PRAGMA table_info({table})").fetchall()
    if not rows:
        raise RuntimeError(f"Table SQLite introuvable ou sans colonnes : {table}")
    return [row["name"] for row in rows]


def count_sqlite_rows(sqlite_conn: sqlite3.Connection) -> dict[str, int]:
    """Compte les lignes réellement présentes dans chaque table SQLite."""
    counts = {}
    for table in TABLES:
        get_sqlite_columns(sqlite_conn, table)
        counts[table] = sqlite_conn.execute(
            f"SELECT COUNT(*) FROM {table}"
        ).fetchone()[0]
    return counts


def validate_postgres_target(pg_cursor) -> tuple[str, str]:
    """Vérifie la base cible, la présence des 8 tables et qu'elles sont vides."""
    pg_cursor.execute("SELECT current_database(), current_schema();")
    current_db, current_schema = pg_cursor.fetchone()
    print(f"Base PostgreSQL détectée : {current_db} (schéma : {current_schema})")

    if current_db != EXPECTED_DATABASE:
        raise RuntimeError(
            f"Base cible refusée : '{current_db}' au lieu de '{EXPECTED_DATABASE}'."
        )

    pg_cursor.execute(
        """
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = current_schema()
          AND table_name = ANY(%s);
        """,
        (TABLES,),
    )
    existing = {row[0] for row in pg_cursor.fetchall()}
    missing = [table for table in TABLES if table not in existing]
    if missing:
        raise RuntimeError(
            f"Migration refusée, tables manquantes dans PostgreSQL : {missing}"
        )

    non_empty = []
    for table in TABLES:
        pg_cursor.execute(f"SELECT COUNT(*) FROM {table};")
        row_count = pg_cursor.fetchone()[0]
        if row_count > 0:
            non_empty.append((table, row_count))

    if non_empty:
        details = ", ".join(f"{t} ({c} ligne(s))" for t, c in non_empty)
        raise RuntimeError(
            f"Migration refusée, des tables contiennent déjà des données : {details}"
        )

    return current_db, current_schema


def migrate_simple_table(
    sqlite_conn: sqlite3.Connection,
    pg_cursor,
    table: str,
) -> int:
    """Migre une table sans clé étrangère en inspectant ses colonnes SQLite."""
    columns = get_sqlite_columns(sqlite_conn, table)
    rows = sqlite_conn.execute(
        f"SELECT {', '.join(columns)} FROM {table}"
    ).fetchall()

    if not rows:
        return 0

    col_list = ", ".join(columns)
    placeholders = ", ".join(["%s"] * len(columns))
    insert_sql = f"INSERT INTO {table} ({col_list}) VALUES ({placeholders})"

    for row in rows:
        pg_cursor.execute(insert_sql, tuple(row[col] for col in columns))

    return len(rows)


def migrate_reviews(
    sqlite_conn: sqlite3.Connection,
    pg_cursor,
    valid_product_ids: set[int],
    skipped_items: list[str],
) -> int:
    """Migre `reviews` avec mapping explicite et contrôle des produits liés."""
    sqlite_cols = set(get_sqlite_columns(sqlite_conn, "reviews"))
    rows = sqlite_conn.execute("SELECT * FROM reviews ORDER BY id").fetchall()
    inserted = 0

    for row in rows:
        review_id = row["id"]
        product_id = row["product_id"]
        if product_id not in valid_product_ids:
            skipped_items.append(
                f"reviews id={review_id} ignorée : product_id={product_id} inexistant dans products"
            )
            continue

        pg_cursor.execute(
            """
            INSERT INTO reviews (id, product_id, user_name, rating, comment, date)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (
                review_id,
                product_id,
                row["user_name"] if "user_name" in sqlite_cols else None,
                row["rating"] if "rating" in sqlite_cols else None,
                row["comment"] if "comment" in sqlite_cols else None,
                row["date"] if "date" in sqlite_cols else None,
            ),
        )
        inserted += 1

    return inserted


def migrate_orders(
    sqlite_conn: sqlite3.Connection,
    pg_cursor,
    valid_user_ids: set[int],
    adjusted_items: list[str],
) -> tuple[int, set[int]]:
    """Migre `orders` en préservant les IDs et en mettant user_id à NULL si orphelin."""
    sqlite_cols = set(get_sqlite_columns(sqlite_conn, "orders"))
    rows = sqlite_conn.execute("SELECT * FROM orders ORDER BY id").fetchall()
    inserted = 0
    migrated_order_ids: set[int] = set()

    for row in rows:
        order_id = row["id"]
        user_id = row["user_id"] if "user_id" in sqlite_cols else None

        if user_id is not None and user_id not in valid_user_ids:
            adjusted_items.append(
                f"orders id={order_id} : user_id={user_id} introuvable dans users -> converti en NULL"
            )
            user_id = None

        pg_cursor.execute(
            """
            INSERT INTO orders (id, user_id, total_price, status, created_at, phone)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (
                order_id,
                user_id,
                row["total_price"] if "total_price" in sqlite_cols else None,
                row["status"] if "status" in sqlite_cols else None,
                row["created_at"] if "created_at" in sqlite_cols else None,
                row["phone"] if "phone" in sqlite_cols else None,
            ),
        )
        migrated_order_ids.add(order_id)
        inserted += 1

    return inserted, migrated_order_ids


def migrate_order_items(
    sqlite_conn: sqlite3.Connection,
    pg_cursor,
    valid_order_ids: set[int],
    products_by_id: dict[int, tuple[str | None, str | None]],
    skipped_items: list[str],
) -> int:
    """Migre `order_items` en inspectant les colonnes SQLite et complétant depuis products."""
    sqlite_cols = set(get_sqlite_columns(sqlite_conn, "order_items"))
    has_product_name = "product_name" in sqlite_cols
    has_product_image = "product_image" in sqlite_cols

    rows = sqlite_conn.execute("SELECT * FROM order_items ORDER BY id").fetchall()
    inserted = 0

    for row in rows:
        item_id = row["id"]
        order_id = row["order_id"]
        product_id = row["product_id"]

        missing_refs = []
        if order_id not in valid_order_ids:
            missing_refs.append(f"order_id={order_id} inexistant dans orders")
        if product_id not in products_by_id:
            missing_refs.append(f"product_id={product_id} inexistant dans products")

        if missing_refs:
            skipped_items.append(
                f"order_items id={item_id} ignorée : {', '.join(missing_refs)}"
            )
            continue

        prod_name, prod_image = products_by_id[product_id]
        raw_name = row["product_name"] if has_product_name else None
        raw_image = row["product_image"] if has_product_image else None

        final_product_name = raw_name if raw_name not in (None, "") else prod_name
        final_product_image = raw_image if raw_image not in (None, "") else prod_image

        pg_cursor.execute(
            """
            INSERT INTO order_items (
                id,
                order_id,
                product_id,
                product_name,
                quantity,
                price,
                product_image
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (
                item_id,
                order_id,
                product_id,
                final_product_name,
                row["quantity"] if "quantity" in sqlite_cols else None,
                row["price"] if "price" in sqlite_cols else None,
                final_product_image,
            ),
        )
        inserted += 1

    return inserted


def reset_identity_sequences(pg_cursor) -> dict[str, dict[str, object]]:
    """Réinitialise les 7 séquences IDENTITY avec MAX(id) en gérant les tables vides."""
    sequence_report: dict[str, dict[str, object]] = {}

    for table in IDENTITY_TABLES:
        pg_cursor.execute(
            "SELECT pg_get_serial_sequence(%s, 'id');",
            (table,),
        )
        seq_row = pg_cursor.fetchone()
        seq_name = seq_row[0] if seq_row else None
        if not seq_name:
            raise RuntimeError(
                f"Séquence IDENTITY introuvable pour la table '{table}'."
            )

        pg_cursor.execute(f"SELECT MAX(id), COUNT(*) FROM {table};")
        max_id, row_count = pg_cursor.fetchone()

        if row_count == 0 or max_id is None:
            next_seed = 1
            is_called = False
        else:
            next_seed = int(max_id)
            is_called = True

        pg_cursor.execute(
            "SELECT setval(%s, %s, %s);",
            (seq_name, next_seed, is_called),
        )
        pg_cursor.execute(f"SELECT last_value, is_called FROM {seq_name};")
        last_value, actual_is_called = pg_cursor.fetchone()

        expected_next = 1 if row_count == 0 else int(max_id) + 1
        actual_next = int(last_value) + 1 if actual_is_called else int(last_value)
        if actual_next != expected_next:
            raise RuntimeError(
                f"Séquence mal positionnée pour '{table}' : "
                f"attendu prochain id={expected_next}, obtenu={actual_next}"
            )

        sequence_report[table] = {
            "sequence": seq_name,
            "max_id": max_id,
            "last_value": int(last_value),
            "is_called": bool(actual_is_called),
            "next_id": actual_next,
        }

    return sequence_report


def verify_postgres_counts_and_relations(
    pg_cursor,
    expected_inserted: dict[str, int],
) -> dict[str, int]:
    """Vérifie les effectifs importés et l'intégrité des relations dans PostgreSQL."""
    pg_counts: dict[str, int] = {}
    for table in TABLES:
        pg_cursor.execute(f"SELECT COUNT(*) FROM {table};")
        count = int(pg_cursor.fetchone()[0])
        pg_counts[table] = count
        if count != expected_inserted[table]:
            raise RuntimeError(
                f"Écart détecté sur '{table}' : "
                f"insérés={expected_inserted[table]}, en base={count}"
            )

    relation_checks = [
        (
            "orders -> users",
            "SELECT COUNT(*) FROM orders o WHERE o.user_id IS NOT NULL "
            "AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = o.user_id);",
        ),
        (
            "order_items -> orders",
            "SELECT COUNT(*) FROM order_items oi "
            "WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.id = oi.order_id);",
        ),
        (
            "order_items -> products",
            "SELECT COUNT(*) FROM order_items oi "
            "WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = oi.product_id);",
        ),
        (
            "reviews -> products",
            "SELECT COUNT(*) FROM reviews r "
            "WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.id = r.product_id);",
        ),
    ]

    for label, query in relation_checks:
        pg_cursor.execute(query)
        orphan_count = int(pg_cursor.fetchone()[0])
        if orphan_count > 0:
            raise RuntimeError(
                f"Incohérence relationnelle détectée ({label}) : "
                f"{orphan_count} référence(s) orpheline(s)."
            )

    return pg_counts


def print_final_report(
    sqlite_counts: dict[str, int],
    pg_counts: dict[str, int],
    skipped_items: list[str],
    adjusted_items: list[str],
    sequence_report: dict[str, dict[str, object]],
) -> None:
    """Affiche le rapport détaillé avant/après, les rejets et l'état des séquences."""
    print("\n============================================================")
    print("RAPPORT FINAL DE MIGRATION")
    print("============================================================")
    print(f"{'Table':<15} {'SQLite (avant)':>15} {'PostgreSQL (après)':>20} {'Écart':>10}")
    print("-" * 64)
    for table in TABLES:
        before = sqlite_counts[table]
        after = pg_counts[table]
        diff = before - after
        print(f"{table:<15} {before:>15} {after:>20} {diff:>10}")

    print("\n--- Éléments ajustés ---")
    if adjusted_items:
        for msg in adjusted_items:
            print(f"  * {msg}")
    else:
        print("  Aucun ajustement nécessaire.")

    print("\n--- Éléments ignorés ---")
    if skipped_items:
        for msg in skipped_items:
            print(f"  ! {msg}")
    else:
        print("  Aucun élément ignoré.")

    print("\n--- Séquences IDENTITY réinitialisées ---")
    for table in IDENTITY_TABLES:
        info = sequence_report[table]
        print(
            f"  - {table:<12} : MAX(id)={info['max_id']} | "
            f"last_value={info['last_value']} | is_called={info['is_called']} | "
            f"prochain id={info['next_id']}"
        )
    print("\nMigration validée et séquences correctement positionnées.")


def migrate() -> int:
    """Exécute la migration complète de SQLite vers PostgreSQL dans une transaction."""
    sqlite_conn = None
    pg_conn = None

    try:
        db_url = prompt_database_url()
        sqlite_conn = open_sqlite_readonly(SQLITE_DB)
        sqlite_counts = count_sqlite_rows(sqlite_conn)
    except (ValueError, FileNotFoundError, sqlite3.Error, RuntimeError, KeyboardInterrupt, EOFError) as exc:
        print(f"Erreur d'initialisation : {format_safe_error(exc)}")
        if sqlite_conn is not None:
            sqlite_conn.close()
        return 1

    try:
        pg_conn = psycopg2.connect(db_url, sslmode="require")
        pg_conn.autocommit = False
    except psycopg2.Error as exc:
        print(f"Erreur de connexion PostgreSQL (SSL) : {format_safe_error(exc)}")
        sqlite_conn.close()
        return 1
    finally:
        # Supprime uniquement la référence locale en Python ; une chaîne str
        # immuable n'est pas garantie d'être effacée de la mémoire du processus.
        del db_url

    skipped_items: list[str] = []
    adjusted_items: list[str] = []
    inserted_counts: dict[str, int] = {}

    try:
        with pg_conn.cursor() as pg_cursor:
            validate_postgres_target(pg_cursor)

            for table in ["users", "products", "categories", "carousel", "pages"]:
                inserted_counts[table] = migrate_simple_table(
                    sqlite_conn, pg_cursor, table
                )

            pg_cursor.execute("SELECT id FROM users;")
            valid_user_ids = {int(row[0]) for row in pg_cursor.fetchall()}

            pg_cursor.execute("SELECT id, name, image FROM products;")
            products_by_id = {
                int(row[0]): (row[1], row[2]) for row in pg_cursor.fetchall()
            }
            valid_product_ids = set(products_by_id.keys())

            inserted_counts["reviews"] = migrate_reviews(
                sqlite_conn, pg_cursor, valid_product_ids, skipped_items
            )

            orders_inserted, valid_order_ids = migrate_orders(
                sqlite_conn, pg_cursor, valid_user_ids, adjusted_items
            )
            inserted_counts["orders"] = orders_inserted

            inserted_counts["order_items"] = migrate_order_items(
                sqlite_conn,
                pg_cursor,
                valid_order_ids,
                products_by_id,
                skipped_items,
            )

            pg_counts = verify_postgres_counts_and_relations(
                pg_cursor, inserted_counts
            )
            sequence_report = reset_identity_sequences(pg_cursor)

        pg_conn.commit()
        print_final_report(
            sqlite_counts,
            pg_counts,
            skipped_items,
            adjusted_items,
            sequence_report,
        )
        return 0

    except (Exception, KeyboardInterrupt) as exc:
        pg_conn.rollback()
        print(
            f"\nERREUR pendant la migration (rollback effectué) : "
            f"{format_safe_error(exc)}"
        )
        return 1
    finally:
        if pg_conn is not None:
            pg_conn.close()
        if sqlite_conn is not None:
            sqlite_conn.close()


if __name__ == "__main__":
    sys.exit(migrate())
