import frappe
from frappe.rate_limiter import rate_limit
from frappe.utils import now_datetime


@frappe.whitelist(allow_guest=True)
@rate_limit(limit=30, seconds=60)
def receive_pump_alert():
    expected_token = frappe.conf.get("scada_api_token")
    provided_token = frappe.get_request_header("X-SCADA-Token")
    if not expected_token or provided_token != expected_token:
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    data = frappe.request.json
    station_gis_id = data.get("station_id")
    try:
        water_level = float(data.get("water_level_m", 0))
    except (TypeError, ValueError):
        return {"success": False, "error": "Invalid water_level_m"}

    if not station_gis_id:
        frappe.throw("Missing station_id")

    station_name = frappe.db.get_value("Underground Asset",
        {"gis_id": station_gis_id, "asset_subtype": "Pumping Station", "infrastructure_type": "DRAINAGE"}, "name")

    if not station_name:
        return {"success": False, "error": "Station not found"}

    alert_level = frappe.db.get_value("Underground Asset",
        station_name, "flood_alert_level_m") or 0

    if water_level >= float(alert_level):
        frappe.get_doc({
            "doctype": "Underground Incident",
            "incident_code": f"SCADA-{now_datetime().strftime('%Y%m%d%H%M%S')}",
            "incident_datetime": now_datetime(),
            "incident_source": "SCADA Alert",
            "incident_type": "Urban Flooding",
            "incident_level": "Emergency",
            "flooding_confirmed": 1,
            "description": f"SCADA alert: mực nước {water_level}m tại trạm {station_name}",
        }).insert(ignore_permissions=True)

    frappe.get_doc({
        "doctype": "Drainage Pump Operation Log",
        "log_code": f"PL-{now_datetime().strftime('%Y%m%d%H%M%S')}",
        "pumping_station": station_name,
        "operation_start": now_datetime(),
        "trigger_type": "Tự động (mực nước)",
        "trigger_water_level_m": water_level,
    }).insert(ignore_permissions=True)

    frappe.db.commit()
    return {"success": True}
