"""
appgeo/tree_management/api/reports.py
Báo cáo Thống kê Cây xanh Đô thị — R03 → R10
PostgreSQL-compatible (bimspace-bench / Frappe)
"""

import frappe
from frappe.utils import nowdate, add_days, getdate, now_datetime


# ─── CONSTANTS ────────────────────────────────────────────────────────────────

CLOSED_WO_STATUSES = ("'Closed'", "'Accepted Completed'")
OPEN_WO_STATUSES_NOT_DONE = ("'New'", "'Assigned'", "'Accepted'", "'In Progress'",
                              "'On Hold'", "'Completed Pending Acceptance'")
CLOSED_INCIDENT_STATUSES = ("'Resolved'", "'Closed'", "'Cancelled'")
EXCLUDED_TREE_STATUS = ("'Removed'", "'Replaced'", "'Monitoring Stopped'")

SLA_HOURS = {"Emergency": 4, "High": 24, "Normal": 72}

CACHE_TTL = {
    "tree_status": 300,
    "incident": 180,
    "inspection": 180,
    "plan_progress": 120,
    "work_order": 120,
    "unit_performance": 180,
    "species": 300,
    "periodic": 300,
}


# ─── HELPERS ──────────────────────────────────────────────────────────────────

def _safe_rate(numerator, denominator):
    if not denominator:
        return 0.0
    return round(float(numerator or 0) / float(denominator) * 100, 1)


def _validate_dates(from_date=None, to_date=None):
    """Returns ('YYYY-MM-DD 00:00:00', 'YYYY-MM-DD 23:59:59')"""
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
    """
    Returns (date_expr, group_by_label) for PostgreSQL.
    date_expr contains placeholder 'DT_FIELD' to be replaced by caller.
    """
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


def _build_tree_summary(rows):
    if not rows:
        return {
            "total_areas": 0,
            "total_trees": 0,
            "highest_risk_area": None,
            "avg_risk_index": 0.0,
        }
    total_trees = sum(r.get("total_trees") or 0 for r in rows)
    highest = max(rows, key=lambda r: r.get("risk_index") or 0, default=None)
    avg_risk = round(
        sum(r.get("risk_index") or 0 for r in rows) / len(rows), 1
    ) if rows else 0.0
    return {
        "total_areas": len(rows),
        "total_trees": total_trees,
        "highest_risk_area": highest.get("area_code") if highest else None,
        "avg_risk_index": avg_risk,
    }


# ─── R03: Tree Status Report ──────────────────────────────────────────────────

