"""Tests d'intégration API — carrousel (CRUD fonctionnel)."""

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


def _create_slide(client, *, title: str, text: str, image: str, position=None):
    headers = get_csrf_headers(client)
    body = {"title": title, "text": text, "image": image}
    if position is not None:
        body["position"] = position
    return client.post("/api/carousel", headers=headers, json=body)


# --- GET /api/carousel ---


def test_get_carousel_returns_empty_list(client, reset_test_database):
    response = client.get("/api/carousel")
    assert response.status_code == 200
    assert response.get_json() == []


def test_get_carousel_returns_created_slides(client, test_admin):
    _login_as_admin(client, test_admin)
    create = _create_slide(
        client,
        title="Promo",
        text="Offre du jour",
        image="promo.jpg",
        position=1,
    )
    assert create.status_code == 201

    response = client.get("/api/carousel")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    assert len(payload) >= 1
    slide = next(
        (item for item in payload if item.get("title") == "Promo"),
        None,
    )
    assert slide is not None
    assert "id" in slide
    assert slide["title"] == "Promo"
    assert slide["text"] == "Offre du jour"
    assert slide["image"] == "promo.jpg"
    assert int(slide["position"]) == 1


def test_get_carousel_orders_by_position_ascending(client, test_admin):
    _login_as_admin(client, test_admin)
    assert (
        _create_slide(
            client,
            title="Troisième",
            text="pos-3",
            image="c.jpg",
            position=3,
        ).status_code
        == 201
    )
    assert (
        _create_slide(
            client,
            title="Première",
            text="pos-1",
            image="a.jpg",
            position=1,
        ).status_code
        == 201
    )
    assert (
        _create_slide(
            client,
            title="Deuxième",
            text="pos-2",
            image="b.jpg",
            position=2,
        ).status_code
        == 201
    )

    response = client.get("/api/carousel")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    positions = [int(item["position"]) for item in payload]
    assert positions == sorted(positions)
    titles_by_position = {
        int(item["position"]): item["title"] for item in payload
    }
    assert titles_by_position[1] == "Première"
    assert titles_by_position[2] == "Deuxième"
    assert titles_by_position[3] == "Troisième"


# --- POST /api/carousel ---


def test_admin_can_create_carousel_slide(client, test_admin):
    _login_as_admin(client, test_admin)
    response = _create_slide(
        client,
        title="Nouveauté",
        text="Découvrez",
        image="new.webp",
        position=5,
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True


def test_created_carousel_slide_persists_in_get(client, test_admin):
    _login_as_admin(client, test_admin)
    create = _create_slide(
        client,
        title="Persistée",
        text="Texte persisté",
        image="persist.png",
        position=7,
    )
    assert create.status_code == 201

    response = client.get("/api/carousel")
    assert response.status_code == 200
    slide = next(
        (item for item in response.get_json() if item.get("title") == "Persistée"),
        None,
    )
    assert slide is not None
    assert slide["text"] == "Texte persisté"
    assert slide["image"] == "persist.png"
    assert int(slide["position"]) == 7


def test_create_carousel_defaults_position_to_zero(client, test_admin):
    _login_as_admin(client, test_admin)
    # Champ position volontairement omis : défaut backend = 0.
    response = _create_slide(
        client,
        title="Sans position",
        text="Défaut",
        image="default.jpg",
    )
    assert response.status_code == 201

    listing = client.get("/api/carousel").get_json()
    slide = next(
        (item for item in listing if item.get("title") == "Sans position"),
        None,
    )
    assert slide is not None
    assert int(slide["position"]) == 0


def test_create_carousel_accepts_empty_fields(client, test_admin):
    # Comportement actuel : title/text/image vides acceptés après escape().
    _login_as_admin(client, test_admin)
    response = _create_slide(
        client,
        title="",
        text="",
        image="",
        position=0,
    )
    assert response.status_code == 201
    assert response.get_json()["success"] is True

    listing = client.get("/api/carousel").get_json()
    slide = next(
        (
            item
            for item in listing
            if item.get("title") == ""
            and item.get("text") == ""
            and item.get("image") == ""
            and int(item.get("position", -1)) == 0
        ),
        None,
    )
    assert slide is not None


# --- DELETE /api/carousel/<id> ---


def test_admin_can_delete_carousel_slide(client, test_admin):
    _login_as_admin(client, test_admin)
    create = _create_slide(
        client,
        title="À supprimer",
        text="Temporaire",
        image="tmp.jpg",
        position=9,
    )
    assert create.status_code == 201

    listing = client.get("/api/carousel").get_json()
    slide = next(
        (item for item in listing if item.get("title") == "À supprimer"),
        None,
    )
    assert slide is not None
    slide_id = slide["id"]

    headers = get_csrf_headers(client)
    response = client.delete(f"/api/carousel/{slide_id}", headers=headers)
    assert response.status_code == 200
    assert response.get_json()["success"] is True


def test_deleted_carousel_slide_disappears_from_get(client, test_admin):
    _login_as_admin(client, test_admin)
    create = _create_slide(
        client,
        title="Disparue",
        text="Gone",
        image="gone.jpg",
        position=4,
    )
    assert create.status_code == 201

    listing = client.get("/api/carousel").get_json()
    slide = next(
        (item for item in listing if item.get("title") == "Disparue"),
        None,
    )
    assert slide is not None
    slide_id = slide["id"]

    headers = get_csrf_headers(client)
    delete = client.delete(f"/api/carousel/{slide_id}", headers=headers)
    assert delete.status_code == 200

    after = client.get("/api/carousel").get_json()
    assert all(item.get("id") != slide_id for item in after)
    assert all(item.get("title") != "Disparue" for item in after)


def test_delete_nonexistent_carousel_slide_returns_success(client, test_admin):
    # Comportement actuel : DELETE sans contrôle d'existence → toujours success.
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete("/api/carousel/999999", headers=headers)
    assert response.status_code == 200
    assert response.get_json()["success"] is True
