"""
Streetlight Reports API - appgeo module
"""
import frappe
from frappe.utils import nowdate, getdate
from collections import defaultdict

from appgeo.streetlight_management import constants as C


def _clean(kwargs):
    return {k: v for k, v in kwargs.items() if v not in (None, "", [])}


@frappe.whitelist()
def get_light_status_report(**kwargs):
    area_type = kwargs.get("area_type")
    management_unit = kwargs.get("management_unit")

    area_filters = {}
    if area_type: area_filters["area_type"] = area_type
    areas = frappe.get_all("Area", filters=area_filters, fields=["name", "area_code", "area_name", "area_type"], limit=500)

    # ── FAULTY: tính từ phiếu kiểm tra mới nhất của mỗi đèn ──────────────────
    # Lấy tất cả phiếu kiểm tra với trạng thái 3 trường điều kiện
    all_inspections = frappe.get_all(
        "Streetlight Inspection",
        fields=["name", "inspection_date", "modified", "electrical_status", "pole_condition", "wiring_condition"],
        limit_page_length=0,
    )
    insp_by_name = {i["name"]: i for i in all_inspections}

    # Lấy danh sách đèn trong từng phiếu kiểm tra
    all_insp_lights = frappe.get_all(
        "Streetlight Inspection Light",
        fields=["parent", "light_code", "streetlight_asset"],
        limit_page_length=0,
    )

    def _insp_is_faulty(insp):
        """Trả về True nếu ít nhất 1 trong 3 trường điều kiện không phải Good."""
        return any(
            v and v != "Good"
            for v in [insp.get("electrical_status"), insp.get("pole_condition"), insp.get("wiring_condition")]
        )

    # light_code → [(date_str, is_faulty)]  — chọn phiếu mới nhất
    light_insp_map = defaultdict(list)
    for row in all_insp_lights:
        lc = row.get("light_code") or row.get("streetlight_asset") or ""
        if not lc:
            continue
        insp = insp_by_name.get(row["parent"])
        if not insp:
            continue
        date_str = str(insp.get("inspection_date") or str(insp.get("modified") or ""))[:10]
        light_insp_map[lc].append((date_str, _insp_is_faulty(insp)))

    # Tập hợp các light_code bị lỗi theo phiếu kiểm tra mới nhất
    faulty_light_codes: set = set()
    for lc, records in light_insp_map.items():
        records.sort(key=lambda x: x[0], reverse=True)
        if records[0][1]:  # phiếu mới nhất: có lỗi
            faulty_light_codes.add(lc)

    # Build lookup từ Streetlight Asset: name và light_code → area
    # Ưu tiên streetlight_asset (FK chính xác) hơn light_code
    all_assets = frappe.get_all(
        "Streetlight Asset",
        fields=["name", "light_code", "area"],
        limit_page_length=0,
    )
    asset_to_area: dict = {}
    area_asset_count: dict = defaultdict(int)
    for a in all_assets:
        area_val = a.get("area") or ""
        if a["name"]:
            asset_to_area[a["name"]] = area_val
        if a.get("light_code"):
            asset_to_area[a["light_code"]] = area_val
        if area_val:
            area_asset_count[area_val] += 1

    # Đếm đèn lỗi theo khu vực
    area_faulty_lights: dict = defaultdict(set)
    for lc in faulty_light_codes:
        area = asset_to_area.get(lc)
        if area:
            area_faulty_lights[area].add(lc)

    # ── SỰ CỐ: trace area qua incident lights → asset → area ─────────────────
    # (Incidents thường không có area field → phải lookup qua đèn)
    OPEN_STATUSES = ["Mới tiếp nhận", "Đã lên kế hoạch", "Đã phân công", "Đang xử lý"]

    all_incidents = frappe.get_all(
        "Streetlight Incident",
        fields=["name", "area", "status"],
        limit_page_length=0,
    )
    all_incident_lights = frappe.get_all(
        "Streetlight Incident Light",
        fields=["parent", "light_code", "streetlight_asset"],
        limit_page_length=0,
    )
    lights_by_incident: dict = defaultdict(list)
    for row in all_incident_lights:
        # Ưu tiên streetlight_asset (FK) hơn light_code
        lc = row.get("streetlight_asset") or row.get("light_code") or ""
        if lc:
            lights_by_incident[row["parent"]].append(lc)

    incidents_by_area: dict = defaultdict(list)
    for inc in all_incidents:
        inc_area = inc.get("area") or ""
        if not inc_area:
            # Trace qua incident lights → asset → area
            for lc in lights_by_incident.get(inc["name"], []):
                derived = asset_to_area.get(lc) or ""
                if derived:
                    inc_area = derived
                    break
        if inc_area:
            incidents_by_area[inc_area].append(inc)

    # ── Tổng hợp theo khu vực ─────────────────────────────────────────────────
    result = []
    total_lights_all = faulty_all = active_all = 0

    for ar in areas:
        # Tổng đèn: ưu tiên Streetlight Mapping, fallback sang Asset count
        mapping_f = {"area_code": ar.name}
        if management_unit: mapping_f["management_units_id"] = management_unit
        mapping_total = frappe.db.count("Streetlight Mapping", filters=mapping_f)
        asset_total = area_asset_count.get(ar.name, 0)
        total = mapping_total if mapping_total > 0 else asset_total
        if total == 0:
            continue

        # Bị lỗi: từ phiếu kiểm tra mới nhất
        faulty = len(area_faulty_lights.get(ar.name, set()))

        # Sự cố: đèn trong sự cố chưa xử lý
        area_incidents = incidents_by_area.get(ar.name, [])
        open_inc_names = {i["name"] for i in area_incidents if i.get("status") in OPEN_STATUSES}
        incident_lights: set = set()
        for inc_name in open_inc_names:
            for lc in lights_by_incident.get(inc_name, []):
                incident_lights.add(lc)
        incident_count = len(incident_lights) if incident_lights else len(open_inc_names)

        active = max(0, total - faulty)
        risk_index = round(faulty / total * 100, 1) if total else 0.0

        total_lights_all += total
        faulty_all += faulty
        active_all += active

        result.append({
            "area_code": ar.area_code or ar.name,
            "area_name": ar.area_name,
            "area_type": ar.area_type,
            "total_lights": total,
            "faulty": faulty,
            "active": active,
            "incident_count": incident_count,
            "risk_index": risk_index,
        })

    result.sort(key=lambda x: x["risk_index"], reverse=True)
    highest_risk_area = result[0]["area_code"] if result else None
    avg_risk = round(sum(r["risk_index"] for r in result) / len(result), 1) if result else 0.0

    return {
        "by_area": result,
        "summary": {
            "total_areas": len(result),
            "total_lights": total_lights_all,
            "faulty_lights": faulty_all,
            "highest_risk_area": highest_risk_area,
            "avg_risk_index": avg_risk,
        }
    }