@frappe.whitelist()
def get_tree_status_report(area_type=None, management_unit=None, province_name=None):
    """
    R03 — Tình trạng cây theo khu vực.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_tree_status_report
    """
    cache_key = _make_cache_key(
        "report_tree_status",
        area_type=area_type,
        management_unit=management_unit,
        province_name=province_name,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    conditions = []
    values = {}

    area_join = ""
    area_select = ""

    if area_type or province_name:
        area_join = 'LEFT JOIN `tabArea` a ON a.area_code = tm.area_code'
        area_select = ", a.area_name, a.area_type"
        if area_type:
            conditions.append("a.area_type = %(area_type)s")
            values["area_type"] = area_type
        if province_name:
            conditions.append("a.province_name = %(province_name)s")
            values["province_name"] = province_name
    else:
        # Always join for name info
        area_join = 'LEFT JOIN `tabArea` a ON a.area_code = tm.area_code'
        area_select = ", a.area_name, a.area_type"

    if management_unit:
        conditions.append("tm.management_units_id = %(management_unit)s")
        values["management_unit"] = management_unit

    where = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    # Derive safety-level stats from latest inspection per tree
    # (tabGreen Tree Asset does not exist yet; use tabGreen Tree Inspection Tree data)
    rows = frappe.db.sql(f"""
        WITH latest_inspection AS (
            SELECT
                git.tree_mapping,
                gi.safety_level,
                ROW_NUMBER() OVER (
                    PARTITION BY git.tree_mapping
                    ORDER BY gi.inspection_date DESC NULLS LAST
                ) AS rn
            FROM `tabGreen Tree Inspection Tree` git
            JOIN `tabGreen Tree Inspection` gi ON gi.name = git.parent
        ),
        tree_safety AS (
            SELECT tree_mapping, safety_level
            FROM latest_inspection WHERE rn = 1
        ),
        inspection_per_area AS (
            SELECT tm2.area_code,
                COUNT(DISTINCT gi2.name) AS inspection_count,
                COUNT(DISTINCT git2.tree_mapping) AS trees_inspected
            FROM `tabGreen Tree Inspection Tree` git2
            JOIN `tabGreen Tree Inspection` gi2 ON gi2.name = git2.parent
            JOIN `tabTree Mapping` tm2 ON tm2.name = git2.tree_mapping
            WHERE tm2.area_code IS NOT NULL
            GROUP BY tm2.area_code
        ),
        incident_per_area AS (
            SELECT tm3.area_code,
                COUNT(DISTINCT inc3.name) AS incident_count
            FROM `tabGreen Tree Incident Tree` git3
            JOIN `tabGreen Tree Incident` inc3 ON inc3.name = git3.parent
            JOIN `tabTree Mapping` tm3 ON tm3.name = git3.tree_mapping
            WHERE tm3.area_code IS NOT NULL
            GROUP BY tm3.area_code
        )
        SELECT
            tm.area_code
            {area_select},
            COUNT(*) AS total_trees,
            SUM(CASE
                WHEN ts.safety_level IN ('Dangerous', 'Emergency')
                THEN 1 ELSE 0 END) AS dangerous,
            SUM(CASE
                WHEN ts.safety_level IN ('Caution', 'Needs Treatment', 'Under Observation')
                THEN 1 ELSE 0 END) AS monitoring,
            SUM(CASE WHEN ts.safety_level = 'Normal' THEN 1 ELSE 0 END) AS normal_count,
            0 AS removed,
            MAX(COALESCE(ipa.inspection_count, 0)) AS inspection_count,
            MAX(COALESCE(ipa.trees_inspected, 0)) AS trees_inspected,
            MAX(COALESCE(ia.incident_count, 0)) AS incident_count
        FROM `tabTree Mapping` tm
        LEFT JOIN tree_safety ts ON ts.tree_mapping = tm.name
        {area_join}
        LEFT JOIN inspection_per_area ipa ON ipa.area_code = tm.area_code
        LEFT JOIN incident_per_area ia ON ia.area_code = tm.area_code
        {where}
        GROUP BY tm.area_code, a.area_name, a.area_type
        ORDER BY dangerous DESC NULLS LAST
    """, values, as_dict=True)

    for r in rows:
        active = (r.get("total_trees") or 0) - (r.get("removed") or 0)
        r["risk_index"] = _safe_rate(r.get("dangerous") or 0, active) if active else 0.0

    result = {"by_area": rows, "summary": _build_tree_summary(rows)}
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["tree_status"])
    return result


# ─── R04: Incident Report ─────────────────────────────────────────────────────

