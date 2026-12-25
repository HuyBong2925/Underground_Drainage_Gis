"""
User & role management API for Green Tree admins.
Only System Manager / Admin can call mutation endpoints.
"""
import frappe


# ─── Granular permission keys ──────────────────────────────────────────────
PERMISSION_KEYS = [
    # Quản trị
    "admin:users",
    # Tài sản cây xanh
    "trees:view",
    "trees:edit",
    "trees:species",
    # Bản đồ
    "map:view",
    # Sự cố / Phản ánh
    "incidents:view",
    "incidents:report",
    "incidents:manage",
    "categories:incident",
    # Kiểm tra cây
    "inspections:view",
    "inspections:create",
    "categories:inspection",
    # Kế hoạch chăm sóc
    "plans:view",
    "plans:manage",
    "categories:plan",
    # Phiếu công việc / Thi công
    "work_orders:view",
    "work_orders:assign",
    "work_orders:execute",
    "categories:work",
    # Nghiệm thu
    "acceptances:view",
    "acceptances:create",
    "categories:acceptance",
    # Tổ chức / Địa lý
    "org:view",
    "org:edit",
    # Tài nguyên
    "media:view",
    # Báo cáo
    "reports:view",
    # My tasks
    "tasks:my",
]

# ─── Roles available for assignment ───────────────────────────────────────
GREEN_TREE_ROLES = [
    # Tổng quản trị
    "Green Tree Admin",

    # Quản trị theo từng cụm sidebar
    "Green Tree Asset Admin",
    "Green Tree Incident Admin",
    "Green Tree Inspection Admin",
    "Green Tree Plan Admin",
    "Green Tree Work Order Admin",
    "Green Tree Acceptance Admin",
    "Green Tree Org Admin",
    "Green Tree Reports Admin",

    # Vai trò nghiệp vụ
    "Green Tree Manager",
    "Green Tree Dispatcher",
    "Green Tree Inspector",
    "Green Tree Operator",
    "Green Tree Acceptance Officer",
    "Green Tree Viewer",
    "Green Tree Citizen",
]

# Map role → list of permission keys
ROLE_PERMISSIONS = {
    "Green Tree Admin": list(PERMISSION_KEYS),

    # ── Per-section admins ─────────────────────────────────────────────────
    "Green Tree Asset Admin": [
        "trees:view", "trees:edit", "trees:species",
        "map:view", "media:view", "tasks:my",
    ],
    "Green Tree Incident Admin": [
        "incidents:view", "incidents:report", "incidents:manage",
        "categories:incident",
        "trees:view", "map:view", "media:view", "tasks:my",
    ],
    "Green Tree Inspection Admin": [
        "inspections:view", "inspections:create",
        "categories:inspection",
        "trees:view", "map:view", "media:view", "tasks:my",
    ],
    "Green Tree Plan Admin": [
        "plans:view", "plans:manage",
        "categories:plan",
        "trees:view", "media:view", "tasks:my",
    ],
    "Green Tree Work Order Admin": [
        "work_orders:view", "work_orders:assign", "work_orders:execute",
        "categories:work",
        "trees:view", "media:view", "tasks:my",
    ],
    "Green Tree Acceptance Admin": [
        "acceptances:view", "acceptances:create",
        "categories:acceptance",
        "work_orders:view", "media:view", "tasks:my",
    ],
    "Green Tree Org Admin": [
        "org:view", "org:edit",
        "media:view", "tasks:my",
    ],
    "Green Tree Reports Admin": [
        "reports:view",
        "trees:view", "incidents:view", "inspections:view",
        "plans:view", "work_orders:view", "acceptances:view",
        "media:view", "tasks:my",
    ],

    # ── Operational roles ──────────────────────────────────────────────────
    "Green Tree Manager": [
        "trees:view", "trees:edit", "trees:species", "map:view",
        "incidents:view", "incidents:report", "incidents:manage", "categories:incident",
        "inspections:view", "categories:inspection",
        "plans:view", "plans:manage", "categories:plan",
        "work_orders:view", "work_orders:assign", "categories:work",
        "acceptances:view", "categories:acceptance",
        "org:view", "org:edit",
        "media:view", "reports:view",
        "tasks:my",
    ],
    "Green Tree Dispatcher": [
        "trees:view", "map:view",
        "incidents:view", "incidents:report", "incidents:manage",
        "work_orders:view", "work_orders:assign",
        "org:view",
        "media:view",
        "tasks:my",
    ],
    "Green Tree Inspector": [
        "trees:view", "map:view",
        "incidents:view", "incidents:report",
        "inspections:view", "inspections:create",
        "media:view",
        "tasks:my",
    ],
    "Green Tree Operator": [
        "trees:view", "map:view",
        "work_orders:view", "work_orders:execute",
        "media:view",
        "tasks:my",
    ],
    "Green Tree Acceptance Officer": [
        "trees:view",
        "work_orders:view",
        "acceptances:view", "acceptances:create",
        "media:view",
        "tasks:my",
    ],
    "Green Tree Viewer": [
        "trees:view", "trees:species", "map:view",
        "incidents:view", "categories:incident",
        "inspections:view", "categories:inspection",
        "plans:view", "categories:plan",
        "work_orders:view", "categories:work",
        "acceptances:view", "categories:acceptance",
        "org:view", "media:view", "reports:view",
        "tasks:my",
    ],
    "Green Tree Citizen": [
        "incidents:report",
        "tasks:my",
    ],
}

