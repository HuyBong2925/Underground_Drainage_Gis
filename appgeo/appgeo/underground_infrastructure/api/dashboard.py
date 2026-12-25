import frappe
from frappe.utils import nowdate, add_days, add_months, now_datetime
from appgeo.underground_infrastructure.api.users import check_infrastructure_access, get_allowed_infrastructure_types


def _validate_and_default_dates(from_date=None, to_date=None):
    from frappe.utils import get_datetime
    today = nowdate()
    from_dt = get_datetime(from_date) if from_date else get_datetime(add_days(today, -30))
    to_dt = get_datetime(to_date) if to_date else now_datetime()
    return from_dt, to_dt


def _build_da_where(area=None, catchment_zone=None, subzone=None, alias="da"):
    conditions, values = [], {}
    if area:
        conditions.append(f"{alias}.area_code = %(area)s")
        values["area"] = area
    if catchment_zone:
        conditions.append(f"{alias}.catchment_zone = %(catchment_zone)s")
        values["catchment_zone"] = catchment_zone
    if subzone:
        conditions.append(f"{alias}.drainage_subzone = %(subzone)s")
        values["subzone"] = subzone
    where = ("AND " + " AND ".join(conditions)) if conditions else ""
    return where, values


def _safe_rate(numerator, denominator):
    return round(numerator / denominator * 100, 1) if denominator else 0.0


def _get_cache_key(prefix, **kwargs):
    parts = [prefix] + [f"{k}_{v}" for k, v in sorted(kwargs.items()) if v]
    return "_".join(parts)


def _infra_cache_tag(infrastructure_type):
    """Cache-key tag cho tham số infrastructure_type. Khi infrastructure_type
    rỗng (chế độ "Tất cả"), danh sách loại hạ tầng thực tế được áp dụng phụ
    thuộc quyền của user hiện tại (get_allowed_infrastructure_types()) — nếu
    không đưa thông tin này vào cache key, user A (quyền hẹp) và user B (quyền
    khác) gọi cùng bộ lọc sẽ đọc nhầm cache của nhau."""
    if infrastructure_type and infrastructure_type != "ALL":
        return infrastructure_type
    return "ALL~" + "_".join(sorted(get_allowed_infrastructure_types()))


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


