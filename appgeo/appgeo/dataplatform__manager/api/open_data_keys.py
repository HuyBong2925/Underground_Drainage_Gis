"""Quản lý API Key cho Danh mục dữ liệu mở — chỉ Admin tạo/thu hồi; token lưu dạng hash."""
from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import date, datetime

import frappe
from frappe.rate_limiter import rate_limit

from .open_data import (
    _count_facilities,
    _fetch_open_rows,
    _load_type_schemas,
    _flatten_exportable_sub_tables,
    _public_extra_fields,
    _public_sub_columns,
    build_public_records,
)
from .permissions import is_dp_admin
from ..setup.ensure_schema import ensure_open_data_api_key_schema

STATUS_ACTIVE = "Active"
STATUS_REVOKED = "Revoked"
STATUS_EXPIRED = "Expired"

# Rate limit: IP (guest) + per API Key — có thể override qua site_config
PUBLIC_FETCH_IP_RATE_LIMIT = 120
PUBLIC_FETCH_IP_RATE_WINDOW = 60
PUBLIC_FETCH_KEY_RATE_LIMIT = 120
PUBLIC_FETCH_KEY_RATE_WINDOW = 60

BASE_FIELD_SCHEMA = [
    {
        "field": "facility_name",
        "type": "String",
        "description": "Tên cơ sở / đối tượng dữ liệu",
        "example": "Nhà sách Tuổi Trẻ",
    },
    {
        "field": "type_name",
        "type": "String",
        "description": "Loại cơ sở theo danh mục lĩnh vực",
        "example": "Nhà sách",
    },
    {
        "field": "sector_name",
        "type": "String",
        "description": "Lĩnh vực quản lý",
        "example": "Giáo dục",
    },
    {
        "field": "address",
        "type": "String",
        "description": "Địa chỉ chi tiết",
        "example": "123 Đường Nguyễn Văn Linh, Đà Nẵng",
    },
    {
        "field": "ward",
        "type": "String",
        "description": "Phường / xã",
        "example": "Phường Sơn Trà",
    },
    {
        "field": "latitude",
        "type": "Number",
        "description": "Vĩ độ (WGS84), có thể null",
        "example": "16.0544",
    },
    {
        "field": "longitude",
        "type": "Number",
        "description": "Kinh độ (WGS84), có thể null",
        "example": "108.2022",
    },
    {
        "field": "extra_data",
        "type": "Object",
        "description": "Các trường động công khai theo schema loại cơ sở (không gồm SĐT/email/file)",
        "example": '{"mst": "0401987654"}',
    },
    {
        "field": "sub_tables",
        "type": "Object",
        "description": "Bảng con / bảng con lồng — key dạng a hoặc a/b/c",
        "example": '{"lop_hoc": [{"ten_lop": "6A1"}], "lop_hoc/hoc_sinh": [{"ho_ten": "Nguyễn Văn A", "parent_label": "6A1"}]}',
    },
]

# Alias tương thích ngược
FIELD_SCHEMA = BASE_FIELD_SCHEMA


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _require_admin():
    _require_auth()
    if not is_dp_admin():
        frappe.throw(
            "Chỉ quản trị hệ thống mới được quản lý API kết nối",
            frappe.PermissionError,
        )


def _normalize_catalog_code(value: str) -> str:
    return (value or "").strip().lower()


def _hash_token(raw_token: str) -> str:
    pepper = (
        frappe.conf.get("dp_api_key_pepper")
        or frappe.local.conf.get("encryption_key")
        or "dp-open-data-default-pepper"
    )
    payload = f"{pepper}:{raw_token}".encode()
    return hashlib.sha256(payload).hexdigest()


def _generate_token() -> str:
    return f"dp_live_{secrets.token_urlsafe(32)}"


def _mask_token(prefix: str, suffix: str) -> str:
    return f"{prefix}{'*' * 20}{suffix}"


def _public_endpoint_url(catalog_code: str) -> str:
    base = frappe.utils.get_url().rstrip("/")
    return (
        f"{base}/api/method/appgeo.dataplatform__manager.api.open_data_keys.public_fetch"
        f"?catalog_code={_normalize_catalog_code(catalog_code)}"
    )


def _public_sector_endpoint_url(sector_key: str) -> str:
    base = frappe.utils.get_url().rstrip("/")
    sk = (sector_key or "").strip()
    return (
        f"{base}/api/method/appgeo.dataplatform__manager.api.open_data_keys.public_fetch"
        f"?sector_key={sk}"
    )


SECTOR_FACILITY_TYPE = "SECTOR"


