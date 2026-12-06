"""Tests d'intégration API — commandes client (lecture GET)."""

from __future__ import annotations

import io

from openpyxl import load_workbook

from factories import create_user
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


def test_get_orders_without_auth_returns_401(client):
    response = client.get("/api/orders")
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_get_orders_returns_empty_list_for_user(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/api/orders")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload == []


def test_get_orders_returns_own_order(client, test_user, test_order):
    # test_order dépend de test_user : même instance mise en cache pour ce test.
    assert test_order["user_id"] == test_user["id"]
    _login_as_user(client, test_user)

    response = client.get("/api/orders")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)

    order = next((item for item in payload if item["id"] == test_order["id"]), None)
    assert order is not None
    assert order["id"] == test_order["id"]
    assert order["user_id"] == test_order["user_id"]
    assert float(order["total"]) == float(test_order["total_price"])
    assert order["status"] == test_order["status"]
    assert order["date"] == test_order["created_at"]
    assert isinstance(order["items"], list)
    assert len(order["items"]) == len(test_order["items"])

    api_line = order["items"][0]
    fixture_line = test_order["items"][0]
    assert int(api_line["qty"]) == int(fixture_line["quantity"])
    assert float(api_line["price"]) == float(fixture_line["price"])


def test_get_orders_hides_other_users_orders(client, test_order, db_connection):
    other_user = create_user(
        db_connection,
        email="autre.client@takemore.test",
        password="autre-pass-123",
        name="Autre Client",
    )
    db_connection.commit()

    _login_as_user(client, other_user)
    response = client.get("/api/orders")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    assert all(item["id"] != test_order["id"] for item in payload)


def test_user_can_create_order(client, test_user, test_product):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000001",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": 2,
                }
            ],
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert isinstance(payload["id"], int)
    assert "total_paye" in payload


def test_create_order_uses_server_product_price(client, test_user, test_product):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    quantity = 3
    # Le client peut envoyer un prix ; la route l'ignore et lit le prix en base.
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000002",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": quantity,
                    "price": 99999.0,
                }
            ],
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    expected_total = float(test_product["price"]) * quantity
    assert float(payload["total_paye"]) == expected_total


def test_create_order_rejects_empty_items(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000003",
            "items": [],
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "La commande doit contenir au moins un produit."


def test_create_order_rejects_missing_items(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000004",
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "La commande doit contenir au moins un produit."


def test_create_order_treats_zero_quantity_as_default_one(client, test_user, test_product):
    # Comportement actuel : `0 or default` fait passer quantity: 0 à 1.
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000005",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": 0,
                }
            ],
        },
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert isinstance(payload["id"], int)
    assert float(payload["total_paye"]) == float(test_product["price"]) * 1

    orders_response = client.get("/api/orders")
    assert orders_response.status_code == 200
    orders = orders_response.get_json()
    created = next((item for item in orders if item["id"] == payload["id"]), None)
    assert created is not None
    assert isinstance(created["items"], list)
    assert len(created["items"]) == 1
    assert int(created["items"][0]["qty"]) == 1


def test_create_order_rejects_negative_quantity(client, test_user, test_product):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000006",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": -1,
                }
            ],
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "La quantité doit être supérieure à 0."


def test_create_order_rejects_unknown_product(client, test_user):
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    unknown_id = 999999
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000007",
            "items": [
                {
                    "id": unknown_id,
                    "quantity": 1,
                }
            ],
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == f"Le produit {unknown_id} n'existe pas."


def test_create_order_without_auth_returns_401(client, test_product):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000008",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": 1,
                }
            ],
        },
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_admin_cannot_create_order(client, test_admin, test_product):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/orders",
        headers=headers,
        json={
            "phone": "+243800000009",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": 1,
                }
            ],
        },
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "L'administrateur système ne peut pas passer de commande."


def test_create_order_without_csrf_is_rejected(client, test_user, test_product):
    _login_as_user(client, test_user)
    response = client.post(
        "/api/orders",
        json={
            "phone": "+243800000010",
            "items": [
                {
                    "id": test_product["id"],
                    "quantity": 1,
                }
            ],
        },
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_admin_orders_list_requires_auth(client):
    response = client.get("/admin/orders")
    assert response.status_code == 401


def test_admin_orders_list_requires_admin(client, test_user):
    _login_as_user(client, test_user)
    response = client.get("/admin/orders")
    assert response.status_code == 403


def test_admin_orders_list_returns_empty(client, test_admin):
    _login_as_admin(client, test_admin)
    response = client.get("/admin/orders")
    assert response.status_code == 200
    assert response.get_json() == []


def test_admin_orders_list_contains_order_with_fields_and_items(
    client, test_admin, test_order, test_user, test_product
):
    _login_as_admin(client, test_admin)
    response = client.get("/admin/orders")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)

    order = next(
        (item for item in payload if item["id"] == test_order["id"]),
        None,
    )
    assert order is not None
    assert order["user_id"] == test_order["user_id"]
    assert order["phone"] == test_order["phone"]
    assert float(order["total_price"]) == float(test_order["total_price"])
    assert order["status"] == test_order["status"]
    assert order["created_at"] == test_order["created_at"]
    assert "user" in order
    assert order["user"]["name"] == test_user["name"]
    assert order["user"]["email"] == test_user["email"]
    assert order["user"]["phone"] == test_order["phone"]

    assert isinstance(order["items"], list)
    assert len(order["items"]) == len(test_order["items"])
    line = order["items"][0]
    fixture_line = test_order["items"][0]
    assert int(line["quantity"]) == int(fixture_line["quantity"])
    assert float(line["price"]) == float(fixture_line["price"])
    assert line["name"] == test_product["name"]
    assert "image_url" in line


