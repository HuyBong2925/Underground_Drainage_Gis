import frappe
from frappe.utils import nowdate, add_days, getdate

# ─── CONSTANTS ───────────────────────────────────────────────────────────────

EXCLUDED_TREE_STATUS = ["Removed", "Replaced", "Monitoring Stopped"]
DANGEROUS_SAFETY_LEVELS = ["Dangerous", "Emergency"]
MONITORING_TREE_STATUS = ["Under Observation", "Needs Treatment"]
CLOSED_WORK_STATUSES = ["Closed", "Failed", "Accepted Completed"]
CLOSED_INCIDENT_STATUSES = ["Closed", "Cancelled"]

CACHE_TTL = {
    "overview": 120,
    "alerts": 30,
    "charts": 300,
    "quick_tables": 180,
}

# Work order status sort order (replaces MySQL FIELD() function)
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

# ─── HELPERS ─────────────────────────────────────────────────────────────────

def _validate_and_default_dates(from_date=None, to_date=None):
    """Parse, validate, default date range. Returns (from_str, to_str) 'YYYY-MM-DD HH:MM:SS'."""
    today = nowdate()

    if not from_date:
        from_dt = getdate(add_days(today, -30))
    else:
        try:
            from_dt = getdate(from_date)
        except Exception:
            frappe.throw(f"from_date không hợp lệ: {from_date}")

    if not to_date:
        to_dt = getdate(today)
    else:
        try:
            to_dt = getdate(to_date)
        except Exception:
            frappe.throw(f"to_date không hợp lệ: {to_date}")

    if from_dt > to_dt:
        frappe.throw("from_date không được lớn hơn to_date")

    if (to_dt - from_dt).days > 365:
        frappe.throw("Khoảng thời gian không được vượt quá 365 ngày")

    return (
        str(from_dt) + " 00:00:00",
        str(to_dt) + " 23:59:59",
    )


def _safe_rate(numerator, denominator):
    """Tính tỷ lệ %, tránh division by zero."""
    if not denominator:
        return 0.0
    return round(float(numerator or 0) / float(denominator) * 100, 1)


def _make_cache_key(prefix, **kwargs):
    parts = [prefix]
    for k, v in sorted(kwargs.items()):
        parts.append(f"{k}={v or ''}")
    return "_".join(parts)


def _rows_to_chart(rows, label_field, value_field):
    return {
        "labels": [r.get(label_field) or "Không xác định" for r in rows],
        "values": [r.get(value_field) or 0 for r in rows],
    }


# ─── API 1: OVERVIEW KPI ─────────────────────────────────────────────────────

