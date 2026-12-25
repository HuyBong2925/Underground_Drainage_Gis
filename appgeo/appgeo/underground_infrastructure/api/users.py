"""User & role management API cho Drainage (thoát nước) admins.

Mô hình tương tự tree_management: granular permission keys theo từng cụm sidebar
+ super admin + viewer + các vai trò nghiệp vụ.
Chỉ System Manager / App Super Admin gọi được mutation endpoints.

Response shape của get_my_permissions khớp với frontend geo-drainage-web
(UserContext.tsx): {user, roles, permissions[], is_admin}.
"""
import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES
from appgeo.underground_infrastructure.roles import (
    DRAINAGE_ROLES,
    WATER_SUPPLY_ROLES,
    SYSTEM_ROLES,
    ASSIGNABLE_ROLES,
    PERMISSION_KEYS,
    ROLE_PERMISSIONS,
)

ROLE_LABEL = {
    "App Super Admin": "Tổng quản trị hệ thống",
    "Infrastructure Viewer": "Ban Lãnh đạo (Chỉ xem)",
}

ROLE_DESCRIPTION = {
    "App Super Admin": "Toàn quyền toàn bộ hệ thống (mọi phân hệ hạ tầng ngầm), quản lý người dùng và gán vai trò",
    "Infrastructure Viewer": "Ban Lãnh đạo: Chỉ xem toàn bộ dữ liệu, bản đồ, báo cáo của mọi phân hệ hạ tầng ngầm",
}

# Sinh nhãn/mô tả tiếng Việt cho 4 role của từng loại hạ tầng từ registry —
# thêm loại hạ tầng mới sẽ tự có đủ nhãn, không cần liệt kê tay.
for _t in INFRASTRUCTURE_TYPES:
    _name_vi = _t["display_name_vi"]
    _prefix = _t["role_prefix"]
    ROLE_LABEL[f"{_prefix} Manager"] = f"Quản lý {_name_vi}"
    ROLE_LABEL[f"{_prefix} Operator"] = f"Thợ thi công {_name_vi}"
    ROLE_LABEL[f"{_prefix} Acceptance Officer"] = f"Cán bộ nghiệm thu {_name_vi}"
    ROLE_LABEL[f"{_prefix} Viewer"] = f"Chỉ xem {_name_vi} (read-only)"
    ROLE_DESCRIPTION[f"{_prefix} Manager"] = f"Toàn quyền quản lý phân hệ {_name_vi} (tài sản, kế hoạch, giao việc, sự cố và nghiệm thu)"
    ROLE_DESCRIPTION[f"{_prefix} Operator"] = f"Kỹ thuật viên đi hiện trường {_name_vi.lower()}: lập phiếu kiểm tra, báo cáo sự cố, thực hiện thi công sửa chữa"
    ROLE_DESCRIPTION[f"{_prefix} Acceptance Officer"] = f"Cán bộ kiểm định {_name_vi.lower()}: xem công việc thi công và thực hiện lập biên bản nghiệm thu"
    ROLE_DESCRIPTION[f"{_prefix} Viewer"] = f"Xem toàn bộ dữ liệu phân hệ {_name_vi} nhưng không thể tạo mới/chỉnh sửa"

EXCLUDED_DISPLAY_ROLES = {"Guest", "All", "Desk User"}


# ─── DocType-level permission grants per role ──────────────────────────────
# Tối thiểu: cấp quyền cho doctype dùng chung "AppGeo Project" để CRUD dự án
# hoạt động trong app thoát nước. Các doctype nghiệp vụ khác do fixtures/DocType
# JSON tự quản lý.
_FULL = "rwcd"
_RW = "rw"
_R = "r"
_RWC = "rwc"
# read tất cả + write/create CHỈ với bản ghi do mình tạo (DocPerm if_owner)
_RWCO = "rwco"

_CONTEXT_DOCS = {
    "Underground Asset": _R,
    "Underground Asset Spec": _R,
    "Underground GIS Layer": _R,
    "Area": _R, "Unit": _R, "Route": _R,
    "Attachment": _RWC,
}

