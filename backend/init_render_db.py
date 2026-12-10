"""Script temporaire d'initialisation du schéma PostgreSQL sur Render.

Lit `backend/schema.sql` sans le modifier et crée les 8 tables requises
dans une base PostgreSQL vierge via psycopg2 et SSL (`sslmode=require`).
"""

from getpass import getpass
from pathlib import Path
import re
import sys
import psycopg2

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"
EXPECTED_DATABASE = "takemore_db_vrzc"
CONFIRMATION_PHRASE = "INITIALISER TAKEMORE"
EXPECTED_TABLES = [
    "users",
    "products",
    "categories",
    "carousel",
    "reviews",
    "orders",
    "order_items",
    "pages",
]


def format_safe_error(exc: Exception) -> str:
    """Formate une erreur en masquant toute URL ou mot de passe éventuel."""
    message = str(exc)
    message = re.sub(r"postgres(?:ql)?://\S+", "[URL MASQUÉE]", message)
    message = re.sub(r"(?i)(password\s*=\s*)\S+", r"\1[MASQUÉ]", message)
    return f"{type(exc).__name__}: {message}" if message else type(exc).__name__


def prompt_database_url() -> str:
    """Demande l'External Database URL sans l'afficher à l'écran."""
    db_url = getpass("External Database URL Render (saisie masquée) : ").strip()
    if not db_url:
        raise ValueError("Aucune URL de base de données fournie.")
    if not db_url.startswith(("postgres://", "postgresql://")):
        raise ValueError(
            "L'URL doit commencer par 'postgres://' ou 'postgresql://'."
        )
    return db_url


def fetch_database_context(cursor) -> tuple[str, str]:
    """Retourne le nom de la base et du schéma courants."""
    cursor.execute("SELECT current_database(), current_schema();")
    row = cursor.fetchone()
    return row[0], row[1]


def fetch_existing_tables(cursor, table_names: list[str]) -> list[str]:
    """Retourne les tables de `table_names` déjà présentes dans le schéma courant."""
    cursor.execute(
        """
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = current_schema()
          AND table_name = ANY(%s)
        ORDER BY table_name;
        """,
        (table_names,),
    )
    return [row[0] for row in cursor.fetchall()]


def load_schema_sql(schema_path: Path) -> str:
    """Lit le fichier schema.sql en lecture seule en supprimant un éventuel BOM UTF-8."""
    if not schema_path.is_file():
        raise FileNotFoundError(f"Fichier schéma introuvable : {schema_path}")
    schema_sql = schema_path.read_text(encoding="utf-8-sig").lstrip("\ufeff").strip()
    if not schema_sql:
        raise ValueError(f"Le fichier schéma est vide : {schema_path}")
    return schema_sql


def init_render_db() -> int:
    """Initialise les tables PostgreSQL après vérifications et confirmation."""
    try:
        db_url = prompt_database_url()
        schema_sql = load_schema_sql(SCHEMA_PATH)
    except (ValueError, FileNotFoundError, KeyboardInterrupt, EOFError) as exc:
        print(f"Erreur : {format_safe_error(exc)}")
        return 1

    conn = None
    try:
        conn = psycopg2.connect(db_url, sslmode="require")
        conn.autocommit = False
    except psycopg2.Error as exc:
        print(f"Erreur de connexion PostgreSQL (SSL) : {format_safe_error(exc)}")
        return 1
    finally:
        # Supprime uniquement la référence locale en Python ; une chaîne str
        # immuable n'est pas effacée de façon garantie de la mémoire du processus.
        del db_url

    try:
        with conn.cursor() as cursor:
            current_db, current_schema = fetch_database_context(cursor)
            print(f"Base détectée   : {current_db}")
            print(f"Schéma détecté : {current_schema}")

            if current_db != EXPECTED_DATABASE:
                conn.rollback()
                print(
                    f"Arrêt immédiat : la base détectée ('{current_db}') ne "
                    f"correspond pas à '{EXPECTED_DATABASE}'."
                )
                return 1

            existing_tables = fetch_existing_tables(cursor, EXPECTED_TABLES)
            if existing_tables:
                conn.rollback()
                print(
                    "Arrêt : une ou plusieurs tables existent déjà dans la base :"
                )
                for table in existing_tables:
                    print(f"  - {table}")
                print("Aucune modification n'a été effectuée.")
                return 1

            confirmation = input(
                f"Pour confirmer la création des 8 tables dans '{current_db}', "
                f"saisissez exactement '{CONFIRMATION_PHRASE}' : "
            )
            if confirmation != CONFIRMATION_PHRASE:
                conn.rollback()
                print("Confirmation incorrecte. Opération annulée sans modification.")
                return 1

            cursor.execute(schema_sql)

        conn.commit()

        with conn.cursor() as cursor:
            created_tables = fetch_existing_tables(cursor, EXPECTED_TABLES)

        print("Schéma initialisé avec succès. Tables présentes :")
        for table in created_tables:
            print(f"  - {table}")

        missing_tables = [t for t in EXPECTED_TABLES if t not in created_tables]
        if missing_tables:
            print(f"Attention, tables manquantes après exécution : {missing_tables}")
            return 1

        return 0
    except (Exception, KeyboardInterrupt) as exc:
        conn.rollback()
        print(
            f"Erreur ou interruption pendant l'initialisation (rollback effectué) : "
            f"{format_safe_error(exc)}"
        )
        return 1
    finally:
        if conn is not None:
            conn.close()


if __name__ == "__main__":
    sys.exit(init_render_db())