ROLE_LABEL = {
    "Green Tree Admin": "Tổng quản trị hệ thống",
    "Green Tree Asset Admin": "Quản trị Cây xanh",
    "Green Tree Incident Admin": "Quản trị Sự cố / Phản ánh",
    "Green Tree Inspection Admin": "Quản trị Kiểm tra",
    "Green Tree Plan Admin": "Quản trị Kế hoạch",
    "Green Tree Work Order Admin": "Quản trị Thi công",
    "Green Tree Acceptance Admin": "Quản trị Nghiệm thu",
    "Green Tree Org Admin": "Quản trị Tổ chức / Địa lý",
    "Green Tree Reports Admin": "Quản trị Báo cáo",
    "Green Tree Manager": "Quản lý / Giám sát",
    "Green Tree Dispatcher": "Điều phối công việc",
    "Green Tree Inspector": "Cán bộ kiểm tra",
    "Green Tree Operator": "Thợ thi công",
    "Green Tree Acceptance Officer": "Cán bộ nghiệm thu",
    "Green Tree Viewer": "Chỉ xem (read-only)",
    "Green Tree Citizen": "Người dân (phản ánh)",
}

ROLE_DESCRIPTION = {
    "Green Tree Admin": "Toàn quyền hệ thống cây xanh, gán quyền cho user khác",
    "Green Tree Asset Admin": "Chỉ thấy & quản lý cụm Tài sản cây xanh (danh sách + loài cây)",
    "Green Tree Incident Admin": "Chỉ thấy & quản lý cụm Sự cố / Phản ánh (gồm danh mục)",
    "Green Tree Inspection Admin": "Chỉ thấy & quản lý cụm Kiểm tra cây (gồm danh mục)",
    "Green Tree Plan Admin": "Chỉ thấy & quản lý cụm Kế hoạch chăm sóc (gồm danh mục)",
    "Green Tree Work Order Admin": "Chỉ thấy & quản lý cụm Thi công / Phiếu CV (gồm danh mục)",
    "Green Tree Acceptance Admin": "Chỉ thấy & quản lý cụm Nghiệm thu (gồm danh mục)",
    "Green Tree Org Admin": "Quản lý khu vực, tuyến đường, đơn vị tham gia",
    "Green Tree Reports Admin": "Xem & xuất các báo cáo phân tích",
    "Green Tree Manager": "Vai trò quản lý: nhiều cụm (plans, reports, categories, đóng sự cố)",
    "Green Tree Dispatcher": "Vai trò điều phối: giao việc, đóng sự cố",
    "Green Tree Inspector": "Vai trò kiểm tra: lập phiếu kiểm tra, báo cáo sự cố",
    "Green Tree Operator": "Vai trò thi công: nhận việc, nộp kết quả",
    "Green Tree Acceptance Officer": "Vai trò nghiệm thu: lập biên bản nghiệm thu",
    "Green Tree Viewer": "Xem toàn bộ dữ liệu nhưng không sửa/tạo",
    "Green Tree Citizen": "Chỉ truy cập form phản ánh sự cố",
}

