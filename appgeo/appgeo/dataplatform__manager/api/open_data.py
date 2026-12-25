"""
Cổng dữ liệu mở — danh mục dataset và xuất CSV / XLSX / JSON / GeoJSON.

Cột cố định công khai + trường động (extra_schema) + bảng con / bảng con lồng
(sub_table_schema). Không gồm SĐT, email, người quản lý, file đính kèm.
"""
from __future__ import annotations

import base64
import csv
import io
import json
import re
import unicodedata
from datetime import datetime
from typing import Any

import frappe
import xlsxwriter
from frappe.utils.xlsxutils import make_xlsx

from .permissions import allowed_sector_keys, has_sector_perm, is_dp_admin, pg_array_literal
from ..setup.ensure_schema import ensure_open_data_download_stat_schema

# Cột cố định — không gồm mã nội bộ (name) / SĐT / người quản lý
PUBLIC_COLUMNS = [
    ("facility_name", "Tên cơ sở"),
    ("type_name", "Loại cơ sở"),
    ("sector_name", "Lĩnh vực"),
    ("address", "Địa chỉ"),
    ("ward", "Phường/Xã"),
    ("latitude", "Vĩ độ"),
    ("longitude", "Kinh độ"),
]

SENSITIVE_FIELD_TYPES = frozenset({"phone", "email", "file"})
SENSITIVE_KEY_RE = re.compile(
    r"(^|_)(sdt|phone|dien_?thoai|email|mail|manager|quan_?ly|nguoi_?phu_?trach)(_|$)",
    re.IGNORECASE,
)


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _parse_json(val, default=None):
    if default is None:
        default = {}
    if not val:
        return default
    if isinstance(val, (dict, list)):
        return val
    try:
        return json.loads(val)
    except Exception:
        return default


def _is_schema_item_active(item):
    if not item:
        return True
    v = item.get("is_active")
    if v is None:
        return True
    if v is False:
        return False
    try:
        return int(v) != 0
    except (TypeError, ValueError):
        return bool(v)


def _is_public_field(field: dict | None) -> bool:
    """Trường động đủ điều kiện công khai (không SĐT / email / file / key nhạy cảm)."""
    if not field or not _is_schema_item_active(field):
        return False
    key = (field.get("key") or "").strip()
    if not key:
        return False
    ft = (field.get("field_type") or "").strip().lower()
    if ft in SENSITIVE_FIELD_TYPES:
        return False
    if SENSITIVE_KEY_RE.search(key):
        return False
    return True


def _allowed_sectors():
    if is_dp_admin():
        rows = frappe.db.sql(
            '''
            SELECT sector_key, sector_name
            FROM "tabDP Sector"
            WHERE COALESCE(is_active, 1) = 1
            ORDER BY order_idx ASC, sector_name ASC
            ''',
            as_dict=True,
        )
        return rows
    allowed = allowed_sector_keys("view")
    if not allowed:
        return []
    return frappe.db.sql(
        '''
        SELECT sector_key, sector_name
        FROM "tabDP Sector"
        WHERE sector_key = ANY(%(allowed)s::text[])
          AND COALESCE(is_active, 1) = 1
        ORDER BY order_idx ASC, sector_name ASC
        ''',
        {"allowed": pg_array_literal(allowed)},
        as_dict=True,
    )


def _count_facilities(sector_key=None, facility_type=None, geo_only=False):
    """Đếm cơ sở active — dùng cùng JOIN Facility Type như `_fetch_open_rows`
    để `total` không lệch so với số dòng thực trả về.
    """
    where = ["f.is_active = 1"]
    params = {}
    if sector_key:
        where.append(
            'f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)'
        )
        params["sector"] = sector_key
    if facility_type:
        where.append("f.facility_type = %(facility_type)s")
        params["facility_type"] = facility_type
    if geo_only:
        where.extend([
            "f.latitude IS NOT NULL",
            "f.longitude IS NOT NULL",
            "NOT (f.latitude = 0 AND f.longitude = 0)",
        ])
    clause = " AND ".join(where)
    row = frappe.db.sql(
        f'''
        SELECT COUNT(*) AS cnt
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE {clause}
        ''',
        params,
        as_dict=True,
    )
    return int(row[0]["cnt"]) if row else 0


