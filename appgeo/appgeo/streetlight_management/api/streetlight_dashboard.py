"""
Streetlight Dashboard API - appgeo module
Uses Streetlight Mapping as the primary data source for light counts
to stay consistent with the GISMap-based management page.
"""
import frappe
from frappe.utils import nowdate, add_days, getdate
from datetime import timedelta
from collections import Counter

from appgeo.streetlight_management import constants as C

CLOSED_STATUSES = [C.WO_ACCEPTED, C.WO_FAILED]
GEO_LIGHTS_APP_FILTER = {"app_name": ["in", ["geo-lights", "geo-lights-web"]]}


def _filters(kwargs):
    return {
        "from_date": kwargs.get("from_date"),
        "to_date": kwargs.get("to_date"),
        "area": kwargs.get("area"),
        "management_unit": kwargs.get("management_unit"),
    }


def _add_date_range(filters, field, from_date=None, to_date=None):
    if from_date:
        filters.append([field, ">=", from_date])
    if to_date:
        filters.append([field, "<=", to_date])
    return filters


def _range_end_or_today(filters):
    return filters["to_date"] or nowdate()


def _mapping_area_counts(limit=8):
    """Nhóm khu vực theo chính dữ liệu Streetlight Mapping đang quản lý."""
    rows = frappe.get_all(
        "Streetlight Mapping",
        fields=["area_code"],
        limit_page_length=0,
    )
    counts = Counter((row.get("area_code") or "").strip() for row in rows)
    result = []
    for area_code, count in counts.most_common(limit):
        if area_code:
            label = frappe.db.get_value("Area", area_code, "area_name") or area_code
        else:
            label = "Chưa gán khu vực"
        result.append({"name": area_code, "label": label, "count": count})
    return result


@frappe.whitelist()
def get_overview(**kwargs):
    f = _filters(kwargs)
    area, unit = f["area"], f["management_unit"]

    # --- Count lights from Streetlight Mapping (primary source, synced with GISMap) ---
    mapping_filters = {}
    if area: mapping_filters["area_code"] = area
    if unit: mapping_filters["management_units_id"] = unit

    total_lights = frappe.db.count("Streetlight Mapping", filters=mapping_filters)

    # Streetlight Mapping doesn't have light_status, so we fall back to
    # Streetlight Asset for status-based counts — but only if records exist there.
    # Otherwise use 0 (the management page doesn't track status separately).
    asset_base = {}
    if area: asset_base["area"] = area
    if unit: asset_base["management_unit"] = unit
    active_lights = frappe.db.count("Streetlight Asset", filters={**asset_base, "light_status": "Active"})
    faulty_lights = frappe.db.count("Streetlight Asset", filters={**asset_base, "light_status": "Faulty"})
    inactive_lights = frappe.db.count("Streetlight Asset", filters={**asset_base, "light_status": "Inactive"})
    asset_total = frappe.db.count("Streetlight Asset", filters=asset_base)
    unclassified_lights = max(total_lights - asset_total, 0)

    inc_f = [["status", "in", ["Mới tiếp nhận", "Đã phân công"]]]
    if area: inc_f.append(["area", "=", area])
    if unit: inc_f.append(["assigned_unit", "=", unit])
    _add_date_range(inc_f, "incident_date", f["from_date"], f["to_date"])
    new_incidents = frappe.db.count("Streetlight Incident", filters=inc_f)

    plan_f = [["status", "=", "Đang xử lý"]]
    if area: plan_f.append(["area", "=", area])
    if unit: plan_f.append(["management_unit", "=", unit])
    if f["from_date"]: plan_f.append(["end_date", ">=", f["from_date"]])
    if f["to_date"]: plan_f.append(["start_date", "<=", f["to_date"]])
    active_plans = frappe.db.count("Streetlight Plan", filters=plan_f)

    range_end = _range_end_or_today(f)
    overdue_f = [["expected_end_date", "<", range_end], ["status", "not in", CLOSED_STATUSES]]
    if area: overdue_f.append(["area", "=", area])
    if unit: overdue_f.append(["assigned_unit", "=", unit])
    if f["from_date"]: overdue_f.append(["expected_end_date", ">=", f["from_date"]])
    overdue_work_orders = frappe.db.count("Streetlight Work Order", filters=overdue_f)

    acceptance_f = [["acceptance_result", "in", ["", None]]]
    if unit: acceptance_f.append(["acceptance_unit", "=", unit])
    _add_date_range(acceptance_f, "acceptance_date", f["from_date"], f["to_date"])
    pending_acceptance = frappe.db.count("Streetlight Acceptance", filters=acceptance_f)

    total_plan_f = []
    if area: total_plan_f.append(["area", "=", area])
    if unit: total_plan_f.append(["management_unit", "=", unit])
    if f["from_date"]: total_plan_f.append(["end_date", ">=", f["from_date"]])
    if f["to_date"]: total_plan_f.append(["start_date", "<=", f["to_date"]])
    total_plans = frappe.db.count("Streetlight Plan", filters=total_plan_f)
    completed_plan_f = [["status", "=", C.PLAN_COMPLETED], *total_plan_f]
    completed_plans = frappe.db.count("Streetlight Plan", filters=completed_plan_f)
    plan_completion_rate = round(completed_plans / total_plans * 100, 1) if total_plans else 0.0

    return {
        "total_lights": total_lights,
        "active_lights": active_lights,
        "unclassified_lights": unclassified_lights,
        "faulty_lights": faulty_lights,
        "inactive_lights": inactive_lights,
        "new_incidents": new_incidents,
        "active_plans": active_plans,
        "overdue_work_orders": overdue_work_orders,
        "pending_acceptance": pending_acceptance,
        "plan_completion_rate": plan_completion_rate,
    }


