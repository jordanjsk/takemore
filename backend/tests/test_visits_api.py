"""Tests d'intégration API — enregistrement des visites et stats admin."""

from __future__ import annotations

from helpers import get_csrf_headers

VISITOR_A = "aaaaaaaaaaaaaaaa"
VISITOR_B = "bbbbbbbbbbbbbbbb"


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


def _post_visit(client, *, visitor: str, kind: str, target: str = ""):
    headers = get_csrf_headers(client)
    return client.post(
        "/api/visits",
        headers=headers,
        json={"visitor": visitor, "kind": kind, "target": target},
    )


# --- POST /api/visits ---


def test_record_catalog_visit(client, reset_test_database):
    response = _post_visit(client, visitor=VISITOR_A, kind="catalog", target="ignored")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["recorded"] is True


def test_record_product_visit(client, test_product):
    response = _post_visit(
        client,
        visitor=VISITOR_A,
        kind="product",
        target=str(test_product["id"]),
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["recorded"] is True


def test_record_page_visit(client, reset_test_database):
    response = _post_visit(
        client,
        visitor=VISITOR_A,
        kind="page",
        target="qui-sommes-nous",
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["recorded"] is True


def test_duplicate_visit_same_day_is_not_recorded_again(client, reset_test_database):
    first = _post_visit(client, visitor=VISITOR_A, kind="catalog")
    assert first.status_code == 200
    assert first.get_json()["recorded"] is True

    second = _post_visit(client, visitor=VISITOR_A, kind="catalog")
    assert second.status_code == 200
    payload = second.get_json()
    assert payload["success"] is True
    assert payload["recorded"] is False


def test_different_visitor_is_recorded(client, reset_test_database):
    first = _post_visit(client, visitor=VISITOR_A, kind="catalog")
    assert first.get_json()["recorded"] is True

    second = _post_visit(client, visitor=VISITOR_B, kind="catalog")
    assert second.status_code == 200
    assert second.get_json()["recorded"] is True


def test_record_visit_rejects_invalid_visitor(client):
    response = _post_visit(client, visitor="not-hex", kind="catalog")
    assert response.status_code == 400
    assert response.get_json()["error"] == "Visiteur invalide."


def test_record_visit_rejects_invalid_kind(client):
    response = _post_visit(client, visitor=VISITOR_A, kind="home")
    assert response.status_code == 400
    assert response.get_json()["error"] == "Type de visite invalide."


def test_record_visit_validates_targets_by_kind(client):
    bad_product = _post_visit(
        client,
        visitor=VISITOR_A,
        kind="product",
        target="abc",
    )
    assert bad_product.status_code == 400
    assert bad_product.get_json()["error"] == "Produit invalide."

    bad_page = _post_visit(
        client,
        visitor=VISITOR_A,
        kind="page",
        target="Invalid Slug",
    )
    assert bad_page.status_code == 400
    assert bad_page.get_json()["error"] == "Page invalide."


def test_record_visit_without_csrf_is_rejected(client):
    response = client.post(
        "/api/visits",
        json={"visitor": VISITOR_A, "kind": "catalog", "target": ""},
    )
    assert response.status_code == 400
    assert response.get_json()["code"] == "CSRF_ERROR"


def test_recorded_visits_persist_in_visit_stats(client, test_admin, test_product):
    assert (
        _post_visit(client, visitor=VISITOR_A, kind="catalog").get_json()["recorded"]
        is True
    )
    assert (
        _post_visit(
            client,
            visitor=VISITOR_A,
            kind="product",
            target=str(test_product["id"]),
        ).get_json()["recorded"]
        is True
    )

    _login_as_admin(client, test_admin)
    response = client.get("/api/visits/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["today"] >= 2
    assert payload["month"] >= 2
    assert payload["catalog_visits_month"] >= 1
    product_ids = [item["id"] for item in payload["products"]]
    assert str(test_product["id"]) in product_ids


# --- GET /api/visits/stats (fonctionnel ; permissions déjà couvertes) ---


def test_visit_stats_empty_when_no_visits(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.get("/api/visits/stats")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["today"] == 0
    assert payload["month"] == 0
    assert payload["previous_month"] == 0
    assert payload["month_change"] is None
    assert payload["catalog_visits_month"] == 0
    assert payload["products"] == []
    assert isinstance(payload["days"], list)
    assert len(payload["days"]) == 7
    assert all("date" in day and "count" in day for day in payload["days"])
    assert payload["days"][-1]["count"] == 0


def test_visit_stats_count_catalog_and_product_visits(
    client, test_admin, test_product
):
    assert _post_visit(client, visitor=VISITOR_A, kind="catalog").status_code == 200
    assert (
        _post_visit(client, visitor=VISITOR_B, kind="catalog").status_code == 200
    )
    assert (
        _post_visit(
            client,
            visitor=VISITOR_A,
            kind="product",
            target=str(test_product["id"]),
        ).status_code
        == 200
    )

    _login_as_admin(client, test_admin)
    payload = client.get("/api/visits/stats").get_json()
    assert payload["catalog_visits_month"] == 2
    assert payload["today"] == 3
    assert payload["month"] == 3

    products = payload["products"]
    assert len(products) >= 1
    match = next(
        (item for item in products if item["id"] == str(test_product["id"])),
        None,
    )
    assert match is not None
    assert match["views"] == 1
    assert match["name"] == test_product["name"]
