"""Tests d'intégration API — avis produits (lecture et publication)."""

from __future__ import annotations

from datetime import date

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


def _valid_review_body(product_id: int, **overrides):
    body = {
        "product_id": product_id,
        "rating": 5,
        "comment": "Très bon produit",
        "user_name": "Visiteur Test",
    }
    body.update(overrides)
    return body


# --- GET /api/reviews/<product_id> ---


def test_get_reviews_returns_empty_list_for_product_without_reviews(
    client, test_product
):
    response = client.get(f"/api/reviews/{test_product['id']}")
    assert response.status_code == 200
    assert response.get_json() == []


def test_get_reviews_returns_created_review_fields(client, test_product):
    headers = get_csrf_headers(client)
    create = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(
            test_product["id"],
            rating=4,
            comment="Avis enregistré",
            user_name="Lecteur",
        ),
    )
    assert create.status_code == 201
    review_id = create.get_json()["id"]

    response = client.get(f"/api/reviews/{test_product['id']}")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    review = next((item for item in payload if item["id"] == review_id), None)
    assert review is not None
    assert review["product_id"] == test_product["id"]
    assert review["user_name"] == "Lecteur"
    assert int(review["rating"]) == 4
    assert review["comment"] == "Avis enregistré"
    assert "date" in review


# --- POST /api/reviews ---


def test_anonymous_visitor_can_create_review(client, test_product):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(test_product["id"]),
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert isinstance(payload["id"], int)


def test_logged_in_user_can_create_review(client, test_user, test_product):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(
            test_product["id"],
            comment="Avis connecté",
            user_name="Ignoré si session",
        ),
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert isinstance(payload["id"], int)


def test_review_author_name_from_session_or_payload(
    client, test_user, test_product
):
    # Anonyme : user_name fourni est conservé.
    headers = get_csrf_headers(client)
    anon = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(
            test_product["id"],
            comment="Avis anonyme nommé",
            user_name="Alice Anonyme",
        ),
    )
    assert anon.status_code == 201
    anon_id = anon.get_json()["id"]

    # Connecté : le nom vient de la session, pas du JSON.
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    auth = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(
            test_product["id"],
            comment="Avis session",
            user_name="Ne Doit Pas Apparaitre",
        ),
    )
    assert auth.status_code == 201
    auth_id = auth.get_json()["id"]

    listing = client.get(f"/api/reviews/{test_product['id']}").get_json()
    by_id = {item["id"]: item for item in listing}
    assert by_id[anon_id]["user_name"] == "Alice Anonyme"
    assert by_id[auth_id]["user_name"] == test_user["name"]


def test_create_review_rejects_rating_out_of_range(client, test_product):
    headers = get_csrf_headers(client)
    too_low = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(test_product["id"], rating=0),
    )
    assert too_low.status_code == 400
    assert too_low.get_json()["error"] == (
        "Note entre 1 et 5 et commentaire requis"
    )

    too_high = client.post(
        "/api/reviews",
        headers=get_csrf_headers(client),
        json=_valid_review_body(test_product["id"], rating=6),
    )
    assert too_high.status_code == 400
    assert too_high.get_json()["error"] == (
        "Note entre 1 et 5 et commentaire requis"
    )


def test_create_review_rejects_empty_comment(client, test_product):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(test_product["id"], comment=""),
    )
    assert response.status_code == 400
    assert response.get_json()["error"] == (
        "Note entre 1 et 5 et commentaire requis"
    )


def test_create_review_rejects_comment_over_2000_chars(client, test_product):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(
            test_product["id"],
            comment="x" * 2001,
        ),
    )
    assert response.status_code == 400
    assert response.get_json()["error"] == (
        "Le commentaire dépasse 2000 caractères"
    )


def test_create_review_returns_404_for_unknown_product(client):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(999999, comment="Produit fantôme"),
    )
    assert response.status_code == 404
    assert response.get_json()["error"] == "Produit introuvable"


def test_create_review_without_csrf_is_rejected(client, test_product):
    response = client.post(
        "/api/reviews",
        json=_valid_review_body(test_product["id"]),
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_create_review_ignores_client_supplied_date(client, test_product):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/reviews",
        headers=headers,
        json=_valid_review_body(
            test_product["id"],
            comment="Date serveur",
            date="1999-01-01",
        ),
    )
    assert response.status_code == 201
    review_id = response.get_json()["id"]

    listing = client.get(f"/api/reviews/{test_product['id']}").get_json()
    review = next(item for item in listing if item["id"] == review_id)
    assert review["date"] == date.today().isoformat()
    assert review["date"] != "1999-01-01"
