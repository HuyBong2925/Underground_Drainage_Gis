"""AI Agent Data Gateway — Meta-API, OpenAPI/Tool Manifest, Master Key, kill-switch.

Logical OpenAPI paths map tới Frappe RPC:
  GET  /api/v1/catalogs              → agent_list_catalogs
  GET  /api/v1/catalogs/{code}/schema → agent_get_catalog_schema
  GET  /api/v1/data/{code}           → open_data_keys.public_fetch
  GET  /api/v1/openapi.json          → get_openapi_spec
"""
from __future__ import annotations

import json
import uuid
from datetime import date, datetime

import frappe
from frappe.rate_limiter import rate_limit

from .open_data import (
    _count_facilities,
    _flatten_exportable_sub_tables,
    _load_type_schemas,
    _public_extra_fields,
    _public_sub_columns,
)
from .open_data_keys import (
    PUBLIC_FETCH_IP_RATE_LIMIT,
    PUBLIC_FETCH_IP_RATE_WINDOW,
    STATUS_ACTIVE,
    STATUS_REVOKED,
    _enforce_api_key_rate_limit,
    _extract_api_key_from_request,
    _generate_token,
    _hash_token,
    _normalize_catalog_code,
    _require_admin,
    _require_auth,
    _serialize_key_row,
)
from .permissions import is_dp_admin
from ..setup.ensure_schema import ensure_open_data_api_key_schema

THIRD_PARTY_FLAG_KEY = "dp_third_party_open_data_enabled"
AGENT_CATALOG_CODE = "*"
AGENT_FACILITY_TYPE = "AGENT"
KEY_SCOPE_CATALOG = "catalog"
KEY_SCOPE_AGENT = "agent"
KEY_SCOPE_SECTOR = "sector"

AGENT_LIST_CACHE_TTL = 300
AGENT_SCHEMA_CACHE_TTL = 300


# ─── Kill-switch ─────────────────────────────────────────────────────────────

def is_third_party_open_data_enabled() -> bool:
    """Default True khi chưa cấu hình — tương thích key/catalog cũ."""
    raw = frappe.db.get_default(THIRD_PARTY_FLAG_KEY)
    if raw is None or raw == "":
        return True
    return str(raw).strip().lower() in ("1", "true", "yes", "on")


def require_third_party_open_data_enabled():
    if not is_third_party_open_data_enabled():
        frappe.local.response["http_status_code"] = 503
        frappe.throw(
            "Cổng dữ liệu bên thứ 3 đang tắt. Liên hệ quản trị hệ thống.",
            frappe.ValidationError,
        )


@frappe.whitelist(methods=["GET"])
def get_third_party_open_data_settings():
    _require_admin()
    return {
        "enabled": is_third_party_open_data_enabled(),
        "flag_key": THIRD_PARTY_FLAG_KEY,
    }


@frappe.whitelist(methods=["POST"])
def set_third_party_open_data_enabled(enabled=None):
    _require_admin()
    if isinstance(enabled, str):
        enabled_bool = enabled.strip().lower() in ("1", "true", "yes", "on")
    else:
        enabled_bool = bool(enabled)

    frappe.db.set_default(THIRD_PARTY_FLAG_KEY, "1" if enabled_bool else "0")
    frappe.logger("agent_gateway").info(
        f"third_party_api_toggle user={frappe.session.user} enabled={enabled_bool}"
    )
    return {"enabled": enabled_bool}


# ─── Catalog registry (mirror frontend dataCatalogModel) ─────────────────────

def _sector_code_prefix(sector_key: str) -> str:
    parts = [p for p in (sector_key or "").split("-") if p]
    if len(parts) >= 2:
        return "".join(p[0] for p in parts)
    return (sector_key or "")[:2]