def _sector_catalog_placeholder(sector_key: str) -> str:
    return f"sec:{(sector_key or '').strip().lower()}"


def _validate_sector(sector_key: str) -> dict:
    sk = (sector_key or "").strip()
    if not sk:
        frappe.throw("Thiếu mã lĩnh vực", frappe.ValidationError)
    rows = frappe.db.sql(
        '''
        SELECT sector_key, sector_name, COALESCE(is_active, 1) AS is_active
        FROM "tabDP Sector"
        WHERE sector_key = %(sk)s
        LIMIT 1
        ''',
        {"sk": sk},
        as_dict=True,
    )
    if not rows:
        frappe.throw(f"Lĩnh vực «{sk}» không tồn tại", frappe.DoesNotExistError)
    return rows[0]


def _list_sector_keys(sector_key: str, *, active_only: bool = False) -> list[dict]:
    ensure_open_data_api_key_schema()
    where = [
        "COALESCE(key_scope, 'catalog') = %(scope)s",
        "sector_key = %(sk)s",
    ]
    params: dict = {"scope": "sector", "sk": (sector_key or "").strip()}
    if active_only:
        where.append("status = %(status)s")
        params["status"] = STATUS_ACTIVE
    return frappe.db.sql(
        f'''
        SELECT name, catalog_code, facility_type, sector_key, integration_name,
               key_prefix, key_suffix, key_hash, status, expires_on,
               last_used_at, creation, created_by_user,
               COALESCE(key_scope, 'catalog') AS key_scope,
               allowed_catalog_codes, allowed_sectors
        FROM "tabDP Open Data API Key"
        WHERE {" AND ".join(where)}
        ORDER BY creation DESC
        ''',
        params,
        as_dict=True,
    )


def _active_sector_integration_name_exists(sector_key: str, integration_name: str) -> bool:
    rows = frappe.db.sql(
        '''
        SELECT 1 FROM "tabDP Open Data API Key"
        WHERE COALESCE(key_scope, 'catalog') = 'sector'
          AND sector_key = %(sk)s
          AND integration_name = %(name)s
          AND status = %(status)s
        LIMIT 1
        ''',
        {
            "sk": (sector_key or "").strip(),
            "name": integration_name.strip(),
            "status": STATUS_ACTIVE,
        },
        as_list=True,
    )
    return bool(rows)


def _sector_catalogs_summary(sector_key: str) -> list[dict]:
    from .agent_gateway import build_catalog_registry

    sk = (sector_key or "").strip()
    out = []
    for item in build_catalog_registry():
        if item.get("sector_key") != sk:
            continue
        ft = item["facility_type"]
        out.append({
            "catalog_code": item["catalog_code"],
            "type_name": item.get("type_name"),
            "facility_type": ft,
            "description": item.get("description") or "",
            "total": _count_facilities(facility_type=ft),
            "data_endpoint": _public_endpoint_url(item["catalog_code"]),
        })
    return out


def _sector_integration_payload(
    sector_key: str,
    key_row: dict | None = None,
    *,
    all_keys: list[dict] | None = None,
    selected_key_name: str | None = None,
) -> dict:
    sector = _validate_sector(sector_key)
    sk = sector["sector_key"]
    keys_rows = all_keys if all_keys is not None else _list_sector_keys(sk)
    active_keys = [k for k in keys_rows if (k.get("status") or STATUS_ACTIVE) == STATUS_ACTIVE]
    serialized_keys = [_serialize_key_row(k) for k in keys_rows if _serialize_key_row(k)]
    selected = key_row
    if not selected and selected_key_name:
        selected = _get_key_by_name(selected_key_name)
    if not selected and active_keys:
        selected = active_keys[0]
    catalogs = _sector_catalogs_summary(sk)
    return {
        "scope": "sector",
        "sector_key": sk,
        "sector_name": sector.get("sector_name"),
        "endpoint_url": _public_sector_endpoint_url(sk),
        "method": "GET",
        "header_name": "X-API-KEY",
        "has_key": bool(active_keys),
        "active_key_count": len(active_keys),
        "keys": serialized_keys,
        "selected_key_name": selected_key_name or (selected or {}).get("name"),
        "key": _serialize_key_row(selected),
        "catalogs": catalogs,
        "catalog_count": len(catalogs),
        "usage_note": (
            "Endpoint lĩnh vực trả danh sách catalog_code. "
            "Gọi thêm ?catalog_code=… (cùng API Key) để lấy dữ liệu từng loại."
        ),
        "can_manage": is_dp_admin(),
    }


