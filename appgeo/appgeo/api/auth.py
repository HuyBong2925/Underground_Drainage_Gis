import frappe
from frappe.core.doctype.activity_log.activity_log import add_authentication_log
from frappe.rate_limiter import rate_limit
from frappe.utils import cint

# DocType mà frontend cần kiểm soát quyền
TREE_DOCTYPES = [
    "Green Tree Asset",
    "Green Tree Inspection",
    "Green Tree Incident",
    "Green Tree Acceptance",
    "Green Tree Plan",
    "Green Tree Work Order",
    "Green Tree Work Log",
]

LAND_DOCTYPES = [
    "Land Parcel",
    "Land Certificate",
    "Land Dispute",
    "Land Change",
    "Land Owner",
]

GEO_DOCTYPES = [
    "Area",
    "Area Type",
    "Planning Area",
    "Administrative Unit",
    "Tree Mapping",
]

# Module Thoát nước / Cấp nước (Underground Infrastructure) — trước đây KHÔNG có trong
# ALL_DOCTYPES nên get_me() không bao giờ trả permission cho các doctype này, khiến
# can(doctype, action) ở frontend luôn resolve false (data.permissions[doctype] undefined)
# dù DocPerm/role đã đúng. Danh sách này phải khớp với mọi DocType được gọi qua can(...)
# trong geo-drainage-web (bao gồm cả danh mục động trong categoryConfig.ts).
UNDERGROUND_INFRASTRUCTURE_DOCTYPES = [
    "Underground Asset",
    "Underground Asset Spec",
    "Underground GIS Layer",
    "Underground Incident",
    "Underground Inspection",
    "Underground Work Order",
    "Drainage Acceptance",
    "Drainage Work Log",
    "Drainage Pump Operation Log",
    "Drainage Condition Style",
    "Drainage Web Settings",
    "Catchment Zone",
    "Drainage Subzone",
    "Route",
    "Unit",
    "Flood Event",
    "Infrastructure Type",
    "Pipe Material",
    "Underground Replaced Component",
    "Drain Incident Level",
    "Drain Incident Source",
    "Drain Incident Type",
    "Drain Inspection Type",
    "Drain Condition Level",
    "Drain Priority Level",
    "Drain Maintenance Action",
    "Drain Acceptance Result",
    "Drainage Structural Condition",
]

ALL_DOCTYPES = TREE_DOCTYPES + LAND_DOCTYPES + GEO_DOCTYPES + UNDERGROUND_INFRASTRUCTURE_DOCTYPES


def assert_user_enabled(user: str) -> None:
    """Từ chối user bị khóa (enabled=0) — dùng trong auth hook và get_me."""
    if user in ("Guest", "Administrator"):
        return
    if not cint(frappe.db.get_value("User", user, "enabled")):
        frappe.throw("Tài khoản đã bị khóa", frappe.AuthenticationError)


@frappe.whitelist(allow_guest=True, methods=["GET"])
def get_csrf_token():
    """CSRF token cho SPA frontend (Next.js proxy gọi trước POST/PUT/DELETE)."""
    return frappe.sessions.get_csrf_token()


@frappe.whitelist()
def get_me():
    """
    Trả về thông tin user hiện tại kèm roles và permission matrix.
    Next.js gọi endpoint này sau khi login để biết user có quyền gì.

    URL: GET /api/method/appgeo.api.auth.get_me
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    assert_user_enabled(user)

    def perm(doctype):
        try:
            return {
                "read":   bool(frappe.has_permission(doctype, "read")),
                "create": bool(frappe.has_permission(doctype, "create")),
                "write":  bool(frappe.has_permission(doctype, "write")),
                "delete": bool(frappe.has_permission(doctype, "delete")),
            }
        except frappe.DoesNotExistError:
            # Suppress the "DocType X not found" server messages so UI doesn't show red toasts
            frappe.message_log = [
                m for m in frappe.message_log
                if doctype not in str(m)
            ]
            return {"read": False, "create": False, "write": False, "delete": False}

    return {
        "user":        user,
        "full_name":   frappe.db.get_value("User", user, "full_name"),
        "roles":       frappe.get_roles(user),
        "permissions": {dt: perm(dt) for dt in ALL_DOCTYPES},
    }


@frappe.whitelist()
@rate_limit(limit=20, seconds=60)
def log_sso_event(operation: str = "Login"):
    """Ghi Activity Log cho đăng nhập/đăng xuất qua DID SSO (Keycloak) — luồng Bearer token
    không đi qua LoginManager của Frappe nên không tự động ghi như đăng nhập session cookie
    thường (xem appgeo.underground_infrastructure.api.audit.list_login_history). Gọi bằng
    chính Bearer token của user (đã qua validate_keycloak_jwt xác thực), không cần credential
    admin riêng — ghi cho đúng frappe.session.user hiện tại.

    URL: POST /api/method/appgeo.api.auth.log_sso_event
    """
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    if operation not in ("Login", "Logout"):
        frappe.throw("operation không hợp lệ")
    add_authentication_log(
        subject=f"Đăng {'nhập' if operation == 'Login' else 'xuất'} qua DID SSO (Keycloak)",
        user=frappe.session.user,
        operation=operation,
        status="Success",
    )
    frappe.db.commit()
    return {"success": True}


@frappe.whitelist(allow_guest=True)
def ping_auth():
    """
    Debug endpoint: trả về user hiện tại (kể cả Guest).
    Dùng để test auth hook có set_user đúng không.

    URL: GET /api/method/appgeo.api.auth.ping_auth
    """
    return {
        "user": frappe.session.user,
        "auth_header": frappe.get_request_header("Authorization", "")[:50],
    }


@frappe.whitelist()
def get_doc_actions(doctype, name):
    """
    Trả về quyền của user hiện tại trên một document cụ thể.
    Dùng khi cần hiển thị chính xác nút Edit/Delete theo từng record.

    URL: GET /api/method/appgeo.api.auth.get_doc_actions?doctype=...&name=...
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    doc = frappe.get_doc(doctype, name)
    return {
        "read":   frappe.has_permission(doc, "read"),
        "write":  frappe.has_permission(doc, "write"),
        "delete": frappe.has_permission(doc, "delete"),
    }
