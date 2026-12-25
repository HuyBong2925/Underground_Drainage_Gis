"""Tìm kiếm thông minh (global search) xuyên các doctype chính của
Thoát nước & Cấp nước. Dùng frappe.get_list (có permission) nên kết quả
tự động đúng theo phân hệ Thoát nước/Cấp nước mà người dùng được phép xem.
"""
import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES

SEARCH_SPECS = [
    {
        "doctype": "Underground Incident", "group": "incidents", "label": "Sự cố",
        "search_fields": ["incident_code", "title"], "extra_fields": ["incident_level"],
        "route": "/incidents/{name}",
    },
    {
        "doctype": "Underground Inspection", "group": "inspections", "label": "Phiếu kiểm tra",
        "search_fields": ["inspection_code"], "extra_fields": ["condition_level"],
        "route": "/inspections/{name}",
    },
    {
        "doctype": "Underground Work Order", "group": "work_orders", "label": "Phiếu công việc",
        "search_fields": ["work_order_code"], "extra_fields": ["status"],
        "route": "/work-orders/{name}",
    },
    {
        "doctype": "Drainage Acceptance", "group": "acceptances", "label": "Nghiệm thu",
        "search_fields": ["acceptance_code"], "extra_fields": ["acceptance_result"],
        "route": "/acceptances/{name}",
    },
] + [
    {
        "doctype": "Underground Asset",
        "group": f"{t['permission_prefix']}_assets",
        "label": f"Tài sản {t['display_name_vi']}",
        "search_fields": ["asset_code", "asset_name"],
        "extra_fields": ["asset_subtype", "gis_id"],
        "route": f"{t['frontend_base_path']}/details/{{gis_id}}",
        "filters": {"infrastructure_type": t["code"]},
    }
    for t in INFRASTRUCTURE_TYPES
]


@frappe.whitelist()
def global_search(query, limit=5):
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    query = (query or "").strip()
    if len(query) < 2:
        return {"groups": []}

    groups = []
    for spec in SEARCH_SPECS:
        if not frappe.db.exists("DocType", spec["doctype"]):
            continue
        or_filters = [[f, "like", f"%{query}%"] for f in spec["search_fields"]]
        try:
            rows = frappe.get_list(
                spec["doctype"],
                filters=spec.get("filters"),
                or_filters=or_filters,
                fields=["name", *spec["search_fields"], *spec["extra_fields"]],
                order_by="modified desc",
                limit_page_length=int(limit),
            )
        except Exception:
            rows = []
        if rows:
            groups.append({
                "group": spec["group"],
                "label": spec["label"],
                "items": [
                    {**r, "route": spec["route"].format(name=r["name"], gis_id=r.get("gis_id"))}
                    for r in rows
                ],
            })
    return {"groups": groups}