def build_catalog_registry() -> list[dict]:
    """Danh sách catalog_code ↔ facility_type (cùng quy tắc FE)."""
    sectors = frappe.db.sql(
        '''
        SELECT sector_key, sector_name, is_active
        FROM "tabDP Sector"
        WHERE COALESCE(is_active, 1) = 1
        ORDER BY sector_name
        ''',
        as_dict=True,
    )
    types = frappe.db.sql(
        '''
        SELECT name, type_name, sector, description, entity_kind,
               COALESCE(allow_mapping, 0) AS allow_mapping
        FROM "tabDP Facility Type"
        ORDER BY type_name
        ''',
        as_dict=True,
    )
    by_sector: dict[str, list] = {}
    for ft in types:
        by_sector.setdefault(ft["sector"] or "", []).append(ft)

    catalog = []
    for sector in sectors:
        sk = sector["sector_key"]
        prefix = _sector_code_prefix(sk)
        items = sorted(by_sector.get(sk, []), key=lambda x: (x.get("type_name") or ""))
        for idx, ft in enumerate(items):
            code = f"{prefix}-{str(idx + 1).zfill(2)}"
            desc = (ft.get("description") or "").strip()
            if not desc:
                desc = f"{ft.get('type_name')} thuộc lĩnh vực {sector.get('sector_name')}"
            catalog.append({
                "catalog_code": code,
                "facility_type": ft["name"],
                "type_name": ft.get("type_name"),
                "sector_key": sk,
                "sector_name": sector.get("sector_name"),
                "entity_kind": ft.get("entity_kind") or "co_so",
                "description": desc,
                "supports_geo": bool(ft.get("allow_mapping")),
            })
    return catalog


def resolve_catalog(catalog_code: str) -> dict | None:
    code = _normalize_catalog_code(catalog_code)
    for item in build_catalog_registry():
        if item["catalog_code"] == code:
            return item
    return None


def _parse_json_list(raw) -> list:
    if raw is None or raw == "":
        return []
    if isinstance(raw, list):
        return raw
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except (TypeError, ValueError):
        return []


def _key_allows_catalog(key_row: dict, catalog_code: str) -> bool:
    scope = (key_row.get("key_scope") or KEY_SCOPE_CATALOG).strip().lower()
    code = _normalize_catalog_code(catalog_code)
    if scope == KEY_SCOPE_AGENT:
        allowed = [
            _normalize_catalog_code(c) if c != "*" else "*"
            for c in _parse_json_list(key_row.get("allowed_catalog_codes"))
        ]
        if not allowed or "*" in allowed:
            return True
        return code in allowed
    if scope == KEY_SCOPE_SECTOR:
        sk = (key_row.get("sector_key") or "").strip()
        if not sk:
            return False
        item = resolve_catalog(code)
        return bool(item and (item.get("sector_key") or "") == sk)
    return _normalize_catalog_code(key_row.get("catalog_code") or "") == code


def _touch_key_usage(key_name: str):
    now = frappe.utils.now()
    frappe.db.sql(
        '''
        UPDATE "tabDP Open Data API Key"
        SET last_used_at = %(now)s, modified = %(now)s
        WHERE name = %(name)s
        ''',
        {"now": now, "name": key_name},
    )


def validate_api_key_for_catalog(api_key: str, catalog_code: str | None = None) -> dict:
    """Validate key (catalog hoặc agent). catalog_code bắt buộc khi truy cập data cụ thể."""
    ensure_open_data_api_key_schema()
    key_hash = _hash_token(api_key)
    rows = frappe.db.sql(
        '''
        SELECT name, catalog_code, facility_type, sector_key, status, expires_on,
               COALESCE(key_scope, 'catalog') AS key_scope,
               allowed_catalog_codes, allowed_sectors,
               COALESCE(can_query_rows, 1) AS can_query_rows,
               COALESCE(can_aggregate, 0) AS can_aggregate,
               integration_name, key_prefix, key_suffix, creation, created_by_user, last_used_at
        FROM "tabDP Open Data API Key"
        WHERE key_hash = %(hash)s
          AND status = %(status)s
        LIMIT 1
        ''',
        {"hash": key_hash, "status": STATUS_ACTIVE},
        as_dict=True,
    )
    if not rows:
        frappe.throw("API Key không hợp lệ hoặc đã bị thu hồi", frappe.AuthenticationError)

    row = rows[0]
    expires_on = row.get("expires_on")
    if expires_on:
        exp = expires_on
        if isinstance(exp, str):
            exp = datetime.strptime(exp[:10], "%Y-%m-%d").date()
        if isinstance(exp, date) and exp < date.today():
            frappe.throw("API Key đã hết hạn", frappe.AuthenticationError)

    if catalog_code and not _key_allows_catalog(row, catalog_code):
        frappe.throw("API Key không có quyền truy cập catalog này", frappe.PermissionError)

    _touch_key_usage(row["name"])
    return row