def test_admin_can_update_order_status(client, test_admin, test_order):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    new_status = "En préparation"
    response = client.put(
        f"/api/orders/{test_order['id']}",
        headers=headers,
        json={"status": new_status},
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True

    detail_response = client.get(f"/admin/orders/{test_order['id']}")
    assert detail_response.status_code == 200
    detail = detail_response.get_json()
    assert detail["status"] == new_status


def test_update_order_status_requires_status(client, test_admin, test_order):
    # Comportement actuel de PUT /api/orders/<id> : sans champ status,
    # aucun UPDATE, mais réponse success True (pas de 400).
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    original_status = test_order["status"]
    response = client.put(
        f"/api/orders/{test_order['id']}",
        headers=headers,
        json={},
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True

    detail_response = client.get(f"/admin/orders/{test_order['id']}")
    assert detail_response.status_code == 200
    detail = detail_response.get_json()
    assert detail["status"] == original_status


def test_update_order_status_without_csrf_is_rejected(client, test_admin, test_order):
    _login_as_admin(client, test_admin)
    response = client.put(
        f"/api/orders/{test_order['id']}",
        json={"status": "Annulée"},
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["code"] == "CSRF_ERROR"


def test_admin_can_delete_order(client, test_admin, test_order):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/orders/{test_order['id']}",
        headers=headers,
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True

    detail_response = client.get(f"/admin/orders/{test_order['id']}")
    assert detail_response.status_code == 404


def test_regular_user_cannot_delete_order(client, test_user, test_order):
    assert test_order["user_id"] == test_user["id"]
    _login_as_user(client, test_user)
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/orders/{test_order['id']}",
        headers=headers,
    )
    assert response.status_code == 403
    payload = response.get_json()
    assert payload["error"] == "Accès refusé. Droits administrateur requis."

    list_response = client.get("/api/orders")
    assert list_response.status_code == 200
    orders = list_response.get_json()
    assert any(item["id"] == test_order["id"] for item in orders)


def test_delete_order_requires_auth(client, test_order):
    headers = get_csrf_headers(client)
    response = client.delete(
        f"/api/orders/{test_order['id']}",
        headers=headers,
    )
    assert response.status_code == 401
    payload = response.get_json()
    assert payload["error"] == "Non authentifié. Veuillez vous connecter."


def test_admin_update_status_delivered_queues_mail(
    client,
    test_admin,
    test_order,
    mail_outbox,
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        f"/admin/orders/{test_order['id']}/status",
        headers=headers,
        json={"status": "Livrée"},
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["status"] == "Livrée"

    detail_response = client.get(f"/admin/orders/{test_order['id']}")
    assert detail_response.status_code == 200
    detail = detail_response.get_json()
    assert detail["status"] == "Livrée"

    # mail_outbox est une liste ; fake_send y append le Message Flask-Mail.
    assert len(mail_outbox) == 1


def test_admin_export_orders_excel_smoke(client, test_admin, test_order):
    _login_as_admin(client, test_admin)
    response = client.get("/admin/orders/export/excel")

    assert response.status_code == 200
    assert (
        response.mimetype
        == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    )
    content_disposition = response.headers.get("Content-Disposition", "")
    assert "attachment" in content_disposition
    assert "commandes_export.xlsx" in content_disposition
    assert response.data
    assert len(response.data) > 0

    # Validation XLSX en mémoire uniquement (pas de fichier permanent).
    workbook = load_workbook(filename=io.BytesIO(response.data), read_only=True)
    assert "Commandes" in workbook.sheetnames
    sheet = workbook["Commandes"]
    rows = list(sheet.iter_rows(values_only=True))
    # Avec au moins une commande, le générateur renomme les colonnes.
    assert rows[0] == (
        "ID Commande",
        "Client",
        "Email",
        "Nb Produits",
        "Total ($)",
        "Statut",
        "Date",
    )
    assert len(rows) >= 2
    workbook.close()


def test_admin_order_invoice_smoke(client, test_admin, test_order):
    _login_as_admin(client, test_admin)
    order_id = test_order["id"]
    response = client.get(f"/admin/orders/{order_id}/invoice")

    assert response.status_code == 200
    assert response.mimetype == "application/pdf"
    content_disposition = response.headers.get("Content-Disposition", "")
    assert "attachment" in content_disposition
    assert f"facture_{order_id}.pdf" in content_disposition
    assert response.data
    assert len(response.data) > 0
    # Signature PDF en mémoire (pas de fichier permanent).
    assert response.data.startswith(b"%PDF")