def _create_sector_key_record(sector_key: str, integration_name: str) -> tuple[dict, str]:
    import json as _json

    ensure_open_data_api_key_schema()
    sector = _validate_sector(sector_key)
    sk = sector["sector_key"]

    name = (integration_name or "").strip()
    if not name:
        frappe.throw("Tên hệ thống/đơn vị kết nối không được trống", frappe.ValidationError)
    if len(name) > 200:
        frappe.throw("Tên hệ thống không được vượt quá 200 ký tự", frappe.ValidationError)
    if _active_sector_integration_name_exists(sk, name):
        frappe.throw(
            f"Đã có mã kết nối lĩnh vực đang hoạt động với tên «{name}». "
            "Vui lòng chọn tên khác hoặc thu hồi key cũ.",
            frappe.ValidationError,
        )

    raw_token = _generate_token()
    now = frappe.utils.now()
    doc_name = f"ODAK-{uuid.uuid4().hex[:12]}"
    placeholder = _sector_catalog_placeholder(sk)

    frappe.db.sql(
        '''
        INSERT INTO "tabDP Open Data API Key"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           catalog_code, facility_type, sector_key, integration_name,
           key_prefix, key_suffix, key_hash, status, created_by_user,
           key_scope, allowed_catalog_codes, allowed_sectors,
           can_query_rows, can_aggregate)
        VALUES
          (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
           %(code)s, %(ft)s, %(sector)s, %(integration)s,
           %(prefix)s, %(suffix)s, %(hash)s, %(status)s, %(user)s,
           %(scope)s, %(allowed_codes)s, %(allowed_sectors)s,
           1, 0)
        ''',
        {
            "name": doc_name,
            "now": now,
            "user": frappe.session.user,
            "code": placeholder,
            "ft": SECTOR_FACILITY_TYPE,
            "sector": sk,
            "integration": name,
            "prefix": raw_token[:6],
            "suffix": raw_token[-4:],
            "hash": _hash_token(raw_token),
            "status": STATUS_ACTIVE,
            "scope": "sector",
            "allowed_codes": _json.dumps([]),
            "allowed_sectors": _json.dumps([sk]),
        },
    )
    row = _get_key_by_name(doc_name)
    return row or {}, raw_token


@frappe.whitelist(methods=["GET"])
def get_sector_api_integration(sector_key=None, key_name=None):
    """Thông tin API cấp lĩnh vực — Admin quản lý key."""
    _require_auth()
    if not sector_key:
        frappe.throw("Thiếu mã lĩnh vực", frappe.ValidationError)

    all_keys = _list_sector_keys(sector_key)
    selected = _get_key_by_name(key_name) if key_name else None
    if not selected:
        active = [k for k in all_keys if k.get("status") == STATUS_ACTIVE]
        selected = active[0] if active else None

    payload = _sector_integration_payload(
        sector_key,
        selected,
        all_keys=all_keys,
        selected_key_name=key_name,
    )
    if not is_dp_admin():
        payload["can_manage"] = False
        payload["key"] = None
        payload["keys"] = []
    return payload


@frappe.whitelist(methods=["POST"])
def create_sector_api_key(sector_key=None, integration_name=None):
    """Admin tạo API Key cấp lĩnh vực — trả token gốc đúng 1 lần."""
    _require_admin()
    row, raw_token = _create_sector_key_record(sector_key or "", integration_name or "")
    integration = _sector_integration_payload(
        sector_key or "",
        row,
        selected_key_name=row.get("name") if row else None,
    )
    return {
        "token": raw_token,
        "token_display_once": True,
        "integration": integration,
    }


@frappe.whitelist(methods=["POST"])
def regenerate_sector_api_key(sector_key=None, key_name=None, integration_name=None):
    """Admin cấp lại một key lĩnh vực."""
    _require_admin()
    if not key_name:
        frappe.throw("Thiếu mã kết nối cần cấp lại", frappe.ValidationError)

    existing = _get_key_by_name(key_name)
    if not existing:
        frappe.throw("Không tìm thấy mã kết nối", frappe.DoesNotExistError)
    if (existing.get("key_scope") or "catalog") != "sector":
        frappe.throw("Mã kết nối không phải key lĩnh vực", frappe.ValidationError)
    if existing.get("status") != STATUS_ACTIVE:
        frappe.throw("Chỉ có thể cấp lại key đang hoạt động", frappe.ValidationError)

    sk = (sector_key or existing.get("sector_key") or "").strip()
    name = (integration_name or "").strip() or existing.get("integration_name") or ""
    _revoke_key_by_name(key_name)
    row, raw_token = _create_sector_key_record(sk, name)
    integration = _sector_integration_payload(
        sk,
        row,
        selected_key_name=row.get("name") if row else None,
    )
    return {
        "token": raw_token,
        "token_display_once": True,
        "integration": integration,
    }