_WATER_CONTEXT_DOCS = {
    "Underground Asset": _R,
    "Underground Asset Spec": _R,
    "Underground GIS Layer": _R,
    "Area": _R, "Unit": _R, "Route": _R,
    "Attachment": _RWC,
}

# Tập doctype dùng chung giữa Drainage và Water Supply (phân hệ phân biệt bằng
# field infrastructure_type, không phải bằng DocPerm) — dùng để cấp quyền cho
# các role Water Supply tương đương các role Drainage cùng cấp.
_SHARED_WORKFLOW_DOCS_FULL = {
    "Underground Incident": _FULL, "Underground Incident Asset": _FULL, "Underground Incident Action": _FULL,
    "Underground Inspection": _FULL, "Underground Inspection Asset": _FULL, "Underground Inspection Image": _FULL,
    "Underground Work Order": _FULL, "Underground Work Order Asset": _FULL,
    "Drainage Work Log": _FULL, "Drainage Work Log Before Image": _FULL, "Drainage Work Log After Image": _FULL,
    "Drainage Acceptance": _FULL, "Drain Acceptance Result": _FULL,
    "Drain Maintenance Action": _FULL, "Drain Priority Level": _FULL,
}

ROLE_DOCTYPE_PERMS = {
    "Infrastructure Viewer": {
        # Sẽ được kế thừa qua merge bên dưới
    },

    "Drainage Manager": {
        "AppGeo Project": _FULL,
        "Project Draft": _FULL,
        "Project Change Request": _R,
        "Underground GIS Layer": _R,
        "Underground Asset": _FULL,
        "Underground Asset Spec": _FULL,
        "Underground Incident": _FULL, "Underground Incident Asset": _FULL, "Underground Incident Action": _FULL,
        "Flood Event": _FULL, "Flood Event Asset": _FULL,
        "Drain Incident Level": _FULL, "Drain Incident Source": _FULL, "Drain Incident Type": _FULL,
        "Drainage Structural Condition": _FULL,
        "Underground Inspection": _FULL, "Underground Inspection Asset": _FULL, "Underground Inspection Image": _FULL,
        "Drain Inspection Type": _FULL, "Drain Condition Level": _FULL, "Drainage Condition Style": _FULL,
            "Drain Priority Level": _FULL,
        "Underground Work Order": _FULL, "Underground Work Order Asset": _FULL,
        "Drainage Work Log": _FULL, "Drainage Work Log Before Image": _FULL, "Drainage Work Log After Image": _FULL,
        "Drainage Pump Operation Log": _FULL,
        "Drain Maintenance Action": _FULL,
        "Drainage Acceptance": _FULL, "Drain Acceptance Result": _FULL,
        "Catchment Zone": _FULL, "Drainage Subzone": _FULL,
        "Area": _FULL, "Route": _FULL, "Unit": _FULL,
        "Attachment": _FULL,
    },

    "Drainage Operator": {
        "Underground Incident": _RWCO, "Underground Incident Asset": _RWC,
        "Underground Inspection": _RWCO, "Underground Inspection Asset": _RWC,
        "Underground Inspection Image": _RWC,
        "Underground Work Order": _R,
        "Drainage Work Log": _RWCO,
        "Drainage Work Log Before Image": _RWC, "Drainage Work Log After Image": _RWC,
        "Drainage Pump Operation Log": _RWCO,
        "Flood Event": _R, "Flood Event Asset": _R,
        **_CONTEXT_DOCS,
    },

    "Drainage Acceptance Officer": {
        "Drainage Acceptance": _RWCO,
        "Drain Acceptance Result": _R,
        "Underground Work Order": _RW,
        "Underground Work Order Asset": _R,
        "Drainage Work Log": _R, "Drainage Work Log Before Image": _R, "Drainage Work Log After Image": _R,
        "Drainage Pump Operation Log": _R,
        "Catchment Zone": _R, "Drainage Subzone": _R,
        "Underground Incident": _R, "Underground Incident Asset": _R, "Underground Incident Action": _R,
        "Flood Event": _R, "Flood Event Asset": _R,
        **_CONTEXT_DOCS,
    },

    "Drainage Viewer": {
        # Tự động = bản sao chỉ-đọc của "Drainage Manager" (gán bên dưới sau khi
        # Drainage Manager được định nghĩa đầy đủ) — tránh liệt kê tay dễ sót doctype
        # mỗi khi Manager có thêm nghiệp vụ mới.
    },

    "Water Supply Manager": {
        "AppGeo Project": _FULL,
        "Project Draft": _FULL,
        "Project Change Request": _R,
        "Underground GIS Layer": _R,
        "Underground Asset": _FULL,
        "Underground Asset Spec": _FULL,
        **_SHARED_WORKFLOW_DOCS_FULL,
        "Area": _FULL, "Route": _FULL, "Unit": _FULL,
        "Attachment": _FULL,
    },

    "Water Supply Operator": {
        "Underground Incident": _RWCO, "Underground Incident Asset": _RWC,
        "Underground Inspection": _RWCO, "Underground Inspection Asset": _RWC,
        "Underground Inspection Image": _RWC,
        "Underground Work Order": _R,
        "Drainage Work Log": _RWCO,
        "Drainage Work Log Before Image": _RWC, "Drainage Work Log After Image": _RWC,
        "Flood Event": _R, "Flood Event Asset": _R,
        **_WATER_CONTEXT_DOCS,
    },

    "Water Supply Acceptance Officer": {
        "Drainage Acceptance": _RWCO,
        "Drain Acceptance Result": _R,
        "Underground Work Order": _RW,
        "Underground Work Order Asset": _R,
        "Drainage Work Log": _R, "Drainage Work Log Before Image": _R, "Drainage Work Log After Image": _R,
        "Catchment Zone": _R, "Drainage Subzone": _R,
        "Underground Incident": _R, "Underground Incident Asset": _R, "Underground Incident Action": _R,
        "Flood Event": _R, "Flood Event Asset": _R,
        **_WATER_CONTEXT_DOCS,
    },

    "Water Supply Viewer": {
        # Tự động = bản sao chỉ-đọc của "Water Supply Manager", xem ghi chú ở Drainage Viewer.
    },
}

