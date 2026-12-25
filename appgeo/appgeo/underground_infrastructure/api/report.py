"""
appgeo/underground_infrastructure/api/report.py
Báo cáo Thống kê Thoát nước Đô thị — R03 → R10
PostgreSQL-compatible (bimspace-bench / Frappe)
"""

import frappe
from frappe.utils import nowdate, add_days, getdate, now_datetime
from appgeo.underground_infrastructure.api.users import check_infrastructure_access, get_allowed_infrastructure_types
from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES
from appgeo.underground_infrastructure.permissions import require_permission


# ─── CONSTANTS ────────────────────────────────────────────────────────────────

CLOSED_WO_STATUSES = ("'Closed'", "'Accepted Completed'")
BLOCKED_CONDITIONS = ("'Partially Blocked'", "'Severely Blocked'", "'Emergency'")

SLA_HOURS = {"Emergency": 4, "High": 24, "Normal": 72}

CACHE_TTL = {
    "asset_status": 300,
    "incident": 180,
    "inspection": 180,
    "plan_progress": 120,
    "work_order": 120,
    "unit_performance": 180,
    "zone_analysis": 300,
    "periodic": 300,
}

LATEST_INS_CTE = """
    WITH latest_ins AS (
        SELECT dia.asset as drainage_asset,
               di.condition_level,
               di.blockage_percent,
               di.inspection_date
        FROM `tabUnderground Inspection Asset` dia
        INNER JOIN `tabUnderground Inspection` di ON di.name = dia.parent
        WHERE di.inspection_date = (
            SELECT MAX(di2.inspection_date)
            FROM `tabUnderground Inspection` di2
            INNER JOIN `tabUnderground Inspection Asset` dia2 ON dia2.parent = di2.name
            WHERE dia2.asset = dia.asset
        )
    )
"""


# ─── HELPERS ──────────────────────────────────────────────────────────────────

def _safe_rate(numerator, denominator):
    if not denominator:
        return 0.0
    return round(float(numerator or 0) / float(denominator) * 100, 1)


def _validate_dates(from_date=None, to_date=None):
    today = nowdate()
    if not from_date:
        fd = getdate(add_days(today, -90))
    else:
        try:
            fd = getdate(from_date)
        except Exception:
            frappe.throw(f"from_date không hợp lệ: {from_date}")
    if not to_date:
        td = getdate(today)
    else:
        try:
            td = getdate(to_date)
        except Exception:
            frappe.throw(f"to_date không hợp lệ: {to_date}")
    if fd > td:
        frappe.throw("from_date không được lớn hơn to_date")
    return str(fd) + " 00:00:00", str(td) + " 23:59:59"


def _auto_granularity(from_dt_str, to_dt_str):
    from datetime import datetime
    fd = datetime.strptime(from_dt_str[:10], "%Y-%m-%d")
    td = datetime.strptime(to_dt_str[:10], "%Y-%m-%d")
    delta = (td - fd).days
    if delta <= 31:
        return "DATE(DT_FIELD)::text", "day"
    elif delta <= 90:
        return "TO_CHAR(DT_FIELD, 'IYYY-IW')", "week"
    else:
        return "TO_CHAR(DT_FIELD, 'YYYY-MM')", "month"


def _make_cache_key(prefix, **kwargs):
    parts = [prefix]
    for k, v in sorted(kwargs.items()):
        parts.append(f"{k}={v or ''}")
    return "_".join(parts)


def _infra_cache_tag(infrastructure_type):
    """Cache-key tag cho infrastructure_type. Khi rỗng ("Tất cả"), loại hạ tầng
    thực tế phụ thuộc quyền user hiện tại — phải đưa vào key để tránh 2 user
    khác quyền đọc nhầm cache của nhau khi cùng gọi filter "Tất cả"."""
    if infrastructure_type:
        return infrastructure_type
    return "ALL~" + "_".join(sorted(get_allowed_infrastructure_types()))


def _build_da_where(area=None, management_unit=None, alias="da"):
    conditions, values = [], {}
    if area:
        conditions.append(f"{alias}.area_code = %(area)s")
        values["area"] = area
    if management_unit:
        conditions.append(f"{alias}.management_units_id = %(management_unit)s")
        values["management_unit"] = management_unit
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    return where, values


# ─── R03: Asset Status Report ────────────────────────────────────────────────