@frappe.whitelist(methods=["POST"])
def revoke_sector_api_key(sector_key=None, key_name=None):
    """Admin thu hồi một key lĩnh vực."""
    _require_admin()
    if not key_name:
        frappe.throw("Thiếu mã kết nối cần thu hồi", frappe.ValidationError)

    existing = _get_key_by_name(key_name)
    if not existing:
        frappe.throw("Không tìm thấy mã kết nối", frappe.DoesNotExistError)

    _revoke_key_by_name(key_name)
    sk = (sector_key or existing.get("sector_key") or "").strip()
    all_keys = _list_sector_keys(sk)
    active = [k for k in all_keys if k.get("status") == STATUS_ACTIVE]
    selected = active[0] if active else None
    return _sector_integration_payload(
        sk,
        selected,
        all_keys=all_keys,
        selected_key_name=selected.get("name") if selected else None,
    )


def _validate_api_key(api_key: str, catalog_code: str) -> dict:
    """Tương thích ngược: key per-catalog. Agent/Master key dùng agent_gateway.validate."""
    from .agent_gateway import validate_api_key_for_catalog

    return validate_api_key_for_catalog(api_key, catalog_code)


def _validate_api_key_for_sector_endpoint(api_key: str, sector_key: str) -> dict:
    """Key được phép gọi endpoint theo sector_key (sector / agent / master)."""
    from .agent_gateway import (
        KEY_SCOPE_AGENT,
        KEY_SCOPE_SECTOR,
        validate_api_key_for_catalog,
        _parse_json_list,
    )

    row = validate_api_key_for_catalog(api_key, catalog_code=None)
    scope = (row.get("key_scope") or "catalog").strip().lower()
    sk = (sector_key or "").strip()

    if scope == KEY_SCOPE_SECTOR:
        if (row.get("sector_key") or "").strip() != sk:
            frappe.throw("API Key không có quyền truy cập lĩnh vực này", frappe.PermissionError)
        return row

    if scope == KEY_SCOPE_AGENT:
        allowed_sectors = _parse_json_list(row.get("allowed_sectors"))
        allowed_codes = _parse_json_list(row.get("allowed_catalog_codes"))
        if allowed_codes and "*" in [str(c) for c in allowed_codes]:
            return row
        if allowed_sectors and sk in [str(s) for s in allowed_sectors]:
            return row
        if not allowed_sectors and (not allowed_codes or "*" in [str(c) for c in allowed_codes]):
            return row
        # Agent với list catalog cụ thể: cho phép nếu có ít nhất 1 catalog thuộc sector
        from .agent_gateway import build_catalog_registry
        sector_codes = {
            item["catalog_code"]
            for item in build_catalog_registry()
            if item.get("sector_key") == sk
        }
        if any(_normalize_catalog_code(c) in sector_codes for c in allowed_codes):
            return row
        frappe.throw("API Key không có quyền truy cập lĩnh vực này", frappe.PermissionError)

    frappe.throw(
        "API Key catalog chỉ dùng với catalog_code. Hãy tạo key lĩnh vực hoặc Master Key.",
        frappe.PermissionError,
    )


