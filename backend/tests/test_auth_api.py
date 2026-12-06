"""Tests d'intégration API — authentification (sans seed PostgreSQL)."""

from __future__ import annotations

from helpers import get_csrf_headers


def test_csrf_token_endpoint_returns_non_empty_token(client):
    response = client.get("/api/csrf-token")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, dict)
    assert "csrf_token" in payload
    assert isinstance(payload["csrf_token"], str)
    assert payload["csrf_token"].strip() != ""


def test_auth_me_without_session_returns_401(client):
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["authenticated"] is False


def test_logout_without_session_succeeds_with_csrf(client):
    headers = get_csrf_headers(client)
    response = client.post("/api/logout", headers=headers)
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True


def test_register_without_csrf_is_rejected(client):
    response = client.post(
        "/api/register",
        json={
            "email": "nouveau@takemore.test",
            "password": "password123",
            "name": "Nouveau",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_login_without_csrf_is_rejected(client):
    response = client.post(
        "/api/login",
        json={
            "email": "client@takemore.test",
            "password": "client-pass-123",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_logout_without_csrf_is_rejected(client):
    response = client.post("/api/logout")
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_register_missing_fields_returns_400(client):
    headers = get_csrf_headers(client)
    response = client.post("/api/register", headers=headers, json={})
    assert response.status_code == 400


def test_register_invalid_email_returns_400(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/register",
        headers=headers,
        json={
            "email": "pas-un-email",
            "password": "password123",
            "name": "Client Test",
        },
    )
    assert response.status_code == 400


def test_register_short_password_returns_400(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/register",
        headers=headers,
        json={
            "email": "court@takemore.test",
            "password": "12345",
            "name": "Client Test",
        },
    )
    assert response.status_code == 400


def test_register_missing_name_returns_400(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/register",
        headers=headers,
        json={
            "email": "sansnom@takemore.test",
            "password": "password123",
            "name": "",
        },
    )
    assert response.status_code == 400


def test_login_success_with_test_user(client, test_user):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": test_user["email"],
            "password": test_user["password"],
        },
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["id"] == test_user["id"]
    assert payload["name"] == test_user["name"]
    assert payload["role"] == test_user["role"]


def test_login_wrong_password_returns_401(client, test_user):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": test_user["email"],
            "password": "mauvais-mot-de-passe",
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["success"] is False
    assert payload["error"] == "Identifiants incorrects"


def test_login_unknown_email_returns_401(client, test_user):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/login",
        headers=headers,
        json={
            "email": "inconnu@takemore.test",
            "password": test_user["password"],
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["success"] is False
    assert payload["error"] == "Identifiants incorrects"


def test_auth_me_after_successful_login(client, test_user):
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

    response = client.get("/api/auth/me")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["authenticated"] is True
    assert payload["id"] == test_user["id"]
    assert payload["name"] == test_user["name"]
    assert payload["email"] == test_user["email"]
    assert payload["role"] == test_user["role"]


def test_logout_after_login_clears_session(client, test_user):
    login_headers = get_csrf_headers(client)
    login_response = client.post(
        "/api/login",
        headers=login_headers,
        json={
            "email": test_user["email"],
            "password": test_user["password"],
        },
    )
    assert login_response.status_code == 200

    logout_headers = get_csrf_headers(client)
    logout_response = client.post("/api/logout", headers=logout_headers)
    assert logout_response.status_code == 200
    logout_payload = logout_response.get_json()
    assert logout_payload["success"] is True

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 401
    me_payload = me_response.get_json()
    assert me_payload["authenticated"] is False


def test_register_success_creates_user_and_authenticates(client, reset_test_database):
    headers = get_csrf_headers(client)
    email = "nouveau.inscrit@takemore.test"
    password = "password123"
    name = "Nouvel Inscrit"

    response = client.post(
        "/api/register",
        headers=headers,
        json={
            "email": email,
            "password": password,
            "name": name,
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert "id" in payload
    assert payload["name"] == name
    assert payload["role"] == "user"

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 200
    me_payload = me_response.get_json()
    assert me_payload["authenticated"] is True
    assert me_payload["email"] == email
    assert me_payload["name"] == name
    assert me_payload["role"] == "user"


def test_register_duplicate_email_returns_400(client, test_user):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/register",
        headers=headers,
        json={
            "email": test_user["email"],
            "password": "autre-pass-123",
            "name": "Autre Nom",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["success"] is False
    assert payload["message"] == "Email déjà utilisé"


def test_auth_me_with_deleted_user_returns_401_and_clears_session(
    client,
    test_user,
    db_connection,
):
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

    with db_connection.cursor() as cursor:
        cursor.execute(
            "DELETE FROM users WHERE id = %s",
            (test_user["id"],),
        )
        assert cursor.rowcount == 1
    db_connection.commit()

    me_response = client.get("/api/auth/me")
    assert me_response.status_code == 401
    me_payload = me_response.get_json()
    assert me_payload["authenticated"] is False
    assert me_payload["error"] == "Session invalide"

    # Seconde requête : prouve que session.clear() a bien retiré user_id.
    me_after_clear = client.get("/api/auth/me")
    assert me_after_clear.status_code == 401
    me_after_clear_payload = me_after_clear.get_json()
    assert me_after_clear_payload["authenticated"] is False
    assert me_after_clear_payload["error"] == "Non authentifié"
