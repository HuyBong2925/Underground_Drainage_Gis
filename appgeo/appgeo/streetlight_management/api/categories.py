"""
API endpoint trả về dữ liệu category/lookup cho frontend.
Dùng ignore_permissions=True vì đây là dữ liệu đọc-only, không nhạy cảm,
cần hiển thị trong các dropdown cho mọi user đã xác thực.
"""
import frappe

# Danh sách DocType được phép fetch qua endpoint này
ALLOWED_CATEGORY_DOCTYPES = {
    # Streetlight-specific lookups
    "Streetlight Electrical Status",
    "Streetlight Pole Condition",
    "Streetlight Wiring Condition",
    "Streetlight Incident Source",
    "Streetlight Incident Type",
    "Streetlight Inspection Type",
    "Streetlight Plan Type",
    "Streetlight Work Action Type",
    "Streetlight Unit",
    "Streetlight Type",
    "Streetlight Mapping",
    "Streetlight Asset",
    # Shared lookup DocTypes (dùng chung giữa các module)
    "Incident Level",
    "Priority Level",
    "Safety Level",
    "Acceptance Result",
    "Inspection Type",
    "Plan Type",
    "Work Action Type",
    # Common Master data
    "Area",
    "Unit",
    "Route",
    "Area Type",
    "Planning Area",
    # Frontend alias names — geo-lights-web dùng tên "*Light" cho các lookup chung
    # Các alias này được map sang DocType thật trong CATEGORY_DOCTYPE_ALIASES (frontend)
    # nhưng một số component (useCategoryMap, CategorySelect) gửi thẳng tên alias lên backend
    "Incident Level Light",
    "Priority Level Light",
    "Safety Level Light",
    "Acceptance Result Light",
    "Inspection Type Light",
    "Incident Type Light",
    "Incident Source Light",
    "Plan Type Light",
    "Work Action Type Light",
}

# Map alias frontend → DocType thật trong Frappe
# Phải đồng bộ với CATEGORY_DOCTYPE_ALIASES trong greenTreeApi.ts
_RENAME_FIELDS = {
    "Streetlight Plan Type": "plan_type_name",
}


_DOCTYPE_ALIASES = {
    "Inspection Type Light":   "Streetlight Inspection Type",
    "Incident Type Light":     "Streetlight Incident Type",
    "Incident Source Light":   "Streetlight Incident Source",
    "Plan Type Light":         "Streetlight Plan Type",
    "Work Action Type Light":  "Streetlight Work Action Type",
    "Incident Level Light":    "Incident Level",
    "Priority Level Light":    "Priority Level",
    "Safety Level Light":      "Safety Level",
    "Acceptance Result Light": "Acceptance Result",
    # Streetlight Mapping (DocType cây cũ) → Streetlight Asset (DocType đèn thật)
    "Streetlight Mapping":     "Streetlight Asset",
}


@frappe.whitelist()
def get_category_list(doctype, fields=None, filters=None, order_by=None, limit_page_length=500, limit_start=0):
    """
    Lấy danh sách bất kỳ DocType nào trong ALLOWED_CATEGORY_DOCTYPES.
    Bỏ qua permission check vì đây là dữ liệu lookup không nhạy cảm.

    URL: GET /api/method/appgeo.streetlight_management.api.categories.get_category_list
         ?doctype=Light Group&fields=["name","light_group_name"]&filters=[["is_active","=",1]]
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    if doctype not in ALLOWED_CATEGORY_DOCTYPES:
        frappe.throw(
            f"DocType '{doctype}' không được phép fetch qua endpoint này.",
            frappe.PermissionError,
        )

    # Resolve alias → DocType thật (đồng bộ với CATEGORY_DOCTYPE_ALIASES frontend)
    target_doctype = _DOCTYPE_ALIASES.get(doctype, doctype)

    # Parse JSON args nếu client gửi string
    import json
    if isinstance(fields, str):
        fields = json.loads(fields)
    if isinstance(filters, str):
        filters = json.loads(filters)

    kwargs = dict(
        ignore_permissions=True,
        limit_page_length=int(limit_page_length) if limit_page_length else 500,
        limit_start=int(limit_start) if limit_start else 0,
    )
    if fields:
        kwargs["fields"] = fields
    if filters:
        kwargs["filters"] = filters
    if order_by:
        kwargs["order_by"] = order_by

    data = frappe.get_all(target_doctype, **kwargs)
    return data


@frappe.whitelist()
def rename_category(doctype, old_name, new_name):
    """Đổi tên danh mục được cho phép và giữ nguyên các liên kết hiện có."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    if doctype not in ALLOWED_CATEGORY_DOCTYPES:
        frappe.throw(
            f"DocType '{doctype}' không được phép đổi tên qua endpoint này.",
            frappe.PermissionError,
        )

    target_doctype = _DOCTYPE_ALIASES.get(doctype, doctype)
    label_field = _RENAME_FIELDS.get(target_doctype)
    if not label_field:
        frappe.throw(
            f"DocType '{target_doctype}' chưa được phép đổi tên.",
            frappe.PermissionError,
        )

    old_name = (old_name or "").strip()
    new_name = (new_name or "").strip()
    if not old_name or not new_name:
        frappe.throw("Tên hiện tại và tên mới không được để trống.")

    if old_name == new_name:
        return frappe.get_doc(target_doctype, old_name).as_dict()

    if not frappe.has_permission(target_doctype, ptype="write"):
        frappe.throw("Bạn không có quyền đổi tên danh mục này.", frappe.PermissionError)

    if not frappe.db.exists(target_doctype, old_name):
        frappe.throw(f"Không tìm thấy {target_doctype}: {old_name}")

    if frappe.db.exists(target_doctype, new_name):
        frappe.throw(f"Tên '{new_name}' đã tồn tại.")

    frappe.rename_doc(target_doctype, old_name, new_name, force=False)
    renamed_doc = frappe.get_doc(target_doctype, new_name)
    renamed_doc.set(label_field, new_name)
    renamed_doc.save(ignore_permissions=False)
    return renamed_doc.as_dict()
