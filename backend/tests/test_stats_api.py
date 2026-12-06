"""Tests d'intégration API — statistiques dashboard admin (valeurs fonctionnelles).

Les permissions et la forme des clés sont déjà couvertes dans
``test_admin_permissions_api.py``.

Le module ``stats_cache`` est un dict global en mémoire avec TTL 60s. Sans
invalidation locale au test, un GET précédent dans le même process peut
renvoyer des données périmées. On réinitialise uniquement l'état du cache
via la fixture ``app_module`` (pas de modification du fichier ``app.py``).
"""

from __future__ import annotations

from helpers import get_csrf_headers


def _login_as_admin(client, test_admin):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": test_admin["email"],
            "password": test_admin["password"],
        },
    )
    assert response.status_code == 200
    return response


def _clear_stats_cache(app_module):
    app_module.stats_cache["data"] = None
    app_module.stats_cache["last_updated"] = 0


def test_admin_stats_reflect_seeded_counts(
    client, test_admin, test_order, test_product, app_module
):
    """Avec cache vidé, les compteurs suivent orders/products/users seedés."""
    _clear_stats_cache(app_module)
    _login_as_admin(client, test_admin)

    response = client.get("/api/stats")
    assert response.status_code == 200
    payload = response.get_json()

    # test_admin + test_user (via test_order) => au moins 2 users.
    assert payload["users"] >= 2
    assert payload["products"] >= 1
    assert payload["orders"] >= 1
    assert float(payload["revenue"]) == float(test_order["total_price"])
    assert payload["products"] >= 1
    # Le produit de test_product est compté.
    assert int(payload["products"]) >= 1


def test_admin_stats_zero_orders_when_database_has_none(
    client, test_admin, app_module
):
    """Admin seul après reset : pas de commandes ni de chiffre d'affaires."""
    _clear_stats_cache(app_module)
    _login_as_admin(client, test_admin)

    response = client.get("/api/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["orders"] == 0
    assert float(payload["revenue"]) == 0.0
    assert payload["users"] >= 1
    assert payload["products"] == 0
