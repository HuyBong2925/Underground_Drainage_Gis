import frappe
import requests
from frappe.utils import nowdate, add_days, getdate

from appgeo.streetlight_management import constants as C

EXTERNAL_API_BASE = "https://gismap.dthub.cloud"
TARGET_PARENT_ID = "fb972cae-1a35-eeb8-1b1a-3a2108359a3e"
KNOWN_DIRECTORY_IDS = [
    "48471ace-96ee-86dc-5215-3a2108371c36",
    "08bc9e9b-d755-f72e-10a9-3a213441939a",
]


def _get_external_total():
    """Lấy tổng số đèn từ External API."""
    try:
        dirs_res = requests.get(f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-directory-app", timeout=10)
        dirs_data = dirs_res.json().get("result", [])
        id_directories = [d.get("id") for d in dirs_data if d.get("parentId") == TARGET_PARENT_ID]
    except Exception:
        id_directories = KNOWN_DIRECTORY_IDS

    if not id_directories:
        id_directories = KNOWN_DIRECTORY_IDS

    try:
        res = requests.post(
            f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/GetAllObjectByIdAPP",
            json={"idDirectories": id_directories, "skipnumber": 0, "countnumber": 1, "search": ""},
            timeout=15,
        )
        if res.ok:
            data = res.json()
            result = data.get("result") or {}
            # API trả về result.total
            total = result.get("total") if isinstance(result, dict) else len(result)
            return int(total or 0)
    except Exception:
        pass
    return frappe.db.count("Streetlight Asset")


@frappe.whitelist()
def summary_v2():
    """
    Tổng quan dashboard đèn đường.
    URL: GET /api/method/appgeo.streetlight_management.api.dashboard_v2.summary_v2
    """
    lights_total = _get_external_total()
    lights_faulty = frappe.db.count("Streetlight Asset", {"light_status": "Hỏng"})
    lights_needs_repair = frappe.db.count("Streetlight Asset", {"light_status": ["in", ["Cần sửa chữa", "Hỏng"]]})

    incidents_total = frappe.db.count("Streetlight Incident")
    incidents_new = frappe.db.count("Streetlight Incident", {"status": C.INCIDENT_NEW})
    incidents_in_progress = frappe.db.count("Streetlight Incident", {"status": C.INCIDENT_IN_PROGRESS})
    incidents_resolved = frappe.db.count("Streetlight Incident", {"status": ["in", [C.INCIDENT_CLOSED, C.INCIDENT_RESOLVED]]})

    wo_total = frappe.db.count("Streetlight Work Order")
    wo_in_progress = frappe.db.count("Streetlight Work Order", {"status": C.WO_IN_PROGRESS})
    wo_pending = frappe.db.count("Streetlight Work Order", {"status": C.WO_PENDING_ACCEPTANCE})
    wo_completed = frappe.db.count("Streetlight Work Order", {"status": C.WO_ACCEPTED})

    plans_total = frappe.db.count("Streetlight Plan")
    plans_draft = frappe.db.count("Streetlight Plan", {"status": C.PLAN_DRAFT})
    plans_approved = frappe.db.count("Streetlight Plan", {"status": C.PLAN_APPROVED})
    plans_in_progress = frappe.db.count("Streetlight Plan", {"status": C.PLAN_IN_PROGRESS})
    plans_completed = frappe.db.count("Streetlight Plan", {"status": C.PLAN_COMPLETED})

    return {
        "lights": {
            "total": int(lights_total or 0),
            "under_management": int(lights_total or 0),
            "faulty": int(lights_faulty or 0),
            "needs_repair": int(lights_needs_repair or 0),
        },
        "incidents": {
            "total": int(incidents_total or 0),
            "new": int(incidents_new or 0),
            "in_progress": int(incidents_in_progress or 0),
            "resolved": int(incidents_resolved or 0),
        },
        "work_orders": {
            "total": int(wo_total or 0),
            "in_progress": int(wo_in_progress or 0),
            "pending_acceptance": int(wo_pending or 0),
            "completed": int(wo_completed or 0),
        },
        "plans": {
            "total": int(plans_total or 0),
            "draft": int(plans_draft or 0),
            "approved": int(plans_approved or 0),
            "in_progress": int(plans_in_progress or 0),
            "completed": int(plans_completed or 0),
        },
    }


@frappe.whitelist()
def aggregate(doctype=None, field=None, filters=None, limit=20):
    """
    Thống kê phân nhóm theo field của một DocType.
    URL: GET /api/method/appgeo.streetlight_management.api.dashboard_v2.aggregate
    """
    if not doctype or not field:
        frappe.throw("doctype và field là bắt buộc")

    limit = int(limit or 20)

    if isinstance(filters, str):
        import json
        try:
            filters = json.loads(filters)
        except Exception:
            filters = {}
    if not isinstance(filters, dict):
        filters = {}

    conditions = []
    values = {}
    for k, v in filters.items():
        conditions.append(f'"{k}" = %({k})s')
        values[k] = v

    where = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    rows = frappe.db.sql(f"""
        SELECT "{field}" AS label, COUNT(*) AS count
        FROM "tab{doctype}"
        {where}
        GROUP BY "{field}"
        ORDER BY count DESC
        LIMIT %(limit)s
    """, {**values, "limit": limit}, as_dict=True)

    total = sum(r.count for r in rows)

    return {
        "doctype": doctype,
        "field": field,
        "total": total,
        "data": [{"label": r.label or "Không xác định", "count": int(r.count or 0)} for r in rows],
    }


@frappe.whitelist()
def trend(doctype=None, date_field=None, interval="day", from_date=None, to_date=None):
    """
    Xu hướng theo thời gian.
    URL: GET /api/method/appgeo.streetlight_management.api.dashboard_v2.trend
    """
    if not doctype or not date_field:
        frappe.throw("doctype và date_field là bắt buộc")

    today = nowdate()
    from_dt = str(getdate(from_date)) + " 00:00:00" if from_date else str(getdate(add_days(today, -30))) + " 00:00:00"
    to_dt = str(getdate(to_date)) + " 23:59:59" if to_date else str(getdate(today)) + " 23:59:59"

    if interval == "month":
        date_expr = f'TO_CHAR("{date_field}", \'YYYY-MM\')'
    elif interval == "week":
        date_expr = f'TO_CHAR("{date_field}", \'IYYY-IW\')'
    else:
        date_expr = f'"{date_field}"::date'

    rows = frappe.db.sql(f"""
        SELECT {date_expr} AS bucket, COUNT(*) AS cnt
        FROM "tab{doctype}"
        WHERE "{date_field}" BETWEEN %(from_dt)s AND %(to_dt)s
        GROUP BY bucket
        ORDER BY bucket ASC
    """, {"from_dt": from_dt, "to_dt": to_dt}, as_dict=True)

    return {
        "doctype": doctype,
        "date_field": date_field,
        "interval": interval,
        "data": [{"bucket": str(r.bucket), "cnt": int(r.cnt or 0)} for r in rows],
    }
