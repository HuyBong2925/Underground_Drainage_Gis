# -*- coding: utf-8 -*-
"""
Dashboard Chart Builder — CRUD cấu hình biểu đồ + tính dữ liệu.

Nguồn dữ liệu (source):
  - 'facility'  : nhóm theo trường của DP Facility (cột gốc hoặc extra_data JSON)
  - 'sub_table' : nhóm theo cột của 1 bảng con (DP Facility Sub Row, theo sub_table_key)

Bảng dữ liệu được tạo trực tiếp bằng psql (tabDP Dashboard Chart) nên dùng frappe.db.sql.
"""
import json
import frappe

from .facilities import _require_auth, _now, _new_name, _parse_json
from .permissions import (
    has_sector_perm, require_sector_perm, allowed_sector_keys,
    sector_of_facility_type, is_dp_admin,
)

# Cột gốc trên tabDP Facility cho phép nhóm trực tiếp
_CORE_FACILITY_COLUMNS = {"facility_type", "ward", "is_active", "manager_name"}
_CORE_NUMERIC_COLUMNS = {"latitude", "longitude", "altitude"}


def _chart_to_dict(r):
    return {
        "name": r.get("name"), "sector": r.get("sector"), "title": r.get("title"),
        "chart_type": r.get("chart_type"), "source": r.get("source") or "facility",
        "facility_type": r.get("facility_type"), "sub_table_key": r.get("sub_table_key"),
        "group_by": r.get("group_by"), "metric": r.get("metric") or "count",
        "metric_field": r.get("metric_field"),
        "filters": _parse_json(r.get("filters"), {}),
        "color": r.get("color"), "order_idx": r.get("order_idx") or 0,
        "extra_config": _parse_json(r.get("extra_config"), {}),
    }


@frappe.whitelist()
def list_charts(sector=None):
    _require_auth()
    where = ["1=1"]
    params = {}
    if sector:
        if not has_sector_perm(sector, "view"):
            return []
        where.append("sector = %(sector)s")
        params["sector"] = sector
    elif not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return []
        where.append("sector = ANY(%(allowed)s::text[])")
        params["allowed"] = "{" + ",".join('"%s"' % s.replace('"', '""') for s in allowed) + "}"
    rows = frappe.db.sql(
        f'SELECT * FROM "tabDP Dashboard Chart" WHERE {" AND ".join(where)} ORDER BY order_idx, creation',
        params, as_dict=True,
    )
    return [_chart_to_dict(r) for r in rows]


@frappe.whitelist(methods=["POST"])
def save_chart(data):
    _require_auth()
    if isinstance(data, str):
        data = json.loads(data)

    sector = (data.get("sector") or "").strip()
    if not sector:
        frappe.throw("Thiếu sector")
    require_sector_perm(sector, "edit")
    title = (data.get("title") or "").strip()
    if not title:
        frappe.throw("Tên biểu đồ không được trống")
    name = data.get("name")
    dup_sql = (
        'SELECT name FROM "tabDP Dashboard Chart" '
        "WHERE sector = %(sector)s AND LOWER(TRIM(title)) = LOWER(%(title)s)"
    )
    dup_params = {"sector": sector, "title": title}
    if name:
        dup_sql += " AND name <> %(name)s"
        dup_params["name"] = name
    if frappe.db.sql(dup_sql + " LIMIT 1", dup_params):
        frappe.throw("Tên biểu đồ đã tồn tại trong lĩnh vực này")
    if not (data.get("group_by") or "").strip():
        frappe.throw("Phải chọn trường để nhóm")
    metric = data.get("metric") or "count"
    if metric in ("sum", "avg") and not (data.get("metric_field") or "").strip():
        frappe.throw("Phép Tổng/Trung bình cần chọn trường số")

    params = {
        "sector": sector,
        "title": title,
        "chart_type": data.get("chart_type") or "bar",
        "source": data.get("source") or "facility",
        "facility_type": data.get("facility_type") or None,
        "sub_table_key": data.get("sub_table_key") or None,
        "group_by": data.get("group_by").strip(),
        "metric": metric,
        "metric_field": data.get("metric_field") or None,
        "filters": json.dumps(data.get("filters") or {}, ensure_ascii=False),
        "color": data.get("color") or "#2196F3",
        "order_idx": int(data.get("order_idx") or 0),
        "extra_config": json.dumps(data.get("extra_config") or {}, ensure_ascii=False),
        "now": _now(), "user": frappe.session.user,
    }
    exists = name and frappe.db.sql(
        'SELECT name FROM "tabDP Dashboard Chart" WHERE name = %(n)s', {"n": name})
    if exists:
        frappe.db.sql(
            """UPDATE "tabDP Dashboard Chart" SET
                sector=%(sector)s, title=%(title)s, chart_type=%(chart_type)s, source=%(source)s,
                facility_type=%(facility_type)s, sub_table_key=%(sub_table_key)s,
                group_by=%(group_by)s, metric=%(metric)s, metric_field=%(metric_field)s,
                filters=%(filters)s, color=%(color)s, order_idx=%(order_idx)s,
                extra_config=%(extra_config)s, modified=%(now)s, modified_by=%(user)s
               WHERE name=%(name)s""",
            {**params, "name": name})
        frappe.db.commit()
        return {"name": name, "action": "updated"}
    new_name = _new_name("DP-CH")
    frappe.db.sql(
        """INSERT INTO "tabDP Dashboard Chart"
           (name, creation, modified, modified_by, owner, docstatus, idx,
            sector, title, chart_type, source, facility_type, sub_table_key,
            group_by, metric, metric_field, filters, color, order_idx, extra_config)
           VALUES (%(name)s,%(now)s,%(now)s,%(user)s,%(user)s,0,0,
            %(sector)s,%(title)s,%(chart_type)s,%(source)s,%(facility_type)s,%(sub_table_key)s,
            %(group_by)s,%(metric)s,%(metric_field)s,%(filters)s,%(color)s,%(order_idx)s,%(extra_config)s)""",
        {**params, "name": new_name})
    frappe.db.commit()
    return {"name": new_name, "action": "created"}