EXCLUDED_DISPLAY_ROLES = {
    "Guest", "All", "Desk User",
}


# ─── DocType-level permission grants per role ──────────────────────────────
_FULL = "rwcd"
_RW = "rw"
_R = "r"
_RWC = "rwc"

_CONTEXT_DOCS = {
    "Tree Mapping": _R,
    "Green Tree Species": _R,
    "Area": _R, "Unit": _R, "Route": _R,
    "Attachment": _RWC,
}

ROLE_DOCTYPE_PERMS = {
    "Green Tree Admin": {
        "Tree Mapping": _FULL, "Green Tree Species": _FULL,
        "Green Tree Incident": _FULL, "Green Tree Incident Tree": _FULL,
        "Green Tree Incident Action": _FULL,
        "Incident Level": _FULL, "Incident Source": _FULL, "Incident Type": _FULL,
        "Green Tree Inspection": _FULL, "Green Tree Inspection Tree": _FULL,
        "Green Tree Inspection Image": _FULL,
        "Inspection Type": _FULL, "Leaning Status": _FULL,
        "Pest Status": _FULL, "Tree Part Condition": _FULL,
        "Safety Level": _FULL, "Tree Group": _FULL,
        "Green Tree Plan": _FULL, "Green Tree Plan Item": _FULL,
        "Plan Type": _FULL, "Priority Level": _FULL,
        "Green Tree Work Order": _FULL, "Green Tree Work Order Tree": _FULL,
        "Work Action Type": _FULL,
        "Green Tree Work Log": _FULL,
        "Green Tree Work Log Before Image": _FULL, "Green Tree Work Log After Image": _FULL,
        "Green Tree Acceptance": _FULL, "Acceptance Result": _FULL,
        "Area": _FULL, "Unit": _FULL, "Route": _FULL,
        "Attachment": _FULL,
    },

    "Green Tree Asset Admin": {
        "Tree Mapping": _FULL,
        "Green Tree Species": _FULL,
        "Area": _R, "Unit": _R, "Route": _R,
        "Attachment": _RWC,
    },
    "Green Tree Incident Admin": {
        "Green Tree Incident": _FULL, "Green Tree Incident Tree": _FULL,
        "Green Tree Incident Action": _FULL,
        "Incident Level": _FULL, "Incident Source": _FULL, "Incident Type": _FULL,
        **_CONTEXT_DOCS,
    },
    "Green Tree Inspection Admin": {
        "Green Tree Inspection": _FULL, "Green Tree Inspection Tree": _FULL,
        "Green Tree Inspection Image": _FULL,
        "Inspection Type": _FULL, "Leaning Status": _FULL,
        "Pest Status": _FULL, "Tree Part Condition": _FULL,
        "Safety Level": _FULL, "Tree Group": _FULL,
        **_CONTEXT_DOCS,
    },
    "Green Tree Plan Admin": {
        "Green Tree Plan": _FULL, "Green Tree Plan Item": _FULL,
        "Plan Type": _FULL, "Priority Level": _FULL,
        **_CONTEXT_DOCS,
    },
    "Green Tree Work Order Admin": {
        "Green Tree Work Order": _FULL, "Green Tree Work Order Tree": _FULL,
        "Green Tree Work Log": _FULL,
        "Green Tree Work Log Before Image": _FULL, "Green Tree Work Log After Image": _FULL,
        "Work Action Type": _FULL,
        "Green Tree Plan": _R,
        **_CONTEXT_DOCS,
    },
    "Green Tree Acceptance Admin": {
        "Green Tree Acceptance": _FULL,
        "Acceptance Result": _FULL,
        "Green Tree Work Order": _RW,
        **_CONTEXT_DOCS,
    },
    "Green Tree Org Admin": {
        "Area": _FULL, "Route": _FULL, "Unit": _FULL,
        "Tree Mapping": _R,
        "Attachment": _RWC,
    },
    "Green Tree Reports Admin": {
        "Tree Mapping": _R, "Green Tree Species": _R,
        "Green Tree Incident": _R, "Green Tree Incident Tree": _R,
        "Green Tree Inspection": _R, "Green Tree Inspection Tree": _R,
        "Green Tree Plan": _R, "Green Tree Plan Item": _R,
        "Green Tree Work Order": _R, "Green Tree Work Order Tree": _R,
        "Green Tree Work Log": _R,
        "Green Tree Acceptance": _R,
        "Area": _R, "Unit": _R, "Route": _R,
    },

    # ── Operational roles ─────────────────────────────────────────────────
    "Green Tree Manager": {
        "Tree Mapping": _RW, "Green Tree Species": _R,
        "Green Tree Incident": _RWC, "Green Tree Incident Tree": _RWC,
        "Green Tree Inspection": _R,
        "Green Tree Plan": _FULL, "Green Tree Plan Item": _FULL,
        "Plan Type": _FULL, "Priority Level": _FULL,
        "Green Tree Work Order": _RWC, "Green Tree Work Order Tree": _RWC,
        "Green Tree Acceptance": _R,
        "Incident Level": _FULL, "Incident Source": _FULL, "Incident Type": _FULL,
        "Inspection Type": _FULL, "Leaning Status": _FULL,
        "Pest Status": _FULL, "Tree Part Condition": _FULL,
        "Safety Level": _FULL, "Tree Group": _FULL,
        "Work Action Type": _FULL,
        "Acceptance Result": _FULL,
        "Area": _RW, "Unit": _RW, "Route": _RW,
        "Attachment": _RWC,
    },
    "Green Tree Dispatcher": {
        "Green Tree Incident": _RW, "Green Tree Incident Tree": _RW,
        "Green Tree Work Order": _RWC, "Green Tree Work Order Tree": _RWC,
        **_CONTEXT_DOCS,
    },
    "Green Tree Inspector": {
        "Green Tree Inspection": _RWC, "Green Tree Inspection Tree": _RWC,
        "Green Tree Inspection Image": _RWC,
        "Green Tree Incident": _RWC, "Green Tree Incident Tree": _RWC,
        **_CONTEXT_DOCS,
    },
    "Green Tree Operator": {
        "Green Tree Work Order": _R,
        "Green Tree Work Log": _RWC,
        "Green Tree Work Log Before Image": _RWC, "Green Tree Work Log After Image": _RWC,
        **_CONTEXT_DOCS,
    },
    "Green Tree Acceptance Officer": {
        "Green Tree Acceptance": _RWC,
        "Acceptance Result": _R,
        "Green Tree Work Order": _RW,
        "Green Tree Work Order Tree": _R,
        **_CONTEXT_DOCS,
    },
    "Green Tree Viewer": {
        "Tree Mapping": _R, "Green Tree Species": _R,
        "Green Tree Incident": _R, "Green Tree Incident Tree": _R,
        "Green Tree Inspection": _R, "Green Tree Inspection Tree": _R,
        "Green Tree Plan": _R, "Green Tree Plan Item": _R,
        "Green Tree Work Order": _R, "Green Tree Work Order Tree": _R,
        "Green Tree Acceptance": _R,
        "Area": _R, "Unit": _R, "Route": _R,
    },
    "Green Tree Citizen": {
        "Green Tree Incident": "rc",
    },
}