def _last_modified(sector_key=None, facility_type=None, geo_only=False):
    where = ["f.is_active = 1"]
    params = {}
    if sector_key:
        where.append(
            'f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)'
        )
        params["sector"] = sector_key
    if facility_type:
        where.append("f.facility_type = %(facility_type)s")
        params["facility_type"] = facility_type
    if geo_only:
        where.extend([
            "f.latitude IS NOT NULL",
            "f.longitude IS NOT NULL",
            "NOT (f.latitude = 0 AND f.longitude = 0)",
        ])
    elif not sector_key and not facility_type:
        if not is_dp_admin():
            allowed = allowed_sector_keys("view")
            if not allowed:
                return datetime.now().strftime("%Y-%m-%d")
            where.append(
                'f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = ANY(%(allowed)s::text[]))'
            )
            params["allowed"] = pg_array_literal(allowed)
    clause = " AND ".join(where)
    row = frappe.db.sql(
        f'SELECT MAX(f.modified) AS ts FROM "tabDP Facility" f WHERE {clause}',
        params,
        as_dict=True,
    )
    ts = row[0]["ts"] if row else None
    if not ts:
        return datetime.now().strftime("%Y-%m-%d")
    if hasattr(ts, "strftime"):
        return ts.strftime("%Y-%m-%d")
    return str(ts)[:10]


def _facility_types_for_sector(sector_key):
    if not has_sector_perm(sector_key, "view"):
        return []
    return frappe.db.sql(
        '''
        SELECT ft.name, ft.type_name, ft.sector
        FROM "tabDP Facility Type" ft
        WHERE ft.sector = %(sector)s
        ORDER BY ft.type_name ASC
        ''',
        {"sector": sector_key},
        as_dict=True,
    )


def _fetch_open_rows(
    sector_key=None,
    facility_type=None,
    geo_only=False,
    limit=None,
    offset=0,
    *,
    ignore_sector_acl: bool = False,
):
    """Lấy dòng dữ liệu mở (kèm extra_data).

    ``limit=None`` hoặc ``limit<=0`` → lấy hết (sau offset).
    ``ignore_sector_acl=True`` — bỏ check quyền sector của session user
    (dùng cho public_fetch đã xác thực bằng API Key; Guest không có sector grant).
    """
    where = ["f.is_active = 1"]
    params: dict = {}
    if sector_key:
        if not ignore_sector_acl and not has_sector_perm(sector_key, "view"):
            return []
        where.append(
            'f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)'
        )
        params["sector"] = sector_key
    elif not ignore_sector_acl and not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return []
        where.append(
            'f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = ANY(%(allowed)s::text[]))'
        )
        params["allowed"] = pg_array_literal(allowed)
    if facility_type:
        where.append("f.facility_type = %(facility_type)s")
        params["facility_type"] = facility_type
    if geo_only:
        where.extend([
            "f.latitude IS NOT NULL",
            "f.longitude IS NOT NULL",
            "NOT (f.latitude = 0 AND f.longitude = 0)",
        ])
    clause = " AND ".join(where)

    try:
        offset_i = max(0, int(offset or 0))
    except (TypeError, ValueError):
        offset_i = 0
    params["offset"] = offset_i

    limit_sql = ""
    if limit is not None:
        try:
            limit_i = int(limit)
        except (TypeError, ValueError):
            limit_i = 0
        if limit_i > 0:
            params["limit"] = limit_i
            limit_sql = "LIMIT %(limit)s"

    rows = frappe.db.sql(
        f'''
        SELECT
            f.name,
            f.facility_name,
            f.facility_type,
            ft.type_name,
            ft.sector,
            s.sector_name,
            f.address,
            f.ward,
            f.latitude,
            f.longitude,
            f.extra_data,
            f.modified
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        LEFT JOIN "tabDP Sector" s ON s.sector_key = ft.sector
        WHERE {clause}
        ORDER BY f.facility_name ASC
        {limit_sql}
        OFFSET %(offset)s
        ''',
        params,
        as_dict=True,
    )
    for r in rows:
        r["extra_data"] = _parse_json(r.get("extra_data"), {})
    return rows


