import frappe

# "Không thay thế" xuất hiện giống hệt ở cả 2 danh mục cũ (Drain Replaced
# Component + Water Supply Replaced Component) — gộp lại thành 1 dòng dùng
# chung (infrastructure_type để trống) thay vì 2 dòng trùng tên (component_name
# là unique/autoname nên không thể có 2 dòng cùng tên trong 1 doctype).
_SHARED_COMPONENT_NAMES = {"Không thay thế"}

_OLD_DOCTYPE_BY_INFRA_TYPE = {
    "DRAINAGE": "Drain Replaced Component",
    "WATER_SUPPLY": "Water Supply Replaced Component",
}


def execute():
    """Gộp Drain Replaced Component + Water Supply Replaced Component thành 1
    doctype chung Underground Replaced Component (infrastructure_type Link,
    để trống nếu dùng chung cho mọi loại). Cập nhật Drainage Work Log để trỏ
    Dynamic Link sang doctype mới, sau đó xoá 2 doctype cũ.

    An toàn để re-run: mọi bước đều idempotent (kiểm tra tồn tại trước khi
    insert/update), phần xoá doctype chỉ chạy nếu doctype cũ còn tồn tại.
    """
    if not frappe.db.table_exists("Underground Replaced Component"):
        return

    for infra_type, old_doctype in _OLD_DOCTYPE_BY_INFRA_TYPE.items():
        if not frappe.db.exists("DocType", old_doctype):
            continue
        rows = frappe.get_all(
            old_doctype,
            fields=["name", "component_name", "description", "is_active", "display_name_vi"],
        )
        for row in rows:
            is_shared = row.component_name in _SHARED_COMPONENT_NAMES
            if frappe.db.exists("Underground Replaced Component", row.component_name):
                continue
            doc = frappe.new_doc("Underground Replaced Component")
            doc.component_name = row.component_name
            doc.infrastructure_type = None if is_shared else infra_type
            doc.description = row.description
            doc.is_active = row.is_active
            doc.display_name_vi = row.display_name_vi
            doc.insert(ignore_permissions=True)

    # Drainage Work Log dùng Dynamic Link (component_replaced_type + component_replaced)
    # trỏ tới 1 trong 2 doctype cũ theo tên component_name — vì autoname là
    # field:component_name và mọi component_name đã được giữ nguyên khi migrate
    # sang doctype mới, chỉ cần cập nhật component_replaced_type sang tên
    # doctype mới, giá trị component_replaced không đổi.
    if frappe.db.table_exists("Drainage Work Log"):
        frappe.db.sql(
            """
            UPDATE `tabDrainage Work Log`
            SET component_replaced_type = 'Underground Replaced Component'
            WHERE component_replaced_type IN (%s, %s)
            """,
            ("Drain Replaced Component", "Water Supply Replaced Component"),
        )

    for old_doctype in _OLD_DOCTYPE_BY_INFRA_TYPE.values():
        if frappe.db.exists("DocType", old_doctype):
            frappe.delete_doc("DocType", old_doctype, ignore_permissions=True, force=True)

    frappe.db.commit()
