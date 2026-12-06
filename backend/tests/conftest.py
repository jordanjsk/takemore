"""Infrastructure pytest — garde-fou d'isolation de la base de test.

Ce module est chargé par pytest avant les fichiers de tests de backend/tests/.
Il refuse tout démarrage si la cible n'est pas exactement la base locale
takemore_test. Aucun import de backend.app n'est effectué ici.
"""

from __future__ import annotations

import importlib.util
import os
import sys
import types
from pathlib import Path
from urllib.parse import urlparse

import psycopg2
import pytest

from factories import (
    create_admin,
    create_category,
    create_order,
    create_product,
    create_user,
)

# Nom de module dédié : évite les collisions avec `import app` ou `import backend.app`.
FLASK_APP_MODULE_NAME = "takemore_flask_app_under_test"
BACKEND_DIR = Path(__file__).resolve().parents[1]
FLASK_APP_PATH = BACKEND_DIR / "app.py"

ALLOWED_TEST_DATABASE = "takemore_test"
ALLOWED_HOSTS = frozenset({"127.0.0.1", "localhost"})
ALLOWED_PORT = 5432
TEST_DB_RESET_LOCK_ENV = "TAKEMORE_ALLOW_TEST_DB_RESET"
TEST_DB_RESET_LOCK_VALUE = "1"
FORBIDDEN_DB_ENV_VARS = (
    "DB_HOST",
    "DB_PORT",
    "DB_NAME",
    "DB_USER",
    "DB_PASSWORD",
)
# Tables métier du schéma actuel (backend/schema.sql). Liste figée, jamais dynamique.
RESET_TEST_DATABASE_TABLES = (
    "order_items",
    "orders",
    "reviews",
    "products",
    "users",
    "categories",
    "carousel",
    "pages",
    "visit_events",
    "shop_settings",
)
RESET_TEST_DATABASE_SQL = (
    "TRUNCATE TABLE "
    + ", ".join(RESET_TEST_DATABASE_TABLES)
    + " RESTART IDENTITY CASCADE;"
)


def _fail(message: str) -> None:
    """Interrompt pytest immédiatement sans exposer de secrets."""
    raise pytest.UsageError(message)


def _require_database_url() -> str:
    value = os.environ.get("DATABASE_URL")
    if value is None or not str(value).strip():
        _fail(
            "DATABASE_URL est obligatoire pour les tests API. "
            "Il doit pointer exclusivement vers la base locale takemore_test "
            "(hôte 127.0.0.1 ou localhost, port 5432)."
        )
    return str(value).strip()


def _reject_forbidden_environment() -> None:
    # Présence dans os.environ = refus, même si la valeur est une chaîne vide.
    if "INTERNAL_DATABASE_URL" in os.environ:
        _fail(
            "INTERNAL_DATABASE_URL est présent dans l'environnement du processus. "
            "Retirez-le avant de lancer les tests pour éviter toute connexion "
            "involontaire à une autre base."
        )

    present = [name for name in FORBIDDEN_DB_ENV_VARS if name in os.environ]
    if present:
        names = ", ".join(present)
        _fail(
            f"Des variables DB_* sont encore présentes ({names}). "
            "Retirez-les de l'environnement du processus avant de lancer les tests. "
            "Seule DATABASE_URL vers takemore_test est autorisée."
        )


def _parse_safe_target(database_url: str) -> tuple[str, str, int]:
    """Extrait hôte, port et nom de base sans exposer identifiants ni URL."""
    parsed = urlparse(database_url)
    scheme = (parsed.scheme or "").lower()
    if scheme not in {"postgres", "postgresql"}:
        _fail(
            "DATABASE_URL doit utiliser un schéma PostgreSQL "
            "(postgres ou postgresql)."
        )

    host = (parsed.hostname or "").strip().lower()
    if host not in ALLOWED_HOSTS:
        _fail(
            "DATABASE_URL doit cibler exclusivement 127.0.0.1 ou localhost. "
            f"Hôte détecté refusé : {host or '(absent)'}."
        )

    port = parsed.port if parsed.port is not None else ALLOWED_PORT
    if port != ALLOWED_PORT:
        _fail(
            f"DATABASE_URL doit utiliser le port {ALLOWED_PORT}. "
            f"Port détecté refusé : {port}."
        )

    # /takemore_test ou /takemore_test?sslmode=...
    path = (parsed.path or "").lstrip("/")
    db_name = path.split("/", 1)[0].split("?", 1)[0].strip()
    if db_name != ALLOWED_TEST_DATABASE:
        _fail(
            "DATABASE_URL doit cibler exactement la base takemore_test. "
            f"Nom de base détecté refusé : {db_name or '(absent)'}."
        )

    return host, port, db_name