def _get_generic_asset_status(infrastructure_type, area=None, management_unit=None):
    """Báo cáo trạng thái tài sản cho các loại hạ tầng KHÔNG có breakdown
    cột-theo-subtype viết tay riêng (như DRAINAGE/WATER_SUPPLY) — tự lấy danh
    sách asset_subtype đã seed trong Underground GIS Layer của loại này và
    đếm động, không cần thêm code mỗi khi có loại hạ tầng mới."""
    cache_key = _make_cache_key(
        "report_asset_status_generic", infrastructure_type=infrastructure_type,
        area=area, management_unit=management_unit)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    da_where, values = _build_da_where(area, management_unit)
    values["infrastructure_type"] = infrastructure_type

    subtypes = frappe.get_all(
        "Underground GIS Layer",
        filters={"infrastructure_type": infrastructure_type, "is_active": 1},
        pluck="asset_subtype",
    )

    subtype_cols = []
    for i, subtype in enumerate(subtypes):
        param_key = f"subtype_{i}"
        values[param_key] = subtype
        col_name = _slugify_subtype(subtype)
        subtype_cols.append(f"SUM(CASE WHEN da.asset_subtype = %({param_key})s THEN 1 ELSE 0 END) AS \"{col_name}\"")
    subtype_cols_sql = (",\n            " + ",\n            ".join(subtype_cols)) if subtype_cols else ""

    rows = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT
            da.area_code,
            a.area_name,
            COUNT(*) AS total_assets{subtype_cols_sql},
            SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
                THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN li.condition_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN li.condition_level = 'Needs Cleaning' THEN 1 ELSE 0 END) AS needs_cleaning,
            SUM(CASE WHEN li.condition_level = 'Normal' THEN 1 ELSE 0 END) AS normal_count
        FROM `tabUnderground Asset` da
        LEFT JOIN latest_ins li ON li.drainage_asset = da.name
        LEFT JOIN `tabArea` a ON a.area_code = da.area_code
        WHERE da.is_active = 1
        AND da.infrastructure_type = %(infrastructure_type)s
        {da_where}
        GROUP BY da.area_code, a.area_name
        ORDER BY blocked_count DESC NULLS LAST
    """, values, as_dict=True)

    for r in rows:
        total = r.get("total_assets") or 0
        blocked = r.get("blocked_count") or 0
        r["blocked_rate"] = _safe_rate(blocked, total)
        r["availability_rate"] = _safe_rate(total - blocked, total)

    summary = _build_asset_summary(rows)
    result = {"by_area": rows, "summary": summary}
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["asset_status"])
    return result


def _slugify_subtype(subtype):
    return subtype.lower().replace(" ", "_").replace("/", "_")


@frappe.whitelist()
def get_asset_status_report(area=None, management_unit=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    if infrastructure_type == "WATER_SUPPLY":
        return _get_water_supply_asset_status(area, management_unit)
    if infrastructure_type == "DRAINAGE":
        return _get_drainage_asset_status(area, management_unit)
    if infrastructure_type:
        return _get_generic_asset_status(infrastructure_type, area, management_unit)

    allowed = set(get_allowed_infrastructure_types())
    empty_single = {"by_area": [], "summary": {"total_areas": 0, "total_assets": 0, "highest_risk_area": None, "avg_blocked_rate": 0.0}}
    return {
        t["code"].lower(): (
            empty_single if t["code"] not in allowed
            else _get_drainage_asset_status(area, management_unit) if t["code"] == "DRAINAGE"
            else _get_water_supply_asset_status(area, management_unit) if t["code"] == "WATER_SUPPLY"
            else _get_generic_asset_status(t["code"], area, management_unit)
        )
        for t in INFRASTRUCTURE_TYPES
    }


def _get_drainage_asset_status(area=None, management_unit=None):
    cache_key = _make_cache_key(
        "report_asset_status_drainage", area=area, management_unit=management_unit)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    da_where, values = _build_da_where(area, management_unit)

    rows = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT
            da.area_code,
            a.area_name,
            COUNT(*) AS total_assets,
            SUM(CASE WHEN da.asset_subtype = 'Drain Pipe' THEN 1 ELSE 0 END) AS drain_pipe,
            SUM(CASE WHEN da.asset_subtype = 'Catch Basin' THEN 1 ELSE 0 END) AS catch_basin,
            SUM(CASE WHEN da.asset_subtype = 'Drain Inlet' THEN 1 ELSE 0 END) AS drain_inlet,
            SUM(CASE WHEN da.asset_subtype = 'Drainage Channel' THEN 1 ELSE 0 END) AS drainage_channel,
            SUM(CASE WHEN da.asset_subtype = 'Drainage Outfall' THEN 1 ELSE 0 END) AS drainage_outfall,
            SUM(CASE WHEN da.asset_subtype = 'Retention Pond' THEN 1 ELSE 0 END) AS retention_pond,
            SUM(CASE WHEN da.asset_subtype = 'Pumping Station' THEN 1 ELSE 0 END) AS pumping_station,
            SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
                THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN li.condition_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN li.condition_level = 'Needs Cleaning' THEN 1 ELSE 0 END) AS needs_cleaning,
            SUM(CASE WHEN li.condition_level = 'Normal' THEN 1 ELSE 0 END) AS normal_count
        FROM `tabUnderground Asset` da
        LEFT JOIN latest_ins li ON li.drainage_asset = da.name
        LEFT JOIN `tabArea` a ON a.area_code = da.area_code
        WHERE da.is_active = 1
        AND da.infrastructure_type = 'DRAINAGE'
        {da_where}
        GROUP BY da.area_code, a.area_name
        ORDER BY blocked_count DESC NULLS LAST
    """, values, as_dict=True)

    for r in rows:
        total = r.get("total_assets") or 0
        blocked = r.get("blocked_count") or 0
        r["blocked_rate"] = _safe_rate(blocked, total)
        r["availability_rate"] = _safe_rate(total - blocked, total)

    summary = _build_asset_summary(rows)
    result = {"by_area": rows, "summary": summary}
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["asset_status"])
    return result


def _get_water_supply_asset_status(area=None, management_unit=None):
    cache_key = _make_cache_key(
        "report_asset_status_water_supply", area=area, management_unit=management_unit)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    da_where, values = _build_da_where(area, management_unit, alias="wsa")

    rows = frappe.db.sql(f"""
        WITH latest_ins AS (
            SELECT dia.asset AS water_supply_asset,
                   di.condition_level,
                   di.blockage_percent,
                   di.inspection_date
            FROM `tabUnderground Inspection Asset` dia
            INNER JOIN `tabUnderground Inspection` di ON di.name = dia.parent
            WHERE dia.asset IS NOT NULL
            AND di.inspection_date = (
                SELECT MAX(di2.inspection_date)
                FROM `tabUnderground Inspection` di2
                INNER JOIN `tabUnderground Inspection Asset` dia2 ON dia2.parent = di2.name
                WHERE dia2.asset = dia.asset
            )
        )
        SELECT
            wsa.area_code,
            a.area_name,
            COUNT(*) AS total_assets,
            SUM(CASE WHEN wsa.asset_subtype = 'Water Pipe' THEN 1 ELSE 0 END) AS water_pipe,
            SUM(CASE WHEN wsa.asset_subtype = 'Water Valve' THEN 1 ELSE 0 END) AS water_valve,
            SUM(CASE WHEN wsa.asset_subtype = 'Water Hydrant' THEN 1 ELSE 0 END) AS water_hydrant,
            SUM(CASE WHEN wsa.asset_subtype = 'Air Valve' THEN 1 ELSE 0 END) AS air_valve,
            SUM(CASE WHEN wsa.asset_subtype = 'PRV Valve' THEN 1 ELSE 0 END) AS prv_valve,
            SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
                THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN li.condition_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN li.condition_level = 'Needs Cleaning' THEN 1 ELSE 0 END) AS needs_cleaning,
            SUM(CASE WHEN li.condition_level = 'Normal' THEN 1 ELSE 0 END) AS normal_count
        FROM `tabUnderground Asset` wsa
        LEFT JOIN latest_ins li ON li.water_supply_asset = wsa.name
        LEFT JOIN `tabArea` a ON a.area_code = wsa.area_code
        WHERE wsa.is_active = 1
        AND wsa.infrastructure_type = 'WATER_SUPPLY'
        {da_where}
        GROUP BY wsa.area_code, a.area_name
        ORDER BY blocked_count DESC NULLS LAST
    """, values, as_dict=True)

    for r in rows:
        total = r.get("total_assets") or 0
        blocked = r.get("blocked_count") or 0
        r["blocked_rate"] = _safe_rate(blocked, total)
        r["availability_rate"] = _safe_rate(total - blocked, total)

    summary = _build_asset_summary(rows)
    result = {"by_area": rows, "summary": summary}
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["asset_status"])
    return result


def _build_asset_summary(rows):
    if not rows:
        return {
            "total_areas": 0, "total_assets": 0,
            "highest_risk_area": None, "avg_blocked_rate": 0.0,
        }
    total_assets = sum(r.get("total_assets") or 0 for r in rows)
    highest = max(rows, key=lambda r: r.get("blocked_count") or 0, default=None)
    avg_rate = round(
        sum(r.get("blocked_rate") or 0 for r in rows) / len(rows), 1
    ) if rows else 0.0
    return {
        "total_areas": len(rows),
        "total_assets": total_assets,
        "highest_risk_area": highest.get("area_code") if highest else None,
        "avg_blocked_rate": avg_rate,
    }