@frappe.whitelist()
def get_incident_report(**kwargs):
    from_date = kwargs.get("from_date")
    to_date = kwargs.get("to_date")
    area = kwargs.get("area")
    severity = kwargs.get("severity") or kwargs.get("incident_level")

    base_f = []
    if from_date: base_f.append(["incident_date", ">=", from_date])
    if to_date: base_f.append(["incident_date", "<=", to_date])
    if area: base_f.append(["area", "=", area])
    if severity: base_f.append(["severity", "=", severity])

    incidents = frappe.get_all(
        "Streetlight Incident",
        filters=base_f,
        fields=["name", "severity", "incident_type", "status", "incident_source", "area", "incident_date"],
        limit=2000,
    )

    total = len(incidents)
    emergency_count = sum(1 for i in incidents if i.get("severity") in ["Critical", "High"])
    open_count = sum(1 for i in incidents if i.get("status") not in ["Đã xử lý", "Đã đóng", "Hủy"])

    month_counts = defaultdict(int)
    for inc in incidents:
        if inc.get("incident_date"):
            m = str(inc["incident_date"])[:7]
            month_counts[m] += 1
    sorted_months = sorted(month_counts.keys())
    trend_labels = [m[5:7] + "/" + m[:4] for m in sorted_months]
    trend_values = [month_counts[m] for m in sorted_months]

    severity_counts = defaultdict(int)
    for inc in incidents:
        severity_counts[inc.get("severity") or "Unknown"] += 1

    type_counts = defaultdict(int)
    for inc in incidents:
        type_counts[inc.get("incident_type") or "Unknown"] += 1
    by_type = [{"incident_type": k, "count": v, "pct": round(v / total * 100, 1) if total else 0}
               for k, v in sorted(type_counts.items(), key=lambda x: x[1], reverse=True)]

    source_counts = defaultdict(int)
    for inc in incidents:
        source_counts[inc.get("incident_source") or "Unknown"] += 1
    by_source = [{"incident_source": k, "count": v, "pct": round(v / total * 100, 1) if total else 0}
                 for k, v in sorted(source_counts.items(), key=lambda x: x[1], reverse=True)]

    area_counts = defaultdict(int)
    area_emg = defaultdict(int)
    for inc in incidents:
        ar = inc.get("area") or "Unknown"
        area_counts[ar] += 1
        if inc.get("severity") in ["Critical", "High"]:
            area_emg[ar] += 1
    by_area = [{"area": k, "count": area_counts[k], "emergency_count": area_emg[k]}
               for k in sorted(area_counts, key=area_counts.get, reverse=True)]

    return {
        "summary": {"total_incidents": total, "emergency_count": emergency_count, "open_count": open_count,
                    "avg_resolution_hours": 0, "on_time_rate": 0},
        "trend": {"labels": trend_labels, "values": trend_values, "group_by": "month"},
        "by_level": {"labels": list(severity_counts.keys()), "values": list(severity_counts.values())},
        "by_type": by_type,
        "by_source": by_source,
        "by_area": by_area,
    }