@frappe.whitelist()
def get_alerts(**kwargs):
    f = _filters(kwargs)
    area, unit = f["area"], f["management_unit"]
    limit = int(kwargs.get("limit", 10))

    light_f = [["light_status", "in", ["Faulty", "Inactive"]]]
    if area: light_f.append(["area", "=", area])
    if unit: light_f.append(["management_unit", "=", unit])

    faulty_lights = frappe.get_all(
        "Streetlight Asset",
        filters=light_f,
        fields=["name", "light_code", "light_name", "area", "route",
                "light_status", "priority_level", "latest_safety_level",
                "last_inspection_date", "management_unit"],
        order_by="creation desc",
        limit=limit,
    )

    # Cảnh báo vận hành phản ánh trạng thái hiện tại nên không bị giới hạn bởi
    # khoảng ngày phân tích của biểu đồ Dashboard.
    inc_f = [["severity", "in", ["High", "Critical"]], ["status", "not in", ["Đã xử lý", "Đã đóng", "Hủy"]]]
    if area: inc_f.append(["area", "=", area])

    critical_incidents = frappe.get_all(
        "Streetlight Incident",
        filters=inc_f,
        fields=["name", "incident_code", "incident_type", "severity",
                "area", "incident_date", "status", "assigned_unit"],
        order_by="incident_date desc",
        limit=limit,
    )
    incident_names = [inc.get("name") for inc in critical_incidents if inc.get("name")]
    incident_light_rows = frappe.get_all(
        "Streetlight Incident Light",
        filters={"parent": ["in", incident_names]},
        fields=["parent", "streetlight_asset", "light_code"],
        order_by="idx asc",
        limit_page_length=0,
    ) if incident_names else []
    incident_lights = {}
    for row in incident_light_rows:
        incident_lights.setdefault(
            row.get("parent"),
            row.get("light_code") or row.get("streetlight_asset"),
        )

    for inc in critical_incidents:
        inc["light_asset"] = incident_lights.get(inc.get("name"))
        inc["incident_level"] = inc.get("severity")
        inc["incident_datetime"] = inc.get("incident_date")

    range_end = nowdate()
    wo_f = [["expected_end_date", "<", range_end], ["status", "not in", CLOSED_STATUSES]]
    if area: wo_f.append(["area", "=", area])
    if unit: wo_f.append(["assigned_unit", "=", unit])

    overdue_raw = frappe.get_all(
        "Streetlight Work Order",
        filters=wo_f,
        fields=["name", "work_order_code", "assigned_unit", "area",
                "expected_end_date", "status", "work_type"],
        order_by="expected_end_date asc",
        limit=limit,
    )

    overdue_work_orders = []
    for wo in overdue_raw:
        if not wo.get("expected_end_date"):
            continue
        end = getdate(wo.expected_end_date)
        days_overdue = (getdate(range_end) - end).days
        overdue_work_orders.append({**wo, "days_overdue": days_overdue, "overdue_days": days_overdue})

    return {
        "faulty_lights": faulty_lights,
        "critical_incidents": critical_incidents,
        "overdue_work_orders": overdue_work_orders,
    }