@frappe.whitelist()
def get_incident_report(from_date=None, to_date=None, area=None,
                        management_unit=None, incident_level=None):
    """
    R04 — Phân tích sự cố.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_incident_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_incident",
        from_dt=from_dt, to_dt=to_dt,
        area=area, management_unit=management_unit, incident_level=incident_level,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if incident_level:
        extra_cond += " AND incident_level = %(incident_level)s"
        values["incident_level"] = incident_level

    # Summary
    summary_row = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN incident_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count,
            SUM(CASE WHEN status NOT IN ('Resolved','Closed','Cancelled') THEN 1 ELSE 0 END) AS open_count
        FROM `tabGreen Tree Incident`
        WHERE incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
    """, values, as_dict=True)[0]

    # Resolution time — PostgreSQL: EXTRACT(EPOCH FROM ...) / 3600
    resolution_stats = frappe.db.sql(f"""
        SELECT
            AVG(EXTRACT(EPOCH FROM (resolved_datetime - incident_datetime)) / 3600.0) AS avg_resolution_hours,
            COUNT(*) AS total_resolved,
            SUM(CASE
                WHEN incident_level = 'Emergency'
                    AND EXTRACT(EPOCH FROM (resolved_datetime - incident_datetime)) / 3600.0 <= 4 THEN 1
                WHEN incident_level = 'High'
                    AND EXTRACT(EPOCH FROM (resolved_datetime - incident_datetime)) / 3600.0 <= 24 THEN 1
                WHEN incident_level = 'Normal'
                    AND EXTRACT(EPOCH FROM (resolved_datetime - incident_datetime)) / 3600.0 <= 72 THEN 1
                ELSE 0
            END) AS on_time_count
        FROM `tabGreen Tree Incident`
        WHERE status IN ('Resolved', 'Closed')
        AND resolved_datetime IS NOT NULL
        AND incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
    """, values, as_dict=True)[0]

    on_time_rate = _safe_rate(
        resolution_stats.get("on_time_count") or 0,
        resolution_stats.get("total_resolved") or 0,
    )

    # Trend
    date_expr, group_by = _auto_granularity(from_dt, to_dt)
    trend_expr = date_expr.replace("DT_FIELD", "incident_datetime")
    trend_rows = frappe.db.sql(f"""
        SELECT {trend_expr} AS period, COUNT(*) AS count
        FROM `tabGreen Tree Incident`
        WHERE incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        GROUP BY period ORDER BY period ASC
    """, values, as_dict=True)

    # By level
    level_rows = frappe.db.sql(f"""
        SELECT incident_level, COUNT(*) AS count
        FROM `tabGreen Tree Incident`
        WHERE incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        GROUP BY incident_level
        ORDER BY count DESC
    """, values, as_dict=True)

    # By type (top 10)
    type_rows = frappe.db.sql(f"""
        SELECT incident_type, COUNT(*) AS count
        FROM `tabGreen Tree Incident`
        WHERE incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND incident_type IS NOT NULL
        {extra_cond}
        GROUP BY incident_type ORDER BY count DESC LIMIT 10
    """, values, as_dict=True)
    total = summary_row.get("total") or 1
    for r in type_rows:
        r["pct"] = _safe_rate(r.get("count") or 0, total)

    # By source
    source_rows = frappe.db.sql(f"""
        SELECT incident_source, COUNT(*) AS count
        FROM `tabGreen Tree Incident`
        WHERE incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND incident_source IS NOT NULL
        {extra_cond}
        GROUP BY incident_source ORDER BY count DESC
    """, values, as_dict=True)
    for r in source_rows:
        r["pct"] = _safe_rate(r.get("count") or 0, total)

    # By area (via Incident Tree → Tree Mapping)
    area_rows = frappe.db.sql(f"""
        SELECT
            tm.area_code AS area,
            COUNT(DISTINCT inc.name) AS count,
            SUM(CASE WHEN inc.incident_level = 'Emergency' THEN 1 ELSE 0 END) AS emergency_count
        FROM `tabGreen Tree Incident` inc
        LEFT JOIN `tabGreen Tree Incident Tree` git ON git.parent = inc.name
        LEFT JOIN `tabTree Mapping` tm ON tm.name = git.tree_mapping
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND tm.area_code IS NOT NULL
        {extra_cond}
        GROUP BY tm.area_code
        ORDER BY count DESC LIMIT 10
    """, values, as_dict=True)

    result = {
        "summary": {
            "total_incidents": summary_row.get("total") or 0,
            "emergency_count": summary_row.get("emergency_count") or 0,
            "open_count": summary_row.get("open_count") or 0,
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


# ─── R05: Inspection Report ───────────────────────────────────────────────────

@frappe.whitelist()
def get_inspection_report(from_date=None, to_date=None, area=None, management_unit=None):
    """
    R05 — Kết quả kiểm tra cây.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_inspection_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_inspection",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND git.area_code = %(area)s"
        values["area"] = area

    # Trend
    date_expr, group_by = _auto_granularity(from_dt, to_dt)
    trend_expr = date_expr.replace("DT_FIELD", "gi.inspection_date")
    trend_rows = frappe.db.sql(f"""
        SELECT {trend_expr} AS period, COUNT(*) AS count
        FROM `tabGreen Tree Inspection` gi
        WHERE gi.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        GROUP BY period ORDER BY period ASC
    """, values, as_dict=True)

    # By safety level distribution (field name is 'safety_level' on Green Tree Inspection)
    safety_rows = frappe.db.sql(f"""
        SELECT gi.safety_level, COUNT(*) AS count
        FROM `tabGreen Tree Inspection` gi
        WHERE gi.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND gi.safety_level IS NOT NULL
        GROUP BY gi.safety_level ORDER BY count DESC
    """, values, as_dict=True)

    # Total inspections in period
    total_inspections = frappe.db.sql("""
        SELECT COUNT(*) FROM `tabGreen Tree Inspection`
        WHERE inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
    """, values)[0][0] or 0

    # Trees inspected vs total managed
    total_managed = frappe.db.sql("""
        SELECT COUNT(*) FROM `tabTree Mapping`
    """)[0][0] or 0

    trees_inspected = frappe.db.sql("""
        SELECT COUNT(DISTINCT git.tree_mapping)
        FROM `tabGreen Tree Inspection Tree` git
        JOIN `tabGreen Tree Inspection` gi ON gi.name = git.parent
        WHERE gi.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
    """, values)[0][0] or 0

    # Trees NOT inspected in 90 days
    threshold = add_days(nowdate(), -90)
    uninspected_trees = frappe.db.sql("""
        SELECT COUNT(DISTINCT tm.name)
        FROM `tabTree Mapping` tm
        WHERE tm.name NOT IN (
            SELECT DISTINCT git.tree_mapping
            FROM `tabGreen Tree Inspection Tree` git
            JOIN `tabGreen Tree Inspection` gi ON gi.name = git.parent
            WHERE gi.inspection_date >= %(threshold)s
        )
    """, {"threshold": threshold})[0][0] or 0

    # Recommended actions top 10
    action_rows = frappe.db.sql(f"""
        SELECT gi.recommended_action, COUNT(*) AS count
        FROM `tabGreen Tree Inspection` gi
        WHERE gi.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND gi.recommended_action IS NOT NULL
        GROUP BY gi.recommended_action ORDER BY count DESC LIMIT 10
    """, values, as_dict=True)
    for r in action_rows:
        r["pct"] = _safe_rate(r.get("count") or 0, total_inspections)

    # Generate incident / plan recommendation rates
    gen_rows = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN generate_incident = 1 THEN 1 ELSE 0 END) AS gen_incident,
            SUM(CASE WHEN generate_plan_recommendation = 1 THEN 1 ELSE 0 END) AS gen_plan
        FROM `tabGreen Tree Inspection`
        WHERE inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
    """, values, as_dict=True)[0]

    # Part conditions summary (root, trunk, branch, leaf)
    part_rows = frappe.db.sql(f"""
        SELECT
            SUM(CASE WHEN gi.root_status NOT IN ('Normal', '') AND gi.root_status IS NOT NULL THEN 1 ELSE 0 END) AS root_issues,
            SUM(CASE WHEN gi.trunk_status NOT IN ('Normal', '') AND gi.trunk_status IS NOT NULL THEN 1 ELSE 0 END) AS trunk_issues,
            SUM(CASE WHEN gi.branch_status NOT IN ('Normal', '') AND gi.branch_status IS NOT NULL THEN 1 ELSE 0 END) AS branch_issues,
            SUM(CASE WHEN gi.leaf_status NOT IN ('Normal', '') AND gi.leaf_status IS NOT NULL THEN 1 ELSE 0 END) AS leaf_issues,
            SUM(CASE WHEN gi.pest_status NOT IN ('None', '') AND gi.pest_status IS NOT NULL THEN 1 ELSE 0 END) AS pest_issues
        FROM `tabGreen Tree Inspection` gi
        WHERE gi.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
    """, values, as_dict=True)[0]

    result = {
        "summary": {
            "total_inspections": total_inspections,
            "trees_inspected": trees_inspected,
            "total_managed": total_managed,
            "uninspected_90d": uninspected_trees,
            "coverage_rate": _safe_rate(trees_inspected, total_managed),
            "gen_incident_rate": _safe_rate(gen_rows.get("gen_incident") or 0, gen_rows.get("total") or 0),
            "gen_plan_rate": _safe_rate(gen_rows.get("gen_plan") or 0, gen_rows.get("total") or 0),
        },
        "trend": {
            "labels": [str(r.get("period") or "") for r in trend_rows],
            "values": [r.get("count") or 0 for r in trend_rows],
            "group_by": group_by,
        },
        "by_safety_level": {
            "labels": [r.get("safety_level") or "Không xác định" for r in safety_rows],
            "values": [r.get("count") or 0 for r in safety_rows],
        },  # safety_level field confirmed
        "recommended_actions": action_rows,
        "part_conditions": {
            "root_issues": part_rows.get("root_issues") or 0,
            "trunk_issues": part_rows.get("trunk_issues") or 0,
            "branch_issues": part_rows.get("branch_issues") or 0,
            "leaf_issues": part_rows.get("leaf_issues") or 0,
            "pest_issues": part_rows.get("pest_issues") or 0,
        },
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["inspection"])
    return result


# ─── R06: Plan Progress Report ────────────────────────────────────────────────

@frappe.whitelist()
def get_plan_progress_report(from_date=None, to_date=None, area=None, management_unit=None):
    """
    R06 — Tiến độ kế hoạch.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_plan_progress_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_plan_progress",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND p.area = %(area)s"
        values["area"] = area
    if management_unit:
        extra_cond += " AND p.management_unit = %(management_unit)s"
        values["management_unit"] = management_unit

    plans = frappe.db.sql(f"""
        SELECT
            p.name,
            p.plan_code,
            p.plan_name,
            p.plan_type,
            p.plan_status,
            p.start_date,
            p.end_date,
            COALESCE(p.total_tree_count, 0) AS total_tree_count,
            COALESCE(p.completed_tree_count, 0) AS completed_tree_count
        FROM `tabGreen Tree Plan` p
        WHERE (
            (p.start_date BETWEEN %(from_dt)s AND %(to_dt)s)
            OR (p.end_date BETWEEN %(from_dt)s AND %(to_dt)s)
            OR (p.start_date <= %(from_dt)s AND p.end_date >= %(to_dt)s)
        )
        AND p.plan_status NOT IN ('Draft', 'Cancelled')
        {extra_cond}
        ORDER BY p.start_date ASC
    """, values, as_dict=True)

    today_str = nowdate()

    result_plans = []
    for p in plans:
        plan_name_val = p.get("name")
        wo_stats = frappe.db.sql("""
            SELECT
                COUNT(*) AS total_wo,
                SUM(CASE WHEN status IN ('Closed', 'Accepted Completed') THEN 1 ELSE 0 END) AS completed_wo,
                SUM(CASE WHEN status NOT IN ('Closed', 'Failed', 'Accepted Completed', 'Cancelled')
                    AND expected_end_date < %(today)s THEN 1 ELSE 0 END) AS overdue_wo
            FROM `tabGreen Tree Work Order`
            WHERE plan = %(plan)s
        """, {"plan": plan_name_val, "today": today_str}, as_dict=True)[0]

        total_wo = wo_stats.get("total_wo") or 0
        completed_wo = wo_stats.get("completed_wo") or 0
        overdue_wo = wo_stats.get("overdue_wo") or 0
        completion_rate = _safe_rate(completed_wo, total_wo)

        # Days remaining
        end_date = p.get("end_date")
        days_remaining = None
        if end_date:
            try:
                from datetime import date
                ed = date.fromisoformat(str(end_date))
                td_date = date.fromisoformat(today_str)
                days_remaining = (ed - td_date).days
            except Exception:
                days_remaining = None

        # Health status
        health = _calc_plan_health(
            start_date=p.get("start_date"),
            end_date=end_date,
            completion_rate=completion_rate,
            overdue_wo=overdue_wo,
            total_wo=total_wo,
            today_str=today_str,
        )

        result_plans.append({
            "plan_code": p.get("plan_code") or p.get("name"),
            "plan_name": p.get("plan_name") or "",
            "plan_type": p.get("plan_type") or "",
            "plan_status": p.get("plan_status") or "",  # already correct field name
            "start_date": str(p.get("start_date") or ""),
            "end_date": str(end_date or ""),
            "days_remaining": days_remaining,
            "total_tree_count": p.get("total_tree_count") or 0,
            "completed_tree_count": p.get("completed_tree_count") or 0,
            "total_wo": total_wo,
            "completed_wo": completed_wo,
            "overdue_wo": overdue_wo,
            "completion_rate": completion_rate,
            "health": health,
        })

    # Summary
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
    """Tính health status của kế hoạch."""
    if completion_rate >= 100:
        return "completed"
    try:
        from datetime import date
        today = date.fromisoformat(today_str)
        if end_date:
            ed = date.fromisoformat(str(end_date))
            days_remaining = (ed - today).days
            if days_remaining < 0:
                return "at_risk"  # Đã qua hạn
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


# ─── R07: Work Order Report ───────────────────────────────────────────────────

@frappe.whitelist()
def get_work_order_report(from_date=None, to_date=None, area=None, management_unit=None):
    """
    R07 — Hiệu suất phiếu công việc.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_work_order_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_work_order",
        from_dt=from_dt, to_dt=to_dt, area=area, management_unit=management_unit,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND wo.area = %(area)s"
        values["area"] = area
    if management_unit:
        extra_cond += " AND wo.assigned_unit = %(management_unit)s"
        values["management_unit"] = management_unit

    today_str = nowdate()

    # By status (funnel)
    status_rows = frappe.db.sql(f"""
        SELECT status, COUNT(*) AS count
        FROM `tabGreen Tree Work Order` wo
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
        GROUP BY status
        ORDER BY count DESC
    """, values, as_dict=True)

    # By work type
    type_rows = frappe.db.sql(f"""
        SELECT work_type, COUNT(*) AS count
        FROM `tabGreen Tree Work Order` wo
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND work_type IS NOT NULL
        {extra_cond}
        GROUP BY work_type ORDER BY count DESC
    """, values, as_dict=True)

    # Completion time — acceptance_date is on Green Tree Acceptance, not Work Order
    completion_rows = frappe.db.sql(f"""
        SELECT
            wo.work_type,
            AVG(EXTRACT(EPOCH FROM (a.acceptance_date - wo.issue_date)) / 86400.0) AS avg_days,
            COUNT(*) AS total
        FROM `tabGreen Tree Work Order` wo
        JOIN `tabGreen Tree Acceptance` a ON a.work_order = wo.name
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.status IN ('Closed', 'Accepted Completed')
        {extra_cond}
        GROUP BY wo.work_type
        ORDER BY avg_days DESC
    """, values, as_dict=True)

    # On-time rate (acceptance_date on Acceptance table)
    ontime_row = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total_completed,
            SUM(CASE WHEN a.acceptance_date <= wo.expected_end_date THEN 1 ELSE 0 END) AS on_time
        FROM `tabGreen Tree Work Order` wo
        JOIN `tabGreen Tree Acceptance` a ON a.work_order = wo.name
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.status IN ('Closed', 'Accepted Completed')
        {extra_cond}
    """, values, as_dict=True)[0]

    # Rework rate from acceptance
    rework_row = frappe.db.sql(f"""
        SELECT
            COUNT(*) AS total_acceptance,
            SUM(CASE WHEN a.rework_required = 1 THEN 1 ELSE 0 END) AS rework_count
        FROM `tabGreen Tree Acceptance` a
        JOIN `tabGreen Tree Work Order` wo ON wo.name = a.work_order
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        {extra_cond}
    """, values, as_dict=True)[0]

    # Overdue backlog (top 10)
    backlog_rows = frappe.db.sql(f"""
        SELECT
            wo.work_order_code,
            wo.area,
            wo.assigned_unit,
            wo.work_type,
            wo.status,
            wo.issue_date,
            wo.expected_end_date,
            EXTRACT(EPOCH FROM (NOW() - wo.issue_date)) / 86400.0 AS days_open
        FROM `tabGreen Tree Work Order` wo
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
            "labels": [r.get("work_type") or "Không xác định" for r in type_rows],
            "values": [r.get("count") or 0 for r in type_rows],
        },
        "completion_time_by_type": completion_rows,
        "overdue_backlog": backlog_rows,
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["work_order"])
    return result