@frappe.whitelist()
def get_plan_progress_report(**kwargs):
    from_date = kwargs.get("from_date")
    to_date = kwargs.get("to_date")
    area = kwargs.get("area")
    management_unit = kwargs.get("management_unit")

    plan_f = {}
    if area: plan_f["area"] = area
    if management_unit: plan_f["management_unit"] = management_unit

    plans = frappe.get_all("Streetlight Plan", filters=plan_f,
                           fields=["name", "plan_code", "plan_name", "plan_type", "status",
                                   "start_date", "end_date", "management_unit"], limit=500)

    today = getdate(nowdate())
    result = []
    on_track = delayed = at_risk = completed = 0

    for p in plans:
        total_wo = frappe.db.count("Streetlight Work Order", filters={"plan": p.name})
        completed_wo = frappe.db.count("Streetlight Work Order", filters={
            "plan": p.name, "status": ["in", ["Đã nghiệm thu đạt"]]
        })
        overdue_wo = frappe.db.count("Streetlight Work Order", filters={
            "plan": p.name,
            "expected_end_date": ["<", nowdate()],
            "status": ["not in", ["Đã nghiệm thu đạt", "Nghiệm thu không đạt"]],
        })
        completion_rate = round(completed_wo / total_wo * 100, 1) if total_wo else 0.0
        end_date = getdate(p.end_date) if p.end_date else None
        days_remaining = (end_date - today).days if end_date else None

        if p.status == C.PLAN_COMPLETED:
            health = "completed"; completed += 1
        elif overdue_wo > 0 or (days_remaining is not None and days_remaining < 0):
            health = "delayed"; delayed += 1
        elif days_remaining is not None and days_remaining <= 7 and completion_rate < 80:
            health = "at_risk"; at_risk += 1
        else:
            health = "on_track"; on_track += 1

        result.append({
            "plan_code": p.plan_code or p.name,
            "plan_name": p.plan_name,
            "plan_type": p.plan_type or "",
            "plan_status": p.status,
            "start_date": str(p.start_date) if p.start_date else "",
            "end_date": str(p.end_date) if p.end_date else "",
            "days_remaining": days_remaining,
            "total_tree_count": 0, "completed_tree_count": 0,
            "total_wo": total_wo, "completed_wo": completed_wo, "overdue_wo": overdue_wo,
            "completion_rate": completion_rate, "health": health,
        })

    avg_rate = round(sum(r["completion_rate"] for r in result) / len(result), 1) if result else 0.0
    return {
        "plans": result,
        "summary": {"total_plans": len(result), "on_track": on_track, "delayed": delayed,
                    "at_risk": at_risk, "completed": completed, "avg_completion_rate": avg_rate},
    }


