# -*- coding: utf-8 -*-
"""Tính chỉ số xương sống (KPI) động cho thẻ loại cơ sở trên dashboard tổng quan."""
from __future__ import annotations

import re

import frappe

from .facilities import (
    _facility_has_map_location_sql,
    _is_schema_item_active,
    _parse_json,
    _require_auth,
)
from .permissions import (
    append_facility_scope_clause,
    has_sector_perm,
    pg_array_literal,
    require_ward_overview_access,
    sector_of_facility_type,
)

_SAFE_KEY_RE = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")
_NUMERIC_FIELD_TYPES = frozenset({"number", "currency", "percent", "count_facility", "count_sub_table"})
_DISTRIBUTION_FIELD_TYPES = frozenset({"select", "status", "text"})
_CHECKBOX_TRUE = frozenset({"true", "1", "t", "yes", "có", "co"})

_SKIP_KEY_PREFIXES = (
    "ma_",
    "mst",
    "so_dinh_danh",
    "website",
    "email",
    "phone",
    "sdt",
    "link",
    "ngay_",
    "nam_hoc",
    "file_",
)

_DISTRIBUTION_KEY_HINTS = (
    "loai_",
    "phan_loai",
    "cap_",
    "hinh_thuc",
    "trang_thai",
    "doi_tuong",
    "nhom_",
)


def _format_percent(value: float) -> str:
    text = f"{float(value):.3f}".rstrip("0").rstrip(".")
    return f"{'0' if text == '-0' else text}%"


def _entity_label(entity_kind: str | None = None) -> str:
    """Nhãn đơn vị đếm theo phân loại thực thể (co_so | doi_tuong)."""
    return "Đối tượng" if (entity_kind or "").strip() == "doi_tuong" else "Cơ sở"


def _safe_key(key: str) -> bool:
    return bool(key and _SAFE_KEY_RE.match(key))


def _should_skip_metric_field(field_def: dict) -> bool:
    key = (field_def.get("key") or "").strip().lower()
    if not key:
        return True
    if any(key.startswith(p) for p in _SKIP_KEY_PREFIXES):
        return True
    label = (field_def.get("label") or "").lower()
    if "mã " in label or label.startswith("mã"):
        return True
    if "website" in label or "email" in label or "định danh" in label:
        return True
    return False


def _is_distribution_candidate(field_def: dict) -> bool:
    if _should_skip_metric_field(field_def):
        return False
    ft = (field_def.get("field_type") or "").strip()
    key = (field_def.get("key") or "").strip().lower()
    if ft in ("select", "status"):
        return True
    if ft == "text" and any(h in key for h in _DISTRIBUTION_KEY_HINTS):
        return True
    return False


def _metric_priority(field_def: dict) -> tuple:
    """Thứ tự ưu tiên: count_facility > number/currency > percent > checkbox."""
    ft = (field_def.get("field_type") or "").strip()
    order = {
        "count_facility": 0,
        "count_sub_table": 0,
        "number": 1,
        "currency": 2,
        "percent": 3,
        "checkbox": 4,
    }.get(ft, 9)
    explicit = 0 if field_def.get("card_metric") else 1
    return (explicit, order)


def _pick_card_fields(extra_schema: list, limit: int = 3) -> list[dict]:
    candidates: list[dict] = []
    for field_def in extra_schema or []:
        if not _is_schema_item_active(field_def):
            continue
        ft = (field_def.get("field_type") or "").strip()
        if field_def.get("card_metric"):
            candidates.append(field_def)
            continue
        if _should_skip_metric_field(field_def):
            continue
        if ft in _NUMERIC_FIELD_TYPES or ft == "checkbox":
            candidates.append(field_def)
    candidates.sort(key=_metric_priority)
    if any(f.get("card_metric") for f in candidates):
        explicit = [f for f in candidates if f.get("card_metric")]
        rest = [f for f in candidates if not f.get("card_metric")]
        candidates = explicit + rest
    return candidates[:limit]


def _pick_distribution_fields(extra_schema: list, limit: int = 3) -> list[dict]:
    out: list[dict] = []
    for field_def in extra_schema or []:
        if not _is_schema_item_active(field_def):
            continue
        if _is_distribution_candidate(field_def):
            out.append(field_def)
    return out[:limit]


def _format_number(value: float, field_def: dict) -> str:
    ft = (field_def.get("field_type") or "").strip()
    if ft == "percent":
        return _format_percent(value)
    rounded = int(value) if abs(value - round(value)) < 0.0001 else round(value, 1)
    text = f"{rounded:,}".replace(",", ".")
    unit = (field_def.get("number_unit") or field_def.get("count_unit") or "").strip()
    if unit:
        return f"{text} {unit}"
    if ft == "currency":
        return f"{text} đ"
    return text