# ─── R08: Unit Performance Report ─────────────────────────────────────────────

@frappe.whitelist()
def get_unit_performance_report(from_date=None, to_date=None, area=None):
    """
    R08 — Hiệu suất đơn vị thực hiện.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_unit_performance_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_unit_performance",
        from_dt=from_dt, to_dt=to_dt, area=area,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    extra_cond = ""
    if area:
        extra_cond += " AND wo.area = %(area)s"
        values["area"] = area

    today_str = nowdate()

    # acceptance_date is on Green Tree Acceptance, not Work Order — join to get on-time info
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
        FROM `tabGreen Tree Work Order` wo
        LEFT JOIN `tabGreen Tree Acceptance` a ON a.work_order = wo.name
        WHERE wo.issue_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND wo.assigned_unit IS NOT NULL
        {extra_cond}
        GROUP BY wo.assigned_unit
        ORDER BY completed_on_time DESC
    """, {**values, "today": today_str}, as_dict=True)

    result_units = []
    for unit in unit_stats:
        assigned_unit = unit.get("assigned_unit")
        acc = frappe.db.sql(f"""
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN a.rework_required = 1 THEN 1 ELSE 0 END) AS rework
            FROM `tabGreen Tree Acceptance` a
            JOIN `tabGreen Tree Work Order` wo ON wo.name = a.work_order
            WHERE wo.assigned_unit = %(unit)s
            AND a.acceptance_date BETWEEN %(from_dt)s AND %(to_dt)s
        """, {"unit": assigned_unit, **values}, as_dict=True)[0]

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

        # Composite score (weighted)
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

    # Sort by score desc
    result_units.sort(key=lambda u: u["score"], reverse=True)

    frappe.cache().set_value(cache_key, result_units, expires_in_sec=CACHE_TTL["unit_performance"])
    return result_units