@frappe.whitelist()
def get_work_order_report(**kwargs):
    from_date = kwargs.get("from_date")
    to_date = kwargs.get("to_date")
    area = kwargs.get("area")
    management_unit = kwargs.get("management_unit")

    # Base filters (non-date)
    base_f = []
    if area: base_f.append(["area", "=", area])
    if management_unit: base_f.append(["assigned_unit", "=", management_unit])

    # Fetch all matching work orders without strict date filter, then filter in Python.
    # This ensures work orders with NULL issue_date are not silently excluded.
    all_work_orders = frappe.get_all(
        "Streetlight Work Order",
        filters=base_f,
        fields=["name", "work_order_code", "work_type", "status", "area",
                "assigned_unit", "issue_date", "expected_end_date", "completion_date", "creation"],
        limit_page_length=5000,
        ignore_permissions=True,
    )

    # Apply date range filter — include records where issue_date is in range OR null
    from_d = getdate(from_date) if from_date else None
    to_d = getdate(to_date) if to_date else None

    today_local = getdate(nowdate())

    def _eff_date(w):
        """Effective start date: issue_date if set and ≤ today, else creation date."""
        issue = w.get("issue_date")
        creation_str = str(w.get("creation") or nowdate())[:10]
        if issue and getdate(issue) <= today_local:
            return getdate(issue)
        return getdate(creation_str)

    def _in_range(w):
        eff = _eff_date(w)
        if from_d and eff < from_d:
            return False
        if to_d and eff > to_d:
            return False
        return True

    work_orders = [w for w in all_work_orders if _in_range(w)]

    today = getdate(nowdate())
    completed_list = [w for w in work_orders if w.get("status") in ["Đã nghiệm thu đạt"]]

    # On-time: completed before or on expected_end_date (use completion_date, fall back to creation)
    on_time = sum(
        1 for w in completed_list
        if w.get("expected_end_date") and (
            w.get("completion_date") and getdate(w["completion_date"]) <= getdate(w["expected_end_date"])
        )
    )
    on_time_rate = round(on_time / len(completed_list) * 100, 1) if completed_list else 0.0

    # Rework rate: work orders that had at least one acceptance with rework_required=1
    try:
        rework_wo_names = set(
            r["work_order"] for r in frappe.get_all(
                "Streetlight Acceptance",
                filters=[["work_order", "in", [w["name"] for w in work_orders]], ["rework_required", "=", 1]],
                fields=["work_order"],
                limit_page_length=5000,
                ignore_permissions=True,
            ) if r.get("work_order")
        )
        rework_count = len(rework_wo_names)
        rework_rate = round(rework_count / len(work_orders) * 100, 1) if work_orders else 0.0
    except Exception:
        rework_rate = 0.0

    status_counts = defaultdict(int)
    type_counts = defaultdict(int)
    for w in work_orders:
        status_counts[w.get("status") or "Unknown"] += 1
        if w.get("work_type"):
            type_counts[w["work_type"]] += 1

    overdue_backlog = []
    for w in work_orders:
        if (w.get("expected_end_date")
                and w.get("status") not in ["Đã nghiệm thu đạt", "Nghiệm thu không đạt"]
                and getdate(w["expected_end_date"]) < today):
            days_open = (today - _eff_date(w)).days
            overdue_backlog.append({
                "work_order_code": w.get("work_order_code") or w["name"],
                "area": w.get("area") or "",
                "assigned_unit": w.get("assigned_unit") or "",
                "work_type": w.get("work_type") or "",
                "status": w.get("status") or "",
                "issue_date": str(w["issue_date"]) if w.get("issue_date") else "",
                "expected_end_date": str(w["expected_end_date"]),
                "days_open": days_open,
            })

    overdue_backlog.sort(key=lambda x: x["days_open"], reverse=True)

    return {
        "summary": {
            "total_completed": len(completed_list),
            "on_time_rate": on_time_rate,
            "rework_rate": rework_rate,
        },
        "by_status": {"labels": list(status_counts.keys()), "values": list(status_counts.values())},
        "by_type": {"labels": list(type_counts.keys()), "values": list(type_counts.values())},
        "completion_time_by_type": [],
        "overdue_backlog": overdue_backlog[:20],
    }


