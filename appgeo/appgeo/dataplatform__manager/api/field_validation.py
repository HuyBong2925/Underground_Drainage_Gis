"""Validation trường động — mirror logic frontend fieldTypes.tsx (validateFieldValue + validateFormFields).

Dùng cho extra_data (cơ sở) và row_data (bảng con).
date / year_range / status vẫn xử lý riêng trong facilities.py (chuẩn hoá + workflow).
"""
from __future__ import annotations

import json
import re

import frappe

from .validation import DATA_FIELD_MAX_LENGTH, validate_text_length

_PHONE_RE = re.compile(r"^(0|\+84)(\d){9,10}$")
_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
_URL_RE = re.compile(r"^(https?://)?([\w-]+\.)+[\w-]+(/[^\s]*)?$", re.I)

_GEO_FIELD_TYPES = frozenset({"map", "map_point", "map_polygon"})
_YEAR_RANGE_TYPES = frozenset({"year_range", "academic_year"})
_DELEGATED_TYPES = frozenset({"date", "status", "count_facility", "count_sub_table"}) | _YEAR_RANGE_TYPES


def _is_blank_value(val) -> bool:
    return val is None or (isinstance(val, str) and val.strip() in ("", "None"))


def _parse_options(options) -> list[str]:
    if not options:
        return []
    if isinstance(options, list):
        return [str(o).strip() for o in options if str(o).strip()]
    return [s.strip() for s in str(options).split(",") if s.strip()]


def _parse_json_obj(val):
    if _is_blank_value(val):
        return None
    if isinstance(val, dict):
        return val
    if isinstance(val, str):
        try:
            parsed = json.loads(val)
            return parsed if isinstance(parsed, dict) else None
        except (json.JSONDecodeError, TypeError):
            return None
    return None


def _parse_geo(val):
    obj = _parse_json_obj(val) if not isinstance(val, dict) else val
    if not obj or not isinstance(obj, dict):
        return None
    if obj.get("type") in ("Point", "Polygon") and obj.get("coordinates"):
        return obj
    return None


def _parse_map_field(val) -> dict:
    """Mirror frontend parseMapField — hỗ trợ { point, polygon } và legacy Point/Polygon."""
    if _is_blank_value(val):
        return {"point": None, "polygon": None}
    obj = val
    if isinstance(val, str):
        try:
            obj = json.loads(val)
        except (json.JSONDecodeError, TypeError):
            return {"point": None, "polygon": None}
    if not isinstance(obj, dict):
        return {"point": None, "polygon": None}
    if obj.get("type") == "Point":
        return {"point": obj, "polygon": None}
    if obj.get("type") == "Polygon":
        return {"point": None, "polygon": obj}
    return {
        "point": _parse_geo(obj.get("point")),
        "polygon": _parse_geo(obj.get("polygon")),
    }


def _has_map_field_value(val, field_type: str) -> bool:
    """Mirror frontend hasMapFieldValue (+ legacy map_point/map_polygon)."""
    if field_type == "map_point":
        g = _parse_geo(val)
        return g is not None and g.get("type") == "Point"
    if field_type == "map_polygon":
        g = _parse_geo(val)
        return g is not None and g.get("type") == "Polygon"
    m = _parse_map_field(val)
    return bool(m.get("point") or m.get("polygon"))


def _is_dynamic_value_empty(val, field_type: str) -> bool:
    """Mirror validateFormFields required check."""
    if field_type in _GEO_FIELD_TYPES:
        return not _has_map_field_value(val, field_type)
    if field_type == "checkbox":
        return _is_blank_value(val)
    if field_type == "link_facility_multi":
        if _is_blank_value(val):
            return True
        if isinstance(val, list):
            return len(val) == 0
        return False
    if _is_blank_value(val):
        return True
    if isinstance(val, (list, dict)) and len(val) == 0:
        return True
    return False


def _parse_number(raw) -> float | None:
    if _is_blank_value(raw):
        return None
    s = str(raw).strip().replace(",", "").replace(" ", "")
    try:
        return float(s)
    except (ValueError, TypeError):
        return None


def _validate_number_sign(n: float, sign: str, label: str) -> None:
    sign = (sign or "all").strip()
    if sign == "positive" and n < 0:
        frappe.throw(f"«{label}»: Phải là số dương (≥ 0)", frappe.ValidationError)
    if sign == "negative" and n >= 0:
        frappe.throw(f"«{label}»: Phải là số âm", frappe.ValidationError)


def _validate_map_value(val, field_type: str, label: str) -> None:
    """Mirror facilityImportExport map validation."""
    if field_type == "map":
        m = _parse_map_field(val)
        if not (m.get("point") or m.get("polygon")):
            frappe.throw(
                f"«{label}»: cần ít nhất điểm hoặc vùng hợp lệ",
                frappe.ValidationError,
            )
        return
    want = "Point" if field_type == "map_point" else "Polygon"
    g = _parse_geo(val)
    if not g or g.get("type") != want or not g.get("coordinates"):
        frappe.throw(
            f"«{label}»: không phải GeoJSON {want} hợp lệ",
            frappe.ValidationError,
        )