@frappe.whitelist()
def get_overview(from_date=None, to_date=None, area=None,
                 catchment_zone=None, subzone=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    from_dt, to_dt = _validate_and_default_dates(from_date, to_date)
    cache_key = _get_cache_key("drainage_overview",
        area=area, zone=catchment_zone, sub=subzone, infra=_infra_cache_tag(infrastructure_type),
        from_date=str(from_dt.date()), to_date=str(to_dt.date()))

    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {}

    da_where, values = _build_da_where(area, catchment_zone, subzone)
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    infra_cond = f"AND da.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    total_assets = frappe.db.sql(f"""
        SELECT COUNT(*) FROM `tabUnderground Asset` da
        WHERE da.is_active = 1 {infra_cond} {da_where}
    """, values)[0][0]

    blocked_assets = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT COUNT(DISTINCT da.name)
        FROM `tabUnderground Asset` da
        INNER JOIN latest_ins li ON li.drainage_asset = da.name
        WHERE da.is_active = 1
        {infra_cond}
        AND li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
        {da_where}
    """, values)[0][0]

    needs_cleaning = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT COUNT(DISTINCT da.name)
        FROM `tabUnderground Asset` da
        INNER JOIN latest_ins li ON li.drainage_asset = da.name
        WHERE da.is_active = 1
        {infra_cond}
        AND li.condition_level = 'Needs Cleaning'
        {da_where}
    """, values)[0][0]

    inc_cond = f"AND incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s AND infrastructure_type IN ({placeholders})"
    inc_values = {**values, "from_dt": from_dt, "to_dt": to_dt}

    new_incidents = frappe.db.sql(f"""
        SELECT COUNT(*) FROM `tabUnderground Incident`
        WHERE 1=1 {inc_cond}
    """, inc_values)[0][0]

    active_flood_incidents = 0
    active_flood_events = 0
    if "DRAINAGE" in infra_types:
        flood_filter = {
            "flooding_confirmed": 1,
            "status": ["not in", ["Closed", "Cancelled"]],
            "infrastructure_type": "DRAINAGE"
        }
        active_flood_incidents = frappe.db.count("Underground Incident", flood_filter)
        active_flood_events = frappe.db.count("Flood Event", {"status": ["in", ["Active", "Receding"]]})

    active_incidents_filter = {
        "status": ["in", ["New", "Assigned", "In Progress"]],
        "infrastructure_type": ["in", infra_types]
    }

    if area:
        active_incidents = frappe.db.sql(f"""
            SELECT COUNT(DISTINCT inc.name) FROM `tabUnderground Incident` inc
            LEFT JOIN `tabUnderground Incident Asset` dia ON dia.parent = inc.name
            LEFT JOIN `tabUnderground Asset` da ON da.name = dia.asset
            WHERE inc.status IN ('New', 'Assigned', 'In Progress')
              AND inc.infrastructure_type IN ({placeholders})
              AND da.area_code = %(area)s
        """, {**values, "area": area})[0][0]
    elif catchment_zone:
        active_incidents = frappe.db.sql(f"""
            SELECT COUNT(DISTINCT inc.name) FROM `tabUnderground Incident` inc
            LEFT JOIN `tabUnderground Incident Asset` dia ON dia.parent = inc.name
            LEFT JOIN `tabUnderground Asset` da ON da.name = dia.asset
            WHERE inc.status IN ('New', 'Assigned', 'In Progress')
              AND inc.infrastructure_type IN ({placeholders})
              AND da.catchment_zone = %(zone)s
        """, {**values, "zone": catchment_zone})[0][0]
    elif subzone:
        active_incidents = frappe.db.sql(f"""
            SELECT COUNT(DISTINCT inc.name) FROM `tabUnderground Incident` inc
            LEFT JOIN `tabUnderground Incident Asset` dia ON dia.parent = inc.name
            LEFT JOIN `tabUnderground Asset` da ON da.name = dia.asset
            WHERE inc.status IN ('New', 'Assigned', 'In Progress')
              AND inc.infrastructure_type IN ({placeholders})
              AND da.drainage_subzone = %(subzone)s
        """, {**values, "subzone": subzone})[0][0]
    else:
        active_incidents = frappe.db.count("Underground Incident", active_incidents_filter)

    # "active_plans" giờ đếm Work Order đang xử lý trực tiếp (không qua Plan) —
    # Kế hoạch đã bỏ khỏi luồng nghiệp vụ chính, WO tạo thẳng từ Incident/Inspection.
    active_plans_filter = {
        "status": ["in", ["New", "Assigned", "Accepted", "In Progress"]],
        "infrastructure_type": ["in", infra_types]
    }
    if area:
        active_plans_filter["area"] = area
    active_plans = frappe.db.count("Underground Work Order", active_plans_filter)

    wo_cond = f"AND status NOT IN ('Closed','Failed','Accepted Completed') AND expected_end_date < %(now)s AND infrastructure_type IN ({placeholders})"
    wo_values = {**values, "now": now_datetime()}
    overdue_work_orders = frappe.db.sql(f"""
        SELECT COUNT(*) FROM `tabUnderground Work Order`
        WHERE 1=1 {wo_cond}
    """, wo_values)[0][0]

    pa_filter = {
        "status": "Completed Pending Acceptance",
        "infrastructure_type": ["in", infra_types]
    }
    pending_acceptance = frappe.db.count("Underground Work Order", pa_filter)

    # "plan_completion_rate" giờ tính trực tiếp trên toàn bộ Work Order không bị huỷ
    # (không còn lọc qua Plan) — giữ tên field cũ để không phá vỡ frontend đang đọc.
    rate_cond = f"AND wo.infrastructure_type IN ({placeholders})"
    rate_values = {**values}
    rate_result = frappe.db.sql(f"""
        SELECT COUNT(*) as total,
            SUM(CASE WHEN status IN ('Closed','Accepted Completed') THEN 1 ELSE 0 END) as completed
        FROM `tabUnderground Work Order` wo
        WHERE status != 'Cancelled' {rate_cond}
    """, rate_values, as_dict=True)[0]
    plan_completion_rate = _safe_rate(rate_result.completed or 0, rate_result.total or 0)

    subtypes = [
        "Drain Pipe", "Catch Basin", "Drain Inlet", "Drainage Channel",
        "Drainage Outfall", "Retention Pond", "Pumping Station",
        "Water Pipe", "Water Valve", "Water Hydrant", "Air Valve", "PRV Valve"
    ]
    subtype_count_rows = frappe.db.sql(f"""
        SELECT da.asset_subtype, COUNT(*) AS count
        FROM `tabUnderground Asset` da
        WHERE da.is_active = 1 {infra_cond} AND da.asset_subtype IN %(subtypes)s {da_where}
        GROUP BY da.asset_subtype
    """, {**values, "subtypes": tuple(subtypes)}, as_dict=True)
    subtype_counts = {r["asset_subtype"]: r["count"] for r in subtype_count_rows}
    asset_by_subtype = {st: subtype_counts.get(st, 0) for st in subtypes}

    result = {
        "total_assets": total_assets,
        "blocked_assets": blocked_assets,
        "needs_cleaning": needs_cleaning,
        "new_incidents": new_incidents,
        "active_flood_events": active_flood_events,
        "active_flood_incidents": active_flood_incidents,
        "active_incidents": active_incidents,
        "active_plans": active_plans,
        "overdue_work_orders": overdue_work_orders,
        "pending_acceptance": pending_acceptance,
        "plan_completion_rate": plan_completion_rate,
        "asset_by_subtype": asset_by_subtype,
    }

    frappe.cache().set_value(cache_key, result, expires_in_sec=120)
    return result

@frappe.whitelist()
def get_alerts(area=None, catchment_zone=None, limit=20, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    limit = int(limit)

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"blocked_assets": [], "critical_incidents": [], "active_flood_events": [], "overdue_work_orders": []}

    da_where, values = _build_da_where(area, catchment_zone)
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    blocked = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT
            da.name, da.gis_id, da.asset_code, da.asset_name, da.asset_subtype,
            da.area_code AS area, da.catchment_zone, da.infrastructure_type,
            li.condition_level, li.inspection_date,
            da.management_units_id AS management_unit
        FROM `tabUnderground Asset` da
        INNER JOIN latest_ins li ON li.drainage_asset = da.name
        WHERE da.is_active = 1
        AND da.infrastructure_type IN ({placeholders})
        AND li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
        {da_where}
        ORDER BY
            CASE li.condition_level
                WHEN 'Emergency' THEN 1
                WHEN 'Severely Blocked' THEN 2
                ELSE 3
            END ASC,
            li.inspection_date ASC
        LIMIT %(limit)s
    """, {**values, "limit": limit}, as_dict=True)

    critical_incidents = frappe.db.sql(f"""
        SELECT
            inc.name,
            inc.incident_code,
            inc.incident_type,
            inc.incident_level,
            inc.incident_datetime,
            inc.assigned_unit,
            inc.status,
            inc.flooding_confirmed,
            inc.flooding_depth_cm,
            MAX(da.area_code) AS area
        FROM `tabUnderground Incident` inc
        LEFT JOIN `tabUnderground Incident Asset` dia
            ON dia.parent = inc.name
        LEFT JOIN `tabUnderground Asset` da
            ON da.name = dia.asset
        WHERE (inc.incident_level = 'Emergency'
            OR inc.flooding_confirmed = 1)
        AND inc.status NOT IN ('Closed','Cancelled','Resolved')
        AND inc.infrastructure_type IN ({placeholders})
        AND (da.name IS NULL OR da.infrastructure_type IN ({placeholders}))
        GROUP BY
            inc.name,
            inc.incident_code,
            inc.incident_type,
            inc.incident_level,
            inc.incident_datetime,
            inc.assigned_unit,
            inc.status,
            inc.flooding_confirmed,
            inc.flooding_depth_cm
        ORDER BY inc.incident_datetime ASC
        LIMIT %(limit)s
    """, {**values, "limit": limit}, as_dict=True)


    active_floods = []
    if "DRAINAGE" in infra_types:
        active_floods = frappe.db.get_all("Flood Event",
            filters={"status": ["in", ["Active", "Receding"]]},
            fields=["name", "event_name", "start_datetime", "catchment_zone",
                    "max_flooding_depth_cm", "status"],
            order_by="start_datetime asc",
            limit=limit
        )

    overdue_wos = get_overdue_work_orders(area=area, limit=limit, infrastructure_type=infra_types)

    # Nạp thêm tọa độ hình học phục vụ bản đồ mini trên Dashboard
    gis_ids = []
    for b in blocked:
        if b.get("gis_id"):
            gis_ids.append(b["gis_id"])

    incident_assets = []
    if critical_incidents:
        incident_assets = frappe.db.sql("""
            SELECT dia.parent AS incident_name, da.gis_id, da.asset_code, da.asset_name
            FROM `tabUnderground Incident Asset` dia
            INNER JOIN `tabUnderground Asset` da ON da.name = dia.asset
            WHERE dia.parent IN %(names)s
            AND da.is_active = 1
        """, {"names": [inc.name for inc in critical_incidents]}, as_dict=True)
        for ia in incident_assets:
            if ia.get("gis_id"):
                gis_ids.append(ia["gis_id"])

    from appgeo.underground_infrastructure.api.map_style import _get_geometry_batch
    geom_map = _get_geometry_batch(gis_ids) if gis_ids else {}

    # Gán geometry cho tài sản bị nghẹt
    for b in blocked:
        b["geometry"] = geom_map.get(b.get("gis_id"))

    # Gán danh sách tài sản kèm geometry cho sự cố
    for inc in critical_incidents:
        inc["assets"] = []
        for ia in incident_assets:
            if ia["incident_name"] == inc.name:
                geom = geom_map.get(ia.get("gis_id"))
                if geom:
                    inc["assets"].append({
                        "gis_id": ia["gis_id"],
                        "asset_code": ia["asset_code"],
                        "asset_name": ia["asset_name"],
                        "geometry": geom
                    })

    return {
        "blocked_assets": blocked,
        "critical_incidents": critical_incidents,
        "active_flood_events": active_floods,
        "overdue_work_orders": overdue_wos,
    }