def _build_facility_where(facility_type_id: str, sector_key: str | None = None) -> tuple[str, dict]:
    where = ["f.is_active = 1", "f.facility_type = %(facility_type)s"]
    params: dict = {"facility_type": facility_type_id}
    scope_where: list[str] = []
    append_facility_scope_clause(scope_where, params, column="f.name", sector_key=sector_key)
    if scope_where:
        where.extend(scope_where)
    return " AND ".join(where), params


def _compute_numeric_metric(field_def: dict, where: str, params: dict) -> dict | None:
    key = (field_def.get("key") or "").strip()
    if not _safe_key(key):
        return None
    ft = (field_def.get("field_type") or "").strip()
    label = (field_def.get("label") or key).strip()

    if ft == "percent":
        row = frappe.db.sql(
            f"""
            SELECT COALESCE(AVG(v), 0) AS val, COUNT(v) AS filled
            FROM (
                SELECT CASE
                    WHEN NULLIF(f.extra_data->>%(key)s, '') ~ '^-?[0-9]+(\\.[0-9]+)?$'
                    THEN (f.extra_data->>%(key)s)::numeric
                END AS v
                FROM "tabDP Facility" f
                WHERE {where}
            ) t
            """,
            {**params, "key": key},
            as_dict=True,
        )
        val = float(row[0].get("val") or 0) if row else 0
        filled = int(row[0].get("filled") or 0) if row else 0
        if filled <= 0:
            return None
        return {
            "key": key,
            "label": label,
            "kind": "avg",
            "value": val,
            "display": _format_number(val, field_def),
        }

    row = frappe.db.sql(
        f"""
        SELECT COALESCE(SUM(v), 0) AS val, COUNT(v) AS filled
        FROM (
            SELECT CASE
                WHEN NULLIF(f.extra_data->>%(key)s, '') ~ '^-?[0-9]+(\\.[0-9]+)?$'
                THEN (f.extra_data->>%(key)s)::numeric
            END AS v
            FROM "tabDP Facility" f
            WHERE {where}
        ) t
        """,
        {**params, "key": key},
        as_dict=True,
    )
    val = float(row[0].get("val") or 0) if row else 0
    filled = int(row[0].get("filled") or 0) if row else 0
    if filled <= 0 and val <= 0:
        return None
    return {
        "key": key,
        "label": label,
        "kind": "sum",
        "value": val,
        "display": _format_number(val, field_def),
    }


def _compute_checkbox_metric(field_def: dict, where: str, params: dict, entity_kind: str | None = None) -> dict | None:
    key = (field_def.get("key") or "").strip()
    if not _safe_key(key):
        return None
    label = (field_def.get("label") or key).strip()
    row = frappe.db.sql(
        f"""
        SELECT COUNT(*) AS total,
               COUNT(*) FILTER (
                 WHERE LOWER(TRIM(COALESCE(f.extra_data->>%(key)s, ''))) IN ('true','1','t','yes')
               ) AS yes_count
        FROM "tabDP Facility" f
        WHERE {where}
        """,
        {**params, "key": key},
        as_dict=True,
    )
    total = int(row[0].get("total") or 0) if row else 0
    yes_count = int(row[0].get("yes_count") or 0) if row else 0
    if total <= 0:
        return None
    pct = yes_count * 100 / total if total else 0
    unit_word = _entity_label(entity_kind).lower()
    display = f"{yes_count}/{total} {unit_word} — {_format_percent(pct)}"
    return {
        "key": key,
        "label": label,
        "kind": "ratio",
        "value": pct,
        "display": display,
        "numerator": yes_count,
        "denominator": total,
    }


def _compute_distribution(field_def: dict, where: str, params: dict, limit: int = 8) -> dict | None:
    key = (field_def.get("key") or "").strip()
    if not _safe_key(key):
        return None
    label = (field_def.get("label") or key).strip()
    rows = frappe.db.sql(
        f"""
        SELECT COALESCE(NULLIF(TRIM(f.extra_data->>%(key)s), ''), '(Không rõ)') AS label,
               COUNT(*) AS value
        FROM "tabDP Facility" f
        WHERE {where}
        GROUP BY 1
        ORDER BY value DESC, label ASC
        LIMIT {int(limit)}
        """,
        {**params, "key": key},
        as_dict=True,
    )
    if not rows:
        return None
    items = [{"label": r["label"], "value": int(r["value"] or 0)} for r in rows]
    return {"key": key, "label": label, "items": items}


