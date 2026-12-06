"""Tests d'intégration API — upload de fichiers (validations et stockage)."""

from __future__ import annotations

import io
import os
import re

import pytest

from helpers import get_csrf_headers

# En-têtes magiques minimaux (contenu réel d'image, pas seulement l'extension).
MIN_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 24
MIN_JPEG = b"\xff\xd8\xff\xe0" + b"\x00" * 28
MIN_GIF = b"GIF89a" + b"\x00" * 26
MIN_WEBP = b"RIFF" + b"\x1a\x00\x00\x00" + b"WEBP" + b"\x00" * 16

CONTENT_BY_EXT = {
    ".png": MIN_PNG,
    ".jpg": MIN_JPEG,
    ".jpeg": MIN_JPEG,
    ".gif": MIN_GIF,
    ".webp": MIN_WEBP,
}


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


def _multipart_file(filename: str, content: bytes | None = None):
    if content is None:
        ext = os.path.splitext(filename)[1].lower()
        content = CONTENT_BY_EXT.get(ext, MIN_PNG)
    return {"file": (io.BytesIO(content), filename)}


def test_upload_missing_file_field_returns_400(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post("/api/upload", headers=headers, data={})
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "No file"


def test_upload_empty_filename_returns_400(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data={"file": (io.BytesIO(b"data"), "")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "No file selected"


def test_upload_rejects_disallowed_extension(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("notes.txt", b"not-an-image"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Invalid file type"


def test_upload_rejects_extensionless_filename(client, test_admin):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("readme", b"not-an-image"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Invalid file type"


def test_upload_rejects_fake_content_with_image_extension(
    client, test_admin, isolated_upload_dir
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("evil.png", b"fake-image-bytes"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 400
    payload = response.get_json()
    assert payload["error"] == "Invalid image content"
    assert list(isolated_upload_dir.iterdir()) == []


def test_upload_accepts_png_and_returns_filename(
    client, test_admin, isolated_upload_dir
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("image.png"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert isinstance(payload["filename"], str)
    assert payload["filename"]
    assert payload["filename"].endswith(".png")


def test_upload_filename_embeds_timestamp(client, test_admin, isolated_upload_dir):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("photo.png"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert re.fullmatch(r"photo_\d+\.png", payload["filename"])


def test_upload_writes_into_isolated_directory(
    client, test_admin, isolated_upload_dir
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("stored.png"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 200
    payload = response.get_json()
    filename = payload["filename"]

    saved_path = isolated_upload_dir / filename
    assert saved_path.is_file()
    resolved_file = saved_path.resolve()
    resolved_dir = isolated_upload_dir.resolve()
    assert os.path.commonpath([str(resolved_file), str(resolved_dir)]) == str(
        resolved_dir
    )


@pytest.mark.parametrize(
    "original_name, expected_suffix",
    [
        ("photo.jpg", ".jpg"),
        ("photo.jpeg", ".jpeg"),
        ("photo.gif", ".gif"),
        ("photo.webp", ".webp"),
    ],
)
def test_upload_accepts_jpeg_jpg_gif_webp(
    client,
    test_admin,
    isolated_upload_dir,
    original_name,
    expected_suffix,
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file(original_name),
        content_type="multipart/form-data",
    )
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["success"] is True
    assert payload["filename"].endswith(expected_suffix)


def test_upload_sanitizes_path_traversal_name(
    client, test_admin, isolated_upload_dir
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    response = client.post(
        "/api/upload",
        headers=headers,
        data=_multipart_file("../../etc/passwd.png"),
        content_type="multipart/form-data",
    )
    assert response.status_code == 200
    payload = response.get_json()
    filename = payload["filename"]
    assert ".." not in filename
    assert "/" not in filename
    assert "\\" not in filename
    assert os.sep not in filename

    saved_path = isolated_upload_dir / filename
    assert saved_path.is_file()
    resolved_file = saved_path.resolve()
    resolved_dir = isolated_upload_dir.resolve()
    assert os.path.commonpath([str(resolved_file), str(resolved_dir)]) == str(
        resolved_dir
    )


def test_upload_oversized_body_returns_413(
    client, test_admin, isolated_upload_dir
):
    _login_as_admin(client, test_admin)
    headers = get_csrf_headers(client)
    oversized = b"x" * (16 * 1024 * 1024 + 1)
    response = client.post(
        "/api/upload",
        headers=headers,
        data={"file": (io.BytesIO(oversized), "huge.png")},
        content_type="multipart/form-data",
    )
    assert response.status_code == 413
