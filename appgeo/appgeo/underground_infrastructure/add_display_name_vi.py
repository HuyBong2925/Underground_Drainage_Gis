"""
Add display_name_vi field to all category doctypes and populate Vietnamese translations.
Safe operation - does not modify existing name/FK references.

Usage:
    bench --site bimspace.localhost execute appgeo.underground_infrastructure.add_display_name_vi.run
"""

import frappe

from appgeo.underground_infrastructure.api.categories import ALLOWED_CATEGORY_DOCTYPES


CATEGORY_FIELD_CONFIG = {
    "Area": "area_name",
    "Unit": "unit_name",
    "Route": "route_name",
    "Catchment Zone": "zone_name",
    "Drainage Subzone": "subzone_name",
    "Drainage Condition Style": "display_name",
    "Drain Condition Level": "condition_level_name",
    "Drain Incident Type": "incident_type",
    "Drain Maintenance Action": "action_type_name",
    "Drainage Structural Condition": "condition_name",
    "Drain Incident Level": "incident_level",
    "Drain Incident Source": "incident_source",
    "Drain Inspection Type": "inspection_type",
    "Drain Priority Level": "priority_level_name",
    "Drain Acceptance Result": "result_name",
    "Pipe Material": "material_name",
}

TRANSLATIONS = {
    "Drain Condition Level": {
        "field_to_add_after": "condition_level_name",
        "records": {
            "Normal": "Bình thường",
            "Needs Monitoring": "Cần theo dõi",
            "Needs Cleaning": "Cần vệ sinh",
            "Partially Blocked": "Tắc một phần",
            "Severely Blocked": "Tắc nghiêm trọng",
            "Structurally Damaged": "Hư hỏng kết cấu",
            "Emergency": "Khẩn cấp",
        },
    },
    "Drain Incident Type": {
        "field_to_add_after": "incident_type",
        "records": {
            "Drain Blockage": "Tắc cống",
            "Catch Basin Clog": "Tắc hố ga",
            "Cover Damaged": "Hư hỏng nắp",
            "Cover Missing": "Mất nắp hố ga",
            "Urban Flooding": "Ngập đô thị",
            "Illegal Discharge": "Xả thải trái phép",
            "Structural Damage": "Hư hỏng kết cấu",
            "Inlet Blocked": "Tắc cửa thu",
            "Channel Overflow": "Tràn kênh",
            "Pipe Collapse": "Sập cống",
            "Outfall Blocked": "Tắc cửa xả",
            "Pump Failure": "Hỏng máy bơm",
            "Other": "Khác",
        },
    },
    "Drain Maintenance Action": {
        "field_to_add_after": "action_type_name",
        "records": {
            "Monitor": "Theo dõi",
            "Clean Inlet": "Vệ sinh cửa thu",
            "Dredge Basin": "Nạo vét hố ga",
            "Flush Pipe": "Thông rửa cống",
            "Vacuum Excavate": "Hút chân không",
            "Dredge Channel": "Nạo vét kênh",
            "Repair Pipe": "Sửa chữa cống",
            "Replace Pipe Section": "Thay đoạn cống",
            "Replace Cover": "Thay nắp hố ga",
            "Repair Joint": "Sửa mối nối",
            "Repair Outfall": "Sửa cửa xả",
            "Repair Channel Wall": "Sửa thành kênh",
            "Maintain Pump": "Bảo trì máy bơm",
            "Repair Pump": "Sửa chữa máy bơm",
            "Emergency Pumping": "Bơm khẩn cấp",
            "Structural Repair": "Sửa chữa kết cấu",
            "Full Replacement": "Thay thế toàn bộ",
            "Other": "Khác",
        },
    },
    "Drainage Structural Condition": {
        "field_to_add_after": "condition_name",
        "records": {
            "Good": "Tốt",
            "Minor Wear": "Mài mòn nhẹ",
            "Moderate Damage": "Hư hỏng vừa",
            "Severe Damage": "Hư hỏng nặng",
            "Failed": "Hỏng hoàn toàn",
        },
    },
    "Drain Incident Level": {
        "field_to_add_after": "incident_level",
        "records": {
            "Normal": "Bình thường",
            "High": "Cao",
            "Emergency": "Khẩn cấp",
        },
    },
    "Drain Incident Source": {
        "field_to_add_after": "incident_source",
        "records": {
            "Field Inspection": "Kiểm tra thực địa",
            "Citizen Report": "Phản ánh người dân",
            "Management Unit Report": "Báo cáo đơn vị quản lý",
            "Camera Monitoring": "Giám sát camera",
            "Other": "Khác",
        },
    },
    "Drain Inspection Type": {
        "field_to_add_after": "inspection_type",
        "records": {
            "Periodic Inspection": "Kiểm tra định kỳ",
            "Ad-hoc Inspection": "Kiểm tra đột xuất",
            "Post Complaint": "Kiểm tra sau phản ánh",
            "Post Construction": "Kiểm tra sau thi công",
        },
    },
    "Drain Priority Level": {
        "field_to_add_after": "priority_level_name",
        "records": {
            "Low": "Thấp",
            "Medium": "Trung bình",
            "High": "Cao",
            "Urgent": "Khẩn cấp",
        },
    },
    "Drain Acceptance Result": {
        "field_to_add_after": "result_name",
        "records": {
            "Pass": "Đạt",
            "Conditional Pass": "Đạt có điều kiện",
            "Fail": "Không đạt",
        },
    },
    "Pipe Material": {
        "field_to_add_after": "material_name",
        "records": {
            "HDPE": "HDPE",
            "Ductile Iron": "Gang dẻo",
            "Steel": "Thép",
            "uPVC": "uPVC",
            "Concrete": "Bê tông",
        },
    },
}