def _read_only(dt_map: dict) -> dict:
    """Hạ mọi grant trong dt_map xuống chỉ-đọc ('r'), dùng để tự sinh role Viewer
    từ role Manager tương ứng — đảm bảo Viewer luôn bao phủ đúng tập doctype của
    Manager mà không cần liệt kê tay (tránh lặp lại lớp lỗi thiếu DocPerm)."""
    return {dt: _R for dt in dt_map}


ROLE_DOCTYPE_PERMS["Drainage Viewer"] = _read_only(ROLE_DOCTYPE_PERMS["Drainage Manager"])
ROLE_DOCTYPE_PERMS["Water Supply Viewer"] = _read_only(ROLE_DOCTYPE_PERMS["Water Supply Manager"])

# Sinh block DocPerm cho các loại hạ tầng đăng ký trong registry mà CHƯA được
# định nghĩa tay ở trên (ELECTRIC_CABLE, TELECOM_CABLE và mọi loại thêm sau) —
# dùng đúng khuôn Water Supply (phân hệ phân biệt bằng field infrastructure_type
# trên doctype dùng chung, không phải bằng DocPerm riêng). Nếu không có block
# này, role mới được tạo nhưng không có DocPerm nào -> user không thao tác được
# bất kỳ doctype nghiệp vụ nào dù đã qua check_infrastructure_access().
for _t in INFRASTRUCTURE_TYPES:
    _prefix = _t["role_prefix"]
    if f"{_prefix} Manager" in ROLE_DOCTYPE_PERMS:
        continue  # DRAINAGE/WATER_SUPPLY đã định nghĩa tay (có doctype đặc thù riêng)
    ROLE_DOCTYPE_PERMS[f"{_prefix} Manager"] = {
        "AppGeo Project": _FULL,
        "Project Draft": _FULL,
        "Project Change Request": _R,
        "Underground GIS Layer": _R,
        "Underground Asset": _FULL,
        "Underground Asset Spec": _FULL,
        **_SHARED_WORKFLOW_DOCS_FULL,
        "Area": _FULL, "Route": _FULL, "Unit": _FULL,
        "Attachment": _FULL,
    }
    ROLE_DOCTYPE_PERMS[f"{_prefix} Operator"] = {
        "Underground Incident": _RWCO, "Underground Incident Asset": _RWC,
        "Underground Inspection": _RWCO, "Underground Inspection Asset": _RWC,
        "Underground Inspection Image": _RWC,
        "Underground Work Order": _R,
        "Drainage Work Log": _RWCO,
        "Drainage Work Log Before Image": _RWC, "Drainage Work Log After Image": _RWC,
        **_CONTEXT_DOCS,
    }
    ROLE_DOCTYPE_PERMS[f"{_prefix} Acceptance Officer"] = {
        "Drainage Acceptance": _RWCO,
        "Drain Acceptance Result": _R,
        "Underground Work Order": _RW,
        "Underground Work Order Asset": _R,
        "Drainage Work Log": _R, "Drainage Work Log Before Image": _R, "Drainage Work Log After Image": _R,
        "Underground Incident": _R, "Underground Incident Asset": _R, "Underground Incident Action": _R,
        **_CONTEXT_DOCS,
    }
    ROLE_DOCTYPE_PERMS[f"{_prefix} Viewer"] = _read_only(ROLE_DOCTYPE_PERMS[f"{_prefix} Manager"])