def _compute_sub_table_stats(
    facility_type_id: str,
    sub_table_schema: list,
    where: str,
    params: dict,
    limit: int = 4,
) -> list[dict]:
    out: list[dict] = []

    def walk(defs: list):
        for st in defs or []:
            if not _is_schema_item_active(st):
                continue
            key = (st.get("key") or "").strip()
            if key:
                yield st
            for nested in st.get("sub_tables") or []:
                yield from walk([nested])

    seen = set()
    for st in walk(sub_table_schema):
        key = (st.get("key") or "").strip()
        if not key or key in seen:
            continue
        seen.add(key)
        row = frappe.db.sql(
            f"""
            SELECT COUNT(*) AS cnt
            FROM "tabDP Facility Sub Row" sr
            JOIN "tabDP Facility" f ON f.name = sr.facility
            WHERE {where}
              AND (sr.sub_table_key = %(st_key)s OR sr.sub_table_key LIKE %(st_suffix)s)
            """,
            {**params, "st_key": key, "st_suffix": f"%::{key}"},
            as_dict=True,
        )
        cnt = int(row[0].get("cnt") or 0) if row else 0
        if cnt <= 0:
            continue
        out.append({"key": key, "label": (st.get("label") or key).strip(), "count": cnt})
        if len(out) >= limit:
            break
    return out


def _compute_mapped_count(where: str, params: dict) -> int:
    row = frappe.db.sql(
        f"""
        SELECT COUNT(*) AS cnt
        FROM "tabDP Facility" f
        WHERE {where}
          AND {_facility_has_map_location_sql("f")}
        """,
        params,
        as_dict=True,
    )
    return int(row[0].get("cnt") or 0) if row else 0


def compute_facility_type_insights(
    facility_type_id: str,
    extra_schema: list,
    sub_table_schema: list,
    *,
    sector_key: str | None = None,
    record_count: int | None = None,
    card_limit: int = 3,
    include_distributions: bool = True,
    entity_kind: str | None = None,
) -> dict:
    """Tính KPI thẻ + biểu đồ phân bổ cho một loại cơ sở."""
    where, params = _build_facility_where(facility_type_id, sector_key)
    unit = _entity_label(entity_kind)
    card_fields = _pick_card_fields(extra_schema, limit=card_limit)
    card_metrics: list[dict] = []

    for field_def in card_fields:
        ft = (field_def.get("field_type") or "").strip()
        metric = None
        if ft in _NUMERIC_FIELD_TYPES:
            metric = _compute_numeric_metric(field_def, where, params)
        elif ft == "checkbox":
            metric = _compute_checkbox_metric(field_def, where, params, entity_kind)
        if metric:
            card_metrics.append(metric)

    if not card_metrics and card_limit > 0:
        for field_def in _pick_distribution_fields(extra_schema, limit=2):
            dist = _compute_distribution(field_def, where, params, limit=1)
            if not dist or not dist.get("items"):
                continue
            top = dist["items"][0]
            if top["value"] <= 0:
                continue
            card_metrics.append(
                {
                    "key": dist["key"],
                    "label": f'{dist["label"]}: {top["label"]}',
                    "kind": "count",
                    "value": top["value"],
                    "display": f'{top["value"]:,}'.replace(",", ".") + f" {unit}",
                }
            )
            if len(card_metrics) >= min(2, card_limit):
                break

    distributions: list[dict] = []
    if include_distributions:
        for field_def in _pick_distribution_fields(extra_schema):
            dist = _compute_distribution(field_def, where, params)
            if dist and len(dist.get("items") or []) > 0:
                if len(dist["items"]) > 1 or dist["items"][0]["label"] != "(Không rõ)":
                    distributions.append(dist)

    sub_tables = _compute_sub_table_stats(
        facility_type_id, sub_table_schema, where, params,
    )
    mapped = _compute_mapped_count(where, params)
    total = record_count
    if total is None:
        row = frappe.db.sql(
            f'SELECT COUNT(*) AS cnt FROM "tabDP Facility" f WHERE {where}',
            params,
            as_dict=True,
        )
        total = int(row[0].get("cnt") or 0) if row else 0

    return {
        "record_count": total,
        "mapped_count": mapped,
        "card_metrics": card_metrics,
        "distributions": distributions,
        "sub_tables": sub_tables,
        "entity_kind": "doi_tuong" if unit == "Đối tượng" else "co_so",
    }