def _authenticate_agent_request(catalog_code: str | None = None) -> dict:
    require_third_party_open_data_enabled()
    api_key = _extract_api_key_from_request()
    if not api_key:
        frappe.throw("Thiếu header X-API-KEY", frappe.AuthenticationError)
    _enforce_api_key_rate_limit(api_key)
    return validate_api_key_for_catalog(api_key, catalog_code)


# ─── Admin: list / master key ─────────────────────────────────────────────────

def _serialize_admin_key(row: dict) -> dict:
    base = _serialize_key_row(row) or {}
    base.update({
        "key_scope": row.get("key_scope") or KEY_SCOPE_CATALOG,
        "allowed_catalog_codes": _parse_json_list(row.get("allowed_catalog_codes")),
        "allowed_sectors": _parse_json_list(row.get("allowed_sectors")),
        "can_query_rows": int(row.get("can_query_rows") if row.get("can_query_rows") is not None else 1),
        "can_aggregate": int(row.get("can_aggregate") or 0),
    })
    return base


@frappe.whitelist(methods=["GET"])
def list_all_api_keys(include_revoked: int | str | bool = 0):
    """Admin: danh sách toàn bộ API Key (catalog + agent)."""
    _require_admin()
    ensure_open_data_api_key_schema()
    include = str(include_revoked).strip().lower() in ("1", "true", "yes")
    where = "" if include else "WHERE status = %(active)s"
    rows = frappe.db.sql(
        f'''
        SELECT name, catalog_code, facility_type, sector_key, integration_name,
               key_prefix, key_suffix, status, expires_on, last_used_at, creation,
               created_by_user,
               COALESCE(key_scope, 'catalog') AS key_scope,
               allowed_catalog_codes, allowed_sectors,
               COALESCE(can_query_rows, 1) AS can_query_rows,
               COALESCE(can_aggregate, 0) AS can_aggregate
        FROM "tabDP Open Data API Key"
        {where}
        ORDER BY
          CASE WHEN COALESCE(key_scope, 'catalog') = 'agent' THEN 0 ELSE 1 END,
          creation DESC
        ''',
        {"active": STATUS_ACTIVE},
        as_dict=True,
    )
    return {
        "enabled": is_third_party_open_data_enabled(),
        "keys": [_serialize_admin_key(r) for r in rows],
    }


def _active_agent_integration_exists(integration_name: str) -> bool:
    rows = frappe.db.sql(
        '''
        SELECT 1 FROM "tabDP Open Data API Key"
        WHERE key_scope = %(scope)s
          AND integration_name = %(name)s
          AND status = %(status)s
        LIMIT 1
        ''',
        {
            "scope": KEY_SCOPE_AGENT,
            "name": integration_name.strip(),
            "status": STATUS_ACTIVE,
        },
        as_list=True,
    )
    return bool(rows)