@frappe.whitelist()
def get_charts(**kwargs):
    f = _filters(kwargs)
    area, unit = f["area"], f["management_unit"]

    # Phân bố trạng thái đèn — use Streetlight Asset for status distribution
    statuses = ["Active", "Inactive", "Faulty", "Under Maintenance", "Decommissioned", "Replaced"]
    status_values = []
    for s in statuses:
        flt = {"light_status": s}
        if area: flt["area"] = area
        if unit: flt["management_unit"] = unit
        status_values.append(frappe.db.count("Streetlight Asset", filters=flt))

    total_asset = sum(status_values)
    mapping_f = {}
    if area: mapping_f["area_code"] = area
    if unit: mapping_f["management_units_id"] = unit
    total_mapping = frappe.db.count("Streetlight Mapping", filters=mapping_f)
    unclassified_count = max(total_mapping - total_asset, 0)
    if unclassified_count:
        statuses.append("Chưa đồng bộ trạng thái")
        status_values.append(unclassified_count)

    light_status_distribution = {"labels": statuses, "values": status_values}

    # Xu hướng sự cố theo đúng khoảng ngày filter
    labels, inc_values = [], []
    start_date = getdate(f["from_date"] or add_days(_range_end_or_today(f), -29))
    end_date = getdate(_range_end_or_today(f))
    current = start_date
    while current <= end_date:
        current_str = current.strftime("%Y-%m-%d")
        inc_f = [["incident_date", "=", current_str]]
        if area: inc_f.append(["area", "=", area])
        if unit: inc_f.append(["assigned_unit", "=", unit])
        inc_values.append(frappe.db.count("Streetlight Incident", filters=inc_f))
        labels.append(current.strftime("%d/%m"))
        current = current + timedelta(days=1)
    incident_trend = {"labels": labels, "values": inc_values}

    # Phiếu công việc theo trạng thái
    wo_statuses = ["Chưa xử lý", "Đang thực hiện", "Chờ nghiệm thu", "Đã nghiệm thu đạt", "Nghiệm thu không đạt"]
    wo_values = []
    for s in wo_statuses:
        wo_f = [["status", "=", s]]
        if area: wo_f.append(["area", "=", area])
        if unit: wo_f.append(["assigned_unit", "=", unit])
        _add_date_range(wo_f, "expected_end_date", f["from_date"], f["to_date"])
        wo_values.append(frappe.db.count("Streetlight Work Order", filters=wo_f))
    work_order_by_status = {"labels": wo_statuses, "values": wo_values}

    # Đèn theo khu vực — lấy từ mã khu vực thực tế đang gắn trên Streetlight Mapping.
    mapping_areas = _mapping_area_counts(limit=8)
    area_labels, area_values = [], []
    for mapping_area in mapping_areas:
        count = mapping_area["count"]
        if unit:
            mapping_f = {"management_units_id": unit}
            if mapping_area["name"]:
                mapping_f["area_code"] = mapping_area["name"]
            else:
                mapping_f["area_code"] = ["is", "not set"]
            count = frappe.db.count("Streetlight Mapping", filters=mapping_f)
        area_labels.append(mapping_area["label"])
        area_values.append(count)
    faulty_lights_by_area = {"labels": area_labels, "values": area_values}

    # Hiệu suất đơn vị
    units = frappe.get_all("Unit", filters=GEO_LIGHTS_APP_FILTER, fields=["name", "unit_name"], limit=8)
    unit_labels, unit_total, unit_on_time, unit_overdue = [], [], [], []
    today_str = nowdate()
    for u in units:
        total_f = [["assigned_unit", "=", u.name]]
        if area: total_f.append(["area", "=", area])
        _add_date_range(total_f, "expected_end_date", f["from_date"], f["to_date"])
        total = frappe.db.count("Streetlight Work Order", filters=total_f)

        on_time_f = [["assigned_unit", "=", u.name], ["status", "=", "Đã nghiệm thu đạt"]]
        if area: on_time_f.append(["area", "=", area])
        _add_date_range(on_time_f, "expected_end_date", f["from_date"], f["to_date"])
        on_time = frappe.db.count("Streetlight Work Order", filters=on_time_f)

        overdue_f = [["assigned_unit", "=", u.name], ["expected_end_date", "<", today_str], ["status", "not in", CLOSED_STATUSES]]
        if area: overdue_f.append(["area", "=", area])
        if f["from_date"]: overdue_f.append(["expected_end_date", ">=", f["from_date"]])
        overdue = frappe.db.count("Streetlight Work Order", filters=overdue_f)
        unit_labels.append(u.unit_name or u.name)
        unit_total.append(total)
        unit_on_time.append(on_time)
        unit_overdue.append(overdue)
    unit_performance = {"labels": unit_labels, "total": unit_total, "on_time": unit_on_time, "overdue": unit_overdue}

    return {
        "light_status_distribution": light_status_distribution,
        "tree_status_distribution": light_status_distribution,  # backward compat
        "incident_trend": incident_trend,
        "work_order_by_status": work_order_by_status,
        "faulty_lights_by_area": faulty_lights_by_area,
        "dangerous_trees_by_area": faulty_lights_by_area,  # backward compat
        "unit_performance": unit_performance,
    }