def _load_type_schemas(facility_type_names: list[str]) -> dict[str, dict]:
    """Map facility_type name → {type_name, extra_schema, sub_table_schema}."""
    names = [n for n in facility_type_names if n]
    if not names:
        return {}
    rows = frappe.db.sql(
        '''
        SELECT name, type_name, extra_schema, sub_table_schema
        FROM "tabDP Facility Type"
        WHERE name = ANY(%(names)s::text[])
        ''',
        {"names": pg_array_literal(names)},
        as_dict=True,
    )
    out = {}
    for r in rows:
        out[r["name"]] = {
            "type_name": r.get("type_name") or r["name"],
            "extra_schema": _parse_json(r.get("extra_schema"), []),
            "sub_table_schema": _parse_json(r.get("sub_table_schema"), []),
        }
    return out


def _public_extra_fields(extra_schema: list) -> list[dict]:
    return [f for f in (extra_schema or []) if _is_public_field(f)]


def _public_sub_columns(columns: list) -> list[dict]:
    return [c for c in (columns or []) if _is_public_field(c)]


def _flatten_exportable_sub_tables(tables: list | None) -> list[dict]:
    """Duyệt đệ quy sub_table_schema → danh sách bảng xuất (cấp 1 + lồng)."""
    out: list[dict] = []

    def walk(lst, path_keys: list[str], label_parts: list[str]):
        for t in lst or []:
            if not _is_schema_item_active(t):
                continue
            key = (t.get("key") or "").strip()
            if not key:
                continue
            keys = [*path_keys, key]
            labels = [*label_parts, t.get("label") or key]
            out.append({
                "export_key": "/".join(keys),
                "path_keys": keys,
                "table_def": t,
                "label_path": " › ".join(labels),
                "depth": len(path_keys),
                "parent_key": path_keys[-1] if path_keys else None,
                "child_key": key,
                "is_nested": len(path_keys) > 0,
            })
            walk(t.get("sub_tables") or [], keys, labels)

    walk(tables or [], [], [])
    return out


def _parse_sub_table_key_segments(sub_table_key: str) -> tuple[list[str], list[str]]:
    parts = [p for p in str(sub_table_key or "").split("::") if p]
    table_keys: list[str] = []
    row_names: list[str] = []
    for i, p in enumerate(parts):
        if i % 2 == 0:
            table_keys.append(p)
        else:
            row_names.append(p)
    return table_keys, row_names


def _row_matches_export_path(sub_table_key: str, path_keys: list[str]) -> bool:
    if not path_keys:
        return False
    table_keys, _ = _parse_sub_table_key_segments(sub_table_key)
    return len(table_keys) == len(path_keys) and all(
        table_keys[i] == path_keys[i] for i in range(len(path_keys))
    )


def _parent_row_label(parent_row_data: dict | None) -> str:
    if not isinstance(parent_row_data, dict):
        return ""
    for v in parent_row_data.values():
        if v not in (None, ""):
            return str(v)
    return ""


def _format_export_value(val: Any, field_type: str | None = None) -> Any:
    if val is None:
        return ""
    ft = (field_type or "").strip().lower()
    if ft == "checkbox":
        if val in (True, 1, "1", "true", "True", "yes", "Có"):
            return 1
        if val in (False, 0, "0", "false", "False", "no", "Không"):
            return 0
        return val
    if ft == "date":
        return str(val)[:10] if val else ""
    if ft in ("map_point", "map_location") and isinstance(val, dict):
        lat, lng = val.get("lat"), val.get("lng")
        if lat is None:
            lat = val.get("latitude")
        if lng is None:
            lng = val.get("longitude")
        if lat is not None and lng is not None:
            return f"{lat},{lng}"
        return json.dumps(val, ensure_ascii=False)
    if isinstance(val, (dict, list)):
        return json.dumps(val, ensure_ascii=False, default=str)
    return val


def _fetch_sub_rows_for_facilities(facility_names: list[str]) -> list[dict]:
    names = [n for n in facility_names if n]
    if not names:
        return []
    rows = frappe.db.sql(
        '''
        SELECT
            sr.name,
            sr.facility,
            sr.sub_table_key,
            sr.row_data,
            f.facility_name,
            f.facility_type,
            parent.row_data AS parent_row_data
        FROM "tabDP Facility Sub Row" sr
        JOIN "tabDP Facility" f ON f.name = sr.facility
        LEFT JOIN "tabDP Facility Sub Row" parent
               ON parent.name = NULLIF(split_part(sr.sub_table_key, '::', 2), '')
              AND parent.facility = sr.facility
        WHERE sr.facility = ANY(%(names)s::text[])
        ORDER BY f.facility_name ASC, sr.creation ASC
        ''',
        {"names": pg_array_literal(names)},
        as_dict=True,
    )
    for r in rows:
        r["row_data"] = _parse_json(r.get("row_data"), {})
        r["parent_label"] = _parent_row_label(_parse_json(r.get("parent_row_data"), {}))
        r.pop("parent_row_data", None)
    return rows