def _validate_checkbox_value(val, label: str) -> None:
    if val in (True, False, 0, 1, "0", "1"):
        return
    if isinstance(val, str) and val.strip().lower() in ("true", "false"):
        return
    frappe.throw(f"«{label}»: giá trị tích chọn không hợp lệ", frappe.ValidationError)


def _validate_link_facility_multi(val, label: str) -> None:
    if isinstance(val, list):
        for item in val:
            if item in (None, ""):
                frappe.throw(
                    f"«{label}»: danh sách liên kết chứa giá trị rỗng",
                    frappe.ValidationError,
                )
        return
    if isinstance(val, str):
        try:
            parsed = json.loads(val)
        except (json.JSONDecodeError, TypeError):
            frappe.throw(
                f"«{label}»: danh sách liên kết không đúng định dạng",
                frappe.ValidationError,
            )
        if not isinstance(parsed, list):
            frappe.throw(
                f"«{label}»: danh sách liên kết phải là mảng",
                frappe.ValidationError,
            )
        return
    frappe.throw(
        f"«{label}»: danh sách liên kết không đúng định dạng",
        frappe.ValidationError,
    )


def _validate_dynamic_field_value(field_type: str, val, field_def: dict, label: str) -> None:
    """Mirror frontend validateFieldValue — throw nếu có giá trị nhưng sai format."""
    ft = (field_type or "").strip()
    if ft in _DELEGATED_TYPES:
        return

    max_len = field_def.get("maxLength") or field_def.get("max_length")
    if max_len and ft in ("text", "textarea", "phone", "email", "url"):
        validate_text_length(str(val), label, int(max_len))

    if ft in ("text", "textarea"):
        return

    if ft == "phone":
        phone = str(val).strip().replace(" ", "").replace(".", "")
        if not _PHONE_RE.match(phone):
            frappe.throw(f"«{label}»: Số điện thoại không hợp lệ", frappe.ValidationError)
        return

    if ft == "email":
        s = str(val).strip()
        if not _EMAIL_RE.match(s):
            frappe.throw(f"«{label}»: Email không hợp lệ", frappe.ValidationError)
        return

    if ft == "url":
        s = str(val).strip()
        if not _URL_RE.match(s):
            frappe.throw(f"«{label}»: Đường dẫn không hợp lệ", frappe.ValidationError)
        return

    if ft == "percent":
        n = _parse_number(val)
        if n is None:
            frappe.throw(f"«{label}»: Phải là số", frappe.ValidationError)
        if n < 0 or n > 100:
            frappe.throw(
                f"«{label}»: Phần trăm phải trong khoảng 0–100",
                frappe.ValidationError,
            )
        return

    if ft == "currency":
        if _parse_number(val) is None:
            frappe.throw(f"«{label}»: Phải là số", frappe.ValidationError)
        return

    if ft == "number":
        n = _parse_number(val)
        if n is None:
            frappe.throw(f"«{label}»: Phải là số", frappe.ValidationError)
        _validate_number_sign(n, field_def.get("number_sign") or "all", label)
        return

    if ft == "checkbox":
        _validate_checkbox_value(val, label)
        return

    if ft in _GEO_FIELD_TYPES:
        _validate_map_value(val, ft, label)
        return

    if ft == "file":
        s = str(val).strip()
        if not s:
            frappe.throw(f"«{label}»: tệp đính kèm không hợp lệ", frappe.ValidationError)
        return

    if ft == "link_facility_multi":
        _validate_link_facility_multi(val, label)
        return

    if ft in ("link_master", "link_facility", "link_sub_row", "row_link", "sync_select", "assign"):
        s = str(val).strip()
        if not s:
            frappe.throw(f"«{label}»: giá trị liên kết không hợp lệ", frappe.ValidationError)
        if ft == "assign" and not _EMAIL_RE.match(s):
            frappe.throw(f"«{label}»: Email không hợp lệ", frappe.ValidationError)
        return

    if ft == "acceptance":
        if not isinstance(val, (list, dict)):
            frappe.throw(
                f"«{label}»: dữ liệu nghiệm thu không đúng định dạng",
                frappe.ValidationError,
            )
        return

    # select và các kiểu còn lại: FE form không validate format — mirror giữ nguyên


def validate_dynamic_fields(
    values: dict,
    schema: list,
    *,
    is_active=None,
) -> None:
    """Kiểm tra required + kiểu dữ liệu cho extra_data hoặc row_data.

    Bỏ qua count_facility; date/year_range/status xử lý ở facilities.py.
    """
    active = is_active if callable(is_active) else lambda _item: True
    for field_def in schema or []:
        if not active(field_def):
            continue
        ft = (field_def.get("field_type") or "").strip()
        if ft in ("count_facility", "count_sub_table"):
            continue
        key = (field_def.get("key") or "").strip()
        if not key:
            continue
        label = (field_def.get("label") or key or "?").strip()
        val = (values or {}).get(key)

        if field_def.get("required"):
            if _is_dynamic_value_empty(val, ft):
                frappe.throw(
                    f"Trường bắt buộc «{label}» chưa được điền",
                    frappe.ValidationError,
                )

        if _is_dynamic_value_empty(val, ft):
            continue

        _validate_dynamic_field_value(ft, val, field_def, label)