def run():
    frappe.flags.ignore_permissions = True

    for doctype in sorted(ALLOWED_CATEGORY_DOCTYPES):
        field_to_add_after = CATEGORY_FIELD_CONFIG.get(doctype) or get_fallback_insert_after(doctype)
        add_field_if_missing(doctype, field_to_add_after)

        if doctype in TRANSLATIONS:
            populate_translations(doctype, TRANSLATIONS[doctype]["records"])
        else:
            populate_from_label_field(doctype, field_to_add_after)

    frappe.db.commit()
    print("\nAll display_name_vi fields added and populated successfully!")


def audit():
    result = []
    for doctype in sorted(ALLOWED_CATEGORY_DOCTYPES):
        meta = frappe.get_meta(doctype)
        has_field = meta.has_field("display_name_vi")
        empty_count = None
        total_count = frappe.db.count(doctype)

        if has_field:
            empty_count = frappe.db.count(doctype, {"display_name_vi": ["in", ["", None]]})

        result.append({
            "doctype": doctype,
            "has_display_name_vi": has_field,
            "total": total_count,
            "empty_display_name_vi": empty_count,
        })

    return result


def add_field_if_missing(doctype, insert_after):
    meta = frappe.get_meta(doctype)
    if meta.has_field("display_name_vi"):
        print(f"[{doctype}] display_name_vi field already exists, skipping field creation...")
        return

    print(f"[{doctype}] Adding display_name_vi field...")

    custom_field = frappe.get_doc({
        "doctype": "Custom Field",
        "dt": doctype,
        "fieldname": "display_name_vi",
        "fieldtype": "Data",
        "label": "Tên hiển thị (Tiếng Việt)",
        "insert_after": insert_after,
        "in_list_view": 1,
        "translatable": 0,
    })
    custom_field.insert()
    print(f"  Field created after '{insert_after}'")


def populate_translations(doctype, records):
    print(f"[{doctype}] Populating Vietnamese translations...")
    updated = 0
    for name, vi_name in records.items():
        if frappe.db.exists(doctype, name):
            current = frappe.db.get_value(doctype, name, "display_name_vi")
            if not current:
                frappe.db.set_value(doctype, name, "display_name_vi", vi_name, update_modified=False)
                updated += 1
        else:
            print(f"  WARNING: Record '{name}' not found in {doctype}")

    print(f"  Updated {updated}/{len(records)} records")


def populate_from_label_field(doctype, label_field):
    meta = frappe.get_meta(doctype)
    if not meta.has_field(label_field):
        print(f"[{doctype}] WARNING: field '{label_field}' not found, skipping fallback populate")
        return

    print(f"[{doctype}] Populating display_name_vi from '{label_field}'...")
    updated = 0
    rows = frappe.get_all(
        doctype,
        fields=["name", label_field, "display_name_vi"],
        limit_page_length=0,
    )
    for row in rows:
        if row.get("display_name_vi"):
            continue
        label_value = row.get(label_field) or row.get("name")
        frappe.db.set_value(doctype, row.name, "display_name_vi", label_value, update_modified=False)
        updated += 1

    print(f"  Updated {updated}/{len(rows)} records")


def get_fallback_insert_after(doctype):
    meta = frappe.get_meta(doctype)
    if meta.title_field and meta.has_field(meta.title_field):
        return meta.title_field

    for field in meta.fields:
        if field.fieldtype in {"Data", "Link"}:
            return field.fieldname

    return "name"