def _safe_sheet_name(name: str, used: set[str]) -> str:
    base = re.sub(r"[/\\?*\[\]]", "", str(name or "Sheet")).strip() or "Sheet"
    base = base[:31]
    if base not in used:
        used.add(base)
        return base
    i = 2
    while True:
        suffix = f"_{i}"
        candidate = f"{base[: max(1, 31 - len(suffix))]}{suffix}"
        if candidate not in used:
            used.add(candidate)
            return candidate
        i += 1


def _collect_dynamic_columns(type_schemas: dict[str, dict], type_names_in_rows: set[str]) -> list[tuple[str, str]]:
    """Union các trường động công khai theo key (giữ thứ tự lần xuất hiện)."""
    seen: set[str] = set()
    cols: list[tuple[str, str]] = []
    for ft_name in type_names_in_rows:
        meta = type_schemas.get(ft_name) or {}
        for f in _public_extra_fields(meta.get("extra_schema") or []):
            key = f["key"]
            if key in seen:
                continue
            seen.add(key)
            cols.append((key, f.get("label") or key))
    return cols


def _build_export_bundle(
    rows: list[dict],
    facility_type: str | None = None,
    *,
    include_extended: bool = True,
) -> dict:
    """Chuẩn bị dữ liệu xuất: cột chính + (tuỳ chọn) trường động / bảng con (+ lồng).

    ``include_extended=False`` — chỉ cột mặc định (dùng cho «Danh mục cơ sở — lĩnh vực»).
    """
    base_cols = list(PUBLIC_COLUMNS)

    # Dataset tổng hợp theo lĩnh vực: chỉ cột cố định, không lấy schema/bảng con
    if not include_extended:
        main_rows = []
        json_records = []
        for r in rows:
            flat = {key: r.get(key, "") for key, _label in base_cols}
            main_rows.append(flat)
            json_records.append(dict(flat))
        return {
            "columns": base_cols,
            "main_rows": main_rows,
            "sheets": [],
            "json_records": json_records,
            "raw_rows": rows,
        }

    type_names = sorted({r.get("facility_type") for r in rows if r.get("facility_type")})
    if facility_type and facility_type not in type_names:
        type_names.append(facility_type)
    type_schemas = _load_type_schemas(type_names)

    dynamic_cols = _collect_dynamic_columns(type_schemas, set(type_names))
    all_cols = base_cols + dynamic_cols  # (key, label)

    # Lookup field_type cho format
    field_type_by_key: dict[str, str] = {}
    for meta in type_schemas.values():
        for f in _public_extra_fields(meta.get("extra_schema") or []):
            field_type_by_key.setdefault(f["key"], f.get("field_type") or "")

    main_rows: list[dict] = []
    json_records: list[dict] = []
    name_to_facility = {r["name"]: r for r in rows if r.get("name")}

    for r in rows:
        extra = r.get("extra_data") if isinstance(r.get("extra_data"), dict) else {}
        meta = type_schemas.get(r.get("facility_type") or "") or {}
        public_extra_defs = _public_extra_fields(meta.get("extra_schema") or [])
        public_extra_keys = {f["key"] for f in public_extra_defs}

        flat: dict[str, Any] = {}
        for key, _label in base_cols:
            flat[key] = r.get(key, "")
        extra_out: dict[str, Any] = {}
        for key, _label in dynamic_cols:
            if key not in public_extra_keys:
                flat[key] = ""
                continue
            raw = extra.get(key)
            formatted = _format_export_value(raw, field_type_by_key.get(key))
            flat[key] = formatted
            if raw not in (None, ""):
                extra_out[key] = formatted
        main_rows.append(flat)

        rec: dict[str, Any] = {k: flat[k] for k, _ in base_cols}
        if extra_out:
            rec["extra_data"] = extra_out
        rec["_facility_name_key"] = r.get("name")  # nội bộ — bỏ trước khi trả JSON
        json_records.append(rec)

    # Bảng con
    sub_rows_raw = _fetch_sub_rows_for_facilities(list(name_to_facility.keys()))
    by_facility: dict[str, list] = {}
    for sr in sub_rows_raw:
        by_facility.setdefault(sr["facility"], []).append(sr)

    # Gom sheet theo (facility_type, export_key) để tránh trùng tên bảng giữa các loại
    sheet_defs: list[dict] = []
    for ft_name, meta in type_schemas.items():
        items = _flatten_exportable_sub_tables(meta.get("sub_table_schema") or [])
        type_label = meta.get("type_name") or ft_name
        multi_type = len(type_schemas) > 1
        for item in items:
            cols = _public_sub_columns(item["table_def"].get("columns") or [])
            headers = [("facility_name", "Tên cơ sở")]
            if item["is_nested"]:
                headers.append(("parent_label", "Dòng cha (tham chiếu)"))
            headers.extend((c["key"], c.get("label") or c["key"]) for c in cols)
            sheet_name = item["label_path"]
            if multi_type:
                sheet_name = f"{type_label} › {item['label_path']}"
            sheet_defs.append({
                "facility_type": ft_name,
                "export_key": item["export_key"],
                "path_keys": item["path_keys"],
                "is_nested": item["is_nested"],
                "label_path": item["label_path"],
                "sheet_name": sheet_name,
                "columns": headers,
                "col_defs": {c["key"]: c for c in cols},
            })

    sheets: list[dict] = []
    for sd in sheet_defs:
        data_rows: list[dict] = []
        for fac_name, fac in name_to_facility.items():
            if fac.get("facility_type") != sd["facility_type"]:
                continue
            matching = []
            for sr in by_facility.get(fac_name, []):
                stk = sr.get("sub_table_key") or ""
                if len(sd["path_keys"]) == 1:
                    if stk == sd["path_keys"][0]:
                        matching.append(sr)
                elif _row_matches_export_path(stk, sd["path_keys"]):
                    matching.append(sr)
            for sr in matching:
                row_out: dict[str, Any] = {"facility_name": fac.get("facility_name") or ""}
                if sd["is_nested"]:
                    row_out["parent_label"] = sr.get("parent_label") or ""
                rd = sr.get("row_data") if isinstance(sr.get("row_data"), dict) else {}
                for key, _label in sd["columns"]:
                    if key in ("facility_name", "parent_label"):
                        continue
                    col = sd["col_defs"].get(key) or {}
                    row_out[key] = _format_export_value(rd.get(key), col.get("field_type"))
                data_rows.append(row_out)

        sheets.append({
            "sheet_name": sd["sheet_name"],
            "export_key": sd["export_key"],
            "label_path": sd["label_path"],
            "columns": sd["columns"],
            "rows": data_rows,
        })

    # Gắn sub_tables vào JSON theo facility
    for rec in json_records:
        fac_key = rec.pop("_facility_name_key", None)
        fac = name_to_facility.get(fac_key) if fac_key else None
        if not fac:
            continue
        meta = type_schemas.get(fac.get("facility_type") or "") or {}
        items = _flatten_exportable_sub_tables(meta.get("sub_table_schema") or [])
        sub_tables: dict[str, list] = {}
        for item in items:
            cols = _public_sub_columns(item["table_def"].get("columns") or [])
            matching = []
            for sr in by_facility.get(fac_key, []):
                stk = sr.get("sub_table_key") or ""
                if len(item["path_keys"]) == 1:
                    if stk == item["path_keys"][0]:
                        matching.append(sr)
                elif _row_matches_export_path(stk, item["path_keys"]):
                    matching.append(sr)
            if not matching:
                continue
            out_rows = []
            for sr in matching:
                row_obj: dict[str, Any] = {}
                if item["is_nested"] and sr.get("parent_label"):
                    row_obj["parent_label"] = sr["parent_label"]
                rd = sr.get("row_data") if isinstance(sr.get("row_data"), dict) else {}
                for c in cols:
                    raw = rd.get(c["key"])
                    if raw in (None, ""):
                        continue
                    row_obj[c["key"]] = _format_export_value(raw, c.get("field_type"))
                out_rows.append(row_obj)
            if out_rows:
                sub_tables[item["export_key"]] = out_rows
        if sub_tables:
            rec["sub_tables"] = sub_tables

    return {
        "columns": all_cols,
        "main_rows": main_rows,
        "sheets": sheets,
        "json_records": json_records,
        "raw_rows": rows,
    }