@frappe.whitelist()
def get_flood_risk_summary(catchment_zone=None):
    check_infrastructure_access("DRAINAGE")
    cache_key = _get_cache_key("flood_risk", zone=catchment_zone)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    twelve_months_ago = add_months(nowdate(), -12)

    zone_filter = ""
    filter_values = {"start": twelve_months_ago}
    if catchment_zone:
        zone_filter = "AND cz.name = %(zone)s"
        filter_values["zone"] = catchment_zone

    result = frappe.db.sql(f"""
        SELECT
            cz.name AS zone_code,
            cz.zone_name,
            COUNT(DISTINCT fe.name)  AS flood_events_12m,
            MAX(fe.max_flooding_depth_cm) AS max_flood_depth_cm,
            COUNT(DISTINCT inc.name) AS flood_incidents_12m
        FROM `tabCatchment Zone` cz
        LEFT JOIN `tabFlood Event` fe
            ON fe.catchment_zone = cz.name
            AND fe.start_datetime >= %(start)s
        LEFT JOIN `tabUnderground Incident` inc
            ON inc.affected_catchment = cz.name
            AND inc.flooding_confirmed = 1
            AND inc.incident_datetime >= %(start)s
        WHERE cz.is_active = 1
        {zone_filter}
        GROUP BY cz.name
        ORDER BY flood_events_12m DESC
    """, filter_values, as_dict=True)

    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CHART HELPERS ───────────────────────────────────────────────────────────

