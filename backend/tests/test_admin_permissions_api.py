"""Tests d'intégration API — permissions administrateur (authz / CSRF)."""

from __future__ import annotations

from helpers import get_csrf_headers


def _login_as_user(client, user):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": user["email"],
            "password": user["password"],
        },
    )
    assert response.status_code == 200
    return response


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


# --- A. Dashboard et statistiques ---


def test_stats_requires_auth(client):
    response = client.get("/api/stats")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_stats_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/api/stats")
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_admin_can_read_stats(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.get("/api/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, dict)
    assert set(payload.keys()) == {"revenue", "orders", "products", "users"}


def test_visit_stats_requires_auth(client):
    response = client.get("/api/visits/stats")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_visit_stats_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/api/visits/stats")
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_admin_can_read_visit_stats(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.get("/api/visits/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, dict)
    assert set(payload.keys()) == {
        "today",
        "month",
        "previous_month",
        "month_change",
        "catalog_visits_month",
        "orders_month",
        "conversion",
        "days",
        "products",
    }


# --- B. Utilisateurs ---


def test_users_list_requires_auth(client):
    response = client.get("/api/users")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_users_list_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/api/users")
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_admin_can_list_users(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.get("/api/users")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    for user in payload:
        assert isinstance(user, dict)
        assert "password" not in user
        assert set(user.keys()) <= {"id", "email", "name", "role"}
        assert "id" in user
        assert "email" in user
        assert "name" in user
        assert "role" in user


# --- C. Carrousel ---


def test_create_carousel_requires_auth(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/carousel",
        headers=headers,
        json={"title": "Slide", "text": "Texte", "image": "img.jpg", "position": 0},
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_create_carousel_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/carousel",
        headers=headers,
        json={"title": "Slide", "text": "Texte", "image": "img.jpg", "position": 0},
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_create_carousel_without_csrf_is_rejected(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.post(
        "/api/carousel",
        json={"title": "Slide", "text": "Texte", "image": "img.jpg", "position": 0},
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_delete_carousel_requires_auth(client):
    headers = get_csrf_headers(client)
    response = client.delete("/api/carousel/1", headers=headers)
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_delete_carousel_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.delete("/api/carousel/1", headers=headers)
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


# --- D. Pages CMS ---


def test_create_page_requires_auth(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": "about", "title": "À propos", "content": "Contenu"},
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_create_page_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": "about", "title": "À propos", "content": "Contenu"},
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_update_page_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/pages/about",
        headers=headers,
        json={"title": "À propos", "content": "Contenu"},
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_delete_page_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.delete("/api/pages/about", headers=headers)
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_create_page_without_csrf_is_rejected(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.post(
        "/api/pages",
        json={"slug": "about", "title": "À propos", "content": "Contenu"},
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


# --- E. Paramètres, mot de passe et upload ---


def test_update_settings_requires_auth(client):
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json={
            "shop_name": "Takemore",
            "contact_email": "",
            "phone": "",
            "address": "",
            "currency": "USD",
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_update_settings_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json={
            "shop_name": "Takemore",
            "contact_email": "",
            "phone": "",
            "address": "",
            "currency": "USD",
        },
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_update_settings_without_csrf_is_rejected(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.put(
        "/api/settings",
        json={
            "shop_name": "Takemore",
            "contact_email": "",
            "phone": "",
            "address": "",
            "currency": "USD",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_change_password_requires_auth(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/account/password",
        headers=headers,
        json={
            "current_password": "ancien",
            "new_password": "nouveau123",
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_change_password_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/account/password",
        headers=headers,
        json={
            "current_password": "ancien",
            "new_password": "nouveau123",
        },
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_upload_requires_auth(client):
    headers = get_csrf_headers(client)
    response = client.post("/api/upload", headers=headers)
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_upload_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post("/api/upload", headers=headers)
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_upload_without_csrf_is_rejected(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.post("/api/upload")
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


# --- F. Routes administrateur des commandes (permissions) ---


def test_admin_order_detail_requires_auth(client):
    response = client.get("/admin/orders/1")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_admin_order_detail_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/admin/orders/1")
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_admin_export_excel_requires_auth(client):
    response = client.get("/admin/orders/export/excel")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_admin_export_excel_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/admin/orders/export/excel")
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."


def test_admin_invoice_requires_auth(client):
    response = client.get("/admin/orders/1/invoice")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_admin_invoice_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/admin/orders/1/invoice")
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."