@frappe.whitelist(methods=["POST"])
def delete_chart(name):
    _require_auth()
    row = frappe.db.sql('SELECT sector FROM "tabDP Dashboard Chart" WHERE name=%(n)s', {"n": name}, as_dict=True)
    if not row:
        frappe.throw("Không tìm thấy biểu đồ")
    require_sector_perm(row[0]["sector"], "edit")
    frappe.db.sql('DELETE FROM "tabDP Dashboard Chart" WHERE name=%(n)s', {"n": name})
    frappe.db.commit()
    return {"ok": True}


# ─── Tính dữ liệu biểu đồ ────────────────────────────────────────────────────

_LABEL_MAP_ACTIVE = {"1": "Hoạt động", "0": "Ngừng", "true": "Hoạt động", "false": "Ngừng"}


def _safe_key(k):
    """Chỉ chấp nhận định danh an toàn (chống injection vào tên cột / JSON path)."""
    return isinstance(k, str) and k and k.replace("_", "").isalnum()


def _facility_label_map():
    rows = frappe.db.sql('SELECT name, type_name FROM "tabDP Facility Type"', as_dict=True)
    return {r["name"]: r["type_name"] for r in rows}


@frappe.whitelist()
def get_chart_data(name):
    _require_auth()
    rows = frappe.db.sql('SELECT * FROM "tabDP Dashboard Chart" WHERE name=%(n)s', {"n": name}, as_dict=True)
    if not rows:
        return None
    cfg = _chart_to_dict(rows[0])
    if cfg["sector"] and not has_sector_perm(cfg["sector"], "view"):
        return None

    source = cfg["source"]
    group_by = cfg["group_by"]
    metric = cfg["metric"]
    metric_field = cfg["metric_field"]
    filters = cfg.get("filters") or {}

    if not _safe_key(group_by):
        # group_by có thể là cột gốc (đã nằm trong _CORE)
        if group_by not in _CORE_FACILITY_COLUMNS:
            return {**_chart_meta(cfg), "labels": [], "values": []}

    if source == "sub_table":
        labels, values = _aggregate_sub_table(cfg, group_by, metric, metric_field, filters)
    else:
        labels, values = _aggregate_facility(cfg, group_by, metric, metric_field, filters)

    return {**_chart_meta(cfg), "labels": labels, "values": values}