# Các DocType quản trị hệ thống (lớp bản đồ, cài đặt, danh mục dùng chung...) không
# thuộc nghiệp vụ riêng Drainage/Water Supply Manager, nhưng App Super Admin phải có
# toàn quyền — nếu không sẽ bị chặn bởi frappe.has_permission()/can() dù đã là "admin".
_APP_SUPER_ADMIN_EXTRA = {
    "Underground GIS Layer": _FULL,
    "Drainage Web Settings": _FULL,
    "Infrastructure Type": _FULL,
    "Pipe Material": _FULL,
    "Underground Replaced Component": _FULL,
    "Drainage Boundary History": _FULL,
    # Doctype dùng chung "Project Draft"/"Project Change Request" (module Tree Management,
    # thuộc app appgeo/tree_management) nhưng được geo-drainage-web tái sử dụng cho trang
    # /project-drafts và /project-changes — trước đây chỉ có DocPerm cho System Manager.
    "Project Draft": _FULL,
    "Project Change Request": _FULL,
}

# App Super Admin = hợp toàn quyền của Manager mọi phân hệ + quản trị hệ thống
ROLE_DOCTYPE_PERMS["App Super Admin"] = {
    **{
        dt: grant
        for _t in INFRASTRUCTURE_TYPES
        for dt, grant in ROLE_DOCTYPE_PERMS[f"{_t['role_prefix']} Manager"].items()
    },
    **_APP_SUPER_ADMIN_EXTRA,
}

# Infrastructure Viewer = hợp quyền xem của Viewer mọi phân hệ
ROLE_DOCTYPE_PERMS["Infrastructure Viewer"] = {
    dt: grant
    for _t in INFRASTRUCTURE_TYPES
    for dt, grant in ROLE_DOCTYPE_PERMS[f"{_t['role_prefix']} Viewer"].items()
}


def _flags(grant: str):
    return {
        "read": 1 if "r" in grant else 0,
        "write": 1 if "w" in grant else 0,
        "create": 1 if "c" in grant else 0,
        "delete": 1 if "d" in grant else 0,
    }


