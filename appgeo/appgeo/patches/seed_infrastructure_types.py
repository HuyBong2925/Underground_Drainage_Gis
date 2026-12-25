import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES


def execute():
    for t in INFRASTRUCTURE_TYPES:
        code = t["code"]
        if frappe.db.exists("Infrastructure Type", code):
            continue
        doc = frappe.new_doc("Infrastructure Type")
        doc.code = code
        doc.display_name_vi = t["display_name_vi"]
        doc.is_active = 1
        doc.insert(ignore_permissions=True)

    frappe.db.commit()
