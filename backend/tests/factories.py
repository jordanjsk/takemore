"""Helpers SQL de préparation de données pour les tests d'intégration.

Ces fonctions utilisent exclusivement la connexion fournie par l'appelant.
Elles n'ouvrent pas de connexion, ne lisent pas l'environnement et ne
commitent / rollbackent jamais.
"""

from __future__ import annotations

from typing import Any, Mapping, Sequence

import bcrypt

# Valeurs déterministes par défaut pour les futurs tests.
DEFAULT_CLIENT_EMAIL = "client@takemore.test"
DEFAULT_CLIENT_PASSWORD = "client-pass-123"
DEFAULT_CLIENT_NAME = "Client Test"

DEFAULT_ADMIN_EMAIL = "admin@takemore.test"
DEFAULT_ADMIN_PASSWORD = "admin-pass-123"
DEFAULT_ADMIN_NAME = "Admin Test"

DEFAULT_CATEGORY_NAME = "Cat Test"
DEFAULT_CATEGORY_ICON = "tag"

DEFAULT_PRODUCT_NAME = "Produit Test"
DEFAULT_PRODUCT_PRICE = 19.99
DEFAULT_PRODUCT_DESCRIPTION = "Description test"
DEFAULT_PRODUCT_CATEGORY = "Cat Test"
DEFAULT_PRODUCT_IMAGE = ""
DEFAULT_PRODUCT_STOCK = 10
DEFAULT_PRODUCT_RATING = 0.0

DEFAULT_ORDER_PHONE = "+243800000000"
DEFAULT_ORDER_STATUS = "En attente"
DEFAULT_ORDER_CREATED_AT = "2026-01-15"


def hash_password(plain_password: str) -> str:
    """Hash bcrypt aligné sur backend/app.py (salt automatique, cost par défaut)."""
    return bcrypt.hashpw(plain_password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def create_user(
    connection: Any,
    *,
    email: str = DEFAULT_CLIENT_EMAIL,
    password: str = DEFAULT_CLIENT_PASSWORD,
    name: str = DEFAULT_CLIENT_NAME,
    role: str = "user",
) -> dict[str, Any]:
    """Insère un utilisateur et retourne ses infos utiles au test (mot de passe clair inclus)."""
    password_hash = hash_password(password)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO users (email, password, role, name)
            VALUES (%s, %s, %s, %s)
            RETURNING id, email, role, name
            """,
            (email, password_hash, role, name),
        )
        row = cursor.fetchone()
        columns = _column_names(cursor)

    user_id = _read_id(row, "id", columns=columns)
    return {
        "id": user_id,
        "email": _read_field(row, "email", email, columns=columns),
        "name": _read_field(row, "name", name, columns=columns),
        "role": _read_field(row, "role", role, columns=columns),
        "password": password,
        "password_hash": password_hash,
    }


def create_admin(
    connection: Any,
    *,
    email: str = DEFAULT_ADMIN_EMAIL,
    password: str = DEFAULT_ADMIN_PASSWORD,
    name: str = DEFAULT_ADMIN_NAME,
) -> dict[str, Any]:
    """Crée un utilisateur avec le rôle administrateur."""
    return create_user(
        connection,
        email=email,
        password=password,
        name=name,
        role="admin",
    )


def create_category(
    connection: Any,
    *,
    name: str = DEFAULT_CATEGORY_NAME,
    icon: str = DEFAULT_CATEGORY_ICON,
) -> dict[str, Any]:
    """Insère une catégorie et retourne son identifiant."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO categories (name, icon)
            VALUES (%s, %s)
            RETURNING id, name, icon
            """,
            (name, icon),
        )
        row = cursor.fetchone()
        columns = _column_names(cursor)

    return {
        "id": _read_id(row, "id", columns=columns),
        "name": _read_field(row, "name", name, columns=columns),
        "icon": _read_field(row, "icon", icon, columns=columns),
    }


def create_product(
    connection: Any,
    *,
    name: str = DEFAULT_PRODUCT_NAME,
    price: float = DEFAULT_PRODUCT_PRICE,
    description: str = DEFAULT_PRODUCT_DESCRIPTION,
    category: str = DEFAULT_PRODUCT_CATEGORY,
    image: str = DEFAULT_PRODUCT_IMAGE,
    stock: int = DEFAULT_PRODUCT_STOCK,
    rating: float = DEFAULT_PRODUCT_RATING,
) -> dict[str, Any]:
    """Insère un produit conforme au schéma et à la route Flask actuelle."""
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO products (name, price, description, category, image, stock, rating)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
            RETURNING id, name, price, description, category, image, stock, rating
            """,
            (name, price, description, category, image, stock, rating),
        )
        row = cursor.fetchone()
        columns = _column_names(cursor)

    return {
        "id": _read_id(row, "id", columns=columns),
        "name": _read_field(row, "name", name, columns=columns),
        "price": float(_read_field(row, "price", price, columns=columns)),
        "description": _read_field(row, "description", description, columns=columns),
        "category": _read_field(row, "category", category, columns=columns),
        "image": _read_field(row, "image", image, columns=columns),
        "stock": int(_read_field(row, "stock", stock, columns=columns)),
        "rating": float(_read_field(row, "rating", rating, columns=columns)),
    }