def _flags(grant: str):
    return {
        "read":   1 if "r" in grant else 0,
        "write":  1 if "w" in grant else 0,
        "create": 1 if "c" in grant else 0,
        "delete": 1 if "d" in grant else 0,
    }


def _purge_stale_docperms():
    frappe.db.sql(
        '''DELETE FROM "tabDocPerm"
           WHERE role LIKE 'Green Tree %%'
             AND parenttype = 'DocType'
             AND parent NOT IN (SELECT name FROM "tabDocType")'''
    )


def _restrict_all_role_on_green_tree_doctypes():
    green_tree_doctypes = set()
    for dt_map in ROLE_DOCTYPE_PERMS.values():
        green_tree_doctypes.update(dt_map.keys())

    if not green_tree_doctypes:
        return

    placeholders = ",".join(["%s"] * len(green_tree_doctypes))
    frappe.db.sql(
        f'''UPDATE "tabDocPerm"
            SET "write"=0, "create"=0, "delete"=0,
                modified=NOW(), modified_by='Administrator'
            WHERE role IN ('All','Guest')
              AND parent IN ({placeholders})
              AND parenttype = 'DocType'
              AND ("write"=1 OR "create"=1 OR "delete"=1)''',
        tuple(green_tree_doctypes),
    )


def apply_role_doctype_perms():
    _purge_stale_docperms()
    _restrict_all_role_on_green_tree_doctypes()

    for role, dt_map in ROLE_DOCTYPE_PERMS.items():
        if not frappe.db.exists("Role", role):
            _ensure_role(role)

        for doctype, grant in dt_map.items():
            if not frappe.db.exists("DocType", doctype):
                continue

            flags = _flags(grant)
            existing = frappe.db.sql(
                """SELECT name FROM "tabDocPerm"
                   WHERE parent = %s AND parenttype = 'DocType'
                     AND role = %s AND permlevel = 0 LIMIT 1""",
                (doctype, role),
            )
            if existing:
                frappe.db.sql(
                    """UPDATE "tabDocPerm"
                       SET "read"=%(r)s, "write"=%(w)s, "create"=%(c)s, "delete"=%(d)s,
                           modified=NOW(), modified_by='Administrator'
                       WHERE name = %(name)s""",
                    {
                        "r": flags["read"], "w": flags["write"],
                        "c": flags["create"], "d": flags["delete"],
                        "name": existing[0][0],
                    },
                )
            else:
                import hashlib
                key = f"docperm_{doctype}_{role}".replace(" ", "_")
                hashed = hashlib.md5(key.encode()).hexdigest()[:14]
                pname = f"dperm-{hashed}"
                next_idx = (
                    frappe.db.sql(
                        """SELECT COALESCE(MAX(idx), 0) + 1 FROM "tabDocPerm"
                           WHERE parent = %s AND parenttype = 'DocType'""",
                        (doctype,),
                    )[0][0]
                )
                frappe.db.sql(
                    """INSERT INTO "tabDocPerm" (
                         name, creation, modified, modified_by, owner, docstatus, idx,
                         parent, parentfield, parenttype, permlevel, role,
                         "read", "write", "create", "delete",
                         "submit", "cancel", "amend", "report", "export", "import",
                         "share", "print", email
                       ) VALUES (
                         %(name)s, NOW(), NOW(), 'Administrator', 'Administrator', 0, %(idx)s,
                         %(parent)s, 'permissions', 'DocType', 0, %(role)s,
                         %(r)s, %(w)s, %(c)s, %(d)s,
                         0, 0, 0, %(report)s, %(export)s, 0,
                         0, %(print)s, 0
                       ) ON CONFLICT (name) DO NOTHING""",
                    {
                        "name": pname, "idx": next_idx,
                        "parent": doctype, "role": role,
                        "r": flags["read"], "w": flags["write"],
                        "c": flags["create"], "d": flags["delete"],
                        "report": flags["read"],
                        "export": flags["read"],
                        "print": flags["read"],
                    },
                )

    frappe.db.commit()
    try:
        frappe.clear_cache()
    except Exception:
        pass