# ─── R09: Species Report ──────────────────────────────────────────────────────

@frappe.whitelist()
def get_species_report(from_date=None, to_date=None, area=None):
    """
    R09 — Phân tích theo loại cây.
    URL: GET /api/method/appgeo.tree_management.api.reports.get_species_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)
    cache_key = _make_cache_key(
        "report_species",
        from_dt=from_dt, to_dt=to_dt, area=area,
    )
    cached = frappe.cache().get_value(cache_key)
    if cached:
        return cached

    values = {"from_dt": from_dt, "to_dt": to_dt}
    area_cond = ""
    if area:
        area_cond = "AND tm.area_code = %(area)s"
        values["area"] = area

    # Tree count by species — derive dangerous count from latest inspection safety_level
    species_rows = frappe.db.sql(f"""
        WITH latest_insp AS (
            SELECT git.tree_mapping, gi.safety_level,
                   ROW_NUMBER() OVER (
                       PARTITION BY git.tree_mapping
                       ORDER BY gi.inspection_date DESC NULLS LAST
                   ) AS rn
            FROM `tabGreen Tree Inspection Tree` git
            JOIN `tabGreen Tree Inspection` gi ON gi.name = git.parent
        ),
        tree_safety AS (
            SELECT tree_mapping, safety_level FROM latest_insp WHERE rn = 1
        )
        SELECT
            tm.species_id,
            COUNT(*) AS total_trees,
            SUM(CASE
                WHEN ts.safety_level IN ('Dangerous', 'Emergency')
                THEN 1 ELSE 0 END) AS dangerous_count
        FROM `tabTree Mapping` tm
        LEFT JOIN tree_safety ts ON ts.tree_mapping = tm.name
        WHERE tm.species_id IS NOT NULL
        {area_cond}
        GROUP BY tm.species_id
        ORDER BY total_trees DESC
        LIMIT 20
    """, values, as_dict=True)

    # Incidents by species
    incident_by_species = frappe.db.sql(f"""
        SELECT tm.species_id, COUNT(DISTINCT inc.name) AS incident_count
        FROM `tabGreen Tree Incident` inc
        JOIN `tabGreen Tree Incident Tree` git ON git.parent = inc.name
        JOIN `tabTree Mapping` tm ON tm.name = git.tree_mapping
        WHERE inc.incident_datetime BETWEEN %(from_dt)s AND %(to_dt)s
        AND tm.species_id IS NOT NULL
        {area_cond}
        GROUP BY tm.species_id
        ORDER BY incident_count DESC
    """, values, as_dict=True)
    incident_map = {r.get("species_id"): r.get("incident_count") or 0 for r in incident_by_species}

    # Inspection quality by species (use safety_level, not overall_safety_level)
    inspection_by_species = frappe.db.sql(f"""
        SELECT
            tm.species_id,
            COUNT(*) AS total_inspections,
            SUM(CASE WHEN gi.safety_level = 'Normal' THEN 1 ELSE 0 END) AS normal_count,
            SUM(CASE WHEN gi.pest_status NOT IN ('None', '') AND gi.pest_status IS NOT NULL THEN 1 ELSE 0 END) AS pest_count
        FROM `tabGreen Tree Inspection Tree` git
        JOIN `tabGreen Tree Inspection` gi ON gi.name = git.parent
        JOIN `tabTree Mapping` tm ON tm.name = git.tree_mapping
        WHERE gi.inspection_date BETWEEN %(from_dt)s AND %(to_dt)s
        AND tm.species_id IS NOT NULL
        {area_cond}
        GROUP BY tm.species_id
    """, values, as_dict=True)
    insp_map = {
        r.get("species_id"): r for r in inspection_by_species
    }

    # Merge into result
    result_species = []
    for s in species_rows:
        sid = s.get("species_id")
        total = s.get("total_trees") or 0
        dangerous = s.get("dangerous_count") or 0
        insp = insp_map.get(sid, {})
        total_insp = insp.get("total_inspections") or 0
        result_species.append({
            "species_id": sid,
            "total_trees": total,
            "dangerous_count": dangerous,
            "danger_rate": _safe_rate(dangerous, total),
            "incident_count": incident_map.get(sid, 0),
            "total_inspections": total_insp,
            "good_inspection_rate": _safe_rate(insp.get("normal_count") or 0, total_insp),
            "pest_rate": _safe_rate(insp.get("pest_count") or 0, total_insp),
        })

    result = {
        "by_species": result_species,
        "summary": {
            "total_species": len(result_species),
            "most_dangerous_species": result_species[0].get("species_id") if result_species else None,
        },
    }
    frappe.cache().set_value(cache_key, result, expires_in_sec=CACHE_TTL["species"])
    return result


# ─── R10: Periodic (Tổng hợp) Report ──────────────────────────────────────────

@frappe.whitelist()
def get_periodic_report(from_date=None, to_date=None, area=None, management_unit=None):
    """
    R10 — Báo cáo tổng hợp định kỳ (MoM / QoQ).
    URL: GET /api/method/appgeo.tree_management.api.reports.get_periodic_report
    """
    from_dt, to_dt = _validate_dates(from_date, to_date)

    from datetime import datetime, timedelta
    fd = datetime.strptime(from_dt[:10], "%Y-%m-%d")
    td = datetime.strptime(to_dt[:10], "%Y-%m-%d")
    period_days = (td - fd).days
    prev_to = fd - timedelta(days=1)
    prev_from = prev_to - timedelta(days=period_days)

    prev_from_dt = str(prev_from.date()) + " 00:00:00"
    prev_to_dt = str(prev_to.date()) + " 23:59:59"

    filters = {"from_date": from_dt[:10], "to_date": to_dt[:10], "area": area, "management_unit": management_unit}
    prev_filters = {"from_date": str(prev_from.date()), "to_date": str(prev_to.date()), "area": area, "management_unit": management_unit}

    # Current period data
    tree_status = get_tree_status_report(
        area_type=None,
        management_unit=management_unit,
    )
    incident = get_incident_report(**filters)
    plan = get_plan_progress_report(**filters)
    work_order = get_work_order_report(**filters)
    units = get_unit_performance_report(
        from_date=filters["from_date"],
        to_date=filters["to_date"],
        area=area,
    )

    # Previous period
    prev_incident = get_incident_report(**prev_filters)
    prev_plan = get_plan_progress_report(**prev_filters)

    # Comparison
    curr_total_incidents = incident["summary"]["total_incidents"] or 0
    prev_total_incidents = prev_incident["summary"]["total_incidents"] or 0
    incident_change_pct = _safe_rate(
        curr_total_incidents - prev_total_incidents, prev_total_incidents
    ) if prev_total_incidents else 0.0

    curr_completion = plan["summary"]["avg_completion_rate"] or 0
    prev_completion = prev_plan["summary"]["avg_completion_rate"] or 0
    completion_change_pct = round(curr_completion - prev_completion, 1)

    curr_dangerous = tree_status["summary"].get("total_trees", 0)
    # Period label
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

    result = {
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
        "tree_status": tree_status["summary"],
        "incident_summary": incident["summary"],
        "plan_summary": plan["summary"],
        "work_order_summary": work_order["summary"],
        "unit_performance": units[:5],  # Top 5
        "comparison": {
            "incident_change_pct": incident_change_pct,
            "completion_rate_change_pct": completion_change_pct,
            "dangerous_trees_total": tree_status["summary"].get("total_trees", 0),
        },
    }
    return result