def _confirm_current_database(database_url: str) -> None:
    """Ouvre une connexion en lecture seule logique et vérifie current_database()."""
    connection = None
    try:
        connection = psycopg2.connect(database_url)
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database();")
            row = cursor.fetchone()
        current = row[0] if row else None
    except pytest.UsageError:
        raise
    except Exception as exc:
        _fail(
            "Impossible de vérifier la base de test via SELECT current_database(). "
            f"Détail technique (sans secret) : {type(exc).__name__}."
        )
    finally:
        if connection is not None:
            connection.close()

    if current != ALLOWED_TEST_DATABASE:
        _fail(
            "PostgreSQL n'a pas confirmé la base takemore_test. "
            f"Base réelle refusée : {current!r}. Arrêt immédiat des tests."
        )


def enforce_test_database_guard() -> None:
    """Garde-fou strict : takemore_test locale uniquement, avant tout test."""
    _reject_forbidden_environment()
    database_url = _require_database_url()
    _parse_safe_target(database_url)
    _confirm_current_database(database_url)


# Exécuté dès le chargement de ce conftest, avant l'import des modules de tests
# de backend/tests/ — donc avant tout import éventuel de backend.app dans ces tests.
enforce_test_database_guard()


def pytest_configure(config: pytest.Config) -> None:
    """Seconde barrière au démarrage de la session pytest."""
    # Re-vérifie au cas où l'environnement aurait été altéré entre le chargement
    # du conftest et la configuration de session.
    enforce_test_database_guard()


def _load_flask_app_module() -> types.ModuleType:
    """Charge backend/app.py une seule fois via un nom de module stable et dédié."""
    existing = sys.modules.get(FLASK_APP_MODULE_NAME)
    if existing is not None:
        return existing

    if not FLASK_APP_PATH.is_file():
        raise pytest.UsageError(
            f"Fichier application Flask introuvable : {FLASK_APP_PATH.name}."
        )

    # backend/app.py n'utilise que des imports tiers absolus (flask, psycopg2, etc.)
    # et des chemins basés sur __file__. Un chargement par fichier est donc sûr
    # malgré l'absence de backend/__init__.py.
    spec = importlib.util.spec_from_file_location(
        FLASK_APP_MODULE_NAME,
        FLASK_APP_PATH,
    )
    if spec is None or spec.loader is None:
        raise pytest.UsageError(
            "Impossible de préparer l'import différé de l'application Flask."
        )

    module = importlib.util.module_from_spec(spec)
    sys.modules[FLASK_APP_MODULE_NAME] = module
    try:
        spec.loader.exec_module(module)
    except Exception:
        sys.modules.pop(FLASK_APP_MODULE_NAME, None)
        raise

    if not hasattr(module, "app"):
        sys.modules.pop(FLASK_APP_MODULE_NAME, None)
        raise pytest.UsageError(
            "Le module Flask chargé n'expose pas l'objet application `app`."
        )

    return module


@pytest.fixture(scope="session")
def app_module() -> types.ModuleType:
    """Import différé et unique de backend/app.py, après le garde-fou."""
    # Le garde-fou a déjà tourné au chargement du conftest et dans pytest_configure.
    # L'import n'a lieu que lorsqu'un test demande explicitement cette fixture.
    return _load_flask_app_module()


@pytest.fixture(scope="session")
def flask_app(app_module: types.ModuleType):
    """Application Flask de test, sans désactiver CSRF ni altérer PostgreSQL."""
    application = app_module.app
    application.config["TESTING"] = True
    return application


@pytest.fixture
def client(flask_app):
    """Client HTTP Flask pour les futurs tests d'intégration API."""
    return flask_app.test_client()


@pytest.fixture(scope="session")
def isolated_upload_dir(app_module, flask_app, tmp_path_factory):
    """Isole lecture et écriture uploads vers un dossier temporaire de session.

    Patch simultané de la constante module et de app.config, sans toucher
    au dossier réel backend/static/uploads.
    """
    temp_dir = tmp_path_factory.mktemp("takemore_test_uploads")
    temp_path = str(temp_dir)

    previous_module_folder = app_module.UPLOAD_FOLDER
    previous_config_folder = flask_app.config.get("UPLOAD_FOLDER")

    app_module.UPLOAD_FOLDER = temp_path
    flask_app.config["UPLOAD_FOLDER"] = temp_path

    yield temp_dir

    app_module.UPLOAD_FOLDER = previous_module_folder
    flask_app.config["UPLOAD_FOLDER"] = previous_config_folder


@pytest.fixture
def mail_outbox(app_module, monkeypatch):
    """Capture les appels à mail.send sans aucun envoi SMTP réel."""
    outbox: list[object] = []

    def fake_send(message):
        outbox.append(message)

    monkeypatch.setattr(app_module.mail, "send", fake_send)
    return outbox