@frappe.whitelist()
def setup_green_tree_permissions():
    _require_admin()
    apply_role_doctype_perms()
    return {"ok": True, "applied_for": list(ROLE_DOCTYPE_PERMS.keys())}


def _ensure_role(role):
    if not frappe.db.exists("Role", role):
        try:
            r = frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 0})
            r.insert(ignore_permissions=True)
        except Exception:
            pass


def ensure_green_tree_roles():
    for r in GREEN_TREE_ROLES:
        _ensure_role(r)
    try:
        apply_role_doctype_perms()
    except Exception as e:
        frappe.log_error(f"apply_role_doctype_perms failed: {e}", "Green Tree Permissions")


def _require_admin():
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    roles = frappe.get_roles(user)
    if not any(r in roles for r in ("System Manager", "Green Tree Admin")):
        frappe.throw("Bạn không có quyền quản trị người dùng", frappe.PermissionError)


@frappe.whitelist()
def list_roles():
    try:
        frappe.db.rollback()
    except Exception:
        pass

    for r in GREEN_TREE_ROLES:
        _ensure_role(r)

    return {
        "roles": GREEN_TREE_ROLES,
        "labels": ROLE_LABEL,
        "descriptions": ROLE_DESCRIPTION,
        "permissions": ROLE_PERMISSIONS,
        "permission_keys": PERMISSION_KEYS,
    }


