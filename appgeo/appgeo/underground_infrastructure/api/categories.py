"""
API endpoint trả về dữ liệu category/lookup cho Drainage Management.
Dùng ignore_permissions=True vì đây là dữ liệu đọc-only, không nhạy cảm,
cần hiển thị trong các dropdown cho mọi user đã xác thực.
"""
import json

import frappe


# Danh sách DocType Drainage được phép fetch qua endpoint này.
# CẢNH BÁO: endpoint chỉ yêu cầu đăng nhập (không check permission theo doctype/role) —
# CHỈ thêm doctype danh mục/lookup thuần túy (không chứa dữ liệu nhạy cảm, không có field
# nào cần phân quyền riêng theo role/dự án) vào set này. KHÔNG thêm doctype nghiệp vụ chính
# (Underground Asset/Incident/Work Order...) hay bất kỳ doctype nào chứa thông tin cá nhân/
# tài chính/nội bộ — làm vậy sẽ lộ dữ liệu đó cho MỌI user đã đăng nhập bất kể role.
ALLOWED_CATEGORY_DOCTYPES = {
    "Drain Condition Level",
    "Drain Incident Source",
    "Drain Incident Level",
    "Drain Inspection Type",
    "Drain Incident Type",
    "Drainage Structural Condition",
    "Drain Maintenance Action",
    "Drain Priority Level",
    "Drain Acceptance Result",
    "Drainage Condition Style",
    "Area",
    "Unit",
    "Route",
    "Catchment Zone",
    "Drainage Subzone",
    "Pipe Material",
}

LEGACY_CATEGORY_DOCTYPE_ALIASES = {
    "Incident Source": "Drain Incident Source",
    "Incident Level": "Drain Incident Level",
    "Inspection Type": "Drain Inspection Type",
    "Priority Level": "Drain Priority Level",
    "Acceptance Result": "Drain Acceptance Result",
}


@frappe.whitelist()
def get_category_list(doctype=None, fields=None, filters=None, order_by=None, limit_page_length=500):
    """
    Lấy danh sách category/lookup của Drainage Management.
    Bỏ qua permission check vì đây là dữ liệu lookup không nhạy cảm.

    URL: GET /api/method/appgeo.underground_infrastructure.api.categories.get_category_list
         ?doctype=Drain Condition Level&fields=["name","condition_level_name"]
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    doctype = LEGACY_CATEGORY_DOCTYPE_ALIASES.get(doctype, doctype)

    if doctype not in ALLOWED_CATEGORY_DOCTYPES:
        frappe.throw(
            f"DocType '{doctype}' không được phép fetch qua endpoint này.",
            frappe.PermissionError,
        )

    if isinstance(fields, str):
        fields = json.loads(fields)
    if isinstance(filters, str):
        filters = json.loads(filters)

    kwargs = dict(
        ignore_permissions=True,
        limit_page_length=int(limit_page_length) if limit_page_length else 500,
    )
    if fields:
        kwargs["fields"] = fields
    if filters:
        kwargs["filters"] = filters
    if order_by:
        kwargs["order_by"] = order_by

    return frappe.get_all(doctype, **kwargs)
