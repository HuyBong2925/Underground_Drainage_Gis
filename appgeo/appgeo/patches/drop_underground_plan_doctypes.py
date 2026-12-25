import frappe


def execute():
    """Xoá hoàn toàn 4 doctype Underground Plan/Plan Item/Plan Incident/Plan
    Inspection khỏi hệ thống — Work Order giờ trỏ thẳng source_incident/
    source_inspection, không còn Plan trung gian.

    PHẢI chạy sau appgeo.patches.backfill_wo_source_from_plan (đã copy dữ liệu
    cần thiết — source_incident/source_inspection và asset_list.work_status —
    sang Work Order). Sau patch này, frappe.delete_doc("DocType", ...) sẽ DROP
    luôn bảng dữ liệu tương ứng — không thể hoàn tác.
    """
    # Xoá theo thứ tự con trước cha để tránh lỗi ràng buộc khi Frappe dọn liên kết.
    for doctype in (
        "Underground Plan Incident",
        "Underground Plan Inspection",
        "Underground Plan Item",
        "Underground Plan",
    ):
        if frappe.db.exists("DocType", doctype):
            frappe.delete_doc("DocType", doctype, ignore_permissions=True, force=True)

    frappe.db.commit()