def _rows_to_chart(rows, label_field, value_field):
    return {
        "labels": [r.get(label_field) or "Không xác định" for r in rows],
        "values": [r.get(value_field) or 0 for r in rows],
    }


def _auto_granularity(from_dt_str, to_dt_str):
    from datetime import datetime
    fd = datetime.strptime(str(from_dt_str)[:10], "%Y-%m-%d")
    td = datetime.strptime(str(to_dt_str)[:10], "%Y-%m-%d")
    delta = (td - fd).days
    if delta <= 31:
        return "DATE(DT_FIELD)::text", "day"
    elif delta <= 90:
        return "TO_CHAR(DT_FIELD, 'IYYY-IW')", "week"
    else:
        return "TO_CHAR(DT_FIELD, 'YYYY-MM')", "month"


_WO_STATUS_ORDER = (
    "CASE status "
    "WHEN 'New' THEN 1 "
    "WHEN 'Assigned' THEN 2 "
    "WHEN 'Accepted' THEN 3 "
    "WHEN 'In Progress' THEN 4 "
    "WHEN 'On Hold' THEN 5 "
    "WHEN 'Completed Pending Acceptance' THEN 6 "
    "WHEN 'Accepted Completed' THEN 7 "
    "WHEN 'Failed' THEN 8 "
    "WHEN 'Closed' THEN 9 "
    "ELSE 10 END"
)