def _get_download_counts():
    ensure_open_data_download_stat_schema()
    rows = frappe.db.sql(
        '''
        SELECT dataset_id, download_count
        FROM "tabDP Open Data Download Stat"
        ''',
        as_dict=True,
    )
    return {r["dataset_id"]: int(r["download_count"] or 0) for r in rows}


def _increment_download(dataset_id):
    ensure_open_data_download_stat_schema()
    now = frappe.utils.now()
    row = frappe.db.sql(
        '''
        INSERT INTO "tabDP Open Data Download Stat"
          (name, dataset_id, download_count, creation, modified, modified_by, owner, docstatus, idx)
        VALUES
          (%(dataset_id)s, %(dataset_id)s, 1, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0)
        ON CONFLICT (name) DO UPDATE
          SET download_count = "tabDP Open Data Download Stat".download_count + 1,
              modified = %(now)s
        RETURNING download_count
        ''',
        {"dataset_id": dataset_id, "now": now},
        as_dict=True,
    )
    if row:
        return int(row[0]["download_count"] or 0)
    return 0


def _apply_download_counts(datasets):
    counts = _get_download_counts()
    for ds in datasets:
        ds["downloads"] = counts.get(ds["id"], 0)
    return datasets


def _build_datasets():
    datasets = []
    sectors = _allowed_sectors()
    total_geo = _count_facilities(geo_only=True)

    if total_geo > 0:
        datasets.append({
            "id": "geo:all",
            "title": "Vị trí cơ sở đã định vị trên bản đồ",
            "description": "Toạ độ và thông tin công khai các cơ sở đã gắn bản đồ trên địa bàn xã/phường.",
            "sector": "Tổng hợp",
            "formats": ["GeoJSON", "CSV", "XLSX", "JSON"],
            "rows": total_geo,
            "last_updated": _last_modified(geo_only=True),
            "has_geo": True,
        })

    for sec in sectors:
        sk = sec["sector_key"]
        sn = sec["sector_name"]
        sector_total = _count_facilities(sector_key=sk)
        if sector_total <= 0:
            continue
        sector_geo = _count_facilities(sector_key=sk, geo_only=True)
        formats = ["CSV", "XLSX", "JSON"]
        if sector_geo > 0:
            formats.append("GeoJSON")
        datasets.append({
            "id": f"sector:{sk}",
            "title": f"Danh mục cơ sở — {sn}",
            "description": f"Tổng hợp {sector_total:,} cơ sở thuộc lĩnh vực {sn} (không gồm dữ liệu cá nhân).".replace(",", "."),
            "sector": sn,
            "formats": formats,
            "rows": sector_total,
            "last_updated": _last_modified(sector_key=sk),
            "has_geo": sector_geo > 0,
        })

        for ft in _facility_types_for_sector(sk):
            ft_count = _count_facilities(facility_type=ft["name"])
            if ft_count <= 0:
                continue
            ft_geo = _count_facilities(facility_type=ft["name"], geo_only=True)
            ft_formats = ["CSV", "XLSX", "JSON"]
            if ft_geo > 0:
                ft_formats.append("GeoJSON")
            datasets.append({
                "id": f"type:{ft['name']}",
                "title": f"{ft['type_name']} — {sn}",
                "description": f"Danh sách {ft_count:,} cơ sở loại {ft['type_name']}.".replace(",", "."),
                "sector": sn,
                "formats": ft_formats,
                "rows": ft_count,
                "last_updated": _last_modified(facility_type=ft["name"]),
                "has_geo": ft_geo > 0,
            })

    return _apply_download_counts(datasets)


