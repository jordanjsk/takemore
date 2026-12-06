"""Tests d'intégration API — produits (lecture publique et création admin)."""

from __future__ import annotations

from factories import create_order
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


def test_get_products_returns_empty_list(client, reset_test_database):
    response = client.get("/api/products")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload == []


def test_get_products_returns_product_list(client, test_product):
    response = client.get("/api/products")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    assert len(payload) >= 1

    product = next((item for item in payload if item["id"] == test_product["id"]), None)
    assert product is not None
    assert product["id"] == test_product["id"]
    assert product["name"] == test_product["name"]
    assert float(product["price"]) == float(test_product["price"])
    assert product["description"] == test_product["description"]
    assert product["category"] == test_product["category"]
    assert product["image"] == test_product["image"]
    assert int(product["stock"]) == int(test_product["stock"])
    assert float(product["rating"]) == float(test_product["rating"])


def test_get_product_by_id_returns_product(client, test_product):
    response = client.get(f"/api/products/{test_product['id']}")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["id"] == test_product["id"]
    assert payload["name"] == test_product["name"]
    assert float(payload["price"]) == float(test_product["price"])
    assert payload["description"] == test_product["description"]
    assert payload["category"] == test_product["category"]
    assert payload["image"] == test_product["image"]
    assert int(payload["stock"]) == int(test_product["stock"])
    assert float(payload["rating"]) == float(test_product["rating"])


def test_get_product_by_id_returns_404_when_missing(client, reset_test_database):
    response = client.get("/api/products/999999")
    assert response.status_code == 404
    assert response.data == b""