# ─── CHART: Asset Condition Distribution ─────────────────────────────────────

@frappe.whitelist()
def get_asset_condition_distribution(area=None, catchment_zone=None, subzone=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    da_where, values = _build_da_where(area, catchment_zone, subzone)
    cache_key = _get_cache_key("chart_asset_condition", area=area, zone=catchment_zone, sub=subzone, infra=_infra_cache_tag(infrastructure_type))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"labels": [], "values": []}

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    infra_cond = f"AND da.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT COALESCE(li.condition_level, 'Not Inspected') AS label,
               COUNT(*) AS value
        FROM `tabUnderground Asset` da
        LEFT JOIN latest_ins li ON li.drainage_asset = da.name
        WHERE da.is_active = 1 {infra_cond} {da_where}
        GROUP BY label
        ORDER BY value DESC
    """, values, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CHART: Asset by Subtype ─────────────────────────────────────────────────

@frappe.whitelist()
def get_asset_by_subtype(area=None, catchment_zone=None, subzone=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    da_where, values = _build_da_where(area, catchment_zone, subzone)
    cache_key = _get_cache_key("chart_asset_subtype", area=area, zone=catchment_zone, sub=subzone, infra=_infra_cache_tag(infrastructure_type))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"labels": [], "values": []}

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    infra_cond = f"AND da.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        SELECT da.asset_subtype AS label, COUNT(*) AS value
        FROM `tabUnderground Asset` da
        WHERE da.is_active = 1 {infra_cond} AND da.asset_subtype IS NOT NULL {da_where}
        GROUP BY da.asset_subtype
        ORDER BY value DESC
    """, values, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CHART: Incident Trend ──────────────────────────────────────────────────