def _slug_filename_part(text, max_len=72):
    """Chuyển tiêu đề dataset thành phần tên file an toàn (ASCII, gạch dưới)."""
    if not text:
        return "du_lieu_mo"
    normalized = unicodedata.normalize("NFKD", str(text))
    ascii_text = "".join(c for c in normalized if not unicodedata.combining(c))
    cleaned = re.sub(r"[^\w\s-]", "", ascii_text, flags=re.UNICODE)
    slug = re.sub(r"[\s/\\:]+", "_", cleaned.strip())
    slug = re.sub(r"_+", "_", slug).strip("_")
    return (slug or "du_lieu_mo")[:max_len].strip("_")


def _dataset_export_title(spec):
    if spec["kind"] == "geo":
        return "Vi tri co so da dinh vi tren ban do"
    if spec["kind"] == "sector":
        row = frappe.db.sql(
            '''
            SELECT sector_name
            FROM "tabDP Sector"
            WHERE sector_key = %(sector_key)s
            LIMIT 1
            ''',
            {"sector_key": spec["sector_key"]},
            as_dict=True,
        )
        sector_name = row[0]["sector_name"] if row else spec["sector_key"]
        return f"Danh muc co so {sector_name}"
    if spec["kind"] == "type":
        row = frappe.db.sql(
            '''
            SELECT ft.type_name, s.sector_name
            FROM "tabDP Facility Type" ft
            LEFT JOIN "tabDP Sector" s ON s.sector_key = ft.sector
            WHERE ft.name = %(facility_type)s
            LIMIT 1
            ''',
            {"facility_type": spec["facility_type"]},
            as_dict=True,
        )
        if row:
            return f"{row[0]['type_name']} {row[0]['sector_name'] or ''}".strip()
        return spec["facility_type"]
    return "du_lieu_mo"