def test_admin_can_create_product(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/products",
        headers=headers,
        json={
            "name": "Produit Admin",
            "price": 29.5,
            "description": "Créé par un admin",
            "category": "Cat Test",
            "image": "",
            "stock": 5,
            "rating": 4.0,
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert isinstance(payload["id"], int)


def test_create_product_rejects_missing_name(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/products",
        headers=headers,
        json={
            "name": "",
            "price": 10,
            "description": "Sans nom",
            "category": "Cat Test",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Le nom du produit est requis"


def test_create_product_rejects_negative_price(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/products",
        headers=headers,
        json={
            "name": "Prix négatif",
            "price": -1,
            "description": "Invalide",
            "category": "Cat Test",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Prix et stock doivent être positifs"


def test_create_product_rejects_negative_stock(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/products",
        headers=headers,
        json={
            "name": "Stock négatif",
            "price": 10,
            "description": "Invalide",
            "category": "Cat Test",
            "image": "",
            "stock": -3,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Prix et stock doivent être positifs"


def test_admin_can_update_product(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        f"/api/products/{test_product['id']}",
        headers=headers,
        json={
            "name": "Produit Modifié",
            "price": 39.9,
            "description": "Description mise à jour",
            "category": "Cat Modifiée",
            "image": "modifie.jpg",
            "stock": 7,
            "rating": 3.5,
        },
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_updated_product_contains_new_values(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    updated = {
        "name": "Produit Vérifié",
        "price": 12.5,
        "description": "Nouvelle description",
        "category": "Nouvelle Cat",
        "image": "verifie.png",
        "stock": 42,
        "rating": 2.25,
    }
    put_response = client.put(
        f"/api/products/{test_product['id']}",
        headers=headers,
        json=updated,
    )
    assert put_response.status_code == 200

    get_response = client.get(f"/api/products/{test_product['id']}")
    assert get_response.status_code == 200
    payload = get_response.get_json()
    assert payload["name"] == updated["name"]
    assert float(payload["price"]) == float(updated["price"])
    assert payload["description"] == updated["description"]
    assert payload["category"] == updated["category"]
    assert payload["image"] == updated["image"]
    assert int(payload["stock"]) == int(updated["stock"])
    assert float(payload["rating"]) == float(updated["rating"])


def test_regular_user_cannot_update_product(client, test_user, test_product):
    headers = get_csrf_headers(client)
    login_response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": test_user["email"],
            "password": test_user["password"],
        },
    )
    assert login_response.status_code == 200

    put_headers = get_csrf_headers(client)
    response = client.put(
        f"/api/products/{test_product['id']}",
        headers=put_headers,
        json={
            "name": "Tentative User",
            "price": 1,
            "description": "Interdit",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_update_product_without_csrf_is_rejected(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    response = client.put(
        f"/api/products/{test_product['id']}",
        json={
            "name": "Sans CSRF",
            "price": 1,
            "description": "Interdit",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_update_nonexistent_product_returns_success(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/products/999999",
        headers=headers,
        json={
            "name": "Fantôme",
            "price": 10,
            "description": "Produit absent",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_admin_can_delete_product(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/products/{test_product['id']}",
        headers=headers,
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_deleted_product_disappears_from_catalog(client, test_admin, test_product):
    product_id = test_product["id"]
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    delete_response = client.delete(
        f"/api/products/{product_id}",
        headers=headers,
    )
    assert delete_response.status_code == 200

    catalog_response = client.get("/api/products")
    assert catalog_response.status_code == 200
    catalog = catalog_response.get_json()
    assert all(item["id"] != product_id for item in catalog)


def test_deleted_product_detail_returns_404(client, test_admin, test_product):
    product_id = test_product["id"]
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    delete_response = client.delete(
        f"/api/products/{product_id}",
        headers=headers,
    )
    assert delete_response.status_code == 200

    detail_response = client.get(f"/api/products/{product_id}")
    assert detail_response.status_code == 404
    assert detail_response.data == b""


def test_regular_user_cannot_delete_product(client, test_user, test_product):
    headers = get_csrf_headers(client)
    login_response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": test_user["email"],
            "password": test_user["password"],
        },
    )
    assert login_response.status_code == 200

    delete_headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/products/{test_product['id']}",
        headers=delete_headers,
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_delete_product_without_csrf_is_rejected(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    response = client.delete(f"/api/products/{test_product['id']}")
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_delete_nonexistent_product_returns_success(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete("/api/products/999999", headers=headers)
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_create_product_without_auth_returns_401(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/products",
        headers=headers,
        json={
            "name": "Sans Auth",
            "price": 10,
            "description": "Interdit",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_update_product_without_auth_returns_401(client, test_product):
    headers = get_csrf_headers(client)
    response = client.put(
        f"/api/products/{test_product['id']}",
        headers=headers,
        json={
            "name": "Sans Auth",
            "price": 10,
            "description": "Interdit",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_delete_product_without_auth_returns_401(client, test_product):
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/products/{test_product['id']}",
        headers=headers,
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_regular_user_cannot_create_product(client, test_user):
    headers = get_csrf_headers(client)
    login_response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": test_user["email"],
            "password": test_user["password"],
        },
    )
    assert login_response.status_code == 200

    post_headers = get_csrf_headers(client)
    response = client.post(
        "/api/products",
        headers=post_headers,
        json={
            "name": "Tentative User",
            "price": 10,
            "description": "Interdit",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_create_product_without_csrf_is_rejected(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.post(
        "/api/products",
        json={
            "name": "Sans CSRF",
            "price": 10,
            "description": "Interdit",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_update_product_rejects_missing_name(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        f"/api/products/{test_product['id']}",
        headers=headers,
        json={
            "name": "",
            "price": 10,
            "description": "Sans nom",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Le nom du produit est requis"


def test_update_product_rejects_non_numeric_price(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        f"/api/products/{test_product['id']}",
        headers=headers,
        json={
            "name": "Prix invalide",
            "price": "abc",
            "description": "Invalide",
            "category": "Cat",
            "image": "",
            "stock": 1,
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Prix et stock doivent être des nombres"


def test_update_product_rejects_non_numeric_stock(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        f"/api/products/{test_product['id']}",
        headers=headers,
        json={
            "name": "Stock invalide",
            "price": 10,
            "description": "Invalide",
            "category": "Cat",
            "image": "",
            "stock": "abc",
            "rating": 0,
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Prix et stock doivent être des nombres"


def test_delete_product_without_orders_succeeds(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete(f"/api/products/{test_product['id']}", headers=headers)
    assert response.status_code == 200
    assert response.get_json()["success"] is True
    assert client.get(f"/api/products/{test_product['id']}").status_code == 404


def test_delete_ordered_product_preserves_order_history(
    client, test_admin, test_user, test_product, db_connection
):
    historical_name = test_product["name"]
    historical_price = float(test_product["price"])
    order = create_order(
        db_connection,
        test_user["id"],
        [
            {
                "product_id": test_product["id"],
                "quantity": 2,
                "price": historical_price,
                "product_name": historical_name,
                "product_image": test_product["image"],
            }
        ],
    )
    db_connection.commit()

    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    delete_response = client.delete(
        f"/api/products/{test_product['id']}",
        headers=headers,
    )
    assert delete_response.status_code == 200
    assert delete_response.get_json()["success"] is True

    detail = client.get(f"/admin/orders/{order['id']}")
    assert detail.status_code == 200
    payload = detail.get_json()
    assert float(payload["total_price"]) == historical_price * 2
    assert len(payload["items"]) == 1
    assert payload["items"][0]["name"] == historical_name
    assert float(payload["items"][0]["price"]) == historical_price
    assert int(payload["items"][0]["quantity"]) == 2


def test_delete_product_with_reviews_returns_success_not_500(
    client, test_admin, test_product
):
    headers = get_csrf_headers(client)
    review = client.post(
        "/api/reviews",
        headers=headers,
        json={
            "product_id": test_product["id"],
            "rating": 5,
            "comment": "Avis avant suppression",
            "user_name": "Client",
        },
    )
    assert review.status_code == 201

    _login_as_admin(client, test_admin)
    admin_headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/products/{test_product['id']}",
        headers=admin_headers,
    )
    assert response.status_code == 200
    assert response.get_json()["success"] is True
    assert client.get(f"/api/products/{test_product['id']}").status_code == 404