@frappe.whitelist(allow_guest=True, methods=["GET"])
@rate_limit(limit=PUBLIC_FETCH_IP_RATE_LIMIT, seconds=PUBLIC_FETCH_IP_RATE_WINDOW)
def public_fetch(catalog_code=None, sector_key=None, limit=0, offset=0):
    """API công khai — xác thực bằng header X-API-KEY.

    - ``catalog_code``: lấy bản ghi một loại cơ sở
    - ``sector_key`` (không kèm catalog_code): liệt kê catalog trong lĩnh vực
    - ``limit=0`` / trống → lấy hết (khi có catalog_code)
    """
    from .agent_gateway import (
        KEY_SCOPE_AGENT,
        KEY_SCOPE_SECTOR,
        require_third_party_open_data_enabled,
        resolve_catalog,
        validate_api_key_for_catalog,
    )

    require_third_party_open_data_enabled()

    api_key = _extract_api_key_from_request()
    if not api_key:
        frappe.throw("Thiếu header X-API-KEY", frappe.AuthenticationError)

    _enforce_api_key_rate_limit(api_key)

    sk = (sector_key or "").strip()
    code = (catalog_code or "").strip()

    # ── Endpoint lĩnh vực: danh sách catalog ──────────────────────────────────
    if sk and not code:
        key_row = _validate_api_key_for_sector_endpoint(api_key, sk)
        scope = (key_row.get("key_scope") or "catalog").strip().lower()
        if scope in (KEY_SCOPE_SECTOR, KEY_SCOPE_AGENT) and not int(
            key_row.get("can_query_rows") if key_row.get("can_query_rows") is not None else 1
        ):
            frappe.throw("API Key không được phép lấy dữ liệu dạng bản ghi", frappe.PermissionError)

        sector = _validate_sector(sk)
        catalogs = _sector_catalogs_summary(sk)
        return {
            "sector_key": sk,
            "sector_name": sector.get("sector_name"),
            "catalog_count": len(catalogs),
            "catalogs": catalogs,
            "usage_note": (
                "Dùng cùng X-API-KEY với tham số catalog_code để lấy dữ liệu từng loại, "
                f"ví dụ: {_public_endpoint_url(catalogs[0]['catalog_code']) if catalogs else _public_sector_endpoint_url(sk)}"
            ),
        }

    if not code:
        frappe.throw("Thiếu tham số catalog_code hoặc sector_key", frappe.ValidationError)

    key_row = validate_api_key_for_catalog(api_key, code)
    is_agentish = (key_row.get("key_scope") or "catalog") in (KEY_SCOPE_AGENT, KEY_SCOPE_SECTOR)
    if is_agentish and not int(key_row.get("can_query_rows") if key_row.get("can_query_rows") is not None else 1):
        frappe.throw("API Key không được phép lấy dữ liệu dạng bản ghi", frappe.PermissionError)

    try:
        if limit is None or str(limit).strip() == "":
            limit_i = 0
        else:
            limit_i = max(0, int(limit))
    except (TypeError, ValueError):
        limit_i = 0
    try:
        offset_i = max(0, int(offset or 0))
    except (TypeError, ValueError):
        offset_i = 0

    facility_type = key_row.get("facility_type")
    if is_agentish or facility_type in (None, "", "AGENT", SECTOR_FACILITY_TYPE):
        item = resolve_catalog(code)
        if not item:
            frappe.throw("Không tìm thấy catalog_code", frappe.DoesNotExistError)
        facility_type = item["facility_type"]

    total = _count_facilities(facility_type=facility_type)
    rows = _fetch_open_rows(
        facility_type=facility_type,
        limit=None if limit_i == 0 else limit_i,
        offset=offset_i,
        ignore_sector_acl=True,
    )

    data = build_public_records(rows, facility_type=facility_type)

    return {
        "catalog_code": _normalize_catalog_code(code),
        "count": len(data),
        "total": total,
        "limit": limit_i,
        "offset": offset_i,
        "data": data,
    }


def _serialize_key_row(row: dict | None, *, include_id: bool = True) -> dict | None:
    if not row:
        return None
    status = row.get("status") or STATUS_ACTIVE
    expires_on = row.get("expires_on")
    if status == STATUS_ACTIVE and expires_on:
        exp = expires_on
        if isinstance(exp, str):
            exp = datetime.strptime(exp[:10], "%Y-%m-%d").date()
        if isinstance(exp, date) and exp < date.today():
            status = STATUS_EXPIRED

    out = {
        "name": row.get("name"),
        "catalog_code": row.get("catalog_code"),
        "facility_type": row.get("facility_type"),
        "sector_key": row.get("sector_key"),
        "integration_name": row.get("integration_name"),
        "masked_token": _mask_token(row.get("key_prefix") or "", row.get("key_suffix") or ""),
        "key_prefix": row.get("key_prefix"),
        "key_suffix": row.get("key_suffix"),
        "status": status,
        "expires_on": str(expires_on)[:10] if expires_on else None,
        "last_used_at": str(row.get("last_used_at") or "")[:19] or None,
        "creation": str(row.get("creation") or "")[:19] or None,
        "created_by_user": row.get("created_by_user"),
    }
    if not include_id:
        out.pop("name", None)
    return out


def _get_active_key(catalog_code: str, facility_type: str) -> dict | None:
    keys = _list_catalog_keys(catalog_code, facility_type, active_only=True)
    return keys[0] if keys else None


def _list_catalog_keys(
    catalog_code: str,
    facility_type: str,
    *,
    active_only: bool = False,
) -> list[dict]:
    ensure_open_data_api_key_schema()
    where = [
        "catalog_code = %(code)s",
        "facility_type = %(ft)s",
    ]
    params: dict = {
        "code": _normalize_catalog_code(catalog_code),
        "ft": facility_type,
    }
    if active_only:
        where.append("status = %(status)s")
        params["status"] = STATUS_ACTIVE

    rows = frappe.db.sql(
        f'''
        SELECT name, catalog_code, facility_type, sector_key, integration_name,
               key_prefix, key_suffix, key_hash, status, expires_on,
               last_used_at, creation, created_by_user
        FROM "tabDP Open Data API Key"
        WHERE {" AND ".join(where)}
        ORDER BY creation DESC
        ''',
        params,
        as_dict=True,
    )
    return rows


