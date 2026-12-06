"""Tests d'intégration API — catégories (lecture publique)."""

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


def test_get_categories_returns_empty_list(client, reset_test_database):
    response = client.get("/api/categories")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload == []


def test_get_categories_returns_single_category(client, test_category):
    response = client.get("/api/categories")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)

    category = next(
        (item for item in payload if item["id"] == test_category["id"]),
        None,
    )
    assert category is not None
    assert category["id"] == test_category["id"]
    assert category["name"] == test_category["name"]
    assert category["icon"] == test_category["icon"]


def test_get_categories_returns_multiple_categories(client, test_admin):
    _login_as_admin(client, test_admin)

    first = {
        "name": "Catégorie Alpha",
        "icon": "alpha",
    }
    second = {
        "name": "Catégorie Beta",
        "icon": "beta",
    }

    first_headers = get_csrf_headers(client)
    first_response = client.post(
        "/api/categories",
        headers=first_headers,
        json=first,
    )
    assert first_response.status_code == 201
    assert first_response.get_json()["success"] is True

    second_headers = get_csrf_headers(client)
    second_response = client.post(
        "/api/categories",
        headers=second_headers,
        json=second,
    )
    assert second_response.status_code == 201
    assert second_response.get_json()["success"] is True

    list_response = client.get("/api/categories")
    assert list_response.status_code == 200
    payload = list_response.get_json()
    assert isinstance(payload, list)

    by_name = {item["name"]: item for item in payload}
    assert first["name"] in by_name
    assert second["name"] in by_name

    first_item = by_name[first["name"]]
    assert "id" in first_item
    assert first_item["name"] == first["name"]
    assert first_item["icon"] == first["icon"]

    second_item = by_name[second["name"]]
    assert "id" in second_item
    assert second_item["name"] == second["name"]
    assert second_item["icon"] == second["icon"]


def test_admin_can_create_category(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/categories",
        headers=headers,
        json={
            "name": "Nouvelle Catégorie",
            "icon": "tag",
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True


def test_created_category_appears_in_list(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    created = {
        "name": "Catégorie Visible",
        "icon": "eye",
    }
    create_response = client.post(
        "/api/categories",
        headers=headers,
        json=created,
    )
    assert create_response.status_code == 201
    assert create_response.get_json()["success"] is True

    list_response = client.get("/api/categories")
    assert list_response.status_code == 200
    payload = list_response.get_json()
    match = next(
        (
            item
            for item in payload
            if item.get("name") == created["name"] and item.get("icon") == created["icon"]
        ),
        None,
    )
    assert match is not None


def test_create_category_with_empty_name_is_accepted(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/categories",
        headers=headers,
        json={
            "name": "",
            "icon": "empty",
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True


def test_create_category_without_auth_returns_401(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/categories",
        headers=headers,
        json={
            "name": "Sans Auth",
            "icon": "lock",
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_regular_user_cannot_create_category(client, test_user):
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
        "/api/categories",
        headers=post_headers,
        json={
            "name": "Tentative User",
            "icon": "user",
        },
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_create_category_without_csrf_is_rejected(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.post(
        "/api/categories",
        json={
            "name": "Sans CSRF",
            "icon": "ban",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_admin_can_delete_category(client, test_admin, test_category):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/categories/{test_category['id']}",
        headers=headers,
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_deleted_category_disappears_from_list(client, test_admin, test_category):
    category_id = test_category["id"]
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    delete_response = client.delete(
        f"/api/categories/{category_id}",
        headers=headers,
    )
    assert delete_response.status_code == 200
    assert delete_response.get_json()["success"] is True

    list_response = client.get("/api/categories")
    assert list_response.status_code == 200
    payload = list_response.get_json()
    assert all(item["id"] != category_id for item in payload)


def test_delete_nonexistent_category_returns_success(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete("/api/categories/999999", headers=headers)
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_delete_category_without_auth_returns_401(client, test_category):
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/categories/{test_category['id']}",
        headers=headers,
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_regular_user_cannot_delete_category(client, test_user, test_category):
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
        f"/api/categories/{test_category['id']}",
        headers=delete_headers,
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_delete_category_without_csrf_is_rejected(client, test_admin, test_category):
    _login_as_admin(client, test_admin)
    response = client.delete(f"/api/categories/{test_category['id']}")
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_product_category_text_persists_after_category_delete(
    client,
    test_admin,
    test_category,
    test_product,
):
    # test_product est créé avec category=test_category["name"] (conftest).
    expected_category_name = test_category["name"]
    assert test_product["category"] == expected_category_name

    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    delete_response = client.delete(
        f"/api/categories/{test_category['id']}",
        headers=headers,
    )
    assert delete_response.status_code == 200
    assert delete_response.get_json()["success"] is True

    products_response = client.get("/api/products")
    assert products_response.status_code == 200
    products = products_response.get_json()
    product = next(
        (item for item in products if item["id"] == test_product["id"]),
        None,
    )
    assert product is not None
    assert product["category"] == expected_category_name
