import frappe


def execute():
    """Rename doctype dùng chung giữa Thoát nước và Cấp nước sang tiền tố Underground,
    và đổi tên 2 doctype thoát-nước-riêng có tên quá chung sang tiền tố Drainage.
    Dùng frappe.rename_doc("DocType", ...) để rename bảng tại chỗ, không mất dữ liệu.
    """
    renames = [
        # Cha trước, con sau (con phụ thuộc field "options" của cha đã được cập nhật)
        ("Drainage Incident", "Underground Incident"),
        ("Drainage Incident Asset", "Underground Incident Asset"),
        ("Drainage Incident Action", "Underground Incident Action"),
        ("Drainage Inspection", "Underground Inspection"),
        ("Drainage Inspection Asset", "Underground Inspection Asset"),
        ("Drainage Inspection Image", "Underground Inspection Image"),
        ("Drainage Work Order", "Underground Work Order"),
        ("Drainage Work Order Asset", "Underground Work Order Asset"),
        ("Drainage Plan", "Underground Plan"),
        ("Drainage Plan Item", "Underground Plan Item"),
        ("Pump Operation Log", "Drainage Pump Operation Log"),
        ("Structural Condition", "Drainage Structural Condition"),
    ]

    for old_name, new_name in renames:
        if frappe.db.exists("DocType", old_name) and not frappe.db.exists("DocType", new_name):
            frappe.rename_doc("DocType", old_name, new_name, force=True)
            frappe.clear_cache(doctype=new_name)