def _get_key_by_name(key_name: str | None) -> dict | None:
    if not key_name:
        return None
    ensure_open_data_api_key_schema()
    rows = frappe.db.sql(
        '''
        SELECT name, catalog_code, facility_type, sector_key, integration_name,
               key_prefix, key_suffix, key_hash, status, expires_on,
               last_used_at, creation, created_by_user,
               COALESCE(key_scope, 'catalog') AS key_scope,
               allowed_catalog_codes, allowed_sectors
        FROM "tabDP Open Data API Key"
        WHERE name = %(name)s
        LIMIT 1
        ''',
        {"name": key_name},
        as_dict=True,
    )
    return rows[0] if rows else None


def _active_integration_name_exists(
    catalog_code: str,
    facility_type: str,
    integration_name: str,
) -> bool:
    rows = frappe.db.sql(
        '''
        SELECT 1 FROM "tabDP Open Data API Key"
        WHERE catalog_code = %(code)s
          AND facility_type = %(ft)s
          AND integration_name = %(name)s
          AND status = %(status)s
        LIMIT 1
        ''',
        {
            "code": _normalize_catalog_code(catalog_code),
            "ft": facility_type,
            "name": integration_name.strip(),
            "status": STATUS_ACTIVE,
        },
        as_list=True,
    )
    return bool(rows)


def _validate_facility_type(facility_type: str, sector_key: str | None = None) -> dict:
    if not facility_type:
        frappe.throw("Thiếu loại cơ sở", frappe.ValidationError)
    rows = frappe.db.sql(
        '''
        SELECT ft.name, ft.type_name, ft.sector, s.sector_name
        FROM "tabDP Facility Type" ft
        LEFT JOIN "tabDP Sector" s ON s.sector_key = ft.sector
        WHERE ft.name = %(n)s
        LIMIT 1
        ''',
        {"n": facility_type},
        as_dict=True,
    )
    if not rows:
        frappe.throw("Loại cơ sở không tồn tại", frappe.DoesNotExistError)
    row = rows[0]
    if sector_key and row.get("sector") != sector_key:
        frappe.throw("Mã danh mục không khớp lĩnh vực", frappe.ValidationError)
    return row


def _json_safe(value):
    if value is None:
        return ""
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if hasattr(value, "__float__") and not isinstance(value, (bool, int, str)):
        try:
            return float(value)
        except (TypeError, ValueError):
            pass
    return value


def _field_type_to_api_type(field_type: str | None) -> str:
    ft = (field_type or "").strip().lower()
    if ft in ("number", "integer", "float", "count_facility", "count_sub_table"):
        return "Number"
    if ft == "checkbox":
        return "Boolean"
    if ft in ("date",):
        return "Date"
    return "String"


def _build_field_schema(facility_type: str) -> list[dict]:
    """Schema API: cột cố định + trường động + mô tả bảng con theo loại cơ sở."""
    schema = [dict(item) for item in BASE_FIELD_SCHEMA]
    meta = (_load_type_schemas([facility_type]) or {}).get(facility_type) or {}
    for f in _public_extra_fields(meta.get("extra_schema") or []):
        schema.append({
            "field": f"extra_data.{f['key']}",
            "type": _field_type_to_api_type(f.get("field_type")),
            "description": f.get("label") or f["key"],
            "example": "",
        })
    for item in _flatten_exportable_sub_tables(meta.get("sub_table_schema") or []):
        cols = _public_sub_columns(item["table_def"].get("columns") or [])
        col_desc = ", ".join(
            (c.get("label") or c["key"]) for c in cols
        ) or "(không có cột công khai)"
        nested_note = " (bảng con lồng)" if item["is_nested"] else ""
        schema.append({
            "field": f"sub_tables.{item['export_key']}",
            "type": "Array",
            "description": f"{item['label_path']}{nested_note}: {col_desc}",
            "example": "",
        })
    return schema


def _sample_response(facility_type: str, limit: int = 3) -> list[dict]:
    rows = _fetch_open_rows(
        facility_type=facility_type,
        limit=limit,
        ignore_sector_acl=True,
    )
    records = build_public_records(rows, facility_type=facility_type)
    return [
        {k: _json_safe(v) if not isinstance(v, (dict, list)) else v for k, v in rec.items()}
        for rec in records
    ]