@frappe.whitelist()
def get_my_permissions():
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    my_roles = set(frappe.get_roles(user))
    gt_roles_held = [r for r in my_roles if r in GREEN_TREE_ROLES]

    if "Green Tree Admin" in my_roles:
        return {
            "user": user,
            "roles": gt_roles_held,
            "permissions": list(PERMISSION_KEYS),
            "is_admin": True,
        }

    perms = set()
    for r in gt_roles_held:
        if r in ROLE_PERMISSIONS:
            perms.update(ROLE_PERMISSIONS[r])

    if "System Manager" in my_roles:
        perms.add("admin:users")

    perms.add("tasks:my")
    perms.add("incidents:view")
    perms.add("incidents:report")

    return {
        "user": user,
        "roles": gt_roles_held,
        "permissions": sorted(perms),
        "is_admin": False,
    }


@frappe.whitelist()
def list_users(search=None, role=None, limit=200, offset=0, only_enabled=0, green_tree_only=1):
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    filters = []
    if int(only_enabled or 0):
        filters.append(["enabled", "=", 1])
    if search:
        filters.append(["full_name", "like", f"%{search}%"])
    filters.append(["name", "not in", ["Guest", "Administrator"]])

    rows = frappe.get_all(
        "User",
        filters=filters,
        fields=[
            "name", "full_name", "email", "enabled", "user_type",
            "mobile_no", "phone",
        ],
        order_by="full_name asc",
        limit_page_length=int(limit or 200),
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )

    user_names = [r["name"] for r in rows]
    role_map = {}
    if user_names:
        rs = frappe.get_all(
            "Has Role",
            filters={"parent": ["in", user_names], "parenttype": "User"},
            fields=["parent", "role"],
            limit_page_length=0,
            ignore_permissions=True,
        )
        for r in rs:
            role_map.setdefault(r["parent"], []).append(r["role"])

    gt_only = int(green_tree_only or 0) == 1
    green_tree_set = set(GREEN_TREE_ROLES)

    if role:
        rows = [r for r in rows if role in role_map.get(r["name"], [])]

    for r in rows:
        all_roles = role_map.get(r["name"], [])
        if gt_only:
            r["roles"] = [x for x in all_roles if x in green_tree_set]
            r["other_roles_count"] = len([x for x in all_roles if x not in green_tree_set and x not in EXCLUDED_DISPLAY_ROLES])
        else:
            r["roles"] = [x for x in all_roles if x not in EXCLUDED_DISPLAY_ROLES]
            r["other_roles_count"] = 0

    total = frappe.db.count("User", filters=filters)
    return {"data": rows, "total": total}


