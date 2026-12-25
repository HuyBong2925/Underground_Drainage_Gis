"""
Copy shared category data from Tree Management doctypes into Drainage-specific doctypes.

Usage:
    bench --site bimspace.localhost execute appgeo.underground_infrastructure.migrate_categories.run
"""

import frappe


CATEGORY_MAPPINGS = {
    "Incident Source": {
        "target": "Drain Incident Source",
        "fields": ["incident_source", "description", "is_active"],
    },
    "Incident Level": {
        "target": "Drain Incident Level",
        "fields": ["incident_level", "description", "is_active"],
    },
    "Inspection Type": {
        "target": "Drain Inspection Type",
        "fields": ["inspection_type", "description", "is_active"],
    },
    "Priority Level": {
        "target": "Drain Priority Level",
        "fields": ["priority_level_name", "description", "is_active"],
    },
    "Acceptance Result": {
        "target": "Drain Acceptance Result",
        "fields": ["result_name", "description", "is_active"],
    },
}


def run():
    frappe.flags.ignore_permissions = True
    summary = {}

    for source_doctype, config in CATEGORY_MAPPINGS.items():
        target_doctype = config["target"]
        fields = ["name", *config["fields"]]
        inserted = 0
        skipped = 0

        for row in frappe.get_all(source_doctype, fields=fields, limit_page_length=0):
            if frappe.db.exists(target_doctype, row.name):
                skipped += 1
                continue

            doc = frappe.get_doc({
                "doctype": target_doctype,
                "name": row.name,
                **{field: row.get(field) for field in config["fields"]},
            })
            doc.insert(ignore_permissions=True)
            inserted += 1

        summary[target_doctype] = {"inserted": inserted, "skipped": skipped}

    frappe.db.commit()
    return summary