def _integration_payload(
    catalog_code: str,
    facility_type: str,
    sector_key: str | None,
    key_row: dict | None,
    *,
    all_keys: list[dict] | None = None,
    selected_key_name: str | None = None,
) -> dict:
    ft_meta = _validate_facility_type(facility_type, sector_key)
    code = _normalize_catalog_code(catalog_code)
    endpoint = _public_endpoint_url(code)
    keys_rows = all_keys if all_keys is not None else _list_catalog_keys(code, facility_type)
    active_keys = [k for k in keys_rows if (k.get("status") or STATUS_ACTIVE) == STATUS_ACTIVE]
    serialized_keys = [_serialize_key_row(k) for k in keys_rows if _serialize_key_row(k)]
    selected = key_row
    if not selected and selected_key_name:
        selected = _get_key_by_name(selected_key_name)
    if not selected and active_keys:
        selected = active_keys[0]
    return {
        "catalog_code": code,
        "facility_type": facility_type,
        "sector_key": ft_meta.get("sector"),
        "sector_name": ft_meta.get("sector_name"),
        "type_name": ft_meta.get("type_name"),
        "endpoint_url": endpoint,
        "method": "GET",
        "header_name": "X-API-KEY",
        "has_key": bool(active_keys),
        "active_key_count": len(active_keys),
        "keys": serialized_keys,
        "selected_key_name": selected_key_name or (selected or {}).get("name"),
        "key": _serialize_key_row(selected),
        "field_schema": _build_field_schema(facility_type),
        "response_preview": _sample_response(facility_type),
        "can_manage": is_dp_admin(),
    }


def _revoke_key_by_name(key_name: str):
    now = frappe.utils.now()
    frappe.db.sql(
        '''
        UPDATE "tabDP Open Data API Key"
        SET status = %(revoked)s,
            revoked_at = %(now)s,
            modified = %(now)s,
            modified_by = %(user)s
        WHERE name = %(name)s
          AND status = %(active)s
        ''',
        {
            "revoked": STATUS_REVOKED,
            "active": STATUS_ACTIVE,
            "now": now,
            "user": frappe.session.user,
            "name": key_name,
        },
    )


def _create_key_record(
    catalog_code: str,
    facility_type: str,
    sector_key: str | None,
    integration_name: str,
) -> tuple[dict, str]:
    ensure_open_data_api_key_schema()
    _validate_facility_type(facility_type, sector_key)

    name = integration_name.strip()
    if not name:
        frappe.throw("Tên hệ thống/đơn vị kết nối không được trống", frappe.ValidationError)
    if len(name) > 200:
        frappe.throw("Tên hệ thống không được vượt quá 200 ký tự", frappe.ValidationError)
    if _active_integration_name_exists(catalog_code, facility_type, name):
        frappe.throw(
            f"Đã có mã kết nối đang hoạt động với tên «{name}». Vui lòng chọn tên khác hoặc thu hồi key cũ.",
            frappe.ValidationError,
        )

    raw_token = _generate_token()
    now = frappe.utils.now()
    doc_name = f"ODAK-{uuid.uuid4().hex[:12]}"
    code = _normalize_catalog_code(catalog_code)

    frappe.db.sql(
        '''
        INSERT INTO "tabDP Open Data API Key"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           catalog_code, facility_type, sector_key, integration_name,
           key_prefix, key_suffix, key_hash, status, created_by_user)
        VALUES
          (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
           %(code)s, %(ft)s, %(sector)s, %(integration)s,
           %(prefix)s, %(suffix)s, %(hash)s, %(status)s, %(user)s)
        ''',
        {
            "name": doc_name,
            "now": now,
            "user": frappe.session.user,
            "code": code,
            "ft": facility_type,
            "sector": sector_key,
            "integration": name,
            "prefix": raw_token[:6],
            "suffix": raw_token[-4:],
            "hash": _hash_token(raw_token),
            "status": STATUS_ACTIVE,
        },
    )

    row = _get_key_by_name(doc_name)
    return row or {}, raw_token


@frappe.whitelist(methods=["GET"])
def get_catalog_api_integration(
    catalog_code=None,
    facility_type=None,
    sector_key=None,
    key_name=None,
):
    """Thông tin tích hợp API cho một mục danh mục — Admin quản lý, user khác chỉ xem metadata công khai."""
    _require_auth()
    if not catalog_code or not facility_type:
        frappe.throw("Thiếu mã danh mục hoặc loại cơ sở", frappe.ValidationError)

    all_keys = _list_catalog_keys(catalog_code, facility_type)
    selected = _get_key_by_name(key_name) if key_name else None
    if not selected:
        active = [k for k in all_keys if k.get("status") == STATUS_ACTIVE]
        selected = active[0] if active else None

    payload = _integration_payload(
        catalog_code,
        facility_type,
        sector_key,
        selected,
        all_keys=all_keys,
        selected_key_name=key_name,
    )

    if not is_dp_admin():
        payload["can_manage"] = False
        payload["key"] = None
        payload["keys"] = []
        payload.pop("can_manage", None)

    return payload