# ─── R04: Incident Report ───────────────────────────────────────────────────

@frappe.whitelist()
def get_incident_report(from_date=None, to_date=None, area=None,
                         management_unit=None, incident_level=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_incident",
        from_dt=from_dt, to_dt=to_dt, area=area,
        management_unit=management_unit, incident_level=incident_level,
        infrastructure_type=_infra_cache_tag(infrastructure_type),
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        empty = {
            "summary": {"total_incidents": 0, "emergency_count": 0, "open_count": 0, "flood_count": 0, "avg_resolution_hours": 0, "on_time_rate": 0},
            "trend": {"labels": [], "values": [], "group_by": "day"},
            "by_level": {"labels": [], "values": []},
            "by_type": [], "by_source": [], "by_area": [],
        }
        return empty

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if incident_level:
        extra_cond += " AND inc.incident_level = %(incident_level)s"
        values["incident_level"] = incident_level
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    extra_cond += f" AND inc.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    summary_row = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN inc.incident_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN inc.status NOT IN ('Resolved','Closed','Cancelled') THEN 1 ELSE 0 END) AS open_count,
            SUM(CASE WHEN inc.flooding_confirmed = 1 THEN 1 ELSE 0 END) AS flood_count
        FROM `tabUnderground Incident` inc
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
    """, values, as_dict=True)[0]

    resolution_stats = frappe.db.sql(f"""
        SELECT
            AVG(EXTRACT(EPOCH FROM (inc.resolved_datetime - inc.incident_datetime)) / 3600.0) AS avg_resolution_hours,
            COUNT(*) AS total_resolved,
            SUM(CASE
                WHEN inc.incident_level = 'Emergency'
                    AND EXTRACT(EPOCH FROM (inc.resolved_datetime - inc.incident_datetime)) / 3600.0 <= 4 THEN 1
                WHEN inc.incident_level = 'High'
                    AND EXTRACT(EPOCH FROM (inc.resolved_datetime - inc.incident_datetime)) / 3600.0 <= 24 THEN 1
                WHEN inc.incident_level = 'Normal'
                    AND EXTRACT(EPOCH FROM (inc.resolved_datetime - inc.incident_datetime)) / 3600.0 <= 72 THEN 1
                ELSE 0
            END) AS on_time_count
        FROM `tabUnderground Incident` inc
        WHERE inc.status IN ('Resolved', 'Closed')
        AND inc.resolved_datetime IS NOT NULL
        AND inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
    """, values, as_dict=True)[0]

    on_time_rate = _safe_rate(
        resolution_stats.get("on_time_count") or 0,
        resolution_stats.get("total_resolved") or 0,
    )

    date_expr, group_by = _auto_granularity(from_dt, to_dt)
    trend_expr = date_expr.replace("DT_FIELD", "inc.incident_datetime")
    trend_rows = frappe.db.sql(f"""
        SELECT {trend_expr} AS period, COUNT(*) AS count
        FROM `tabUnderground Incident` inc
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        GROUP BY period ORDER BY period ASC
    """, values, as_dict=True)

    level_rows = frappe.db.sql(f"""
        SELECT incident_level, COUNT(*) AS count
        FROM `tabUnderground Incident` inc
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        GROUP BY incident_level ORDER BY count DESC
    """, values, as_dict=True)

    type_rows = frappe.db.sql(f"""
        SELECT inc.incident_type,
               COALESCE(dit.display_name_vi, inc.incident_type) AS incident_type_name,
               COUNT(*) AS count
        FROM `tabUnderground Incident` inc
        LEFT JOIN `tabDrain Incident Type` dit ON dit.name = inc.incident_type
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND inc.incident_type IS NOT NULL
        {extra_cond}
        GROUP BY inc.incident_type, dit.display_name_vi ORDER BY count DESC LIMIT 13
    """, values, as_dict=True)
    total = summary_row.get("total") or 1
    for r in type_rows:
        r["pct"] = _safe_rate(r.get("count") or 0, total)

    source_rows = frappe.db.sql(f"""
        SELECT inc.incident_source,
               COALESCE(isrc.display_name_vi, inc.incident_source) AS incident_source_name,
               COUNT(*) AS count
        FROM `tabUnderground Incident` inc
        LEFT JOIN `tabDrain Incident Source` isrc ON isrc.name = inc.incident_source
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND inc.incident_source IS NOT NULL
        {extra_cond}
        GROUP BY inc.incident_source, isrc.display_name_vi ORDER BY count DESC
    """, values, as_dict=True)
    for r in source_rows:
        r["pct"] = _safe_rate(r.get("count") or 0, total)

    area_rows = frappe.db.sql(f"""
        SELECT
            da.area_code AS area,
            COALESCE(a.area_name, da.area_code) AS area_name,
            COUNT(DISTINCT inc.name) AS count,
            SUM(CASE WHEN inc.incident_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count
        FROM `tabUnderground Incident` inc
        LEFT JOIN `tabUnderground Incident Asset` dia ON dia.parent = inc.name
        LEFT JOIN `tabUnderground Asset` da ON da.name = dia.asset
        LEFT JOIN `tabArea` a ON a.area_code = da.area_code
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND da.area_code IS NOT NULL
        {extra_cond}
        GROUP BY da.area_code, a.area_name
        ORDER BY count DESC LIMIT 10
    """, values, as_dict=True)

    result = {
        "summary": {
            "total_incidents": summary_row.get("total") or 0,
            "emergency_count": summary_row.get("emergency_count") or 0,
            "open_count": summary_row.get("open_count") or 0,
            "flood_count": summary_row.get("flood_count") or 0,
            "avg_resolution_hours": round(float(resolution_stats.get("avg_resolution_hours") or 0), 1),
            "on_time_rate": on_time_rate,
        },
        "trend": {
            "labels": [str(r.get("period") or "") for r in trend_rows],
            "values": [r.get("count") or 0 for r in trend_rows],
            "group_by": group_by,
        },
        "by_level": {
            "labels": [r.get("incident_level") or "Không xác định" for r in level_rows],
            "values": [r.get("count") or 0 for r in level_rows],
        },
        "by_type": type_rows,
        "by_source": source_rows,
        "by_area": area_rows,
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["incident"])
    return result


# ─── R05: Inspection Report ─────────────────────────────────────────────────

@frappe.whitelist()
def get_inspection_report(from_date=None, to_date=None, area=None, management_unit=None, infrastructure_type=None):
    """
    R05 — Kết quả kiểm tra thoát nước / cấp nước.
    URL: GET /api/method/appgeo.underground_infrastructure.api.report.get_inspection_report
    infrastructure_type: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE' | None (None = tất cả)
    """
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_inspection",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
        infrastructure_type=_infra_cache_tag(infrastructure_type),
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    infra_cond = ""
    if infrastructure_type:
        infra_cond = " AND di.infrastructure_type = %(infrastructure_type)s"
        values["infrastructure_type"] = infrastructure_type

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    infra_asset_cond = f"AND da.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    date_expr, group_by = _auto_granularity(from_dt, to_dt)
    trend_expr = date_expr.replace("DT_FIELD", "di.inspection_date")
    trend_rows = frappe.db.sql(f"""
        SELECT {trend_expr} AS period, COUNT(*) AS count
        FROM `tabUnderground Inspection` di
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        {infra_cond}
        GROUP BY period ORDER BY period ASC
    """, values, as_dict=True)

    condition_rows = frappe.db.sql(f"""
        SELECT di.condition_level, COUNT(*) AS count
        FROM `tabUnderground Inspection` di
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND di.condition_level IS NOT NULL
        {infra_cond}
        GROUP BY di.condition_level ORDER BY count DESC
    """, values, as_dict=True)

    total_inspections = frappe.db.sql(f"""
        SELECT COUNT(*) FROM `tabUnderground Inspection` di
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        {infra_cond}
    """, values)[0][0] or 0

    total_managed = frappe.db.sql(f"""
        SELECT COUNT(*) FROM `tabUnderground Asset` da WHERE da.is_active = 1 {infra_asset_cond}
    """, values)[0][0] or 0

    assets_inspected = frappe.db.sql(f"""
        SELECT COUNT(DISTINCT dia.asset)
        FROM `tabUnderground Inspection Asset` dia
        JOIN `tabUnderground Inspection` di ON di.name = dia.parent
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND dia.asset IS NOT NULL
        {infra_cond}
    """, values)[0][0] or 0

    threshold = add_days(nowdate(), -90)
    uninspected_assets = frappe.db.sql(f"""
        SELECT COUNT(DISTINCT da.name)
        FROM `tabUnderground Asset` da
        WHERE da.is_active = 1
        {infra_asset_cond}
        AND da.name NOT IN (
            SELECT DISTINCT dia.asset
            FROM `tabUnderground Inspection Asset` dia
            JOIN `tabUnderground Inspection` di ON di.name = dia.parent
            WHERE di.inspection_date >= %(threshold)s
            AND dia.asset IS NOT NULL
        )
    """, {**values, "threshold": threshold})[0][0] or 0

    action_rows = frappe.db.sql(f"""
        SELECT di.recommended_action, COUNT(*) AS count
        FROM `tabUnderground Inspection` di
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND di.recommended_action IS NOT NULL
        {infra_cond}
        GROUP BY di.recommended_action ORDER BY count DESC LIMIT 10
    """, values, as_dict=True)
    for r in action_rows:
        r["pct"] = _safe_rate(r.get("count") or 0, total_inspections)

    by_subtype = frappe.db.sql(f"""
        SELECT da.asset_subtype,
               COUNT(DISTINCT di.name) AS inspection_count,
               COUNT(DISTINCT dia.asset) AS assets_inspected
        FROM `tabUnderground Inspection Asset` dia
        JOIN `tabUnderground Inspection` di ON di.name = dia.parent
        JOIN `tabUnderground Asset` da ON da.name = dia.asset
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        {infra_cond}
        GROUP BY da.asset_subtype
        ORDER BY inspection_count DESC
    """, values, as_dict=True)

    result = {
        "summary": {
            "total_inspections": total_inspections,
            "assets_inspected": assets_inspected,
            "total_managed": total_managed,
            "uninspected_90d": uninspected_assets,
            "coverage_rate": _safe_rate(assets_inspected, total_managed),
        },
        "trend": {
            "labels": [str(r.get("period") or "") for r in trend_rows],
            "values": [r.get("count") or 0 for r in trend_rows],
            "group_by": group_by,
        },
        "by_condition_level": {
            "labels": [r.get("condition_level") or "Không xác định" for r in condition_rows],
            "values": [r.get("count") or 0 for r in condition_rows],
        },
        "recommended_actions": action_rows,
        "by_subtype": by_subtype,
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["inspection"])
    return result


# ─── R06: Work Order Progress Report ────────────────────────────────────────
# [Đã bỏ Plan khỏi hệ thống] Trước đây báo cáo này tổng hợp theo Underground
# Plan (mỗi "kế hoạch" gồm nhiều Work Order con). Giờ Work Order được tạo trực
# tiếp từ Incident/Inspection, không còn Plan trung gian, nên báo cáo tính
# thẳng trên từng Work Order — giữ nguyên tên hàm/field trả về (plan_code,
# plan_summary...) để không phải sửa lại toàn bộ frontend đang tiêu thụ báo cáo
# này (đã áp dụng cùng cách ở dashboard.py cho "active_plans").

@frappe.whitelist()
def get_plan_progress_report(from_date=None, to_date=None, area=None, management_unit=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_plan_progress",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
        infrastructure_type=_infra_cache_tag(infrastructure_type),
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"plans": [], "summary": {"total_plans": 0, "on_track": 0, "delayed": 0, "at_risk": 0, "completed": 0, "avg_completion_rate": 0.0}}

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND wo.area = %(area)s"
        values["area"] = area
    if management_unit:
        extra_cond += " AND wo.assigned_unit = %(management_unit)s"
        values["management_unit"] = management_unit
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    extra_cond += f" AND wo.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    work_orders = frappe.db.sql(f"""
        SELECT
            wo.name, wo.work_order_code,
            COALESCE(dma.action_type_name, wo.work_type) AS work_type_name,
            wo.work_type, wo.status,
            wo.expected_start_date AS start_date, wo.expected_end_date AS end_date
        FROM `tabUnderground Work Order` wo
        LEFT JOIN `tabDrain Maintenance Action` dma ON dma.name = wo.work_type
        WHERE (
            (wo.expected_start_date BETWEEN %(from_dt)s AND %(to_dt)s)
            OR (wo.expected_end_date BETWEEN %(from_dt)s AND %(to_dt)s)
            OR (wo.expected_start_date <= %(from_dt)s AND wo.expected_end_date >= %(to_dt)s)
        )
        AND wo.status != 'Cancelled'
        {extra_cond}
        ORDER BY wo.expected_start_date ASC
    """, values, as_dict=True)

    today_str = nowdate()
    result_plans = []
    for wo in work_orders:
        is_completed = wo.get("status") in ("Closed", "Accepted Completed")
        end_date = wo.get("end_date")
        is_overdue = (
            not is_completed and end_date is not None and str(end_date) < today_str
        )
        completion_rate = 100.0 if is_completed else 0.0

        days_remaining = None
        if end_date:
            try:
                from datetime import date
                ed = date.fromisoformat(str(end_date))
                td_date = date.fromisoformat(today_str)
                days_remaining = (ed - td_date).days
            except Exception:
                pass

        health = _calc_plan_health(
            start_date=wo.get("start_date"),
            end_date=end_date,
            completion_rate=completion_rate,
            overdue_wo=1 if is_overdue else 0,
            total_wo=1,
            today_str=today_str,
        )

        result_plans.append({
            "plan_code": wo.get("work_order_code") or wo.get("name"),
            "plan_name": wo.get("work_type_name") or "",
            "plan_type": wo.get("work_type") or "",
            "plan_status": wo.get("status") or "",
            "start_date": str(wo.get("start_date") or ""),
            "end_date": str(end_date or ""),
            "days_remaining": days_remaining,
            "total_wo": 1,
            "completed_wo": 1 if is_completed else 0,
            "overdue_wo": 1 if is_overdue else 0,
            "completion_rate": completion_rate,
            "health": health,
        })

    total = len(result_plans)
    on_track = sum(1 for p in result_plans if p["health"] == "on_track")
    delayed = sum(1 for p in result_plans if p["health"] == "delayed")
    at_risk = sum(1 for p in result_plans if p["health"] in ("at_risk", "expiring_soon"))
    completed = sum(1 for p in result_plans if p["health"] == "completed")
    avg_rate = round(
        sum(p["completion_rate"] for p in result_plans) / total, 1
    ) if total else 0.0

    result = {
        "plans": result_plans,
        "summary": {
            "total_plans": total,
            "on_track": on_track,
            "delayed": delayed,
            "at_risk": at_risk,
            "completed": completed,
            "avg_completion_rate": avg_rate,
        },
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["plan_progress"])
    return result


def _calc_plan_health(start_date, end_date, completion_rate, overdue_wo, total_wo, today_str):
    if completion_rate >= 100:
        return "completed"
    try:
        from datetime import date
        today = date.fromisoformat(today_str)
        if end_date:
            ed = date.fromisoformat(str(end_date))
            days_remaining = (ed - today).days
            if days_remaining < 0:
                return "at_risk"
            if days_remaining <= 7 and completion_rate < 80:
                return "expiring_soon"
            if start_date:
                sd = date.fromisoformat(str(start_date))
                total_days = (ed - sd).days or 1
                elapsed = (today - sd).days
                expected_rate = min((elapsed / total_days) * 100, 100)
                if completion_rate >= expected_rate:
                    return "on_track"
                elif (overdue_wo or 0) > 0 and (overdue_wo / max(total_wo, 1)) > 0.3:
                    return "at_risk"
                else:
                    return "delayed"
    except Exception:
        pass
    return "on_track"


# ─── R07: Work Order Report ─────────────────────────────────────────────────

@frappe.whitelist()
def get_work_order_report(from_date=None, to_date=None, area=None, management_unit=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_work_order",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
        infrastructure_type=_infra_cache_tag(infrastructure_type),
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {
            "summary": {"total_completed": 0, "on_time_rate": 0, "rework_rate": 0},
            "by_status": {"labels": [], "values": []},
            "by_type": {"labels": [], "values": []},
            "completion_time_by_type": [], "overdue_backlog": [],
        }

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND wo.area = %(area)s"
        values["area"] = area
    if management_unit:
        extra_cond += " AND wo.assigned_unit = %(management_unit)s"
        values["management_unit"] = management_unit
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    extra_cond += f" AND wo.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    status_rows = frappe.db.sql(f"""
        SELECT status, COUNT(*) AS count
        FROM `tabUnderground Work Order` wo
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        GROUP BY status ORDER BY count DESC
    """, values, as_dict=True)

    type_rows = frappe.db.sql(f"""
        SELECT wo.work_type,
               COALESCE(dma.action_type_name, wo.work_type) AS work_type_name,
               COUNT(*) AS count
        FROM `tabUnderground Work Order` wo
        LEFT JOIN `tabDrain Maintenance Action` dma ON dma.name = wo.work_type
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.work_type IS NOT NULL
        {extra_cond}
        GROUP BY wo.work_type, dma.action_type_name ORDER BY count DESC
    """, values, as_dict=True)

    completion_rows = frappe.db.sql(f"""
        SELECT
            wo.work_type,
            AVG(EXTRACT(EPOCH FROM (a.acceptance_date - wo.issue_date)) / 86400.0) AS avg_days,
            COUNT(*) AS total
        FROM `tabUnderground Work Order` wo
        JOIN `tabDrainage Acceptance` a ON a.work_order = wo.name
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.status IN ('Closed', 'Accepted Completed')
        {extra_cond}
        GROUP BY wo.work_type ORDER BY avg_days DESC
    """, values, as_dict=True)

    ontime_row = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total_completed,
            SUM(CASE WHEN a.acceptance_date <= wo.expected_end_date THEN 1 ELSE 0 END) AS on_time
        FROM `tabUnderground Work Order` wo
        JOIN `tabDrainage Acceptance` a ON a.work_order = wo.name
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.status IN ('Closed', 'Accepted Completed')
        {extra_cond}
    """, values, as_dict=True)[0]

    rework_row = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total_acceptance,
            SUM(CASE WHEN a.rework_required = 1 THEN 1 ELSE 0 END) AS rework_count
        FROM `tabDrainage Acceptance` a
        JOIN `tabUnderground Work Order` wo ON wo.name = a.work_order
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
    """, values, as_dict=True)[0]

    backlog_rows = frappe.db.sql(f"""
        SELECT
            COALESCE(wo.work_order_code, wo.name) AS work_order_code,
            wo.area AS area,
            COALESCE(a.area_name, wo.area) AS area_name,
            wo.assigned_unit,
            COALESCE(u.unit_name, wo.assigned_unit) AS unit_name,
            wo.work_type,
            COALESCE(dma.action_type_name, wo.work_type) AS work_type_name,
            wo.status,
            wo.issue_date,
            wo.expected_end_date,
            EXTRACT(EPOCH FROM (NOW() - wo.issue_date)) / 86400.0 AS days_open
        FROM `tabUnderground Work Order` wo
        LEFT JOIN `tabArea` a ON a.name = wo.area
        LEFT JOIN `tabUnit` u ON u.name = wo.assigned_unit
        LEFT JOIN `tabDrain Maintenance Action` dma ON dma.name = wo.work_type
        WHERE wo.status NOT IN ('Closed', 'Failed', 'Accepted Completed', 'Cancelled')
        AND wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        ORDER BY days_open DESC LIMIT 10
    """, values, as_dict=True)
    for r in backlog_rows:
        if r.get("days_open") is not None:
            r["days_open"] = round(float(r["days_open"]), 1)

    result = {
        "summary": {
            "total_completed": ontime_row.get("total_completed") or 0,
            "on_time_rate": _safe_rate(
                ontime_row.get("on_time") or 0,
                ontime_row.get("total_completed") or 0,
            ),
            "rework_rate": _safe_rate(
                rework_row.get("rework_count") or 0,
                rework_row.get("total_acceptance") or 0,
            ),
        },
        "by_status": {
            "labels": [r.get("status") or "" for r in status_rows],
            "values": [r.get("count") or 0 for r in status_rows],
        },
        "by_type": {
            "labels": [r.get("work_type_name") or r.get("work_type") or "Không xác định" for r in type_rows],
            "values": [r.get("count") or 0 for r in type_rows],
        },
        "completion_time_by_type": completion_rows,
        "overdue_backlog": backlog_rows,
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["work_order"])
    return result


# ─── R08: Unit Performance Report ───────────────────────────────────────────

@frappe.whitelist()
def get_unit_performance_report(from_date=None, to_date=None, area=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_unit_performance",
        from_dt=from_dt, to_dt=to_dt, area=area, infrastructure_type=_infra_cache_tag(infrastructure_type),
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return []

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND wo.area = %(area)s"
        values["area"] = area
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    extra_cond += f" AND wo.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    today_str = nowdate()

    unit_stats = frappe.db.sql(f"""
        SELECT
            wo.assigned_unit,
            COUNT(*) AS total_assigned,
            SUM(CASE WHEN wo.status IN ('Closed', 'Accepted Completed') THEN 1 ELSE 0 END) AS completed,
            SUM(CASE
                WHEN wo.status IN ('Closed', 'Accepted Completed')
                  AND a.acceptance_date IS NOT NULL
                  AND a.acceptance_date <= wo.expected_end_date
                THEN 1 ELSE 0 END) AS completed_on_time,
            SUM(CASE
                WHEN wo.status NOT IN ('Closed', 'Failed', 'Accepted Completed', 'Cancelled')
                  AND wo.expected_end_date < %(today)s
                THEN 1 ELSE 0 END) AS overdue,
            AVG(CASE
                WHEN a.acceptance_date IS NOT NULL
                THEN EXTRACT(EPOCH FROM (a.acceptance_date - wo.issue_date)) / 86400.0
                END) AS avg_days_to_complete
        FROM `tabUnderground Work Order` wo
        LEFT JOIN `tabDrainage Acceptance` a ON a.work_order = wo.name
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.assigned_unit IS NOT NULL
        {extra_cond}
        GROUP BY wo.assigned_unit
        ORDER BY completed_on_time DESC
    """, {**values, "today": today_str}, as_dict=True)

    acc_infra_cond = f" AND wo.infrastructure_type IN ({placeholders})"

    acc_by_unit_rows = frappe.db.sql(f"""
        SELECT
            wo.assigned_unit,
            COUNT(*) AS total,
            SUM(CASE WHEN a.rework_required = 1 THEN 1 ELSE 0 END) AS rework
        FROM `tabDrainage Acceptance` a
        JOIN `tabUnderground Work Order` wo ON wo.name = a.work_order
        WHERE wo.assigned_unit IS NOT NULL
        AND a.acceptance_date BETWEEN %(from_dt)s AND %(to_dt)s
        {acc_infra_cond}
        GROUP BY wo.assigned_unit
    """, values, as_dict=True)
    acc_by_unit = {r["assigned_unit"]: r for r in acc_by_unit_rows}

    result_units = []
    for unit in unit_stats:
        assigned_unit = unit.get("assigned_unit")
        acc = acc_by_unit.get(assigned_unit, {})

        total_acc = acc.get("total") or 0
        rework = acc.get("rework") or 0
        pass_count = total_acc - rework
        total_assigned = unit.get("total_assigned") or 0
        completed_on_time = unit.get("completed_on_time") or 0
        overdue = unit.get("overdue") or 0
        avg_days = round(float(unit.get("avg_days_to_complete") or 0), 1)

        on_time_rate = _safe_rate(completed_on_time, total_assigned)
        pass_rate = _safe_rate(pass_count, total_acc)
        overdue_rate = _safe_rate(overdue, total_assigned)

        score = round(
            on_time_rate * 0.40
            + pass_rate * 0.30
            + (100 - overdue_rate) * 0.20
            + max(0, 100 - avg_days * 10) * 0.10,
            1,
        )

        result_units.append({
            "unit_name": assigned_unit,
            "total_assigned": total_assigned,
            "completed": unit.get("completed") or 0,
            "completed_on_time": completed_on_time,
            "overdue": overdue,
            "total_acceptance": total_acc,
            "rework_required": rework,
            "on_time_rate": on_time_rate,
            "pass_rate": pass_rate,
            "overdue_rate": overdue_rate,
            "avg_response_days": avg_days,
            "score": score,
        })

    result_units.sort(key=lambda u: u["score"], reverse=True)
    frappe.cache().set_value(cache_key, result_units, expires_in_sec=CACHE_TTL["unit_performance"])
    return result_units


# ─── R09: Zone Analysis Report (Area-based) ─────────────────────────────────

# 3 asset_subtype "chính" hiển thị riêng cột trong Zone Analysis, theo từng loại
# hạ tầng — giữ nguyên giá trị cũ cho DRAINAGE/WATER_SUPPLY (không đổi hành vi),
# khai báo tường minh cho ELECTRIC_CABLE/TELECOM_CABLE theo asset_subtype đã seed.
_ZONE_TOP_SUBTYPES = {
    "DRAINAGE": ("Drain Pipe", "Catch Basin", "Pumping Station"),
    "WATER_SUPPLY": ("Water Pipe", "Water Valve", "Water Hydrant"),
    "ELECTRIC_CABLE": ("Electric Cable Line", "Distribution Box", "Transformer Station"),
    "TELECOM_CABLE": ("Telecom Cable Line", "Manhole", "Distribution Cabinet"),
}


def _top_3_subtypes_for(infrastructure_type):
    if infrastructure_type in _ZONE_TOP_SUBTYPES:
        return _ZONE_TOP_SUBTYPES[infrastructure_type]
    # Loại hạ tầng mới chưa khai báo trong _ZONE_TOP_SUBTYPES -> tự lấy 3
    # asset_subtype đầu tiên đã seed cho loại đó, tránh lỗi thay vì crash.
    subtypes = frappe.get_all(
        "Underground GIS Layer",
        filters={"infrastructure_type": infrastructure_type, "is_active": 1},
        pluck="asset_subtype",
        limit_page_length=3,
    )
    subtypes += [None] * (3 - len(subtypes))
    return tuple(subtypes[:3])


@frappe.whitelist()
def get_zone_analysis_report(from_date=None, to_date=None, area=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_zone_analysis",
        from_dt=from_dt, to_dt=to_dt, area=area, infrastructure_type=_infra_cache_tag(infrastructure_type),
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_type = infrastructure_type
    else:
        allowed = get_allowed_infrastructure_types()
        infra_type = allowed[0] if allowed else "DRAINAGE"
    subtype_a, subtype_b, subtype_c = _top_3_subtypes_for(infra_type)

    values = {
        "from_dt": from_dt, "to_dt": to_dt, "infra_type": infra_type,
        "subtype_a": subtype_a, "subtype_b": subtype_b, "subtype_c": subtype_c,
    }
    area_cond = ""
    if area:
        area_cond = "AND da.area_code = %(area)s"
        values["area"] = area

    asset_rows = frappe.db.sql(f"""
        WITH latest_ins AS (
            SELECT dia.asset AS asset_link,
                   di.condition_level,
                   di.blockage_percent,
                   di.inspection_date
            FROM `tabUnderground Inspection Asset` dia
            INNER JOIN `tabUnderground Inspection` di ON di.name = dia.parent
            WHERE dia.asset IS NOT NULL
            AND di.inspection_date = (
                SELECT MAX(di2.inspection_date)
                FROM `tabUnderground Inspection` di2
                INNER JOIN `tabUnderground Inspection Asset` dia2 ON dia2.parent = di2.name
                WHERE dia2.asset = dia.asset
            )
        )
        SELECT
            da.area_code,
            COUNT(*) AS total_assets,
            SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
                THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN li.condition_level = 'Emergency'
                THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN da.asset_subtype = %(subtype_a)s THEN 1 ELSE 0 END) AS pipe_count,
            SUM(CASE WHEN da.asset_subtype = %(subtype_b)s THEN 1 ELSE 0 END) AS basin_count,
            SUM(CASE WHEN da.asset_subtype = %(subtype_c)s THEN 1 ELSE 0 END) AS pump_count
        FROM `tabUnderground Asset` da
        LEFT JOIN latest_ins li ON li.asset_link = da.name
        WHERE da.is_active = 1 AND da.area_code IS NOT NULL
        AND da.infrastructure_type = %(infra_type)s
        {area_cond}
        GROUP BY da.area_code
        ORDER BY total_assets DESC
        LIMIT 20
    """, values, as_dict=True)

    incident_by_area = frappe.db.sql(f"""
        SELECT da.area_code, COUNT(DISTINCT inc.name) AS incident_count
        FROM `tabUnderground Incident` inc
        JOIN `tabUnderground Incident Asset` dia ON dia.parent = inc.name
        JOIN `tabUnderground Asset` da ON da.name = dia.asset
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND da.area_code IS NOT NULL
        AND da.infrastructure_type = %(infra_type)s
        {area_cond}
        GROUP BY da.area_code
    """, values, as_dict=True)
    incident_map = {r.get("area_code"): r.get("incident_count") or 0 for r in incident_by_area}

    inspection_by_area = frappe.db.sql(f"""
        SELECT da.area_code,
               COUNT(DISTINCT di.name) AS inspection_count,
               COUNT(DISTINCT dia.asset) AS assets_inspected
        FROM `tabUnderground Inspection Asset` dia
        JOIN `tabUnderground Inspection` di ON di.name = dia.parent
        JOIN `tabUnderground Asset` da ON da.name = dia.asset
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND da.area_code IS NOT NULL
        AND da.infrastructure_type = %(infra_type)s
        {area_cond}
        GROUP BY da.area_code
    """, values, as_dict=True)
    insp_map = {r.get("area_code"): r for r in inspection_by_area}

    result_zones = []
    for a in asset_rows:
        ac = a.get("area_code")
        total = a.get("total_assets") or 0
        blocked = a.get("blocked_count") or 0
        insp = insp_map.get(ac, {})

        result_zones.append({
            "area_code": ac,
            "total_assets": total,
            "blocked_count": blocked,
            "emergency_count": a.get("emergency_count") or 0,
            "blocked_rate": _safe_rate(blocked, total),
            "pipe_count": a.get("pipe_count") or 0,
            "basin_count": a.get("basin_count") or 0,
            "pump_count": a.get("pump_count") or 0,
            "incident_count": incident_map.get(ac, 0),
            "inspection_count": insp.get("inspection_count") or 0,
            "assets_inspected": insp.get("assets_inspected") or 0,
            "inspection_coverage": _safe_rate(insp.get("assets_inspected") or 0, total),
        })

    result = {
        "by_area": result_zones,
        "summary": {
            "total_areas": len(result_zones),
            "highest_risk_area": result_zones[0].get("area_code") if result_zones else None,
            "total_assets": sum(z["total_assets"] for z in result_zones),
            "total_blocked": sum(z["blocked_count"] for z in result_zones),
        },
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["zone_analysis"])
    return result


# ─── R11: Subtype Report ─────────────────────────────────────────────────────

_INFRASTRUCTURE_TYPE_CODES = [t["code"] for t in INFRASTRUCTURE_TYPES]


@frappe.whitelist()
def get_subtype_report(from_date=None, to_date=None, area=None, management_unit=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    if infrastructure_type in _INFRASTRUCTURE_TYPE_CODES:
        return _get_subtype_report_single(from_date, to_date, area, management_unit, infrastructure_type)

    allowed = set(get_allowed_infrastructure_types())
    empty_single = {"by_subtype": [], "summary": {"total_subtypes": 0, "most_blocked_subtype": None, "total_assets": 0, "total_blocked": 0}}
    return {
        t["code"].lower(): (
            _get_subtype_report_single(from_date, to_date, area, management_unit, t["code"])
            if t["code"] in allowed else empty_single
        )
        for t in INFRASTRUCTURE_TYPES
    }


def _get_subtype_report_single(from_date, to_date, area, management_unit, infrastructure_type):
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_subtype",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
        infrastructure_type=infrastructure_type,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    da_where, values = _build_da_where(area, management_unit)
    values["from_dt"] = from_dt
    values["to_dt"] = to_dt
    values["infra_type"] = infrastructure_type

    asset_rows = frappe.db.sql(f"""
        WITH latest_ins AS (
            SELECT dia.asset AS asset_link,
                   di.condition_level,
                   di.blockage_percent,
                   di.inspection_date
            FROM `tabUnderground Inspection Asset` dia
            INNER JOIN `tabUnderground Inspection` di ON di.name = dia.parent
            WHERE dia.asset IS NOT NULL
            AND di.inspection_date = (
                SELECT MAX(di2.inspection_date)
                FROM `tabUnderground Inspection` di2
                INNER JOIN `tabUnderground Inspection Asset` dia2 ON dia2.parent = di2.name
                WHERE dia2.asset = dia.asset
            )
        )
        SELECT
            da.asset_subtype,
            COUNT(*) AS total_assets,
            SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
                THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN li.condition_level = 'Emergency'
                THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN li.condition_level = 'Needs Cleaning'
                THEN 1 ELSE 0 END) AS needs_cleaning,
            SUM(CASE WHEN li.condition_level = 'Normal'
                THEN 1 ELSE 0 END) AS normal_count,
            AVG(COALESCE(li.blockage_percent, 0)) AS avg_blockage_percent
        FROM `tabUnderground Asset` da
        LEFT JOIN latest_ins li ON li.asset_link = da.name
        WHERE da.is_active = 1
        AND da.infrastructure_type = %(infra_type)s
        AND da.asset_subtype IS NOT NULL
        {da_where}
        GROUP BY da.asset_subtype
        ORDER BY total_assets DESC
    """, values, as_dict=True)

    incident_by_subtype = frappe.db.sql(f"""
        SELECT da.asset_subtype,
               COUNT(DISTINCT inc.name) AS incident_count
        FROM `tabUnderground Incident` inc
        JOIN `tabUnderground Incident Asset` dia ON dia.parent = inc.name
        JOIN `tabUnderground Asset` da ON da.name = dia.asset
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND da.asset_subtype IS NOT NULL
        AND da.infrastructure_type = %(infra_type)s
        {da_where}
        GROUP BY da.asset_subtype
    """, values, as_dict=True)
    inc_map = {r.get("asset_subtype"): r.get("incident_count") or 0 for r in incident_by_subtype}

    inspection_by_subtype = frappe.db.sql(f"""
        SELECT da.asset_subtype,
               COUNT(DISTINCT di.name) AS inspection_count,
               COUNT(DISTINCT dia.asset) AS assets_inspected
        FROM `tabUnderground Inspection Asset` dia
        JOIN `tabUnderground Inspection` di ON di.name = dia.parent
        JOIN `tabUnderground Asset` da ON da.name = dia.asset
        WHERE di.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND da.asset_subtype IS NOT NULL
        AND da.infrastructure_type = %(infra_type)s
        {da_where}
        GROUP BY da.asset_subtype
    """, values, as_dict=True)
    insp_map = {r.get("asset_subtype"): r for r in inspection_by_subtype}

    result_subtypes = []
    for row in asset_rows:
        st = row.get("asset_subtype")
        total = row.get("total_assets") or 0
        blocked = row.get("blocked_count") or 0
        insp = insp_map.get(st, {})

        result_subtypes.append({
            "asset_subtype": st,
            "total_assets": total,
            "blocked_count": blocked,
            "blocked_rate": _safe_rate(blocked, total),
            "emergency_count": row.get("emergency_count") or 0,
            "needs_cleaning": row.get("needs_cleaning") or 0,
            "normal_count": row.get("normal_count") or 0,
            "avg_blockage_percent": round(float(row.get("avg_blockage_percent") or 0), 1),
            "incident_count": inc_map.get(st, 0),
            "inspection_count": insp.get("inspection_count") or 0,
            "assets_inspected": insp.get("assets_inspected") or 0,
            "inspection_coverage": _safe_rate(insp.get("assets_inspected") or 0, total),
        })

    most_blocked = max(result_subtypes, key=lambda r: r["blocked_count"], default=None)

    result = {
        "by_subtype": result_subtypes,
        "summary": {
            "total_subtypes": len(result_subtypes),
            "most_blocked_subtype": most_blocked.get("asset_subtype") if most_blocked else None,
            "total_assets": sum(r["total_assets"] for r in result_subtypes),
            "total_blocked": sum(r["blocked_count"] for r in result_subtypes),
        },
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["zone_analysis"])
    return result


# ─── R10: Periodic (Tổng hợp) Report ────────────────────────────────────────

@frappe.whitelist()
def get_periodic_report(from_date=None, to_date=None, area=None, management_unit=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    require_permission("reports:view")
    from_dt, to_dt = _validate_dates(from_date, to_date)

    from datetime import datetime, timedelta
    fd = datetime.strptime(from_dt[:10], "%Y-%m-%d")
    td = datetime.strptime(to_dt[:10], "%Y-%m-%d")
    period_days = (td - fd).days
    prev_to = fd - timedelta(days=1)
    prev_from = prev_to - timedelta(days=period_days)

    filters = {
        "from_date": from_dt[:10], "to_date": to_dt[:10],
        "area": area, "management_unit": management_unit,
        "infrastructure_type": infrastructure_type,
    }
    prev_filters = {
        "from_date": str(prev_from.date()), "to_date": str(prev_to.date()),
        "area": area, "management_unit": management_unit,
        "infrastructure_type": infrastructure_type,
    }

    asset_status_raw = get_asset_status_report(area=area, management_unit=management_unit, infrastructure_type=infrastructure_type)
    if infrastructure_type:
        asset_status_summary = asset_status_raw["summary"]
        asset_status_by_area = asset_status_raw.get("by_area", [])
    else:
        asset_status_summary = {
            t["code"].lower(): asset_status_raw[t["code"].lower()]["summary"]
            for t in INFRASTRUCTURE_TYPES
        }
        asset_status_by_area = [
            row
            for t in INFRASTRUCTURE_TYPES
            for row in asset_status_raw[t["code"].lower()].get("by_area", [])
        ]
    incident = get_incident_report(**filters)
    plan = get_plan_progress_report(**filters)
    work_order = get_work_order_report(**filters)
    units = get_unit_performance_report(
        from_date=filters["from_date"], to_date=filters["to_date"], area=area, infrastructure_type=infrastructure_type)

    prev_incident = get_incident_report(**prev_filters)
    prev_plan = get_plan_progress_report(**prev_filters)

    curr_total_incidents = incident["summary"]["total_incidents"] or 0
    prev_total_incidents = prev_incident["summary"]["total_incidents"] or 0
    incident_change_pct = _safe_rate(
        curr_total_incidents - prev_total_incidents, prev_total_incidents
    ) if prev_total_incidents else 0.0

    curr_completion = plan["summary"]["avg_completion_rate"] or 0
    prev_completion = prev_plan["summary"]["avg_completion_rate"] or 0
    completion_change_pct = round(curr_completion - prev_completion, 1)

    def _period_label(fd_str, td_str):
        fd_ = datetime.strptime(fd_str[:10], "%Y-%m-%d")
        td_ = datetime.strptime(td_str[:10], "%Y-%m-%d")
        days = (td_ - fd_).days
        if days <= 35:
            return f"{fd_.strftime('%m/%Y')}"
        elif days <= 100:
            q = (fd_.month - 1) // 3 + 1
            return f"Q{q}/{fd_.year}"
        else:
            return f"{fd_.year}"

    return {
        "period": {
            "from": from_dt[:10],
            "to": to_dt[:10],
            "label": _period_label(from_dt, to_dt),
        },
        "previous_period": {
            "from": str(prev_from.date()),
            "to": str(prev_to.date()),
            "label": _period_label(str(prev_from.date()), str(prev_to.date())),
        },
        "asset_status": asset_status_summary,
        "incident_summary": incident["summary"],
        "plan_summary": plan["summary"],
        "work_order_summary": work_order["summary"],
        "unit_performance": units[:5],
        "comparison": {
            "incident_change_pct": incident_change_pct,
            "completion_rate_change_pct": completion_change_pct,
            "total_blocked": sum(
                r.get("blocked_count") or 0 for r in asset_status_by_area
            ),
        },
    }
