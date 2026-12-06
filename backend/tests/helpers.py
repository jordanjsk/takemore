"""Helpers HTTP réutilisables pour les tests d'intégration API Flask."""

from __future__ import annotations

from typing import Any


def get_csrf_headers(client: Any) -> dict[str, str]:
    """Récupère un token CSRF via le test client et prépare les headers mutateurs.

    Appelle ``GET /api/csrf-token``, exige un statut 200 et un ``csrf_token``
    non vide, puis retourne ``{"X-CSRFToken": <token>}``.
    """
    response = client.get("/api/csrf-token")
    if response.status_code != 200:
        raise RuntimeError(
            "Impossible d'obtenir le token CSRF : "
            f"GET /api/csrf-token a renvoyé HTTP {response.status_code}."
        )

    payload = response.get_json(silent=True)
    if not isinstance(payload, dict):
        raise RuntimeError(
            "Impossible d'obtenir le token CSRF : réponse JSON invalide."
        )

    token = payload.get("csrf_token")
    if not isinstance(token, str) or not token.strip():
        raise RuntimeError(
            "Impossible d'obtenir le token CSRF : champ csrf_token absent ou vide."
        )

    return {"X-CSRFToken": token}