@frappe.whitelist()
def get_incident_trend(from_date=None, to_date=None, area=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    from_dt, to_dt = _validate_and_default_dates(from_date, to_date)
    cache_key = _get_cache_key("chart_incident_trend",
        from_date=str(from_dt), to_date=str(to_dt), area=area, infra=_infra_cache_tag(infrastructure_type))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    date_expr, group_by = _auto_granularity(from_dt, to_dt)
    trend_expr = date_expr.replace("DT_FIELD", "inc.incident_datetime")

    conds = ""
    values = {"from_dt": from_dt, "to_dt": to_dt}

    if area:
        conds += f"""
            AND inc.name IN (
                SELECT dia.parent FROM `tabUnderground Incident Asset` dia
                INNER JOIN `tabUnderground Asset` da ON da.name = dia.asset
                WHERE da.area_code = %(area)s
            )
        """
        values["area"] = area

    if infrastructure_type and infrastructure_type != "ALL":
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        result = {"labels": [], "values": [], "group_by": group_by}
        frappe.cache().set_value(cache_key, result, expires_in_sec=300)
        return result

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    conds += f" AND inc.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        SELECT {trend_expr} AS label, COUNT(*) AS value
        FROM `tabUnderground Incident` inc
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {conds}
        GROUP BY label ORDER BY label ASC
    """, values, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    result["group_by"] = group_by
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CHART: Work Order by Status ─────────────────────────────────────────────

@frappe.whitelist()
def get_work_order_status_distribution(area=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    cache_key = _get_cache_key("chart_wo_status", area=area, infra=_infra_cache_tag(infrastructure_type))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = ""
    values = {}
    if area:
        conds += " AND area = %(area)s"
        values["area"] = area

    if infrastructure_type and infrastructure_type != "ALL":
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        result = {"labels": [], "values": []}
        frappe.cache().set_value(cache_key, result, expires_in_sec=300)
        return result

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    conds += f" AND infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        SELECT status AS label, COUNT(*) AS value
        FROM `tabUnderground Work Order`
        WHERE 1=1 {conds}
        GROUP BY status
        ORDER BY {_WO_STATUS_ORDER}
    """, values, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CHART: Blocked Assets by Area ──────────────────────────────────────────

@frappe.whitelist()
def get_blocked_by_area(area=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    cache_key = _get_cache_key("chart_blocked_area", area=area, infra=_infra_cache_tag(infrastructure_type))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"labels": [], "values": []}

    area_cond = ""
    values = {}
    if area:
        area_cond = "AND da.area_code = %(area)s"
        values["area"] = area

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    infra_cond = f"AND da.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT da.area_code AS label, COUNT(DISTINCT da.name) AS value
        FROM `tabUnderground Asset` da
        INNER JOIN latest_ins li ON li.drainage_asset = da.name
        WHERE da.is_active = 1
        {infra_cond}
        AND li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
        AND da.area_code IS NOT NULL
        {area_cond}
        GROUP BY da.area_code
        ORDER BY value DESC
        LIMIT 10
    """, values, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


@frappe.whitelist()
def get_assets_by_area(area=None, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    cache_key = _get_cache_key("chart_assets_area", area=area, infra=_infra_cache_tag(infrastructure_type))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"labels": [], "values": []}

    area_cond = ""
    values = {}
    if area:
        area_cond = "AND da.area_code = %(area)s"
        values["area"] = area

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    infra_cond = f"AND da.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        SELECT da.area_code AS label, COUNT(*) AS value
        FROM `tabUnderground Asset` da
        WHERE da.is_active = 1
        {infra_cond}
        AND da.area_code IS NOT NULL
        {area_cond}
        GROUP BY da.area_code
        ORDER BY value DESC
        LIMIT 10
    """, values, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CHART: Unit Performance ────────────────────────────────────────────────

@frappe.whitelist()
def get_unit_performance(area=None, infrastructure_type=None):
    infra_arg = infrastructure_type if infrastructure_type and infrastructure_type != "ALL" else None
    check_infrastructure_access(infra_arg)
    cache_key = _get_cache_key("chart_unit_perf", area=area, infra=_infra_cache_tag(infra_arg))
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    if infra_arg:
        infra_types = [infra_arg]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return {"labels": [], "total": [], "on_time": [], "overdue": []}

    area_cond = ""
    values = {}
    if area:
        area_cond += " AND wo.area = %(area)s"
        values["area"] = area
    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    area_cond += f" AND wo.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        SELECT
            wo.assigned_unit AS unit_code,
            COALESCE(u.unit_name, wo.assigned_unit) AS label,
            COUNT(*) AS total,
            SUM(CASE WHEN wo.status IN ('Closed','Accepted Completed')
                THEN 1 ELSE 0 END) AS on_time,
            SUM(CASE WHEN wo.status NOT IN ('Closed','Failed','Accepted Completed')
                AND wo.expected_end_date IS NOT NULL
                AND wo.expected_end_date < NOW()
                THEN 1 ELSE 0 END) AS overdue
        FROM `tabUnderground Work Order` wo
        LEFT JOIN `tabUnit` u ON u.name = wo.assigned_unit
        WHERE wo.assigned_unit IS NOT NULL
        {area_cond}
        GROUP BY wo.assigned_unit, u.unit_name
        ORDER BY total DESC
        LIMIT 15
    """, values, as_dict=True)

    result = {
        "labels":  [r.get("label") or "Không xác định" for r in rows],
        "total":   [r.get("total") or 0 for r in rows],
        "on_time": [r.get("on_time") or 0 for r in rows],
        "overdue": [r.get("overdue") or 0 for r in rows],
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=300)
    return result


# ─── CONSOLIDATED: get_charts ────────────────────────────────────────────────

@frappe.whitelist()
def get_charts(from_date=None, to_date=None, area=None,
               catchment_zone=None, subzone=None, infrastructure_type=None):
    return {
        "asset_condition_distribution": get_asset_condition_distribution(area, catchment_zone, subzone, infrastructure_type),
        "asset_by_subtype": get_asset_by_subtype(area, catchment_zone, subzone, infrastructure_type),
        "incident_trend": get_incident_trend(from_date, to_date, area, infrastructure_type),
        "work_order_by_status": get_work_order_status_distribution(area, infrastructure_type),
        "blocked_by_area": get_blocked_by_area(area, infrastructure_type),
        "assets_by_area": get_assets_by_area(area, infrastructure_type),
        "unit_performance": get_unit_performance(area, infrastructure_type),
    }


# ─── QUICK TABLE: Expiring Work Orders (trước đây "Expiring Plans") ────────
# Đổi sang đọc trực tiếp Work Order (expected_end_date) thay vì Underground Plan
# — Kế hoạch đã bỏ khỏi luồng nghiệp vụ chính. Giữ nguyên tên hàm/response shape
# (đổi ý nghĩa field cho khớp WO) để không phải sửa lại toàn bộ chỗ gọi.

@frappe.whitelist()
def get_expiring_plans(area=None, limit=10, infrastructure_type=None):
    check_infrastructure_access(infrastructure_type)
    limit = int(limit)
    today = nowdate()
    end_threshold = add_days(today, 30)

    if infrastructure_type:
        infra_types = [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return []

    wo_filter = {
        "status": ["in", ["New", "Assigned", "Accepted", "In Progress"]],
        "expected_end_date": ["between", [today, end_threshold]],
        "infrastructure_type": ["in", infra_types],
    }
    if area:
        wo_filter["area"] = area

    work_orders = frappe.db.get_all(
        "Underground Work Order",
        filters=wo_filter,
        fields=["name", "work_order_code", "work_type", "expected_end_date",
                "assigned_unit", "status"],
        order_by="expected_end_date asc",
        limit=limit,
    )

    wo_names = [wo.name for wo in work_orders]
    total_by_wo = {}
    done_by_wo = {}
    if wo_names:
        asset_rows = frappe.db.get_all(
            "Underground Work Order Asset",
            filters={"parent": ["in", wo_names]},
            fields=["parent", "work_status"],
        )
        for a in asset_rows:
            total_by_wo[a.parent] = total_by_wo.get(a.parent, 0) + 1
            if a.work_status in ("Completed", "Accepted"):
                done_by_wo[a.parent] = done_by_wo.get(a.parent, 0) + 1

    result = []
    for wo in work_orders:
        done_count = done_by_wo.get(wo.name, 0)
        total_count = total_by_wo.get(wo.name, 0)

        result.append({
            "name": wo.name,
            "plan_code": wo.work_order_code or wo.name,
            "plan_name": wo.work_type,
            "plan_type": wo.work_type,
            "end_date": str(wo.expected_end_date) if wo.expected_end_date else None,
            "management_unit": wo.assigned_unit,
            "plan_status": wo.status,
            "completion_rate": _safe_rate(done_count, total_count),
            "total_work_orders": 1,
            "done_work_orders": 1 if wo.status in ("Accepted Completed", "Closed") else 0,
        })

    return result


# ─── QUICK TABLE: Top Blocked Areas ─────────────────────────────────────────

@frappe.whitelist()
def get_top_blocked_areas(limit=10):
    check_infrastructure_access("DRAINAGE")
    limit = int(limit)

    rows = frappe.db.sql(f"""
        {LATEST_INS_CTE}
        SELECT
            da.area_code AS area,
            COUNT(DISTINCT da.name) AS total_assets,
            SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
                THEN 1 ELSE 0 END) AS blocked_count,
            SUM(CASE WHEN li.condition_level = 'Emergency'
                THEN 1 ELSE 0 END) AS emergency_count
        FROM `tabUnderground Asset` da
        LEFT JOIN latest_ins li ON li.drainage_asset = da.name
        WHERE da.is_active = 1 
        AND da.infrastructure_type = 'DRAINAGE'
        AND da.area_code IS NOT NULL
        GROUP BY da.area_code
        HAVING SUM(CASE WHEN li.condition_level IN ('Partially Blocked','Severely Blocked','Emergency')
            THEN 1 ELSE 0 END) > 0
        ORDER BY blocked_count DESC
        LIMIT %(limit)s
    """, {"limit": limit}, as_dict=True)

    for r in rows:
        r["blocked_rate"] = _safe_rate(r.get("blocked_count") or 0, r.get("total_assets") or 0)

    return rows


# ─── QUICK TABLE: Overdue Work Orders ───────────────────────────────────────

@frappe.whitelist()
def get_overdue_work_orders(area=None, limit=10, infrastructure_type=None):
    if not isinstance(infrastructure_type, (list, tuple)):
        check_infrastructure_access(infrastructure_type)
    limit = int(limit)
    conds = ""
    values = {"limit": limit}
    if area:
        conds += " AND wo.area = %(area)s"
        values["area"] = area

    if infrastructure_type:
        infra_types = infrastructure_type if isinstance(infrastructure_type, (list, tuple)) else [infrastructure_type]
    else:
        infra_types = get_allowed_infrastructure_types()

    if not infra_types:
        return []

    placeholders = ", ".join(f"%(infra_{i})s" for i in range(len(infra_types)))
    conds += f" AND wo.infrastructure_type IN ({placeholders})"
    for i, t in enumerate(infra_types):
        values[f"infra_{i}"] = t

    rows = frappe.db.sql(f"""
        SELECT
            wo.name AS work_order_code,
            wo.assigned_unit,
            wo.area AS area,
            wo.expected_end_date,
            EXTRACT(epoch FROM (NOW() - wo.expected_end_date))::int / 86400 AS days_overdue,
            wo.status,
            wo.work_type
        FROM `tabUnderground Work Order` wo
        WHERE wo.status NOT IN ('Closed','Failed','Accepted Completed')
        AND wo.expected_end_date IS NOT NULL
        AND wo.expected_end_date < NOW()
        {conds}
        ORDER BY wo.expected_end_date ASC
        LIMIT %(limit)s
    """, values, as_dict=True)

    return rows


# ─── CONSOLIDATED: get_quick_tables ─────────────────────────────────────────

@frappe.whitelist()
def get_quick_tables(area=None):
    check_infrastructure_access()
    return {
        "top_blocked_areas": get_top_blocked_areas(),
        "overdue_work_orders": get_overdue_work_orders(area),
        "expiring_plans": get_expiring_plans(area),
    }