@frappe.whitelist()
def get_unit_performance_report(**kwargs):
    from_date = kwargs.get("from_date")
    to_date = kwargs.get("to_date")

    today = getdate(nowdate())
    from_d = getdate(from_date) if from_date else None
    to_d = getdate(to_date) if to_date else None

    # Unit doctype is the source of truth — only show real units
    unit_docs = frappe.get_all(
        "Unit",
        fields=["name", "unit_name"],
        limit_page_length=500,
        ignore_permissions=True,
    )
    if not unit_docs:
        return []

    # Fetch all work orders once, then filter per unit in Python
    all_wo = frappe.get_all(
        "Streetlight Work Order",
        fields=["name", "status", "assigned_unit",
                "expected_end_date", "completion_date", "issue_date", "creation"],
        limit_page_length=5000,
        ignore_permissions=True,
    )

    def _eff_date_u(w):
        issue = w.get("issue_date")
        creation_str = str(w.get("creation") or nowdate())[:10]
        if issue and getdate(issue) <= today:
            return getdate(issue)
        return getdate(creation_str)

    def _in_range_u(w):
        eff = _eff_date_u(w)
        if from_d and eff < from_d:
            return False
        if to_d and eff > to_d:
            return False
        return True

    work_orders_in_range = [w for w in all_wo if _in_range_u(w)]

    # Index work orders by assigned_unit for fast lookup
    by_unit: dict = defaultdict(list)
    for w in work_orders_in_range:
        key = w.get("assigned_unit") or ""
        if key:
            by_unit[key].append(w)

    result = []
    for u in unit_docs:
        orders = by_unit.get(u.name, [])
        total_assigned = len(orders)
        completed = [w for w in orders if w.get("status") in ["Đã nghiệm thu đạt"]]
        completed_count = len(completed)
        completed_on_time = sum(
            1 for w in completed
            if w.get("completion_date") and w.get("expected_end_date")
            and getdate(w["completion_date"]) <= getdate(w["expected_end_date"])
        )
        overdue = sum(
            1 for w in orders
            if w.get("expected_end_date")
            and w.get("status") not in ["Đã nghiệm thu đạt", "Nghiệm thu không đạt"]
            and getdate(w["expected_end_date"]) < today
        )

        on_time_rate = round(completed_on_time / completed_count * 100, 1) if completed_count else 0.0
        overdue_rate = round(overdue / total_assigned * 100, 1) if total_assigned else 0.0
        score = max(0, round(on_time_rate * 0.6 + (100 - overdue_rate) * 0.4, 1))

        result.append({
            "unit_name": u.unit_name or u.name,
            "total_assigned": total_assigned,
            "completed": completed_count,
            "completed_on_time": completed_on_time,
            "overdue": overdue,
            "total_acceptance": 0,
            "rework_required": 0,
            "on_time_rate": on_time_rate,
            "pass_rate": 100.0,
            "overdue_rate": overdue_rate,
            "avg_response_days": 0,
            "score": score,
        })

    result.sort(key=lambda x: x["score"], reverse=True)
    return result


@frappe.whitelist()
def get_type_report(**kwargs):
    from_date = kwargs.get("from_date")
    to_date = kwargs.get("to_date")

    types = frappe.get_all(
        "Streetlight Type",
        fields=["name", "type_code", "type_name", "lamp_type", "wattage"],
        limit_page_length=200,
        ignore_permissions=True,
    )
    result = []
    most_faulty_type = None
    max_faulty = 0

    for t in types:
        # Count assets linked via streetlight_type (reliable Link field)
        total = frappe.db.count("Streetlight Asset", filters={"streetlight_type": t.name})
        # Fall back to Streetlight Mapping if no assets are directly linked
        if total == 0:
            total = frappe.db.count("Streetlight Mapping", filters={"species_id": t.name})

        faulty = frappe.db.count("Streetlight Asset", filters={"streetlight_type": t.name, "light_status": "Faulty"})
        inactive = frappe.db.count("Streetlight Asset", filters={"streetlight_type": t.name, "light_status": "Inactive"})
        faulty_rate = round(faulty / total * 100, 1) if total else 0.0

        # Count incidents for assets of this type
        try:
            incident_count = frappe.db.count(
                "Streetlight Incident",
                filters={"streetlight_type": t.name} if frappe.db.has_column("Streetlight Incident", "streetlight_type") else {},
            ) if total else 0
        except Exception:
            incident_count = 0

        if faulty > max_faulty:
            max_faulty = faulty
            most_faulty_type = t.type_name or t.type_code or t.name

        result.append({
            "type_id": t.type_code or t.name,
            "type_name": t.type_name or t.type_code or t.name,
            "lamp_type": t.lamp_type,
            "wattage": t.wattage,
            "total_lights": total,
            "faulty_count": faulty,
            "inactive_count": inactive,
            "faulty_rate": faulty_rate,
            "incident_count": incident_count,
        })

    result.sort(key=lambda x: x["total_lights"], reverse=True)
    active_types = [r for r in result if r["total_lights"] > 0]
    return {
        "by_type": result,
        "summary": {
            "total_types": len(active_types),
            "most_faulty_type": most_faulty_type,
        },
    }


