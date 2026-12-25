"""Branding sidebar — tiêu đề, phụ đề, logo ứng dụng (lưu site default)."""
from __future__ import annotations

import uuid

import frappe
from frappe.utils.file_manager import save_file

from .permissions import is_dp_admin

DEFAULT_TITLE = "Quản lý dữ liệu"
DEFAULT_SUBTITLE = "xã / phường"
DEFAULT_LOGO = "/images/logohuongtra.png"

TITLE_KEY = "dp_app_title"
SUBTITLE_KEY = "dp_app_subtitle"
LOGO_KEY = "dp_app_logo_url"

MAX_TITLE_LEN = 80
MAX_SUBTITLE_LEN = 80
MAX_LOGO_LEN = 500
MAX_LOGO_UPLOAD_BYTES = 10 * 1024 * 1024
_ALLOWED_LOGO_EXTS = {"jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"}


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _normalize_text(value: str, max_len: int) -> str:
    text = (value or "").strip()
    if len(text) > max_len:
        frappe.throw(f"Không được vượt quá {max_len} ký tự", frappe.ValidationError)
    return text


def _get_branding_dict() -> dict:
    title = (frappe.db.get_default(TITLE_KEY) or "").strip() or DEFAULT_TITLE
    subtitle = (frappe.db.get_default(SUBTITLE_KEY) or "").strip() or DEFAULT_SUBTITLE
    logo_url = (frappe.db.get_default(LOGO_KEY) or "").strip() or DEFAULT_LOGO
    return {
        "title": title,
        "subtitle": subtitle,
        "logo_url": logo_url,
    }


@frappe.whitelist(allow_guest=True, methods=["GET"])
def get_app_branding():
    """Trả branding công khai (login + sidebar). can_edit chỉ khi đã đăng nhập."""
    payload = _get_branding_dict()
    if frappe.session.user == "Guest":
        return payload
    return {
        **payload,
        "can_edit": is_dp_admin(),
    }


@frappe.whitelist(methods=["POST"])
def save_app_branding(data=None):
    _require_auth()
    if not is_dp_admin():
        frappe.throw("Chỉ quản trị hệ thống mới được cập nhật thương hiệu ứng dụng", frappe.PermissionError)

    if isinstance(data, str):
        import json
        data = json.loads(data or "{}")

    data = data or {}
    title = _normalize_text(data.get("title") or DEFAULT_TITLE, MAX_TITLE_LEN)
    subtitle = _normalize_text(data.get("subtitle") or DEFAULT_SUBTITLE, MAX_SUBTITLE_LEN)
    logo_url = _normalize_text(data.get("logo_url") or DEFAULT_LOGO, MAX_LOGO_LEN)

    if not title:
        frappe.throw("Tên ứng dụng không được trống", frappe.ValidationError)

    frappe.db.set_default(TITLE_KEY, title)
    frappe.db.set_default(SUBTITLE_KEY, subtitle)
    frappe.db.set_default(LOGO_KEY, logo_url)

    return _get_branding_dict()


@frappe.whitelist(methods=["POST"])
def upload_branding_logo():
    """Upload logo lên Frappe File (không phụ thuộc MinIO/S3)."""
    _require_auth()
    if not is_dp_admin():
        frappe.throw(
            "Chỉ quản trị hệ thống mới được cập nhật ảnh đại diện",
            frappe.PermissionError,
        )

    uploaded = frappe.request.files.get("file")
    if not uploaded:
        frappe.throw("Không có file nào được gửi lên", frappe.ValidationError)

    original_name = uploaded.filename or "logo.png"
    parts = original_name.rsplit(".", 1)
    ext = parts[1].lower() if len(parts) == 2 else ""
    if ext not in _ALLOWED_LOGO_EXTS:
        frappe.throw(
            f"Định dạng '{ext or original_name}' không được hỗ trợ. "
            "Chỉ chấp nhận PNG, JPG, GIF, WEBP, SVG, BMP.",
            frappe.ValidationError,
        )

    content = uploaded.read(MAX_LOGO_UPLOAD_BYTES + 1)
    if len(content) > MAX_LOGO_UPLOAD_BYTES:
        frappe.throw("Ảnh không được vượt quá 10MB", frappe.ValidationError)

    safe_name = f"branding_{uuid.uuid4().hex[:10]}.{ext}"
    file_doc = save_file(
        fname=safe_name,
        content=content,
        dt=None,
        dn=None,
        folder="Home",
        is_private=0,
    )

    return {
        "url": file_doc.file_url,
        "name": file_doc.name,
    }