@frappe.whitelist()
def get_user(name):
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    if user != name:
        _require_admin()
    doc = frappe.get_doc("User", name)
    roles = [r.role for r in doc.roles]
    return {
        "name": doc.name,
        "full_name": doc.full_name,
        "email": doc.email,
        "enabled": doc.enabled,
        "user_type": doc.user_type,
        "mobile_no": doc.mobile_no,
        "phone": doc.phone,
        "roles": roles,
    }


@frappe.whitelist()
def set_user_roles(user_email, roles):
    _require_admin()
    if isinstance(roles, str):
        import json
        roles = json.loads(roles)
    if not isinstance(roles, list):
        frappe.throw("roles phải là list")

    ensure_green_tree_roles()
    green_tree_set = set(GREEN_TREE_ROLES)

    new_gt_roles = [r for r in roles if r in green_tree_set]

    doc = frappe.get_doc("User", user_email)
    preserved = [r.role for r in doc.roles if r.role not in green_tree_set]
    doc.set("roles", [])
    for r in preserved + new_gt_roles:
        if not frappe.db.exists("Role", r):
            _ensure_role(r)
        doc.append("roles", {"role": r})
    doc.save(ignore_permissions=True)
    frappe.db.commit()
    # Clear Frappe role cache so next get_my_permissions reads fresh data
    try:
        frappe.clear_cache(user=user_email)
    except Exception:
        pass
    return {"ok": True, "roles": [r.role for r in doc.roles], "green_tree_roles": new_gt_roles}


@frappe.whitelist()
def set_user_enabled(user_email, enabled=1):
    _require_admin()
    if user_email == "Administrator":
        frappe.throw("Không thể vô hiệu hoá Administrator")
    frappe.db.set_value("User", user_email, "enabled", int(enabled), update_modified=False)
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist()
def create_user(email, full_name=None, first_name=None, last_name=None,
                mobile_no=None, password=None, roles=None):
    _require_admin()
    if frappe.db.exists("User", email):
        frappe.throw(f"User {email} đã tồn tại")

    ensure_green_tree_roles()

    if not first_name and full_name:
        parts = full_name.strip().split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""

    doc = frappe.get_doc({
        "doctype": "User",
        "email": email,
        "first_name": first_name or email.split("@")[0],
        "last_name": last_name or "",
        "mobile_no": mobile_no,
        "enabled": 1,
        "user_type": "System User",
        "send_welcome_email": 0,
    })

    if isinstance(roles, str):
        import json
        try:
            roles = json.loads(roles)
        except Exception:
            roles = [roles]
    green_tree_set = set(GREEN_TREE_ROLES)
    for r in (roles or []):
        if r not in green_tree_set:
            continue
        if not frappe.db.exists("Role", r):
            _ensure_role(r)
        doc.append("roles", {"role": r})

    doc.insert(ignore_permissions=True)

    if password:
        try:
            from frappe.utils.password import update_password
            update_password(email, password)
        except Exception as e:
            frappe.log_error(f"create_user password: {e}", "Green Tree Users")

    frappe.db.commit()
    return {"ok": True, "name": doc.name}


@frappe.whitelist()
def reset_password(user_email, new_password):
    _require_admin()
    from frappe.utils.password import update_password
    update_password(user_email, new_password)
    frappe.db.commit()
    return {"ok": True}