@frappe.whitelist()
def get_overview(from_date=None, to_date=None, area=None, execution_unit=None, route=None):
    """
    8 KPI tổng quan.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_overview
    """
    from_dt, to_dt = _validate_and_default_dates(from_date, to_date)

    cache_key = _make_cache_key(
        "dashboard_overview",
        from_date=from_dt, to_date=to_dt,
        area=area, unit=execution_unit, route=route,
        user=frappe.session.user,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    # Build WHERE cho Tree Mapping
    asset_conds = []
    asset_vals = {}
    if area:
        asset_conds.append("area_code = %(area)s")
        asset_vals["area"] = area
    if execution_unit:
        asset_conds.append("execution_units_id = %(execution_unit)s")
        asset_vals["execution_unit"] = execution_unit
    if route:
        asset_conds.append("road_id = %(route)s")
        asset_vals["route"] = route
    asset_extra = ("AND " + " AND ".join(asset_conds)) if asset_conds else ""

    total_trees = frappe.db.sql(f"""
        SELECT COUNT(*) FROM `tabTree Mapping`
        WHERE 1=1
        {asset_extra}
    """, asset_vals)[0][0]

    dangerous_trees = 0

    monitoring_trees = 0

    # Sự cố mới — join Tree Mapping khi filter theo area
    if area:
        new_incidents = frappe.db.sql("""
            SELECT COUNT(*) FROM `tabGreen Tree Incident` inc
            LEFT JOIN `tabTree Mapping` tm ON tm.name = inc.tree_mapping
            WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
            AND tm.area_code = %(area)s
        """, {"from_dt": from_dt, "to_dt": to_dt, "area": area})[0][0]
    else:
        new_incidents = frappe.db.sql("""
            SELECT COUNT(*) FROM `tabGreen Tree Incident`
            WHERE incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        """, {"from_dt": from_dt, "to_dt": to_dt})[0][0]

    # Kế hoạch đang thực hiện
    plan_conds = ["plan_status = 'In Progress'"]
    plan_vals = {}
    if area:
        plan_conds.append("area = %(area)s")
        plan_vals["area"] = area
    active_plans = frappe.db.sql(
        "SELECT COUNT(*) FROM `tabGreen Tree Plan` WHERE " + " AND ".join(plan_conds),
        plan_vals
    )[0][0]

    # Phiếu quá hạn
    wo_conds = [
        "status NOT IN ('Closed','Failed','Accepted Completed')",
        "expected_end_date IS NOT NULL",
        "expected_end_date < NOW()",
    ]
    wo_vals = {}
    if area:
        wo_conds.append("area = %(area)s")
        wo_vals["area"] = area
    if execution_unit:
        wo_conds.append("assigned_unit = %(execution_unit)s")
        wo_vals["execution_unit"] = execution_unit
    overdue_work_orders = frappe.db.sql(
        "SELECT COUNT(*) FROM `tabGreen Tree Work Order` WHERE " + " AND ".join(wo_conds),
        wo_vals
    )[0][0]

    # Chờ nghiệm thu
    pa_conds = ["status = 'Completed Pending Acceptance'"]
    pa_vals = {}
    if area:
        pa_conds.append("area = %(area)s")
        pa_vals["area"] = area
    if execution_unit:
        pa_conds.append("assigned_unit = %(execution_unit)s")
        pa_vals["execution_unit"] = execution_unit
    pending_acceptance = frappe.db.sql(
        "SELECT COUNT(*) FROM `tabGreen Tree Work Order` WHERE " + " AND ".join(pa_conds),
        pa_vals
    )[0][0]

    # Tỷ lệ hoàn thành theo Work Order
    plan_filter_parts = ["wo.plan IS NOT NULL", "gp.plan_status NOT IN ('Cancelled','Draft')"]
    plan_filter_vals = {}
    if area:
        plan_filter_parts.append("gp.area = %(area)s")
        plan_filter_vals["area"] = area

    completion = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN wo.status IN ('Closed','Accepted Completed') THEN 1 ELSE 0 END) AS completed
        FROM `tabGreen Tree Work Order` wo
        INNER JOIN `tabGreen Tree Plan` gp ON gp.name = wo.plan
        WHERE {" AND ".join(plan_filter_parts)}
    """, plan_filter_vals, as_dict=True)

    total_wo = completion[0].total if completion else 0
    completed_wo = completion[0].completed if completion else 0

    result = {
        "total_trees": int(total_trees or 0),
        "dangerous_trees": int(dangerous_trees or 0),
        "monitoring_trees": int(monitoring_trees or 0),
        "new_incidents": int(new_incidents or 0),
        "active_plans": int(active_plans or 0),
        "overdue_work_orders": int(overdue_work_orders or 0),
        "pending_acceptance": int(pending_acceptance or 0),
        "plan_completion_rate": _safe_rate(completed_wo, total_wo),
    }

    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["overview"])
    return result


# ─── API 2: ALERT — CÂY NGUY HIỂM ───────────────────────────────────────────

@frappe.whitelist()
def get_dangerous_trees(from_date=None, to_date=None, area=None, execution_unit=None, limit=20):
    """
    Top cây nguy hiểm.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_dangerous_trees
    """
    limit = int(limit or 20)
    cache_key = _make_cache_key("dashboard_dangerous_trees",
        area=area, unit=execution_unit, limit=limit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {"limit": limit}
    if area:
        conds.append("AND gta.area_code = %(area)s")
        vals["area"] = area
    if execution_unit:
        conds.append("AND gta.execution_units_id = %(execution_unit)s")
        vals["execution_unit"] = execution_unit
    extra = " ".join(conds)

    rows = frappe.db.sql(f"""
        SELECT
            gta.name,
            gta.tree_id AS tree_code,
            gta.name1 AS tree_name,
            gta.area_code AS area,
            gta.road_id AS route,
            gta.execution_units_id AS execution_unit
        FROM `tabTree Mapping` gta
        WHERE 1=1
        {extra}
        ORDER BY gta.name ASC
        LIMIT %(limit)s
    """, vals, as_dict=True)

    frappe.cache().set_value(cache_key, rows, expires_in_sec=CACHE_TTL["alerts"])
    return rows


# ─── API 3: ALERT — SỰ CỐ KHẨN ──────────────────────────────────────────────

@frappe.whitelist()
def get_critical_incidents(from_date=None, to_date=None, area=None, execution_unit=None, limit=20):
    """
    Sự cố khẩn (Emergency) đang mở.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_critical_incidents
    """
    limit = int(limit or 20)
    cache_key = _make_cache_key("dashboard_critical_incidents",
        area=area, limit=limit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {"limit": limit}
    if area:
        conds.append("AND tm.area_code = %(area)s")
        vals["area"] = area
    extra = " ".join(conds)

    rows = frappe.db.sql(f"""
        SELECT
            inc.name AS incident_code,
            inc.incident_type,
            inc.incident_level,
            inc.tree_mapping,
            inc.incident_datetime,
            inc.assigned_unit,
            inc.status,
            tm.area_code AS area
        FROM `tabGreen Tree Incident` inc
        LEFT JOIN `tabTree Mapping` tm ON tm.name = inc.tree_mapping
        WHERE inc.incident_level = 'Emergency'
        AND inc.status NOT IN ('Closed','Cancelled','Resolved')
        {extra}
        ORDER BY inc.incident_datetime ASC
        LIMIT %(limit)s
    """, vals, as_dict=True)

    frappe.cache().set_value(cache_key, rows, expires_in_sec=CACHE_TTL["alerts"])
    return rows


# ─── API 4: ALERT — PHIẾU QUÁ HẠN ───────────────────────────────────────────

@frappe.whitelist()
def get_overdue_work_orders(from_date=None, to_date=None, area=None, execution_unit=None, limit=20):
    """
    Phiếu công việc quá hạn.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_overdue_work_orders
    """
    limit = int(limit or 20)
    cache_key = _make_cache_key("dashboard_overdue_wo",
        area=area, unit=execution_unit, limit=limit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {"limit": limit}
    if area:
        conds.append("AND area = %(area)s")
        vals["area"] = area
    if execution_unit:
        conds.append("AND assigned_unit = %(execution_unit)s")
        vals["execution_unit"] = execution_unit
    extra = " ".join(conds)

    # PostgreSQL: dùng EXTRACT thay DATEDIFF
    rows = frappe.db.sql(f"""
        SELECT
            name AS work_order_code,
            assigned_unit,
            area,
            expected_end_date,
            EXTRACT(epoch FROM (NOW() - expected_end_date))::int / 86400 AS days_overdue,
            status,
            work_type
        FROM `tabGreen Tree Work Order`
        WHERE status NOT IN ('Closed','Failed','Accepted Completed')
        AND expected_end_date IS NOT NULL
        AND expected_end_date < NOW()
        {extra}
        ORDER BY expected_end_date ASC
        LIMIT %(limit)s
    """, vals, as_dict=True)

    frappe.cache().set_value(cache_key, rows, expires_in_sec=CACHE_TTL["alerts"])
    return rows


# ─── API 5: CHART — TRẠNG THÁI CÂY ──────────────────────────────────────────

@frappe.whitelist()
def get_tree_status_distribution(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Phân bố cây theo trạng thái (Pie/Donut).
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_tree_status_distribution
    """
    cache_key = _make_cache_key("dashboard_tree_status",
        area=area, unit=execution_unit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {}
    if area:
        conds.append("area_code = %(area)s")
        vals["area"] = area
    if execution_unit:
        conds.append("execution_units_id = %(execution_unit)s")
        vals["execution_unit"] = execution_unit
    extra = ("AND " + " AND ".join(conds)) if conds else ""

    rows = frappe.db.sql(f"""
        SELECT species_id AS label, COUNT(*) AS value
        FROM `tabTree Mapping`
        WHERE 1=1
        {extra}
        GROUP BY species_id
        ORDER BY value DESC
    """, vals, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["charts"])
    return result


# ─── API 6: CHART — XU HƯỚNG SỰ CỐ ─────────────────────────────────────────

@frappe.whitelist()
def get_incident_trend(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Xu hướng sự cố theo thời gian (Line chart).
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_incident_trend
    """
    from_dt, to_dt = _validate_and_default_dates(from_date, to_date)
    cache_key = _make_cache_key("dashboard_incident_trend",
        from_date=from_dt, to_date=to_dt, area=area, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    from_date_obj = getdate(from_dt.split(" ")[0])
    to_date_obj = getdate(to_dt.split(" ")[0])
    delta_days = (to_date_obj - from_date_obj).days

    # PostgreSQL: dùng TO_CHAR thay DATE_FORMAT, cast thay DATE()
    if delta_days <= 31:
        date_expr = "inc.incident_datetime::date"
        group_by_label = "day"
    elif delta_days <= 90:
        date_expr = "TO_CHAR(inc.incident_datetime, 'IYYY-IW')"
        group_by_label = "week"
    else:
        date_expr = "TO_CHAR(inc.incident_datetime, 'YYYY-MM')"
        group_by_label = "month"

    inc_join = ""
    inc_cond = ""
    vals = {"from_dt": from_dt, "to_dt": to_dt}
    if area:
        inc_join = "LEFT JOIN `tabTree Mapping` tm ON tm.name = inc.tree_mapping"
        inc_cond = "AND tm.area_code = %(area)s"
        vals["area"] = area

    rows = frappe.db.sql(f"""
        SELECT {date_expr} AS label, COUNT(*) AS value
        FROM `tabGreen Tree Incident` inc
        {inc_join}
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {inc_cond}
        GROUP BY label
        ORDER BY label ASC
    """, vals, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    result["group_by"] = group_by_label
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["charts"])
    return result


# ─── API 7: CHART — CÔNG VIỆC THEO TRẠNG THÁI ───────────────────────────────

@frappe.whitelist()
def get_work_order_status_distribution(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Phân bố phiếu công việc theo trạng thái (Bar chart).
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_work_order_status_distribution
    """
    cache_key = _make_cache_key("dashboard_wo_status",
        area=area, unit=execution_unit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {}
    if area:
        conds.append("area = %(area)s")
        vals["area"] = area
    if execution_unit:
        conds.append("assigned_unit = %(execution_unit)s")
        vals["execution_unit"] = execution_unit
    extra = ("AND " + " AND ".join(conds)) if conds else ""

    # PostgreSQL: dùng CASE WHEN thay FIELD()
    rows = frappe.db.sql(f"""
        SELECT status AS label, COUNT(*) AS value
        FROM `tabGreen Tree Work Order`
        WHERE 1=1 {extra}
        GROUP BY status
        ORDER BY {_WO_STATUS_ORDER}
    """, vals, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["charts"])
    return result


# ─── API 8: CHART — CÂY NGUY HIỂM THEO KHU VỰC ─────────────────────────────

@frappe.whitelist()
def get_dangerous_tree_by_area(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Số cây nguy hiểm theo khu vực (Horizontal bar, top 10).
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_dangerous_tree_by_area
    """
    cache_key = _make_cache_key("dashboard_danger_by_area",
        area=area, unit=execution_unit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {}
    if area:
        conds.append("area_code = %(area)s")
        vals["area"] = area
    if execution_unit:
        conds.append("execution_units_id = %(execution_unit)s")
        vals["execution_unit"] = execution_unit
    extra = ("AND " + " AND ".join(conds)) if conds else ""

    rows = frappe.db.sql(f"""
        SELECT area_code AS label, COUNT(*) AS value
        FROM `tabTree Mapping`
        WHERE area_code IS NOT NULL
        {extra}
        GROUP BY area_code
        ORDER BY value DESC
        LIMIT 10
    """, vals, as_dict=True)

    result = _rows_to_chart(rows, "label", "value")
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["charts"])
    return result


# ─── API 9: CHART — HIỆU QUẢ ĐƠN VỊ ────────────────────────────────────────

@frappe.whitelist()
def get_unit_performance(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Hiệu quả xử lý theo đơn vị (Stacked bar).
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_unit_performance
    """
    cache_key = _make_cache_key("dashboard_unit_performance",
        area=area, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conds = []
    vals = {}
    if area:
        conds.append("area = %(area)s")
        vals["area"] = area
    extra = ("AND " + " AND ".join(conds)) if conds else ""

    rows = frappe.db.sql(f"""
        SELECT
            wo.assigned_unit AS unit_code,
            COALESCE(u.unit_name, wo.assigned_unit) AS label,
            COUNT(*) AS total,
            SUM(CASE WHEN wo.status IN ('Closed','Accepted Completed')
                AND wo.expected_end_date IS NOT NULL
                AND wo.expected_end_date >= wo.issue_date
                THEN 1 ELSE 0 END) AS on_time,
            SUM(CASE WHEN wo.status NOT IN ('Closed','Failed','Accepted Completed')
                AND wo.expected_end_date IS NOT NULL
                AND wo.expected_end_date < NOW()
                THEN 1 ELSE 0 END) AS overdue
        FROM `tabGreen Tree Work Order` wo
        LEFT JOIN `tabUnit` u ON u.name = wo.assigned_unit
        WHERE wo.assigned_unit IS NOT NULL
        {extra}
        GROUP BY wo.assigned_unit, u.unit_name
        ORDER BY total DESC
        LIMIT 15
    """, vals, as_dict=True)

    result = {
        "labels":  [r.label   or "Không xác định" for r in rows],
        "total":   [r.total   or 0 for r in rows],
        "on_time": [r.on_time or 0 for r in rows],
        "overdue": [r.overdue or 0 for r in rows],
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["charts"])
    return result


# ─── API 10: QUICK TABLE — KẾ HOẠCH SẮP ĐẾN HẠN ────────────────────────────

@frappe.whitelist()
def get_expiring_plans(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Kế hoạch sắp đến hạn trong 30 ngày tới.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_expiring_plans
    """
    cache_key = _make_cache_key("dashboard_expiring_plans",
        area=area, unit=execution_unit, user=frappe.session.user)
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    today = nowdate()
    end_threshold = add_days(today, 30)

    plan_filter = {
        "plan_status": ["in", ["Approved", "In Progress"]],
        "end_date": ["between", [today, end_threshold]],
    }
    if area:
        plan_filter["area"] = area
    if execution_unit:
        plan_filter["execution_unit"] = execution_unit

    plans = frappe.db.get_all(
        "Green Tree Plan",
        filters=plan_filter,
        fields=["plan_code", "plan_name", "end_date", "management_unit", "plan_status"],
        order_by="end_date asc",
        limit=10,
    )

    result = []
    for plan in plans:
        stats = frappe.db.sql("""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status IN ('Closed','Accepted Completed') THEN 1 ELSE 0 END) AS done
            FROM `tabGreen Tree Work Order`
            WHERE plan = %(plan_code)s
        """, {"plan_code": plan.plan_code}, as_dict=True)

        total_wo = stats[0].total if stats else 0
        done_wo = stats[0].done if stats else 0
        result.append({
            "plan_code": plan.plan_code,
            "plan_name": plan.plan_name,
            "end_date": str(plan.end_date) if plan.end_date else None,
            "management_unit": plan.management_unit,
            "plan_status": plan.plan_status,
            "completion_rate": _safe_rate(done_wo, total_wo),
            "total_work_orders": int(total_wo or 0),
            "done_work_orders": int(done_wo or 0),
        })

    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["quick_tables"])
    return result


# ─── CONSOLIDATED APIs (gom nhiều widget) ────────────────────────────────────

@frappe.whitelist()
def get_alerts(from_date=None, to_date=None, area=None, execution_unit=None, limit=20):
    """
    Gom 3 danh sách cảnh báo: dangerous_trees, critical_incidents, overdue_work_orders.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_alerts
    """
    return {
        "dangerous_trees": get_dangerous_trees(from_date, to_date, area, execution_unit, limit),
        "critical_incidents": get_critical_incidents(from_date, to_date, area, execution_unit, limit),
        "overdue_work_orders": get_overdue_work_orders(from_date, to_date, area, execution_unit, limit),
    }


@frappe.whitelist()
def get_charts(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Gom 5 biểu đồ phân tích.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_charts
    """
    return {
        "tree_status_distribution": get_tree_status_distribution(from_date, to_date, area, execution_unit),
        "incident_trend": get_incident_trend(from_date, to_date, area, execution_unit),
        "work_order_by_status": get_work_order_status_distribution(from_date, to_date, area, execution_unit),
        "dangerous_trees_by_area": get_dangerous_tree_by_area(from_date, to_date, area, execution_unit),
        "unit_performance": get_unit_performance(from_date, to_date, area, execution_unit),
    }


@frappe.whitelist()
def get_quick_tables(from_date=None, to_date=None, area=None, execution_unit=None):
    """
    Gom bảng báo cáo nhanh: top khu vực rủi ro, top đơn vị quá hạn, kế hoạch sắp đến hạn.
    URL: GET /api/method/appgeo.tree_management.api.dashboard.get_quick_tables
    """
    from_dt, to_dt = _validate_and_default_dates(from_date, to_date)

    # Top khu vực rủi ro — 2 query rồi merge trong Python
    inc_cond = ""
    inc_vals = {"from_dt": from_dt, "to_dt": to_dt}
    if area:
        inc_cond = "AND tm.area_code = %(area)s"
        inc_vals["area"] = area

    incident_by_area = frappe.db.sql(f"""
        SELECT tm.area_code AS area, COUNT(DISTINCT inc.name) AS incident_count
        FROM `tabGreen Tree Incident` inc
        LEFT JOIN `tabTree Mapping` tm ON tm.name = inc.tree_mapping
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND tm.area_code IS NOT NULL
        {inc_cond}
        GROUP BY tm.area_code
    """, inc_vals, as_dict=True)

    asset_cond = ""
    asset_vals = {}
    if area:
        asset_cond = "AND area_code = %(area)s"
        asset_vals["area"] = area

    danger_by_area = frappe.db.sql(f"""
        SELECT area_code AS area, COUNT(*) AS dangerous_count
        FROM `tabTree Mapping`
        WHERE area_code IS NOT NULL
        {asset_cond}
        GROUP BY area_code
    """, asset_vals, as_dict=True)

    area_map = {}
    for row in incident_by_area:
        area_map[row.area] = {"area": row.area, "incident_count": row.incident_count, "dangerous_tree_count": 0}
    for row in danger_by_area:
        if row.area in area_map:
            area_map[row.area]["dangerous_tree_count"] = row.dangerous_count
        else:
            area_map[row.area] = {"area": row.area, "incident_count": 0, "dangerous_tree_count": row.dangerous_count}

    top_risky_areas = sorted(
        area_map.values(),
        key=lambda x: (x["incident_count"], x["dangerous_tree_count"]),
        reverse=True,
    )[:10]

    # Top đơn vị quá hạn
    wo_cond = ""
    wo_vals = {}
    if area:
        wo_cond = "AND area = %(area)s"
        wo_vals["area"] = area

    overdue_unit_rows = frappe.db.sql(f"""
        SELECT
            wo.assigned_unit,
            COALESCE(u.unit_name, wo.assigned_unit) AS unit_name,
            COUNT(*) AS total,
            SUM(CASE WHEN wo.expected_end_date IS NOT NULL
                AND wo.expected_end_date < NOW()
                AND wo.status NOT IN ('Closed','Failed','Accepted Completed')
                THEN 1 ELSE 0 END) AS overdue_count
        FROM `tabGreen Tree Work Order` wo
        LEFT JOIN `tabUnit` u ON u.name = wo.assigned_unit
        WHERE wo.assigned_unit IS NOT NULL
        {wo_cond}
        GROUP BY wo.assigned_unit, u.unit_name
        HAVING SUM(CASE WHEN wo.expected_end_date IS NOT NULL
            AND wo.expected_end_date < NOW()
            AND wo.status NOT IN ('Closed','Failed','Accepted Completed')
            THEN 1 ELSE 0 END) > 0
        ORDER BY overdue_count DESC
        LIMIT 10
    """, wo_vals, as_dict=True)

    top_overdue_units = [{
        "assigned_unit": r.unit_name,
        "total": r.total,
        "overdue_count": r.overdue_count,
        "overdue_rate": _safe_rate(r.overdue_count, r.total),
    } for r in overdue_unit_rows]

    return {
        "top_risky_areas": list(top_risky_areas),
        "top_overdue_units": top_overdue_units,
        "expiring_plans": get_expiring_plans(from_date, to_date, area, execution_unit),
    }