def _build_export_filename(dataset_id, spec, file_format):
    title_slug = _slug_filename_part(_dataset_export_title(spec))
    fmt_label = (file_format or "csv").strip().upper()
    export_date = datetime.now().strftime("%Y-%m-%d")
    ext = (file_format or "csv").strip().lower()
    return f"{title_slug}_{fmt_label}_{export_date}.{ext}"


def _parse_dataset_id(dataset_id):
    if not dataset_id or not isinstance(dataset_id, str):
        frappe.throw("Thiếu mã dataset", frappe.ValidationError)
    if dataset_id == "geo:all":
        return {"kind": "geo"}
    if dataset_id.startswith("sector:"):
        sk = dataset_id[7:].strip()
        if not sk or not has_sector_perm(sk, "view"):
            frappe.throw("Không có quyền truy cập dataset", frappe.PermissionError)
        return {"kind": "sector", "sector_key": sk}
    if dataset_id.startswith("type:"):
        ft_name = dataset_id[5:].strip()
        row = frappe.db.sql(
            'SELECT name, sector FROM "tabDP Facility Type" WHERE name = %(n)s',
            {"n": ft_name},
            as_dict=True,
        )
        if not row:
            frappe.throw("Dataset không tồn tại", frappe.DoesNotExistError)
        sk = row[0]["sector"]
        if not has_sector_perm(sk, "view"):
            frappe.throw("Không có quyền truy cập dataset", frappe.PermissionError)
        return {"kind": "type", "facility_type": ft_name, "sector_key": sk}
    frappe.throw("Mã dataset không hợp lệ", frappe.ValidationError)


def _bundle_to_csv(bundle: dict) -> str:
    cols = bundle["columns"]
    keys = [k for k, _ in cols]
    labels = [label for _, label in cols]
    sections: list[str] = []

    main_buf = io.StringIO()
    writer = csv.writer(main_buf)
    writer.writerow(labels)
    for r in bundle["main_rows"]:
        writer.writerow([r.get(k, "") for k in keys])
    sections.append(f'"--- Co so ---"\n{main_buf.getvalue().rstrip()}')

    for sheet in bundle["sheets"]:
        if not sheet["rows"]:
            continue
        sheet_keys = [k for k, _ in sheet["columns"]]
        sheet_labels = [label for _, label in sheet["columns"]]
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerow(sheet_labels)
        for r in sheet["rows"]:
            w.writerow([r.get(k, "") for k in sheet_keys])
        banner = sheet["label_path"].replace('"', "'")
        sections.append(f'\n\n"--- {banner} ---"\n{buf.getvalue().rstrip()}')

    return "\n".join(sections) + "\n"