def create_order(
    connection: Any,
    user_id: int,
    items: Sequence[Mapping[str, Any]],
    *,
    phone: str = DEFAULT_ORDER_PHONE,
    status: str = DEFAULT_ORDER_STATUS,
    created_at: str = DEFAULT_ORDER_CREATED_AT,
) -> dict[str, Any]:
    """Crée une commande et ses lignes, avec snapshots produit optionnels.

    Chaque élément de ``items`` doit fournir :
    - ``product_id`` (ou ``id``)
    - ``quantity`` (ou ``qty``)
    - ``price`` (prix unitaire)
    - ``product_name`` / ``product_image`` (optionnels)
    """
    if not items:
        raise ValueError("Une commande de test doit contenir au moins une ligne.")

    normalized_items: list[dict[str, Any]] = []
    total_price = 0.0
    for raw in items:
        product_id = raw.get("product_id", raw.get("id"))
        quantity = raw.get("quantity", raw.get("qty", 1))
        unit_price = raw.get("price")
        if product_id is None or unit_price is None:
            raise ValueError("Chaque ligne doit fournir product_id (ou id) et price.")
        product_id_int = int(product_id)
        quantity_int = int(quantity)
        unit_price_float = float(unit_price)
        if quantity_int <= 0:
            raise ValueError("La quantité doit être supérieure à 0.")
        total_price += unit_price_float * quantity_int
        normalized_items.append(
            {
                "product_id": product_id_int,
                "quantity": quantity_int,
                "price": unit_price_float,
                "product_name": raw.get("product_name"),
                "product_image": raw.get("product_image"),
            }
        )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO orders (user_id, phone, total_price, status, created_at)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, user_id, phone, total_price, status, created_at
            """,
            (user_id, phone, total_price, status, created_at),
        )
        order_row = cursor.fetchone()
        order_columns = _column_names(cursor)
        order_id = _read_id(order_row, "id", columns=order_columns)

        created_lines: list[dict[str, Any]] = []
        for item in normalized_items:
            cursor.execute(
                """
                INSERT INTO order_items
                    (order_id, product_id, product_name, product_image, quantity, price)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id, order_id, product_id, product_name, product_image, quantity, price
                """,
                (
                    order_id,
                    item["product_id"],
                    item["product_name"],
                    item["product_image"],
                    item["quantity"],
                    item["price"],
                ),
            )
            line_row = cursor.fetchone()
            line_columns = _column_names(cursor)
            created_lines.append(
                {
                    "id": _read_id(line_row, "id", columns=line_columns),
                    "order_id": int(
                        _read_field(line_row, "order_id", order_id, columns=line_columns)
                    ),
                    "product_id": int(
                        _read_field(
                            line_row,
                            "product_id",
                            item["product_id"],
                            columns=line_columns,
                        )
                    ),
                    "product_name": _read_field(
                        line_row,
                        "product_name",
                        item["product_name"],
                        columns=line_columns,
                    ),
                    "product_image": _read_field(
                        line_row,
                        "product_image",
                        item["product_image"],
                        columns=line_columns,
                    ),
                    "quantity": int(
                        _read_field(
                            line_row,
                            "quantity",
                            item["quantity"],
                            columns=line_columns,
                        )
                    ),
                    "price": float(
                        _read_field(line_row, "price", item["price"], columns=line_columns)
                    ),
                }
            )

    return {
        "id": order_id,
        "user_id": int(_read_field(order_row, "user_id", user_id, columns=order_columns)),
        "phone": _read_field(order_row, "phone", phone, columns=order_columns),
        "total_price": float(
            _read_field(order_row, "total_price", total_price, columns=order_columns)
        ),
        "status": _read_field(order_row, "status", status, columns=order_columns),
        "created_at": _read_field(
            order_row, "created_at", created_at, columns=order_columns
        ),
        "items": created_lines,
    }


def _column_names(cursor: Any) -> tuple[str, ...] | None:
    """Extrait les noms de colonnes depuis cursor.description, s'ils sont disponibles."""
    description = getattr(cursor, "description", None)
    if not description:
        return None
    names: list[str] = []
    for column in description:
        # psycopg2 : description[i][0] == nom de colonne
        name = column[0] if isinstance(column, (tuple, list)) else getattr(column, "name", None)
        if name is None:
            return None
        names.append(str(name))
    return tuple(names)


def _read_id(
    row: Any,
    key: str = "id",
    *,
    columns: Sequence[str] | None = None,
) -> int:
    value = _read_field(row, key, columns=columns)
    if value is None:
        raise RuntimeError(f"Identifiant manquant dans RETURNING ({key}).")
    return int(value)


def _read_field(
    row: Any,
    key: str,
    default: Any = None,
    *,
    columns: Sequence[str] | None = None,
) -> Any:
    if row is None:
        return default
    if isinstance(row, Mapping):
        return row.get(key, default)
    if isinstance(row, (tuple, list)):
        if columns is not None:
            try:
                index = list(columns).index(key)
            except ValueError:
                return default
            if 0 <= index < len(row):
                return row[index]
            return default
        # Sans métadonnées de colonnes, ne pas inventer d'index multi-colonnes.
        # Conservé uniquement le cas historique d'un RETURNING à une seule valeur id.
        if key == "id" and len(row) == 1:
            return row[0]
        return default
    return default
