import frappe

STREETLIGHT_ROLES = [
    "Streetlight Admin",
    "Streetlight Supervisor",
    "Streetlight Worker",
    "Streetlight Viewer",
]

ROLE_PERMISSIONS = {
    "Streetlight Admin": [
        "admin:users", "assets:view", "assets:edit", "assets:create", "assets:delete",
        "incidents:view", "incidents:create", "incidents:edit",
        "work_orders:view", "work_orders:create", "work_orders:edit",
        "plans:view", "plans:create", "plans:edit", "plans:approve",
        "reports:view",
    ],
    "Streetlight Supervisor": [
        "assets:view", "incidents:view", "incidents:create", "incidents:edit",
        "work_orders:view", "work_orders:create", "work_orders:edit",
        "plans:view", "plans:create", "reports:view",
    ],
    "Streetlight Worker": [
        "assets:view", "incidents:view", "incidents:report",
        "work_orders:view", "tasks:my",
    ],
    "Streetlight Viewer": [
        "assets:view", "incidents:view", "reports:view",
    ],
}


@frappe.whitelist()
def get_my_permissions():
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    my_roles = set(frappe.get_roles(user))
    sl_roles = [r for r in my_roles if r in STREETLIGHT_ROLES]

    is_admin = "Streetlight Admin" in my_roles or "System Manager" in my_roles

    if is_admin:
        all_perms = set()
        for perms in ROLE_PERMISSIONS.values():
            all_perms.update(perms)
        return {
            "user": user,
            "roles": sl_roles,
            "permissions": sorted(all_perms),
            "is_admin": True,
        }

    perms = set(["tasks:my", "assets:view"])
    for r in sl_roles:
        perms.update(ROLE_PERMISSIONS.get(r, []))

    return {
        "user": user,
        "roles": sl_roles,
        "permissions": sorted(perms),
        "is_admin": False,
    }


@frappe.whitelist()
def list_roles():
    return {"roles": STREETLIGHT_ROLES}


@frappe.whitelist()
def list_users(search=None, role=None, limit=200, offset=0, only_enabled=0):
    filters = {}
    if only_enabled:
        filters["enabled"] = 1

    users = frappe.get_all(
        "User",
        filters=filters,
        fields=["name", "full_name", "email", "enabled", "user_type"],
        limit_page_length=int(limit),
        limit_start=int(offset),
        order_by="full_name asc",
    )
    return {"data": users, "total": len(users)}


@frappe.whitelist()
def get_user(name=None):
    if not name:
        frappe.throw("name là bắt buộc")
    user = frappe.get_doc("User", name)
    return {
        "name": user.name,
        "full_name": user.full_name,
        "email": user.email,
        "enabled": user.enabled,
        "roles": [r.role for r in user.roles],
    }


@frappe.whitelist(methods=["POST"])
def set_user_roles(user_email=None, roles=None):
    frappe.only_for("System Manager")
    if not user_email:
        frappe.throw("user_email là bắt buộc")
    user = frappe.get_doc("User", user_email)
    user.roles = []
    if roles:
        if isinstance(roles, str):
            import json
            roles = json.loads(roles)
        for role in roles:
            user.append("roles", {"role": role})
    user.save(ignore_permissions=True)
    return {"success": True}


@frappe.whitelist(methods=["POST"])
def set_user_enabled(user_email=None, enabled=1):
    frappe.only_for("System Manager")
    if not user_email:
        frappe.throw("user_email là bắt buộc")
    frappe.db.set_value("User", user_email, "enabled", int(enabled))
    return {"success": True}


@frappe.whitelist(methods=["POST"])
def create_user(**kwargs):
    frappe.only_for("System Manager")
    email = kwargs.get("email")
    if not email:
        frappe.throw("email là bắt buộc")
    user = frappe.new_doc("User")
    user.email = email
    user.first_name = kwargs.get("first_name", email.split("@")[0])
    user.send_welcome_email = 0
    user.insert(ignore_permissions=True)
    return {"name": user.name}


@frappe.whitelist(methods=["POST"])
def reset_password(user_email=None):
    frappe.only_for("System Manager")
    if not user_email:
        frappe.throw("user_email là bắt buộc")
    from frappe.core.doctype.user.user import reset_password as frappe_reset
    frappe_reset(user_email)
    return {"success": True}