@frappe.whitelist()
def get_periodic_report(**kwargs):
    from_date = kwargs.get("from_date")
    to_date = kwargs.get("to_date")

    total_lights = frappe.db.count("Streetlight Mapping")
    faulty_lights = frappe.db.count("Streetlight Asset", filters={"light_status": "Faulty"})

    inc_f = []
    if from_date: inc_f.append(["incident_date", ">=", from_date])
    if to_date: inc_f.append(["incident_date", "<=", to_date])
    incidents = frappe.get_all(
        "Streetlight Incident", filters=inc_f,
        fields=["name", "severity", "status"],
        limit_page_length=2000, ignore_permissions=True,
    )
    total_inc = len(incidents)
    emergency_inc = sum(1 for i in incidents if i.get("severity") in ["Critical", "High"])
    open_inc = sum(1 for i in incidents if i.get("status") not in ["Đã xử lý", "Đã đóng", "Hủy"])

    # Plans: use date-filtered counts when dates are provided
    plan_f = []
    if from_date: plan_f.append(["start_date", ">=", from_date])
    if to_date: plan_f.append(["start_date", "<=", to_date])
    total_plans_in_range = frappe.db.count("Streetlight Plan", filters=plan_f) if plan_f else frappe.db.count("Streetlight Plan")
    total_plans_all = frappe.db.count("Streetlight Plan")
    completed_plans = frappe.db.count("Streetlight Plan", filters={"status": C.PLAN_COMPLETED})
    avg_rate = round(completed_plans / total_plans_all * 100, 1) if total_plans_all else 0.0

    # Work orders: reuse get_work_order_report logic for accurate date-filtered count
    try:
        wo_report = get_work_order_report(**kwargs)
        wo_summary = wo_report.get("work_order_summary") or wo_report.get("summary") or {}
        completed_wo = wo_summary.get("total_completed", 0)
        wo_on_time = wo_summary.get("on_time_rate", 0.0)
        wo_rework = wo_summary.get("rework_rate", 0.0)
    except Exception:
        completed_wo = frappe.db.count("Streetlight Work Order",
                                       filters={"status": ["in", ["Đã nghiệm thu đạt"]]})
        wo_on_time = 0.0
        wo_rework = 0.0

    # Unit performance: reuse get_unit_performance_report
    try:
        unit_perf = get_unit_performance_report(**kwargs)
    except Exception:
        unit_perf = []

    return {
        "period": {"from": from_date or "", "to": to_date or "", "label": "Kỳ báo cáo"},
        "previous_period": {"from": "", "to": "", "label": "Kỳ trước"},
        "light_status": {"total_lights": total_lights, "faulty_lights": faulty_lights},
        "incident_summary": {
            "total_incidents": total_inc,
            "emergency_count": emergency_inc,
            "open_count": open_inc,
            "avg_resolution_hours": 0,
            "on_time_rate": 0,
        },
        "plan_summary": {
            "total_plans": total_plans_all,
            "on_track": 0,
            "delayed": 0,
            "at_risk": 0,
            "completed": completed_plans,
            "avg_completion_rate": avg_rate,
        },
        "work_order_summary": {
            "total_completed": completed_wo,
            "on_time_rate": wo_on_time,
            "rework_rate": wo_rework,
        },
        "unit_performance": unit_perf[:5],
        "comparison": {"incident_change_pct": 0, "completion_rate_change_pct": 0, "faulty_lights_total": faulty_lights},
    }


@frappe.whitelist()
def fix_seed_assigned_units():
    """Temporary utility: assign DV002/DV003 to work orders that have NULL assigned_unit."""
    units = frappe.get_all("Unit", fields=["name", "unit_name"], limit_page_length=10, ignore_permissions=True)
    if not units:
        return {"error": "No units found"}

    unit_names = [u["name"] for u in units]
    orders = frappe.get_all(
        "Streetlight Work Order",
        filters=[["assigned_unit", "is", "not set"]],
        fields=["name", "assigned_unit", "assigned_person"],
        limit_page_length=500,
        ignore_permissions=True,
    )

    updated = []
    for i, wo in enumerate(orders):
        chosen_unit = unit_names[i % len(unit_names)]
        frappe.db.set_value("Streetlight Work Order", wo["name"], "assigned_unit", chosen_unit, update_modified=False)
        updated.append({"name": wo["name"], "assigned_unit": chosen_unit})

    frappe.db.commit()
    return {"units_available": unit_names, "updated": updated, "count": len(updated)}