def _bundle_to_xlsx(bundle: dict) -> bytes:
    xlsx_file = io.BytesIO()
    wb = xlsxwriter.Workbook(xlsx_file, {"constant_memory": True})
    used_names: set[str] = set()

    cols = bundle["columns"]
    keys = [k for k, _ in cols]
    labels = [label for _, label in cols]
    main_data = [labels] + [[r.get(k, "") for k in keys] for r in bundle["main_rows"]]
    make_xlsx(main_data, _safe_sheet_name("Cơ sở", used_names), wb=wb)

    for sheet in bundle["sheets"]:
        sheet_keys = [k for k, _ in sheet["columns"]]
        sheet_labels = [label for _, label in sheet["columns"]]
        data = [sheet_labels] + [
            [r.get(k, "") for k in sheet_keys] for r in sheet["rows"]
        ]
        make_xlsx(data, _safe_sheet_name(sheet["sheet_name"], used_names), wb=wb)

    wb.close()
    xlsx_file.seek(0)
    return xlsx_file.getvalue()


def _bundle_to_geojson(bundle: dict) -> dict:
    features = []
    cols = bundle["columns"]
    for r in bundle["main_rows"]:
        lat, lng = r.get("latitude"), r.get("longitude")
        if lat in (None, "") or lng in (None, ""):
            continue
        try:
            lat_f, lng_f = float(lat), float(lng)
        except (TypeError, ValueError):
            continue
        if lat_f == 0 and lng_f == 0:
            continue
        props = {}
        for key, _label in cols:
            if key in ("latitude", "longitude"):
                continue
            val = r.get(key, "")
            if val in (None, ""):
                continue
            props[key] = val
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [lng_f, lat_f]},
            "properties": {
                "name": r.get("facility_name"),
                "type": r.get("type_name"),
                "sector": r.get("sector_name"),
                "address": r.get("address"),
                "ward": r.get("ward"),
                **{
                    k: v for k, v in props.items()
                    if k not in (
                        "facility_name", "type_name", "sector_name",
                        "address", "ward",
                    )
                },
            },
        })
    return {"type": "FeatureCollection", "features": features}


def build_public_records(
    rows: list[dict],
    facility_type: str | None = None,
    *,
    include_extended: bool = True,
) -> list[dict]:
    """Chuẩn hoá bản ghi công khai (base + extra_data + sub_tables) — dùng chung API key."""
    if not rows:
        return []
    bundle = _build_export_bundle(
        rows,
        facility_type=facility_type,
        include_extended=include_extended,
    )
    return bundle["json_records"]


@frappe.whitelist()
def list_open_datasets():
    """Danh mục bộ dữ liệu mở theo lĩnh vực / loại cơ sở."""
    _require_auth()
    return _build_datasets()


@frappe.whitelist()
def export_open_dataset(dataset_id=None, file_format="csv"):
    """Xuất dataset — trả nội dung file (CSV / XLSX / JSON / GeoJSON)."""
    _require_auth()
    fmt = (file_format or "csv").strip().lower()
    if fmt not in ("csv", "xlsx", "json", "geojson"):
        frappe.throw("Định dạng không hỗ trợ", frappe.ValidationError)

    spec = _parse_dataset_id(dataset_id)
    geo_only = spec["kind"] == "geo"
    # «Danh mục cơ sở — lĩnh vực»: chỉ cột mặc định; loại cơ sở cụ thể mới có trường động / bảng con
    include_extended = spec["kind"] == "type"
    rows = _fetch_open_rows(
        sector_key=spec.get("sector_key"),
        facility_type=spec.get("facility_type"),
        geo_only=geo_only,
    )
    bundle = _build_export_bundle(
        rows,
        facility_type=spec.get("facility_type"),
        include_extended=include_extended,
    )

    if fmt == "csv":
        content = _bundle_to_csv(bundle)
        mime = "text/csv"
        encoding = "text"
    elif fmt == "xlsx":
        content = base64.b64encode(_bundle_to_xlsx(bundle)).decode("ascii")
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        encoding = "base64"
    elif fmt == "geojson":
        content = json.dumps(_bundle_to_geojson(bundle), ensure_ascii=False, indent=2)
        mime = "application/geo+json"
        encoding = "text"
    else:
        content = json.dumps(
            bundle["json_records"], ensure_ascii=False, indent=2, default=str,
        )
        mime = "application/json"
        encoding = "text"

    download_count = _increment_download(dataset_id)

    return {
        "filename": _build_export_filename(dataset_id, spec, fmt),
        "mime_type": mime,
        "content": content,
        "encoding": encoding,
        "rows": len(bundle["main_rows"]),
        "downloads": download_count,
    }