@frappe.whitelist()
def get_quick_tables(**kwargs):
    f = _filters(kwargs)
    area, unit = f["area"], f["management_unit"]
    today = nowdate()
    next_30 = add_days(today, 30)
    # “Kế hoạch gần đến hạn” là danh sách sắp đến hạn, không phụ thuộc
    # khoảng ngày phân tích sự cố đang chọn trên dashboard.
    plan_start = today
    plan_end = next_30

    expiring_plans = frappe.get_all(
        "Streetlight Plan",
        filters=[
            ["end_date", ">=", plan_start],
            ["end_date", "<=", plan_end],
            ["status", "in", ["Đã duyệt", "Đang xử lý"]],
            *([["area", "=", area]] if area else []),
            *([["management_unit", "=", unit]] if unit else []),
        ],
        fields=["plan_code", "plan_name", "end_date", "management_unit", "status"],
        order_by="end_date asc",
        limit=10,
    )
    for p in expiring_plans:
        p["completion_rate"] = 0
        p["plan_status"] = p.get("status")

    # Dùng các khu vực thực tế đang được Streetlight Mapping tham chiếu.
    areas_list = _mapping_area_counts(limit=5)
    top_risky_areas = []
    for ar in areas_list:
        inc_f = [["area", "=", ar["name"]]]
        if unit: inc_f.append(["assigned_unit", "=", unit])
        _add_date_range(inc_f, "incident_date", f["from_date"], f["to_date"])
        inc_count = frappe.db.count("Streetlight Incident", filters=inc_f)
        # Count from Streetlight Mapping instead of Streetlight Asset
        total_count = ar["count"]
        top_risky_areas.append({"area": ar["label"], "incident_count": inc_count, "faulty_count": 0, "total_count": total_count})
    top_risky_areas.sort(key=lambda x: x["incident_count"], reverse=True)

    units_list = frappe.get_all("Unit", filters=GEO_LIGHTS_APP_FILTER, fields=["name", "unit_name"], limit=5)
    top_overdue_units = []
    for u in units_list:
        total_f = [["assigned_unit", "=", u.name]]
        if area: total_f.append(["area", "=", area])
        _add_date_range(total_f, "expected_end_date", f["from_date"], f["to_date"])
        total = frappe.db.count("Streetlight Work Order", filters=total_f)

        overdue_f = [["assigned_unit", "=", u.name], ["expected_end_date", "<", _range_end_or_today(f)], ["status", "not in", CLOSED_STATUSES]]
        if area: overdue_f.append(["area", "=", area])
        if f["from_date"]: overdue_f.append(["expected_end_date", ">=", f["from_date"]])
        overdue_count = frappe.db.count("Streetlight Work Order", filters=overdue_f)
        overdue_rate = round(overdue_count / total * 100, 1) if total else 0
        top_overdue_units.append({
            "assigned_unit": u.unit_name or u.name,
            "total": total,
            "overdue_count": overdue_count,
            "overdue_rate": overdue_rate,
        })
    top_overdue_units.sort(key=lambda x: x["overdue_count"], reverse=True)

    return {
        "expiring_plans": expiring_plans,
        "top_risky_areas": top_risky_areas,
        "top_overdue_units": top_overdue_units,
    }
