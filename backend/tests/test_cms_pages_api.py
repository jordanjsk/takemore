"""Tests d'intégration API — pages CMS (CRUD fonctionnel)."""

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


def _create_page(client, *, slug: str, title: str, content: str = ""):
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": slug, "title": title, "content": content},
    )
    return response


# --- GET — lecture ---


def test_get_pages_returns_empty_list(client, reset_test_database):
    response = client.get("/api/pages")
    assert response.status_code == 200
    assert response.get_json() == []


def test_get_pages_returns_created_page(client, test_admin):
    _login_as_admin(client, test_admin)
    create_response = _create_page(
        client,
        slug="accueil",
        title="Accueil",
        content="Bienvenue",
    )
    assert create_response.status_code == 201

    response = client.get("/api/pages")
    assert response.status_code == 200
    payload = response.get_json()
    assert isinstance(payload, list)
    page = next((item for item in payload if item["slug"] == "accueil"), None)
    assert page is not None
    assert page["slug"] == "accueil"
    assert page["title"] == "Accueil"
    assert page["content"] == "Bienvenue"


def test_get_page_by_slug_returns_page(client, test_admin):
    _login_as_admin(client, test_admin)
    create_response = _create_page(
        client,
        slug="contact",
        title="Contact",
        content="Nous écrire",
    )
    assert create_response.status_code == 201

    response = client.get("/api/pages/contact")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["slug"] == "contact"
    assert payload["title"] == "Contact"
    assert payload["content"] == "Nous écrire"


def test_get_page_by_slug_returns_404_when_missing(client, reset_test_database):
    response = client.get("/api/pages/page-inexistante")
    assert response.status_code == 404
    payload = response.get_json()
    assert payload["error"] == "Page not found"


# --- POST — création ---


def test_admin_can_create_page(client, test_admin):
    _login_as_admin(client, test_admin)
    response = _create_page(
        client,
        slug="livraison",
        title="Livraison",
        content="Infos livraison",
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["slug"] == "livraison"


def test_create_page_persists_in_get(client, test_admin):
    _login_as_admin(client, test_admin)
    create_response = _create_page(
        client,
        slug="faq",
        title="FAQ",
        content="Questions fréquentes",
    )
    assert create_response.status_code == 201

    response = client.get("/api/pages/faq")
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["slug"] == "faq"
    assert payload["title"] == "FAQ"
    assert payload["content"] == "Questions fréquentes"


def test_create_page_rejects_missing_title(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": "sans-titre", "title": "", "content": "Texte"},
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Le titre est requis."


def test_create_page_rejects_invalid_slug(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": "about us", "title": "À propos", "content": "Texte"},
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == (
        "Le slug doit contenir des lettres, des chiffres et des tirets."
    )


def test_create_page_rejects_duplicate_slug(client, test_admin):
    _login_as_admin(client, test_admin)
    first = _create_page(
        client,
        slug="presse",
        title="Presse",
        content="Communiqués",
    )
    assert first.status_code == 201

    second = _create_page(
        client,
        slug="presse",
        title="Presse bis",
        content="Autre",
    )
    assert second.status_code == 409
    payload = second.get_json()
    assert payload["error"] == "Une page avec ce slug existe déjà."


def test_create_page_normalizes_slug_to_lowercase(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": "About-Us", "title": "À propos", "content": "Texte"},
    )
    assert response.status_code == 201
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["slug"] == "about-us"

    detail = client.get("/api/pages/about-us")
    assert detail.status_code == 200
    assert detail.get_json()["slug"] == "about-us"


def test_create_page_rejects_non_string_content(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/pages",
        headers=headers,
        json={"slug": "mauvais-contenu", "title": "Titre", "content": 123},
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Le contenu doit être du texte."


# --- PUT — modification ---


def test_admin_can_update_page(client, test_admin):
    _login_as_admin(client, test_admin)
    create_response = _create_page(
        client,
        slug="retours",
        title="Retours",
        content="Ancien texte",
    )
    assert create_response.status_code == 201

    headers = get_csrf_headers(client)
    response = client.put(
        "/api/pages/retours",
        headers=headers,
        json={"title": "Retours mis à jour", "content": "Nouveau texte"},
    )
    assert response.status_code == 200
    assert response.get_json()["success"] is True

    detail = client.get("/api/pages/retours")
    assert detail.status_code == 200
    payload = detail.get_json()
    assert payload["slug"] == "retours"
    assert payload["title"] == "Retours mis à jour"
    assert payload["content"] == "Nouveau texte"


def test_update_page_returns_404_when_missing(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.put(
        "/api/pages/slug-absent",
        headers=headers,
        json={"title": "Titre", "content": "Contenu"},
    )
    assert response.status_code == 404
    payload = response.get_json()
    assert payload["error"] == "Page not found"


def test_update_page_does_not_change_slug(client, test_admin):
    _login_as_admin(client, test_admin)
    create_response = _create_page(
        client,
        slug="conditions",
        title="Conditions",
        content="CGV",
    )
    assert create_response.status_code == 201

    headers = get_csrf_headers(client)
    response = client.put(
        "/api/pages/conditions",
        headers=headers,
        json={
            "slug": "nouveau-slug",
            "title": "Conditions générales",
            "content": "Texte mis à jour",
        },
    )
    assert response.status_code == 200
    assert response.get_json()["success"] is True

    original = client.get("/api/pages/conditions")
    assert original.status_code == 200
    payload = original.get_json()
    assert payload["slug"] == "conditions"
    assert payload["title"] == "Conditions générales"
    assert payload["content"] == "Texte mis à jour"

    renamed = client.get("/api/pages/nouveau-slug")
    assert renamed.status_code == 404


# --- DELETE — suppression ---


def test_admin_can_delete_page(client, test_admin):
    _login_as_admin(client, test_admin)
    create_response = _create_page(
        client,
        slug="carrieres",
        title="Carrières",
        content="Postes",
    )
    assert create_response.status_code == 201

    headers = get_csrf_headers(client)
    response = client.delete("/api/pages/carrieres", headers=headers)
    assert response.status_code == 200
    assert response.get_json()["success"] is True

    detail = client.get("/api/pages/carrieres")
    assert detail.status_code == 404
    assert detail.get_json()["error"] == "Page not found"


def test_delete_page_returns_404_when_missing(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.delete("/api/pages/inexistant", headers=headers)
    assert response.status_code == 404
    payload = response.get_json()
    assert payload["error"] == "Page not found"


# --- Validation du contenu ---


def test_create_page_accepts_empty_content(client, test_admin):
    _login_as_admin(client, test_admin)
    response = _create_page(
        client,
        slug="confidentialite",
        title="Confidentialité",
        content="",
    )
    assert response.status_code == 201
    assert response.get_json()["success"] is True

    detail = client.get("/api/pages/confidentialite")
    assert detail.status_code == 200
    payload = detail.get_json()
    assert payload["slug"] == "confidentialite"
    assert payload["title"] == "Confidentialité"
    assert payload["content"] == ""