def _perm_rows_for_grant(grant: str):
    """Chuyển grant string thành danh sách DocPerm row cần có.

    Grant chứa 'o' (vd "rwco") = write/create/delete CHỈ KHI là owner:
    Frappe chuẩn dùng 2 row cùng permlevel — row if_owner=0 chỉ đọc (đọc được
    tất cả bản ghi), row if_owner=1 mang quyền ghi (chỉ áp dụng khi
    frappe.session.user == doc.owner).
    """
    flags = _flags(grant)
    if "o" not in grant:
        return [(0, flags)]
    read_only = {"read": flags["read"], "write": 0, "create": 0, "delete": 0}
    owner_row = {"read": flags["read"], "write": flags["write"],
                 "create": flags["create"], "delete": flags["delete"]}
    return [(0, read_only), (1, owner_row)]


def _ensure_role(role):
    if not frappe.db.exists("Role", role):
        try:
            r = frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 0})
            r.insert(ignore_permissions=True)
        except Exception:
            pass


def _purge_stale_docperms():
    frappe.db.sql(
        '''DELETE FROM "tabDocPerm"
           WHERE role LIKE 'Drainage %%'
             AND parenttype = 'DocType'
             AND parent NOT IN (SELECT name FROM "tabDocType")'''
    )


def _restrict_all_role_on_drainage_doctypes():
    drainage_doctypes = set()
    for dt_map in ROLE_DOCTYPE_PERMS.values():
        drainage_doctypes.update(dt_map.keys())

    custom_drainage_doctypes = [
        dt for dt in drainage_doctypes 
        if (dt.startswith("Drainage ") or dt.startswith("Drain ") or dt in ("Flood Event", "Flood Event Asset", "Catchment Zone", "Drainage Structural Condition", "Drainage Pump Operation Log"))
        and frappe.db.exists("DocType", dt)
    ]

    if not custom_drainage_doctypes:
        return

    placeholders = ",".join(["%s"] * len(custom_drainage_doctypes))
    frappe.db.sql(
        f'''UPDATE "tabDocPerm"
            SET "write"=0, "create"=0, "delete"=0,
                modified=NOW(), modified_by='Administrator'
            WHERE role IN ('All','Guest')
              AND parent IN ({placeholders})
              AND parenttype = 'DocType'
              AND ("write"=1 OR "create"=1 OR "delete"=1)''',
        tuple(custom_drainage_doctypes),
    )


def apply_role_doctype_perms():
    """Đảm bảo mỗi Drainage role có DocPerm row cho các DocType nó cần. Idempotent."""
    _purge_stale_docperms()
    _restrict_all_role_on_drainage_doctypes()

    import hashlib
    for role, dt_map in ROLE_DOCTYPE_PERMS.items():
        if not frappe.db.exists("Role", role):
            _ensure_role(role)
        for doctype, grant in dt_map.items():
            if not frappe.db.exists("DocType", doctype):
                continue
            perm_rows = _perm_rows_for_grant(grant)

            # Grant không còn 'o' -> dọn row if_owner=1 cũ (idempotent khi đổi grant)
            if len(perm_rows) == 1:
                frappe.db.sql(
                    """DELETE FROM "tabDocPerm"
                       WHERE parent=%s AND parenttype='DocType' AND role=%s
                         AND permlevel=0 AND if_owner=1""",
                    (doctype, role),
                )

            for if_owner, flags in perm_rows:
                existing = frappe.db.sql(
                    """SELECT name FROM "tabDocPerm"
                       WHERE parent=%s AND parenttype='DocType' AND role=%s
                         AND permlevel=0 AND COALESCE(if_owner,0)=%s LIMIT 1""",
                    (doctype, role, if_owner),
                )
                if existing:
                    frappe.db.sql(
                        """UPDATE "tabDocPerm"
                           SET "read"=%(r)s, "write"=%(w)s, "create"=%(c)s, "delete"=%(d)s,
                               if_owner=%(if_owner)s,
                               modified=NOW(), modified_by='Administrator'
                           WHERE name=%(name)s""",
                        {"r": flags["read"], "w": flags["write"], "c": flags["create"],
                         "d": flags["delete"], "if_owner": if_owner, "name": existing[0][0]},
                    )
                else:
                    key = f"docperm_drainage_{doctype}_{role}_{if_owner}".replace(" ", "_")
                    pname = f"dperm-{hashlib.md5(key.encode()).hexdigest()[:14]}"
                    next_idx = frappe.db.sql(
                        """SELECT COALESCE(MAX(idx),0)+1 FROM "tabDocPerm"
                           WHERE parent=%s AND parenttype='DocType'""",
                        (doctype,),
                    )[0][0]
                    frappe.db.sql(
                        """INSERT INTO "tabDocPerm" (
                             name, creation, modified, modified_by, owner, docstatus, idx,
                             parent, parentfield, parenttype, permlevel, role, if_owner,
                             "read", "write", "create", "delete",
                             "submit", "cancel", "amend", "report", "export", "import",
                             "share", "print", email
                           ) VALUES (
                             %(name)s, NOW(), NOW(), 'Administrator', 'Administrator', 0, %(idx)s,
                             %(parent)s, 'permissions', 'DocType', 0, %(role)s, %(if_owner)s,
                             %(r)s, %(w)s, %(c)s, %(d)s,
                             0, 0, 0, %(report)s, %(export)s, 0,
                             0, %(print)s, 0
                           ) ON CONFLICT (name) DO NOTHING""",
                        {"name": pname, "idx": next_idx, "parent": doctype, "role": role,
                         "if_owner": if_owner,
                         "r": flags["read"], "w": flags["write"], "c": flags["create"], "d": flags["delete"],
                         "report": flags["read"], "export": flags["read"], "print": flags["read"]},
                    )
    frappe.db.commit()
    try:
        frappe.clear_cache()
    except Exception:
        pass