@frappe.whitelist(methods=["POST"])
def create_catalog_api_key(catalog_code=None, facility_type=None, sector_key=None, integration_name=None):
    """Admin tạo API Key — trả token gốc đúng 1 lần."""
    _require_admin()
    row, raw_token = _create_key_record(
        catalog_code or "",
        facility_type or "",
        sector_key,
        integration_name or "",
    )
    integration = _integration_payload(
        catalog_code,
        facility_type,
        sector_key,
        row,
        selected_key_name=row.get("name") if row else None,
    )
    return {
        "token": raw_token,
        "token_display_once": True,
        "integration": integration,
    }


@frappe.whitelist(methods=["POST"])
def regenerate_catalog_api_key(
    catalog_code=None,
    facility_type=None,
    sector_key=None,
    key_name=None,
    integration_name=None,
):
    """Admin cấp lại một key — chỉ key được chọn bị thu hồi."""
    _require_admin()
    if not key_name:
        frappe.throw("Thiếu mã kết nối cần cấp lại", frappe.ValidationError)

    existing = _get_key_by_name(key_name)
    if not existing:
        frappe.throw("Không tìm thấy mã kết nối", frappe.DoesNotExistError)
    if existing.get("status") != STATUS_ACTIVE:
        frappe.throw("Chỉ có thể cấp lại key đang hoạt động", frappe.ValidationError)

    name = (integration_name or "").strip() or existing.get("integration_name") or ""
    _revoke_key_by_name(key_name)
    row, raw_token = _create_key_record(
        catalog_code or existing.get("catalog_code") or "",
        facility_type or existing.get("facility_type") or "",
        sector_key or existing.get("sector_key"),
        name,
    )
    integration = _integration_payload(
        catalog_code or existing.get("catalog_code"),
        facility_type or existing.get("facility_type"),
        sector_key or existing.get("sector_key"),
        row,
        selected_key_name=row.get("name") if row else None,
    )
    return {
        "token": raw_token,
        "token_display_once": True,
        "integration": integration,
    }


@frappe.whitelist(methods=["POST"])
def revoke_catalog_api_key(catalog_code=None, facility_type=None, key_name=None):
    """Admin thu hồi một key."""
    _require_admin()
    if not key_name:
        frappe.throw("Thiếu mã kết nối cần thu hồi", frappe.ValidationError)

    existing = _get_key_by_name(key_name)
    if not existing:
        frappe.throw("Không tìm thấy mã kết nối", frappe.DoesNotExistError)

    _revoke_key_by_name(key_name)
    all_keys = _list_catalog_keys(
        catalog_code or existing.get("catalog_code") or "",
        facility_type or existing.get("facility_type") or "",
    )
    active = [k for k in all_keys if k.get("status") == STATUS_ACTIVE]
    selected = active[0] if active else None
    return _integration_payload(
        catalog_code or existing.get("catalog_code"),
        facility_type or existing.get("facility_type"),
        None,
        selected,
        all_keys=all_keys,
        selected_key_name=selected.get("name") if selected else None,
    )


def _extract_api_key_from_request() -> str | None:
    header = frappe.get_request_header("X-API-KEY") or frappe.get_request_header("x-api-key")
    if not header:
        return None
    return header.strip() or None


def _enforce_api_key_rate_limit(api_key: str) -> None:
    """Giới hạn request theo từng API Key (identity = hash token, không lưu key thô)."""
    limit = int(frappe.conf.get("dp_public_fetch_key_rate_limit") or PUBLIC_FETCH_KEY_RATE_LIMIT)
    window = int(frappe.conf.get("dp_public_fetch_key_rate_seconds") or PUBLIC_FETCH_KEY_RATE_WINDOW)
    identity = _hash_token(api_key)
    cache_key = frappe.cache.make_key(f"dp:odak:rl:{identity}:{window}")
    if not frappe.cache.get(cache_key):
        frappe.cache.setex(cache_key, window, 0)
    count = frappe.cache.incrby(cache_key, 1)
    if count > limit:
        frappe.throw(
            "Vượt quá giới hạn số lần gọi API. Vui lòng thử lại sau.",
            frappe.RateLimitExceededError,
        )
