"""
API endpoint trả về dữ liệu category/lookup cho frontend.
Dùng ignore_permissions=True vì đây là dữ liệu đọc-only, không nhạy cảm,
cần hiển thị trong các dropdown cho mọi user đã xác thực.
"""
import frappe

# Danh sách DocType được phép fetch qua endpoint này
ALLOWED_CATEGORY_DOCTYPES = {
    # Tree Management lookups
    "Tree Group",
    "Inspection Type",
    "Incident Type",
    "Incident Level",
    "Incident Source",
    "Priority Level",
    "Plan Type",
    "Work Action Type",
    "Tree Part Condition",
    "Acceptance Result",
    "Leaning Status",
    # Common Management lookups
    "Area",
    "Unit",
    "Route",
    "AppGeo Project",
    # Geo Area lookups
    "Area Type",
    "Planning Area",
    # Green Tree Species (read-only lookup)
    "Green Tree Species",
}


@frappe.whitelist()
def get_category_list(doctype=None, fields=None, filters=None, order_by=None, limit_page_length=500):
    """
    Lấy danh sách bất kỳ DocType nào trong ALLOWED_CATEGORY_DOCTYPES.
    Bỏ qua permission check vì đây là dữ liệu lookup không nhạy cảm.

    URL: GET /api/method/appgeo.tree_management.api.categories.get_category_list
         ?doctype=Tree Group&fields=["name","tree_group_name"]&filters=[["is_active","=",1]]
    """

    # DEBUG: log chi tiết request để diagnose doctype=None
    frappe.logger().warning(
        f"[categories DEBUG] url={frappe.request.url} | method={frappe.request.method} | "
        f"content_type={frappe.request.content_type} | "
        f"args={dict(frappe.request.args)} | doctype_param={doctype}"
    )

    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    if doctype not in ALLOWED_CATEGORY_DOCTYPES:
        frappe.throw(
            f"DocType '{doctype}' không được phép fetch qua endpoint này.",
            frappe.PermissionError,
        )

    # Parse JSON args nếu client gửi string
    if isinstance(fields, str):
        import json
        fields = json.loads(fields)
    if isinstance(filters, str):
        import json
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

    data = frappe.get_all(doctype, **kwargs)
    return data