def _create_agent_key_record(
    integration_name: str,
    allowed_catalog_codes: list | None,
    allowed_sectors: list | None,
    can_query_rows: bool = True,
    can_aggregate: bool = True,
) -> tuple[dict, str]:
    ensure_open_data_api_key_schema()
    name = (integration_name or "").strip()
    if not name:
        frappe.throw("Tên hệ thống / AI Agent không được trống", frappe.ValidationError)
    if len(name) > 200:
        frappe.throw("Tên không được vượt quá 200 ký tự", frappe.ValidationError)
    if _active_agent_integration_exists(name):
        frappe.throw(
            f"Đã có Master Key đang hoạt động với tên «{name}». Thu hồi key cũ hoặc chọn tên khác.",
            frappe.ValidationError,
        )

    codes = allowed_catalog_codes if allowed_catalog_codes is not None else ["*"]
    if isinstance(codes, str):
        codes = _parse_json_list(codes) or ["*"]
    codes = [_normalize_catalog_code(c) if c != "*" else "*" for c in codes]
    if not codes:
        codes = ["*"]

    sectors = allowed_sectors if allowed_sectors is not None else []
    if isinstance(sectors, str):
        sectors = _parse_json_list(sectors)

    raw_token = _generate_token()
    now = frappe.utils.now()
    doc_name = f"ODAK-AGENT-{uuid.uuid4().hex[:10]}"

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
           %(code)s, %(ft)s, NULL, %(integration)s,
           %(prefix)s, %(suffix)s, %(hash)s, %(status)s, %(user)s,
           %(scope)s, %(allowed)s, %(sectors)s,
           %(can_query)s, %(can_agg)s)
        ''',
        {
            "name": doc_name,
            "now": now,
            "user": frappe.session.user,
            "code": AGENT_CATALOG_CODE,
            "ft": AGENT_FACILITY_TYPE,
            "integration": name,
            "prefix": raw_token[:6],
            "suffix": raw_token[-4:],
            "hash": _hash_token(raw_token),
            "status": STATUS_ACTIVE,
            "scope": KEY_SCOPE_AGENT,
            "allowed": json.dumps(codes, ensure_ascii=False),
            "sectors": json.dumps(sectors, ensure_ascii=False),
            "can_query": 1 if can_query_rows else 0,
            "can_agg": 1 if can_aggregate else 0,
        },
    )
    rows = frappe.db.sql(
        '''
        SELECT name, catalog_code, facility_type, sector_key, integration_name,
               key_prefix, key_suffix, status, expires_on, last_used_at, creation,
               created_by_user, key_scope, allowed_catalog_codes, allowed_sectors,
               can_query_rows, can_aggregate
        FROM "tabDP Open Data API Key" WHERE name = %(name)s LIMIT 1
        ''',
        {"name": doc_name},
        as_dict=True,
    )
    return (rows[0] if rows else {}), raw_token


@frappe.whitelist(methods=["POST"])
def create_agent_api_key(
    integration_name=None,
    allowed_catalog_codes=None,
    allowed_sectors=None,
    can_query_rows=1,
    can_aggregate=1,
):
    """Admin tạo Master API Key cho AI Bot / Dashboard lãnh đạo."""
    _require_admin()
    if isinstance(allowed_catalog_codes, str):
        allowed_catalog_codes = _parse_json_list(allowed_catalog_codes) or ["*"]
    if isinstance(allowed_sectors, str):
        allowed_sectors = _parse_json_list(allowed_sectors)

    row, raw = _create_agent_key_record(
        integration_name or "",
        allowed_catalog_codes,
        allowed_sectors,
        can_query_rows=str(can_query_rows).strip().lower() not in ("0", "false", "no"),
        can_aggregate=str(can_aggregate).strip().lower() not in ("0", "false", "no"),
    )
    return {
        "token": raw,
        "token_display_once": True,
        "key": _serialize_admin_key(row),
    }


@frappe.whitelist(methods=["POST"])
def regenerate_agent_api_key(key_name=None, integration_name=None):
    _require_admin()
    if not key_name:
        frappe.throw("Thiếu key_name", frappe.ValidationError)
    ensure_open_data_api_key_schema()
    rows = frappe.db.sql(
        '''
        SELECT name, catalog_code, facility_type, sector_key, integration_name,
               key_prefix, key_suffix, status, expires_on, last_used_at, creation,
               created_by_user, key_scope, allowed_catalog_codes, allowed_sectors,
               can_query_rows, can_aggregate
        FROM "tabDP Open Data API Key" WHERE name = %(name)s LIMIT 1
        ''',
        {"name": key_name},
        as_dict=True,
    )
    if not rows:
        frappe.throw("Không tìm thấy API Key", frappe.DoesNotExistError)
    existing = rows[0]
    if (existing.get("key_scope") or KEY_SCOPE_CATALOG) != KEY_SCOPE_AGENT:
        frappe.throw("Chỉ dùng regenerate_agent_api_key cho Master/Agent Key", frappe.ValidationError)
    if existing.get("status") != STATUS_ACTIVE:
        frappe.throw("Chỉ có thể cấp lại key đang hoạt động", frappe.ValidationError)

    now = frappe.utils.now()
    frappe.db.sql(
        '''
        UPDATE "tabDP Open Data API Key"
        SET status = %(revoked)s, revoked_at = %(now)s, modified = %(now)s, modified_by = %(user)s
        WHERE name = %(name)s AND status = %(active)s
        ''',
        {
            "revoked": STATUS_REVOKED,
            "active": STATUS_ACTIVE,
            "now": now,
            "user": frappe.session.user,
            "name": key_name,
        },
    )
    name = (integration_name or "").strip() or existing.get("integration_name") or ""
    row, raw = _create_agent_key_record(
        name,
        _parse_json_list(existing.get("allowed_catalog_codes")) or ["*"],
        _parse_json_list(existing.get("allowed_sectors")),
        can_query_rows=bool(existing.get("can_query_rows", 1)),
        can_aggregate=bool(existing.get("can_aggregate", 0)),
    )
    return {"token": raw, "token_display_once": True, "key": _serialize_admin_key(row)}


@frappe.whitelist(methods=["POST"])
def revoke_api_key(key_name=None):
    """Admin thu hồi bất kỳ key nào (catalog hoặc agent)."""
    _require_admin()
    if not key_name:
        frappe.throw("Thiếu key_name", frappe.ValidationError)
    ensure_open_data_api_key_schema()
    now = frappe.utils.now()
    frappe.db.sql(
        '''
        UPDATE "tabDP Open Data API Key"
        SET status = %(revoked)s, revoked_at = %(now)s, modified = %(now)s, modified_by = %(user)s
        WHERE name = %(name)s AND status = %(active)s
        ''',
        {
            "revoked": STATUS_REVOKED,
            "active": STATUS_ACTIVE,
            "now": now,
            "user": frappe.session.user,
            "name": key_name,
        },
    )
    return list_all_api_keys(include_revoked=0)


# ─── Meta-API (Guest + API Key) ───────────────────────────────────────────────

@frappe.whitelist(allow_guest=True, methods=["GET"])
@rate_limit(limit=PUBLIC_FETCH_IP_RATE_LIMIT, seconds=PUBLIC_FETCH_IP_RATE_WINDOW)
def agent_list_catalogs():
    """GET /api/v1/catalogs — danh mục lĩnh vực + catalog_code cho AI Bot."""
    key_row = _authenticate_agent_request()
    cache_key = frappe.cache.make_key("dp:agent:catalogs:v1")
    cached = frappe.cache.get(cache_key)
    catalogs = None
    if cached:
        try:
            catalogs = json.loads(cached)
        except (TypeError, ValueError):
            catalogs = None

    if catalogs is None:
        registry = build_catalog_registry()
        catalogs = []
        for item in registry:
            total = _count_facilities(facility_type=item["facility_type"])
            catalogs.append({
                "catalog_code": item["catalog_code"],
                "type_name": item["type_name"],
                "sector_key": item["sector_key"],
                "sector_name": item["sector_name"],
                "entity_kind": item["entity_kind"],
                "description": item["description"],
                "supports_geo": item["supports_geo"],
                "record_count": total,
            })
        frappe.cache.setex(cache_key, AGENT_LIST_CACHE_TTL, json.dumps(catalogs, ensure_ascii=False))

    if (key_row.get("key_scope") or KEY_SCOPE_CATALOG) == KEY_SCOPE_CATALOG:
        code = _normalize_catalog_code(key_row.get("catalog_code") or "")
        catalogs = [c for c in catalogs if c["catalog_code"] == code]
    else:
        allowed = [
            _normalize_catalog_code(c) if c != "*" else "*"
            for c in _parse_json_list(key_row.get("allowed_catalog_codes"))
        ]
        if allowed and "*" not in allowed:
            catalogs = [c for c in catalogs if c["catalog_code"] in allowed]
        sector_allow = _parse_json_list(key_row.get("allowed_sectors"))
        if sector_allow:
            catalogs = [c for c in catalogs if c["sector_key"] in sector_allow]

    sectors = {}
    for c in catalogs:
        sectors.setdefault(c["sector_key"], {
            "sector_key": c["sector_key"],
            "sector_name": c["sector_name"],
            "catalogs": [],
        })
        sectors[c["sector_key"]]["catalogs"].append(c)

    return {
        "count": len(catalogs),
        "sectors": list(sectors.values()),
        "catalogs": catalogs,
    }


def _field_type_to_json_schema(field_type: str | None) -> dict:
    ft = (field_type or "").strip().lower()
    if ft in ("number", "integer", "float", "count_facility", "count_sub_table", "currency", "percent"):
        return {"type": "number"}
    if ft == "checkbox":
        return {"type": "boolean"}
    if ft == "date":
        return {"type": "string", "format": "date"}
    return {"type": "string"}


@frappe.whitelist(allow_guest=True, methods=["GET"])
@rate_limit(limit=PUBLIC_FETCH_IP_RATE_LIMIT, seconds=PUBLIC_FETCH_IP_RATE_WINDOW)
def agent_get_catalog_schema(catalog_code=None):
    """GET /api/v1/catalogs/{catalog_code}/schema"""
    if not catalog_code:
        frappe.throw("Thiếu catalog_code", frappe.ValidationError)
    code = _normalize_catalog_code(catalog_code)
    _authenticate_agent_request(code)

    cache_key = frappe.cache.make_key(f"dp:agent:schema:{code}")
    cached = frappe.cache.get(cache_key)
    if cached:
        try:
            return json.loads(cached)
        except (TypeError, ValueError):
            pass

    item = resolve_catalog(code)
    if not item:
        frappe.throw("Không tìm thấy catalog_code", frappe.DoesNotExistError)

    meta = (_load_type_schemas([item["facility_type"]]) or {}).get(item["facility_type"]) or {}
    properties = {
        "facility_name": {"type": "string", "description": "Tên cơ sở / đối tượng"},
        "type_name": {"type": "string", "description": "Loại cơ sở"},
        "sector_name": {"type": "string", "description": "Lĩnh vực"},
        "address": {"type": "string", "description": "Địa chỉ"},
        "ward": {"type": "string", "description": "Phường / xã"},
        "latitude": {"type": ["number", "null"], "description": "Vĩ độ WGS84"},
        "longitude": {"type": ["number", "null"], "description": "Kinh độ WGS84"},
    }
    filterable = ["facility_name", "ward", "address"]
    aggregatable = []

    for f in _public_extra_fields(meta.get("extra_schema") or []):
        key = f"extra_data.{f['key']}"
        schema = _field_type_to_json_schema(f.get("field_type"))
        schema["description"] = f.get("label") or f["key"]
        properties[key] = schema
        filterable.append(key)
        if schema.get("type") == "number":
            aggregatable.append(key)

    sub_props = {}
    for table in _flatten_exportable_sub_tables(meta.get("sub_table_schema") or []):
        cols = _public_sub_columns(table["table_def"].get("columns") or [])
        col_schemas = {
            c["key"]: {
                **_field_type_to_json_schema(c.get("field_type")),
                "description": c.get("label") or c["key"],
            }
            for c in cols
        }
        sub_props[table["export_key"]] = {
            "type": "array",
            "description": table.get("label_path") or table["export_key"],
            "items": {"type": "object", "properties": col_schemas},
        }
    if sub_props:
        properties["sub_tables"] = {"type": "object", "properties": sub_props}

    payload = {
        "catalog_code": code,
        "type_name": item["type_name"],
        "sector_key": item["sector_key"],
        "sector_name": item["sector_name"],
        "description": item["description"],
        "json_schema": {
            "$schema": "https://json-schema.org/draft/2020-12/schema",
            "title": item["type_name"],
            "type": "object",
            "properties": properties,
        },
        "filterable_fields": filterable,
        "aggregatable_fields": aggregatable,
        "fetch_endpoint": (
            f"{frappe.utils.get_url().rstrip('/')}"
            f"/api/method/appgeo.dataplatform__manager.api.open_data_keys.public_fetch"
            f"?catalog_code={code}"
        ),
    }
    frappe.cache.setex(cache_key, AGENT_SCHEMA_CACHE_TTL, json.dumps(payload, ensure_ascii=False))
    return payload


# ─── OpenAPI Spec + Tool Manifest ─────────────────────────────────────────────

def _method_url(module_fn: str) -> str:
    base = frappe.utils.get_url().rstrip("/")
    return f"{base}/api/method/appgeo.dataplatform__manager.api.{module_fn}"


def _build_openapi_document() -> dict:
    server = frappe.utils.get_url().rstrip("/")
    return {
        "openapi": "3.0.3",
        "info": {
            "title": "Dataplatform AI Agent API",
            "description": (
                "API công khai cho Dashboard lãnh đạo / AI Bot. "
                "Dùng OpenAPI này làm Tool Declarations (Function Calling). "
                "Xác thực bằng header X-API-KEY (Master API Key do Admin cấp)."
            ),
            "version": "1.0.0",
        },
        "servers": [{"url": server, "description": "Dataplatform"}],
        "security": [{"ApiKeyAuth": []}],
        "components": {
            "securitySchemes": {
                "ApiKeyAuth": {
                    "type": "apiKey",
                    "in": "header",
                    "name": "X-API-KEY",
                    "description": "Master API Key (dp_live_…)",
                }
            },
            "schemas": {
                "CatalogItem": {
                    "type": "object",
                    "properties": {
                        "catalog_code": {"type": "string", "example": "gd-11"},
                        "type_name": {"type": "string"},
                        "sector_name": {"type": "string"},
                        "description": {"type": "string"},
                        "record_count": {"type": "integer"},
                    },
                }
            },
        },
        "paths": {
            "/api/method/appgeo.dataplatform__manager.api.agent_gateway.agent_list_catalogs": {
                "get": {
                    "operationId": "listCatalogs",
                    "summary": "Liệt kê danh mục dữ liệu (lĩnh vực + catalog_code)",
                    "description": (
                        "Trả về danh sách lĩnh vực và các catalog_code (vd gd-11 = Trường THCS) "
                        "kèm mô tả tiếng Việt để AI chọn đúng nguồn dữ liệu."
                    ),
                    "tags": ["Meta-API"],
                    "responses": {
                        "200": {
                            "description": "Danh sách catalog",
                            "content": {
                                "application/json": {
                                    "schema": {
                                        "type": "object",
                                        "properties": {
                                            "message": {
                                                "type": "object",
                                                "properties": {
                                                    "catalogs": {
                                                        "type": "array",
                                                        "items": {"$ref": "#/components/schemas/CatalogItem"},
                                                    }
                                                },
                                            }
                                        },
                                    }
                                }
                            },
                        }
                    },
                }
            },
            "/api/method/appgeo.dataplatform__manager.api.agent_gateway.agent_get_catalog_schema": {
                "get": {
                    "operationId": "getCatalogSchema",
                    "summary": "Lấy JSON Schema của một catalog_code",
                    "description": "Trả cấu trúc trường công khai, filterable_fields, aggregatable_fields.",
                    "tags": ["Meta-API"],
                    "parameters": [
                        {
                            "name": "catalog_code",
                            "in": "query",
                            "required": True,
                            "schema": {"type": "string"},
                            "description": "Mã danh mục, ví dụ gd-11",
                            "example": "gd-11",
                        }
                    ],
                    "responses": {"200": {"description": "JSON Schema + metadata"}},
                }
            },
            "/api/method/appgeo.dataplatform__manager.api.open_data_keys.public_fetch": {
                "get": {
                    "operationId": "fetchCatalogData",
                    "summary": "Lấy dữ liệu công khai theo catalog_code",
                    "description": (
                        "Trả danh sách bản ghi đã lọc field nhạy cảm. "
                        "Dùng sau khi đã biết catalog_code từ listCatalogs."
                    ),
                    "tags": ["Data"],
                    "parameters": [
                        {
                            "name": "catalog_code",
                            "in": "query",
                            "required": True,
                            "schema": {"type": "string"},
                            "example": "gd-11",
                        },
                        {
                            "name": "limit",
                            "in": "query",
                            "required": False,
                            "schema": {"type": "integer", "default": 0},
                            "description": "Số bản ghi. 0 hoặc bỏ trống = lấy hết; >0 = phân trang",
                        },
                        {
                            "name": "offset",
                            "in": "query",
                            "required": False,
                            "schema": {"type": "integer", "default": 0},
                        },
                    ],
                    "responses": {"200": {"description": "Records + total"}},
                }
            },
        },
        "x-frappe-aliases": {
            "GET /api/v1/catalogs": _method_url("agent_gateway.agent_list_catalogs"),
            "GET /api/v1/catalogs/{catalog_code}/schema": _method_url("agent_gateway.agent_get_catalog_schema"),
            "GET /api/v1/data/{catalog_code}": _method_url("open_data_keys.public_fetch"),
        },
    }


def _build_tool_manifest() -> list[dict]:
    """Dạng tools sẵn cho OpenAI Assistants / LangChain."""
    return [
        {
            "type": "function",
            "function": {
                "name": "listCatalogs",
                "description": (
                    "Liệt kê các nguồn dữ liệu Dataplatform (lĩnh vực, catalog_code như gd-11=THCS, "
                    "kt-02=Chợ) kèm mô tả tiếng Việt. Gọi trước khi lấy dữ liệu."
                ),
                "parameters": {"type": "object", "properties": {}, "additionalProperties": False},
            },
        },
        {
            "type": "function",
            "function": {
                "name": "getCatalogSchema",
                "description": "Lấy JSON Schema / danh sách trường công khai của một catalog_code.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "catalog_code": {
                            "type": "string",
                            "description": "Mã danh mục (vd gd-11)",
                        }
                    },
                    "required": ["catalog_code"],
                    "additionalProperties": False,
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "fetchCatalogData",
                "description": (
                    "Lấy danh sách bản ghi công khai theo catalog_code. "
                    "Ví dụ: trường THCS tại một phường — gọi listCatalogs để tìm mã, rồi fetch."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "catalog_code": {"type": "string", "description": "Mã danh mục"},
                        "limit": {
                            "type": "integer",
                            "description": "Số bản ghi. 0 hoặc bỏ = lấy hết loại cơ sở; >0 = phân trang",
                            "default": 0,
                        },
                        "offset": {
                            "type": "integer",
                            "description": "Bỏ qua N bản ghi",
                            "default": 0,
                        },
                    },
                    "required": ["catalog_code"],
                    "additionalProperties": False,
                },
            },
        },
    ]


@frappe.whitelist(methods=["GET"])
def get_openapi_spec():
    """Admin lấy OpenAPI 3.0 để gửi bên thứ 3."""
    _require_auth()
    if not is_dp_admin():
        frappe.throw("Chỉ quản trị hệ thống mới được tải OpenAPI Spec", frappe.PermissionError)
    return _build_openapi_document()


@frappe.whitelist(methods=["GET"])
def get_tool_manifest():
    _require_auth()
    if not is_dp_admin():
        frappe.throw("Chỉ quản trị hệ thống mới được tải Tool Manifest", frappe.PermissionError)
    return {
        "tools": _build_tool_manifest(),
        "openapi_url": _method_url("agent_gateway.get_openapi_spec"),
        "auth_header": "X-API-KEY",
        "integration_notes_vi": (
            "1) Cấp Master API Key trên trang Quản lý API. "
            "2) Đưa file OpenAPI / tools này vào LLM framework. "
            "3) Bot tự chọn Tool khi user hỏi bằng ngôn ngữ tự nhiên."
        ),
    }


@frappe.whitelist(methods=["GET"])
def get_api_gateway_admin_overview():
    """Payload gộp cho trang Quản lý API."""
    _require_admin()
    keys_payload = list_all_api_keys(include_revoked=0)
    agent_keys = [k for k in keys_payload["keys"] if k.get("key_scope") == KEY_SCOPE_AGENT]
    catalog_keys = [k for k in keys_payload["keys"] if k.get("key_scope") != KEY_SCOPE_AGENT]
    return {
        "enabled": keys_payload["enabled"],
        "agent_keys": agent_keys,
        "catalog_keys": catalog_keys,
        "keys": keys_payload["keys"],
        "endpoints": {
            "list_catalogs": _method_url("agent_gateway.agent_list_catalogs"),
            "get_schema": _method_url("agent_gateway.agent_get_catalog_schema"),
            "fetch_data": _method_url("open_data_keys.public_fetch"),
            "openapi": _method_url("agent_gateway.get_openapi_spec"),
            "tool_manifest": _method_url("agent_gateway.get_tool_manifest"),
        },
        "tool_count": len(_build_tool_manifest()),
    }