def ensure_drainage_roles():
    for r in ASSIGNABLE_ROLES:
        _ensure_role(r)
    try:
        apply_role_doctype_perms()
    except Exception as e:
        frappe.log_error(f"apply_role_doctype_perms Drainage failed: {e}", "Drainage Permissions")


def _require_admin():
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    roles = frappe.get_roles(user)
    if not any(r in roles for r in ("System Manager", "App Super Admin")):
        frappe.throw("Bạn không có quyền quản trị người dùng", frappe.PermissionError)


@frappe.whitelist(methods=["POST"])
def setup_drainage_permissions():
    """Endpoint thủ công để apply DocPerm. Chỉ admin gọi được."""
    _require_admin()
    ensure_drainage_roles()
    return {"ok": True, "applied_for": list(ROLE_DOCTYPE_PERMS.keys())}


@frappe.whitelist()
def list_roles():
    # rollback() phòng trường hợp transaction Postgres của request trước đó bị abort
    # (vd lỗi chưa xử lý) còn treo trên connection — nếu không rollback, câu SELECT/INSERT
    # tiếp theo trong ensure_drainage_roles() bên dưới sẽ báo lỗi "current transaction is
    # aborted". Endpoint này chỉ đọc dữ liệu tĩnh (role/permission catalog), không có ghi
    # nào cần giữ lại nên an toàn để rollback vô điều kiện ở đây.
    try:
        frappe.db.rollback()
    except Exception:
        pass

    ensure_drainage_roles()

    return {
        "roles": ASSIGNABLE_ROLES,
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
    drainage_roles_held = [r for r in my_roles if r in ASSIGNABLE_ROLES]

    is_admin = (
        user == "Administrator"
        or "System Manager" in my_roles
        or "App Super Admin" in my_roles
    )

    if is_admin:
        return {
            "user": user,
            "roles": drainage_roles_held,
            "permissions": list(PERMISSION_KEYS),
            "is_admin": True,
        }

    perms = set()
    for r in drainage_roles_held:
        if r in ROLE_PERMISSIONS:
            perms.update(ROLE_PERMISSIONS[r])

    if "System Manager" in my_roles:
        perms.add("admin:users")

    perms.add("tasks:my")

    return {
        "user": user,
        "roles": drainage_roles_held,
        "permissions": sorted(perms),
        "is_admin": False,
    }


@frappe.whitelist()
def list_users(search=None, role=None, limit=200, offset=0, only_enabled=0, drainage_only=1):
    # Trả về email/SĐT/role của mọi user trong hệ thống — chỉ dùng cho trang admin/users,
    # bắt buộc phải là admin (thiếu check này trước đây khiến mọi user đăng nhập đều
    # xem được danh bạ đầy đủ của toàn hệ thống).
    _require_admin()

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

    drainage_only_flag = int(drainage_only or 0) == 1
    drainage_set = set(ASSIGNABLE_ROLES)

    if role:
        rows = [r for r in rows if role in role_map.get(r["name"], [])]

    for r in rows:
        all_roles = role_map.get(r["name"], [])
        if drainage_only_flag:
            r["roles"] = [x for x in all_roles if x in drainage_set]
            r["other_roles_count"] = len([x for x in all_roles if x not in drainage_set and x not in EXCLUDED_DISPLAY_ROLES])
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


@frappe.whitelist(methods=["POST"])
def set_user_roles(user_email, roles):
    _require_admin()
    if isinstance(roles, str):
        import json
        roles = json.loads(roles)
    if not isinstance(roles, list):
        frappe.throw("roles phải là list")

    ensure_drainage_roles()
    drainage_set = set(ASSIGNABLE_ROLES)
    new_drainage_roles = [r for r in roles if r in drainage_set]

    doc = frappe.get_doc("User", user_email)
    preserved = [r.role for r in doc.roles if r.role not in drainage_set]
    doc.set("roles", [])
    for r in preserved + new_drainage_roles:
        if not frappe.db.exists("Role", r):
            _ensure_role(r)
        doc.append("roles", {"role": r})
    doc.save(ignore_permissions=True)
    frappe.db.commit()
    try:
        frappe.clear_cache(user=user_email)
    except Exception:
        pass
    return {"ok": True, "roles": [r.role for r in doc.roles], "drainage_roles": new_drainage_roles}


@frappe.whitelist(methods=["POST"])
def set_user_enabled(user_email, enabled=1):
    _require_admin()
    if user_email == "Administrator":
        frappe.throw("Không thể vô hiệu hoá Administrator")
    if user_email == frappe.session.user and int(enabled or 0) == 0:
        frappe.throw("Không thể tự vô hiệu hoá tài khoản của chính mình")
    frappe.db.set_value("User", user_email, "enabled", int(enabled), update_modified=False)
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist(methods=["POST"])
def create_user(email, full_name=None, first_name=None, last_name=None,
                mobile_no=None, password=None, roles=None):
    _require_admin()
    if frappe.db.exists("User", email):
        frappe.throw(f"User {email} đã tồn tại")

    ensure_drainage_roles()

    if not first_name and full_name:
        parts = full_name.strip().split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""

    doc = frappe.get_doc({
        "doctype": "User", "email": email,
        "first_name": first_name or email.split("@")[0],
        "last_name": last_name or "",
        "mobile_no": mobile_no, "enabled": 1,
        "user_type": "System User", "send_welcome_email": 0,
    })

    if isinstance(roles, str):
        import json
        try:
            roles = json.loads(roles)
        except Exception:
            roles = [roles]
    drainage_set = set(ASSIGNABLE_ROLES)
    for r in (roles or []):
        if r not in drainage_set:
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
            frappe.log_error(f"create_user password: {e}", "Drainage Users")

    frappe.db.commit()
    return {"ok": True, "name": doc.name}


@frappe.whitelist(methods=["POST"])
def reset_password(user_email, new_password):
    _require_admin()
    from frappe.utils.password import update_password
    update_password(user_email, new_password)
    frappe.db.commit()
    return {"ok": True}


# ─── Infrastructure Permission Helpers ─────────────────────────────────────

from appgeo.underground_infrastructure.permissions import (  # noqa: F401
    check_infrastructure_access,
    get_permission_query_conditions_asset,
    get_allowed_infrastructure_types,
    get_permission_query_conditions_incident_asset,
    get_permission_query_conditions_inspection_asset,
    get_permission_query_conditions_work_order_asset,
)