@frappe.whitelist()
def preview_chart_data(config):
    """Tính dữ liệu cho 1 cấu hình CHƯA lưu (dùng cho live preview trong dialog)."""
    _require_auth()
    if isinstance(config, str):
        config = json.loads(config)
    cfg = {
        "name": "_preview", "sector": config.get("sector") or "",
        "title": config.get("title") or "", "chart_type": config.get("chart_type") or "bar",
        "color": config.get("color"), "source": config.get("source") or "facility",
        "facility_type": config.get("facility_type") or None,
        "sub_table_key": config.get("sub_table_key") or None,
        "group_by": config.get("group_by") or "", "metric": config.get("metric") or "count",
        "metric_field": config.get("metric_field") or None,
        "filters": config.get("filters") or {},
        "extra_config": config.get("extra_config") or {},
    }
    if cfg["sector"] and not has_sector_perm(cfg["sector"], "view"):
        return {**_chart_meta(cfg), "labels": [], "values": []}
    gb = cfg["group_by"]
    if not gb or (not _safe_key(gb) and gb not in _CORE_FACILITY_COLUMNS):
        return {**_chart_meta(cfg), "labels": [], "values": []}
    if cfg["source"] == "sub_table":
        labels, values = _aggregate_sub_table(cfg, gb, cfg["metric"], cfg["metric_field"], cfg["filters"])
    else:
        labels, values = _aggregate_facility(cfg, gb, cfg["metric"], cfg["metric_field"], cfg["filters"])
    return {**_chart_meta(cfg), "labels": labels, "values": values}


def _walk_schema_fields(nodes, out=None):
    """Duyệt extra_schema / columns / sub_tables để lấy field defs phẳng."""
    if out is None:
        out = []
    for node in nodes or []:
        if not isinstance(node, dict):
            continue
        key = (node.get("key") or "").strip()
        if key and node.get("field_type"):
            out.append(node)
        cols = node.get("columns")
        if cols:
            _walk_schema_fields(cols, out)
        nested = node.get("sub_tables")
        if nested:
            for st in nested:
                if isinstance(st, dict):
                    _walk_schema_fields(st.get("columns") or [], out)
                    _walk_schema_fields(st.get("sub_tables") or [], out)
    return out


def _find_sub_table(nodes, sub_key):
    for node in nodes or []:
        if not isinstance(node, dict):
            continue
        if (node.get("key") or "").strip() == sub_key:
            return node
        found = _find_sub_table(node.get("sub_tables") or [], sub_key)
        if found:
            return found
    return None


def _resolve_value_unit(cfg):
    """Ưu tiên đơn vị nhập tay (extra_config.value_unit), sau đó lấy từ trường số tham chiếu."""
    extra = cfg.get("extra_config") or {}
    if isinstance(extra, str):
        extra = _parse_json(extra, {})
    manual = (extra.get("value_unit") or extra.get("unit") or "").strip()
    if manual:
        return manual

    metric = cfg.get("metric") or "count"
    if metric == "count":
        return ""

    field_key = (cfg.get("metric_field") or "").strip()
    if not field_key or not _safe_key(field_key):
        return ""

    params = {}
    where = ["1=1"]
    if cfg.get("facility_type"):
        where.append("name = %(ft)s")
        params["ft"] = cfg["facility_type"]
    elif cfg.get("sector"):
        where.append("sector = %(sector)s")
        params["sector"] = cfg["sector"]
    else:
        return ""

    rows = frappe.db.sql(
        f"""
        SELECT extra_schema, sub_table_schema
        FROM "tabDP Facility Type"
        WHERE {" AND ".join(where)}
        """,
        params,
        as_dict=True,
    )
    source = cfg.get("source") or "facility"
    sub_key = (cfg.get("sub_table_key") or "").strip()
    for row in rows:
        if source == "sub_table" and sub_key:
            st = _find_sub_table(_parse_json(row.get("sub_table_schema"), []), sub_key)
            cols = (st.get("columns") if st else None) or []
            for col in cols:
                if (col.get("key") or "").strip() == field_key:
                    return (col.get("number_unit") or col.get("count_unit") or "").strip()
        else:
            for col in _walk_schema_fields(_parse_json(row.get("extra_schema"), [])):
                if (col.get("key") or "").strip() == field_key:
                    return (col.get("number_unit") or col.get("count_unit") or "").strip()
    return ""


def _chart_meta(cfg):
    return {
        "name": cfg["name"],
        "title": cfg["title"],
        "chart_type": cfg["chart_type"],
        "color": cfg.get("color"),
        "value_unit": _resolve_value_unit(cfg),
    }


def _metric_expr(metric, field_sql):
    if metric == "count":
        return "COUNT(*)"
    if metric == "sum":
        return f"COALESCE(SUM(({field_sql})::numeric), 0)"
    if metric == "avg":
        return f"COALESCE(AVG(({field_sql})::numeric), 0)"
    return "COUNT(*)"


