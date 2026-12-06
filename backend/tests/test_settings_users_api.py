"""Tests d'intégration API — paramètres boutique, users et stats personnelles."""

from __future__ import annotations

from factories import create_order, create_user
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


def _valid_settings(**overrides):
    payload = {
        "shop_name": "Boutique Test",
        "contact_email": "contact@takemore.test",
        "phone": "+243800000000",
        "address": "Kinshasa",
        "currency": "USD",
    }
    payload.update(overrides)
    return payload


# --- Settings ---


def test_get_settings_returns_defaults_when_empty(client, reset_test_database):
    response = client.get("/api/settings")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["shop_name"] == "Takemore"
    assert payload["currency"] == "USD"
    assert payload["contact_email"] == ""
    assert payload["phone"] == ""
    assert payload["address"] == ""


def test_admin_can_update_settings(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    body = _valid_settings(currency="EUR")
    response = client.put("/api/settings", headers=headers, json=body)
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["shop_name"] == body["shop_name"]
    assert payload["contact_email"] == body["contact_email"]
    assert payload["phone"] == body["phone"]
    assert payload["address"] == body["address"]
    assert payload["currency"] == "EUR"


def test_updated_settings_persist_on_get(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    body = _valid_settings(
        shop_name="Takemore Persist",
        contact_email="persist@takemore.test",
        phone="+243811111111",
        address="Lubumbashi",
        currency="GBP",
    )
    update = client.put("/api/settings", headers=headers, json=body)
    assert update.status_code == 200

    response = client.get("/api/settings")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["shop_name"] == "Takemore Persist"
    assert payload["contact_email"] == "persist@takemore.test"
    assert payload["phone"] == "+243811111111"
    assert payload["address"] == "Lubumbashi"
    assert payload["currency"] == "GBP"


def test_update_settings_rejects_empty_shop_name(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json=_valid_settings(shop_name=""),
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == (
        "Le nom de la boutique est requis (80 caractères maximum)."
    )


def test_update_settings_rejects_invalid_currency(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json=_valid_settings(currency="JPY"),
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "La devise doit être USD, EUR, GBP ou CDF."


def test_admin_can_set_cdf_currency(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    body = _valid_settings(currency="CDF")
    response = client.put("/api/settings", headers=headers, json=body)
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["currency"] == "CDF"


def test_update_settings_rejects_invalid_email(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json=_valid_settings(contact_email="pas-un-email"),
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "L’adresse e-mail de contact est invalide."


def test_update_settings_rejects_invalid_phone(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json=_valid_settings(phone="ab"),
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Le téléphone est invalide."


def test_update_settings_allows_empty_contact_email(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/settings",
        headers=headers,
        json=_valid_settings(contact_email=""),
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["contact_email"] == ""


# --- Changement de mot de passe admin ---


def test_admin_can_change_password(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    new_password = "nouveau-pass-456"
    response = client.post(
        "/api/account/password",
        headers=headers,
        json={
            "current_password": test_admin["password"],
            "new_password": new_password,
        },
    )
    assert response.status_code == 200
    assert response.get_json()["success"] is True

    # Vérifie bcrypt via le login Flask (verify_password), sans SQL.
    logout_headers = get_csrf_headers(client)
    client.post("/api/logout", headers=logout_headers)

    old_login = client.post(
        "/api/login",
        headers=get_csrf_headers(client),
        json={"email": test_admin["email"], "password": test_admin["password"]},
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/login",
        headers=get_csrf_headers(client),
        json={"email": test_admin["email"], "password": new_password},
    )
    assert new_login.status_code == 200


def test_change_password_rejects_wrong_current(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/account/password",
        headers=headers,
        json={
            "current_password": "mauvais-mot-de-passe",
            "new_password": "nouveau-pass-456",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Le mot de passe actuel est incorrect."


def test_change_password_rejects_short_new(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/account/password",
        headers=headers,
        json={
            "current_password": test_admin["password"],
            "new_password": "12345",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == (
        "Le nouveau mot de passe doit contenir au moins 6 caractères."
    )


def test_change_password_rejects_same_password(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/account/password",
        headers=headers,
        json={
            "current_password": test_admin["password"],
            "new_password": test_admin["password"],
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == (
        "Le nouveau mot de passe doit être différent de l’actuel."
    )


# --- Liste users ---


def test_admin_users_list_includes_admin_account(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.get("/api/users")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    admin_row = next(
        (item for item in payload if item["id"] == test_admin["id"]),
        None,
    )
    assert admin_row is not None
    assert admin_row["email"] == test_admin["email"]
    assert admin_row["name"] == test_admin["name"]
    assert admin_row["role"] == "admin"
    assert "password" not in admin_row


def test_admin_users_filter_by_role(client, test_admin, db_connection):
    create_user(
        db_connection,
        email="client.filtre@takemore.test",
        password="client-filtre-123",
        name="Client Filtre",
    )
    db_connection.commit()

    _login_as_admin(client, test_admin)
    response = client.get("/api/users?role=admin")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    assert payload
    assert all(item["role"] == "admin" for item in payload)
    assert any(item["id"] == test_admin["id"] for item in payload)
    assert all(item["email"] != "client.filtre@takemore.test" for item in payload)


def test_admin_users_search_by_email_fragment(client, test_admin, db_connection):
    unique_email = "unique-search-xyz@takemore.test"
    create_user(
        db_connection,
        email=unique_email,
        password="search-pass-123",
        name="Client Recherche",
    )
    db_connection.commit()

    _login_as_admin(client, test_admin)
    response = client.get("/api/users?search=unique-search-xyz")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    assert len(payload) >= 1
    assert all("unique-search-xyz" in item["email"] for item in payload)
    assert any(item["email"] == unique_email for item in payload)
    for item in payload:
        assert "password" not in item


# --- Stats personnelles ---


def test_user_stats_requires_auth(client):
    response = client.get("/api/user/stats")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_user_stats_returns_zeros_for_user_without_orders(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/api/user/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["orders_count"] == 0
    assert float(payload["total_spent"]) == 0.0


def test_user_stats_counts_own_orders_only(
    client,
    test_user,
    test_order,
    test_product,
    db_connection,
):
    other_user = create_user(
        db_connection,
        email="autre.stats@takemore.test",
        password="autre-stats-123",
        name="Autre Stats",
    )
    other_items = [
        {
            "product_id": test_product["id"],
            "quantity": 2,
            "price": test_product["price"],
        }
    ]
    create_order(db_connection, other_user["id"], other_items)
    db_connection.commit()

    _login_as_user(client, test_user)
    response = client.get("/api/user/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["orders_count"] == 1
    assert float(payload["total_spent"]) == float(test_order["total_price"])