def _require_test_db_reset_lock() -> None:
    """Verrou explicite : aucune opération destructive sans TAKEMORE_ALLOW_TEST_DB_RESET=1."""
    if TEST_DB_RESET_LOCK_ENV not in os.environ:
        _fail(
            f"{TEST_DB_RESET_LOCK_ENV} est absent. "
            "Le nettoyage de takemore_test est refusé."
        )

    value = os.environ.get(TEST_DB_RESET_LOCK_ENV)
    if value != TEST_DB_RESET_LOCK_VALUE:
        _fail(
            f"{TEST_DB_RESET_LOCK_ENV} doit valoir exactement "
            f"{TEST_DB_RESET_LOCK_VALUE!r}. Nettoyage refusé."
        )


def _revalidate_environment_for_reset() -> str:
    """Revalidation indépendante juste avant toute connexion/SQL destructive."""
    _reject_forbidden_environment()
    database_url = _require_database_url()
    _parse_safe_target(database_url)
    return database_url


def _reset_takemore_test_database(database_url: str) -> None:
    """TRUNCATE sécurisé, uniquement après revalidation et confirmation SQL."""
    connection = None
    try:
        connection = psycopg2.connect(database_url)
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database();")
            row = cursor.fetchone()
            current = row[0] if row else None
            if current != ALLOWED_TEST_DATABASE:
                raise pytest.UsageError(
                    "Nettoyage refusé : PostgreSQL n'a pas confirmé takemore_test. "
                    f"Base réelle refusée : {current!r}."
                )
            cursor.execute(RESET_TEST_DATABASE_SQL)
        connection.commit()
    except Exception:
        if connection is not None:
            try:
                connection.rollback()
            except Exception:
                pass
        raise
    finally:
        if connection is not None:
            connection.close()


@pytest.fixture
def reset_test_database():
    """Nettoyage explicite et non automatique de la seule base takemore_test.

    À demander uniquement dans les tests qui en ont besoin.
    """
    _require_test_db_reset_lock()
    database_url = _revalidate_environment_for_reset()
    _reset_takemore_test_database(database_url)


@pytest.fixture
def db_connection():
    """Connexion function-scoped exclusivement vers takemore_test via DATABASE_URL.

    Aucun commit automatique : la visibilité des données pour Flask reste
    à la charge du test (ou d'une future fixture de seed).
    """
    _reject_forbidden_environment()
    database_url = _require_database_url()
    _parse_safe_target(database_url)

    connection = psycopg2.connect(database_url)
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_database();")
            row = cursor.fetchone()
        current = row[0] if row else None
        if current != ALLOWED_TEST_DATABASE:
            _fail(
                "PostgreSQL n'a pas confirmé la base takemore_test. "
                f"Base réelle refusée : {current!r}."
            )
        yield connection
    finally:
        try:
            if not connection.closed:
                connection.rollback()
        except Exception:
            pass
        try:
            if not connection.closed:
                connection.close()
        except Exception:
            pass


@pytest.fixture
def test_user(reset_test_database, db_connection):
    """Utilisateur client standard, visible des routes Flask après commit."""
    try:
        user = create_user(db_connection)
        db_connection.commit()
    except Exception:
        try:
            if not db_connection.closed:
                db_connection.rollback()
        except Exception:
            pass
        raise
    return user


@pytest.fixture
def test_admin(reset_test_database, db_connection):
    """Administrateur de test, visible des routes Flask après commit."""
    try:
        admin = create_admin(db_connection)
        db_connection.commit()
    except Exception:
        try:
            if not db_connection.closed:
                db_connection.rollback()
        except Exception:
            pass
        raise
    return admin


@pytest.fixture
def test_category(reset_test_database, db_connection):
    """Catégorie de test, visible des routes Flask après commit."""
    try:
        category = create_category(db_connection)
        db_connection.commit()
    except Exception:
        try:
            if not db_connection.closed:
                db_connection.rollback()
        except Exception:
            pass
        raise
    return category


@pytest.fixture
def test_product(reset_test_database, db_connection, test_category):
    """Produit de test aligné sur le nom TEXT de test_category (pas de FK SQL)."""
    # create_category() retourne un dict avec la clé "name" (voir factories.py).
    category_name = test_category["name"]
    try:
        product = create_product(db_connection, category=category_name)
        db_connection.commit()
    except Exception:
        try:
            if not db_connection.closed:
                db_connection.rollback()
        except Exception:
            pass
        raise
    return product


@pytest.fixture
def test_order(reset_test_database, db_connection, test_user, test_product):
    """Commande de test avec une ligne, visible des routes Flask après commit."""
    # create_user / create_product retournent "id" ; create_product retourne aussi "price".
    user_id = test_user["id"]
    product_id = test_product["id"]
    unit_price = test_product["price"]
    items = [
        {
            "product_id": product_id,
            "quantity": 1,
            "price": unit_price,
        }
    ]
    try:
        order = create_order(db_connection, user_id, items)
        db_connection.commit()
    except Exception:
        try:
            if not db_connection.closed:
                db_connection.rollback()
        except Exception:
            pass
        raise
    return order

