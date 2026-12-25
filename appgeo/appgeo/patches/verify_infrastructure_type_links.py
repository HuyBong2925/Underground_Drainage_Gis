import frappe

_DOCTYPES_WITH_INFRA_TYPE = [
    "Underground GIS Layer",
    "Underground Incident",
    "Underground Inspection",
    "Underground Work Order",
]


def execute():
    """Đảm bảo mọi giá trị infrastructure_type đang tồn tại trên 4 doctype
    (vừa chuyển từ Select sang Link -> Infrastructure Type) đều có bản ghi
    Infrastructure Type tương ứng — chạy ngay sau seed_infrastructure_types.
    Không sửa dữ liệu, chỉ chặn migrate với thông báo rõ ràng nếu phát hiện
    giá trị "mồ côi" (vd dữ liệu cũ bị nhập tay sai) trước khi ràng buộc Link
    có hiệu lực.
    """
    known_codes = set(frappe.get_all("Infrastructure Type", pluck="name"))

    for doctype in _DOCTYPES_WITH_INFRA_TYPE:
        if not frappe.db.table_exists(doctype):
            continue
        values = frappe.get_all(
            doctype,
            filters={"infrastructure_type": ["is", "set"]},
            pluck="infrastructure_type",
            distinct=True,
        )
        orphans = sorted(set(values) - known_codes)
        if orphans:
            frappe.throw(
                f"{doctype} có giá trị infrastructure_type không tồn tại trong "
                f"Infrastructure Type: {', '.join(orphans)}. Cần tạo bản ghi "
                f"Infrastructure Type tương ứng trước khi migrate tiếp."
            )