def _aggregate_facility(cfg, group_by, metric, metric_field, filters):
    params = {}
    where = ["1=1"]
    # Phạm vi sector
    if cfg["sector"]:
        where.append('f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)')
        params["sector"] = cfg["sector"]
    if cfg.get("facility_type"):
        where.append("f.facility_type = %(ft)s")
        params["ft"] = cfg["facility_type"]

    # Biểu thức nhóm
    if group_by in _CORE_FACILITY_COLUMNS:
        group_sql = f'f."{group_by}"::text'
    else:
        group_sql = f"f.extra_data->>'{group_by}'"

    # Biểu thức metric
    if metric in ("sum", "avg") and metric_field:
        if not _safe_key(metric_field):
            return [], []
        if metric_field in _CORE_NUMERIC_COLUMNS:
            field_sql = f'f."{metric_field}"'
        else:
            field_sql = f"NULLIF(f.extra_data->>'{metric_field}', '')"
    else:
        field_sql = "1"

    # Bộ lọc thêm: {field: value}
    for i, (k, v) in enumerate(filters.items()):
        if v in (None, "", []) or not _safe_key(k):
            continue
        pk = f"flt_{i}"
        if k in _CORE_FACILITY_COLUMNS:
            where.append(f'f."{k}"::text = %({pk})s')
        else:
            where.append(f"f.extra_data->>'{k}' = %({pk})s")
        params[pk] = str(v)

    rows = frappe.db.sql(
        f"""
        SELECT COALESCE(NULLIF({group_sql}, ''), '(Không có)') AS label,
               {_metric_expr(metric, field_sql)} AS value
        FROM "tabDP Facility" f
        WHERE {" AND ".join(where)}
        GROUP BY 1 ORDER BY value DESC LIMIT 30
        """,
        params, as_dict=True,
    )
    return _finalize(group_by, rows)


def _aggregate_sub_table(cfg, group_by, metric, metric_field, filters):
    """Nhóm theo cột của bảng con. sub_table_key khớp theo hậu tố để gồm cả dòng lồng."""
    params = {}
    where = ["1=1"]
    sub_key = cfg.get("sub_table_key") or ""
    if not sub_key:
        return [], []
    # khớp cả bảng con cấp 1 (=key) lẫn lồng (...::key)
    where.append("(sr.sub_table_key = %(k)s OR sr.sub_table_key LIKE %(ksuf)s)")
    params["k"] = sub_key
    params["ksuf"] = f"%::{sub_key}"
    if cfg["sector"]:
        where.append('f.facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)')
        params["sector"] = cfg["sector"]
    if cfg.get("facility_type"):
        where.append("f.facility_type = %(ft)s")
        params["ft"] = cfg["facility_type"]

    group_sql = f"sr.row_data->>'{group_by}'"
    if metric in ("sum", "avg") and metric_field:
        if not _safe_key(metric_field):
            return [], []
        field_sql = f"NULLIF(sr.row_data->>'{metric_field}', '')"
    else:
        field_sql = "1"

    for i, (k, v) in enumerate(filters.items()):
        if v in (None, "", []) or not _safe_key(k):
            continue
        pk = f"flt_{i}"
        where.append(f"sr.row_data->>'{k}' = %({pk})s")
        params[pk] = str(v)

    rows = frappe.db.sql(
        f"""
        SELECT COALESCE(NULLIF({group_sql}, ''), '(Không có)') AS label,
               {_metric_expr(metric, field_sql)} AS value
        FROM "tabDP Facility Sub Row" sr
        JOIN "tabDP Facility" f ON f.name = sr.facility
        WHERE {" AND ".join(where)}
        GROUP BY 1 ORDER BY value DESC LIMIT 30
        """,
        params, as_dict=True,
    )
    return _finalize(group_by, rows)


def _finalize(group_by, rows):
    type_map = _facility_label_map() if group_by == "facility_type" else None
    labels, values = [], []
    for r in rows:
        lbl = r["label"]
        if group_by == "is_active":
            lbl = _LABEL_MAP_ACTIVE.get(str(lbl).lower(), lbl)
        elif type_map and lbl in type_map:
            lbl = type_map[lbl]
        labels.append(str(lbl))
        values.append(float(r["value"]) if r["value"] is not None else 0)
    return labels, values