def _resolve_facility_type(sector_key: str, type_name: str) -> dict | None:
    rows = frappe.db.sql(
        """
        SELECT name, type_name, sector, extra_schema, sub_table_schema,
               COALESCE(NULLIF(entity_kind, ''), 'co_so') AS entity_kind
        FROM "tabDP Facility Type"
        WHERE sector = %(sector)s AND type_name = %(type_name)s
        LIMIT 1
        """,
        {"sector": sector_key, "type_name": type_name},
        as_dict=True,
    )
    return rows[0] if rows else None


def _load_type_insights(sector_key: str, type_name: str, *, include_distributions: bool = True) -> dict | None:
    ft = _resolve_facility_type(sector_key, type_name)
    if not ft:
        return None
    sk = sector_of_facility_type(ft["name"]) or sector_key
    if not has_sector_perm(sk, "view"):
        return None
    extra_schema = _parse_json(ft.get("extra_schema"), [])
    sub_table_schema = _parse_json(ft.get("sub_table_schema"), [])
    entity_kind = ft.get("entity_kind") or "co_so"
    count_row = frappe.db.sql(
        """
        SELECT COUNT(*) AS cnt
        FROM "tabDP Facility" f
        WHERE f.facility_type = %(ft)s AND f.is_active = 1
        """,
        {"ft": ft["name"]},
        as_dict=True,
    )
    record_count = int(count_row[0].get("cnt") or 0) if count_row else 0
    insights = compute_facility_type_insights(
        ft["name"],
        extra_schema,
        sub_table_schema,
        sector_key=sk,
        record_count=record_count,
        card_limit=8,
        include_distributions=include_distributions,
        entity_kind=entity_kind,
    )
    return {
        "sector_key": sk,
        "type_name": ft["type_name"],
        "facility_type": ft["name"],
        **insights,
    }


@frappe.whitelist()
def get_facility_type_insights(sector_key: str, type_name: str):
    """Chi tiết KPI + biểu đồ phân bổ cho drawer loại cơ sở."""
    from ..setup.ensure_schema import ensure_facility_type_entity_kind_column

    _require_auth()
    require_ward_overview_access()
    ensure_facility_type_entity_kind_column()
    if not sector_key or not type_name:
        frappe.throw("Thiếu sector_key hoặc type_name", frappe.ValidationError)
    if not has_sector_perm(sector_key, "view"):
        frappe.throw("Không có quyền xem lĩnh vực này", frappe.PermissionError)
    result = _load_type_insights(sector_key, type_name, include_distributions=True)
    if not result:
        frappe.throw("Không tìm thấy loại cơ sở", frappe.DoesNotExistError)
    return result


def enrich_types_with_card_metrics(types: list[dict], sector_key: str) -> list[dict]:
    """Gắn card_metrics nhẹ vào danh sách type stats (overview dashboard)."""
    from ..setup.ensure_schema import ensure_facility_type_entity_kind_column

    if not types:
        return types
    ensure_facility_type_entity_kind_column()
    type_names = [t.get("type_name") for t in types if t.get("type_name")]
    if not type_names:
        return types
    ft_rows = frappe.db.sql(
        """
        SELECT name, type_name, extra_schema, sub_table_schema,
               COALESCE(NULLIF(entity_kind, ''), 'co_so') AS entity_kind
        FROM "tabDP Facility Type"
        WHERE sector = %(sector)s AND type_name = ANY(%(names)s::text[])
        """,
        {"sector": sector_key, "names": pg_array_literal(type_names)},
        as_dict=True,
    )
    schema_by_name = {r["type_name"]: r for r in ft_rows}
    out = []
    for t in types:
        item = dict(t)
        count = int(item.get("count") or 0)
        ft = schema_by_name.get(item.get("type_name"))
        entity_kind = (item.get("entity_kind") or (ft or {}).get("entity_kind") or "co_so")
        item["entity_kind"] = entity_kind
        if count <= 0:
            item["card_metrics"] = []
            out.append(item)
            continue
        if not ft:
            item["card_metrics"] = []
            out.append(item)
            continue
        insights = compute_facility_type_insights(
            ft["name"],
            _parse_json(ft.get("extra_schema"), []),
            _parse_json(ft.get("sub_table_schema"), []),
            sector_key=sector_key,
            record_count=count,
            card_limit=3,
            include_distributions=False,
            entity_kind=entity_kind,
        )
        item["card_metrics"] = insights.get("card_metrics") or []
        out.append(item)
    return out
