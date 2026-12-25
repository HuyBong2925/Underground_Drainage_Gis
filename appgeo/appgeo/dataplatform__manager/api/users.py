"""User & role management API cho CSVC Xã/Phường admin.

Mô hình tương tự streetlight_management: granular roles theo 11 lĩnh vực + super admin + viewer + manager.
Chỉ System Manager / CSVC Admin gọi được mutation endpoints.
"""
import re

import frappe

_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


# ─── Granular permission keys ──────────────────────────────────────────────
# Mỗi key kiểm soát visibility 1 cụm sidebar hoặc 1 action.
PERMISSION_KEYS = [
    # Quản trị
    "csvc:admin:users",
    # Bản đồ
    "csvc:maps:view",
    # 11 sectors — view + edit
    "csvc:education:view", "csvc:education:edit",
    "csvc:health:view", "csvc:health:edit",
    "csvc:culture_tourism:view", "csvc:culture_tourism:edit",
    "csvc:economy:view", "csvc:economy:edit",
    "csvc:environment:view", "csvc:environment:edit",
    "csvc:society:view", "csvc:society:edit",
    "csvc:construction:view", "csvc:construction:edit",
    "csvc:labor:view", "csvc:labor:edit",
    "csvc:transport:view", "csvc:transport:edit",
    "csvc:ict:view", "csvc:ict:edit",
    "csvc:industry:view", "csvc:industry:edit",
    # Báo cáo
    "csvc:reports:view",
]

# ─── Roles ─────────────────────────────────────────────────────────────────
CSVC_ROLES = [
    # Tổng quản trị
    "CSVC Admin",
    # Quản trị từng lĩnh vực
    "CSVC Education Admin",
    "CSVC Health Admin",
    "CSVC Culture Tourism Admin",
    "CSVC Economy Admin",
    "CSVC Environment Admin",
    "CSVC Society Admin",
    "CSVC Construction Admin",
    "CSVC Labor Admin",
    "CSVC Transport Admin",
    "CSVC ICT Admin",
    "CSVC Industry Admin",
    # Vai trò chung
    "CSVC Manager",
    "CSVC Viewer",
]

_VIEW_ALL = [f"csvc:{s}:view" for s in (
    "education", "health", "culture_tourism", "economy", "environment",
    "society", "construction", "labor", "transport", "ict", "industry",
)]

ROLE_PERMISSIONS = {
    "CSVC Admin": list(PERMISSION_KEYS),

    "CSVC Education Admin": ["csvc:education:view", "csvc:education:edit", "csvc:maps:view"],
    "CSVC Health Admin": ["csvc:health:view", "csvc:health:edit", "csvc:maps:view"],
    "CSVC Culture Tourism Admin": ["csvc:culture_tourism:view", "csvc:culture_tourism:edit", "csvc:maps:view"],
    "CSVC Economy Admin": ["csvc:economy:view", "csvc:economy:edit", "csvc:maps:view"],
    "CSVC Environment Admin": ["csvc:environment:view", "csvc:environment:edit", "csvc:maps:view"],
    "CSVC Society Admin": ["csvc:society:view", "csvc:society:edit", "csvc:maps:view"],
    "CSVC Construction Admin": ["csvc:construction:view", "csvc:construction:edit", "csvc:maps:view"],
    "CSVC Labor Admin": ["csvc:labor:view", "csvc:labor:edit", "csvc:maps:view"],
    "CSVC Transport Admin": ["csvc:transport:view", "csvc:transport:edit", "csvc:maps:view"],
    "CSVC ICT Admin": ["csvc:ict:view", "csvc:ict:edit", "csvc:maps:view"],
    "CSVC Industry Admin": ["csvc:industry:view", "csvc:industry:edit", "csvc:maps:view"],

    "CSVC Manager": _VIEW_ALL + ["csvc:maps:view", "csvc:reports:view"]
                    + [f"csvc:{s}:edit" for s in ("education", "health", "culture_tourism", "economy", "society")],
    "CSVC Viewer": _VIEW_ALL + ["csvc:maps:view", "csvc:reports:view"],
}

ROLE_LABEL = {
    "CSVC Admin": "Tổng quản trị CSVC",
    "CSVC Education Admin": "Quản trị Giáo dục",
    "CSVC Health Admin": "Quản trị Y tế",
    "CSVC Culture Tourism Admin": "Quản trị VH-DL",
    "CSVC Economy Admin": "Quản trị Kinh tế",
    "CSVC Environment Admin": "Quản trị Môi trường",
    "CSVC Society Admin": "Quản trị Xã hội",
    "CSVC Construction Admin": "Quản trị Xây dựng",
    "CSVC Labor Admin": "Quản trị Lao động",
    "CSVC Transport Admin": "Quản trị Giao thông",
    "CSVC ICT Admin": "Quản trị CNTT-TT",
    "CSVC Industry Admin": "Quản trị Công thương",
    "CSVC Manager": "Quản lý / Giám sát",
    "CSVC Viewer": "Chỉ xem (read-only)",
}

ROLE_DESCRIPTION = {
    "CSVC Admin": "Toàn quyền hệ thống CSVC, gán quyền cho user khác",
    "CSVC Education Admin": "Trường học, nhà sách, thực đơn, tuyển sinh, thống kê GV/HS",
    "CSVC Health Admin": "ATTP, nhà thuốc, thẩm mỹ, tiêm phòng ĐV, loại cơ sở y tế, cơ sở y tế (động)",
    "CSVC Culture Tourism Admin": "Lưu trú, thắng cảnh, sự kiện, thư viện, ăn uống, karaoke, spa, homestay, di tích",
    "CSVC Economy Admin": "Doanh nghiệp, hợp tác xã, chợ",
    "CSVC Environment Admin": "Điểm rác, quy hoạch, vi phạm môi trường",
    "CSVC Society Admin": "Nhà sơ tán, địa chỉ tin cậy, NSH cộng đồng, thiết chế VH-TT, danh hiệu, tôn giáo, internet, MXH",
    "CSVC Construction Admin": "Cấp phép XD, vi phạm XD, vỉa hè, cây xanh",
    "CSVC Labor Admin": "Hộ nghèo, cận nghèo",
    "CSVC Transport Admin": "Sáng kiến giao thông",
    "CSVC ICT Admin": "Điểm trò chơi điện tử",
    "CSVC Industry Admin": "Cửa hàng LPG",
    "CSVC Manager": "Quản lý nhiều cụm: edit Giáo dục/Y tế/VH-DL/Kinh tế/Xã hội + view tất cả",
    "CSVC Viewer": "Xem toàn bộ dữ liệu (read-only), không sửa",
}

EXCLUDED_DISPLAY_ROLES = {"Guest", "All", "Desk User"}

# Role tối thiểu để Frappe chấp nhận System User (tránh cảnh báo "no roles enabled").
# Quyền nghiệp vụ gán sau qua tabDP User Sector Permission.
DEFAULT_SYSTEM_USER_ROLE = "Desk User"


# ─── DocType-level permission grants per role ──────────────────────────────
_FULL = "rwcd"
_RW = "rw"
_R = "r"
_RWC = "rwc"

# DocTypes của 11 sectors (đầy đủ 45+)
SECTOR_DOCTYPES = {
    "education": [
        "CSVC School", "CSVC School Class", "CSVC Student", "CSVC Faculty Member",
        "CSVC Enrollment Notice", "CSVC School Menu", "CSVC Bookstore",
        "CSVC Teacher Statistics", "CSVC Student Statistics",
        "CSVC School Type", "CSVC School Operating Type",
    ],
    "health": [
        "CSVC Food Safety Facility", "CSVC Pharmacy", "CSVC Beauty Salon", "CSVC Pet Vaccination",
        "DP Facility Type", "DP Facility", "DP Facility Sub Row",
    ],
    "culture_tourism": [
        "CSVC Tourist Accommodation", "CSVC Attraction", "CSVC Community Event",
        "CSVC Library", "CSVC Food Service", "CSVC Karaoke", "CSVC Spa",
        "CSVC Homestay", "CSVC Historical Site",
    ],
    "economy": ["CSVC Business", "CSVC Cooperative", "CSVC Market"],
    "environment": ["CSVC Waste Collection Point", "CSVC Environment Violation", "CSVC Planning Document"],
    "society": [
        "CSVC Evacuation House", "CSVC Trusted Address", "CSVC Community Center",
        "CSVC Cultural Institution", "CSVC Park", "CSVC Cultural Title",
        "CSVC Religious Site", "CSVC Internet Cafe", "CSVC Social Media Group",
    ],
    "construction": [
        "CSVC Building Permit", "CSVC Construction Violation",
        "CSVC Sidewalk Permit", "CSVC Tree Permit",
    ],
    "labor": ["CSVC Poor Household"],
    "transport": ["CSVC Transport Initiative"],
    "ict": ["CSVC Gaming Center"],
    "industry": ["CSVC LPG Store"],
}

ALL_CSVC_DOCTYPES = [d for ds in SECTOR_DOCTYPES.values() for d in ds]

ROLE_DOCTYPE_PERMS = {
    "CSVC Admin": {d: _FULL for d in ALL_CSVC_DOCTYPES},
    "CSVC Manager": {
        **{d: _RWC for s in ("education", "health", "culture_tourism", "economy", "society") for d in SECTOR_DOCTYPES[s]},
        **{d: _R for s in ("environment", "construction", "labor", "transport", "ict", "industry") for d in SECTOR_DOCTYPES[s]},
    },
    "CSVC Viewer": {d: _R for d in ALL_CSVC_DOCTYPES},
    # Per-sector admins
    **{
        f"CSVC {label} Admin": {d: _FULL for d in SECTOR_DOCTYPES[key]}
        for key, label in [
            ("education", "Education"), ("health", "Health"),
            ("culture_tourism", "Culture Tourism"), ("economy", "Economy"),
            ("environment", "Environment"), ("society", "Society"),
            ("construction", "Construction"), ("labor", "Labor"),
            ("transport", "Transport"), ("ict", "ICT"), ("industry", "Industry"),
        ]
    },
}


def _flags(grant: str):
    return {
        "read": 1 if "r" in grant else 0,
        "write": 1 if "w" in grant else 0,
        "create": 1 if "c" in grant else 0,
        "delete": 1 if "d" in grant else 0,
    }


def _ensure_role(role):
    if not frappe.db.exists("Role", role):
        try:
            r = frappe.get_doc({"doctype": "Role", "role_name": role, "desk_access": 0})
            r.insert(ignore_permissions=True)
        except Exception:
            pass


def ensure_csvc_roles():
    for r in CSVC_ROLES:
        _ensure_role(r)
    try:
        apply_role_doctype_perms()
    except Exception as e:
        frappe.log_error(f"apply_role_doctype_perms CSVC failed: {e}", "CSVC Permissions")


def apply_role_doctype_perms():
    """Đảm bảo mỗi CSVC role có DocPerm row cho các DocType nó cần truy cập. Idempotent."""
    import hashlib
    for role, dt_map in ROLE_DOCTYPE_PERMS.items():
        if not frappe.db.exists("Role", role):
            _ensure_role(role)
        for doctype, grant in dt_map.items():
            if not frappe.db.exists("DocType", doctype):
                continue
            flags = _flags(grant)
            existing = frappe.db.sql(
                """SELECT name FROM "tabDocPerm"
                   WHERE parent=%s AND parenttype='DocType' AND role=%s AND permlevel=0 LIMIT 1""",
                (doctype, role),
            )
            if existing:
                frappe.db.sql(
                    """UPDATE "tabDocPerm"
                       SET "read"=%(r)s, "write"=%(w)s, "create"=%(c)s, "delete"=%(d)s,
                           modified=NOW(), modified_by='Administrator'
                       WHERE name=%(name)s""",
                    {"r": flags["read"], "w": flags["write"], "c": flags["create"],
                     "d": flags["delete"], "name": existing[0][0]},
                )
            else:
                key = f"docperm_csvc_{doctype}_{role}".replace(" ", "_")
                pname = f"dperm-{hashlib.md5(key.encode()).hexdigest()[:14]}"
                next_idx = frappe.db.sql(
                    """SELECT COALESCE(MAX(idx),0)+1 FROM "tabDocPerm"
                       WHERE parent=%s AND parenttype='DocType'""",
                    (doctype,),
                )[0][0]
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
                    {"name": pname, "idx": next_idx, "parent": doctype, "role": role,
                     "r": flags["read"], "w": flags["write"], "c": flags["create"], "d": flags["delete"],
                     "report": flags["read"], "export": flags["read"], "print": flags["read"]},
                )
    frappe.db.commit()
    try:
        frappe.clear_cache()
    except Exception:
        pass


def _require_admin():
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    roles = frappe.get_roles(user)
    if not any(r in roles for r in ("System Manager", "CSVC Admin")):
        frappe.throw("Bạn không có quyền quản trị người dùng", frappe.PermissionError)


@frappe.whitelist()
def setup_csvc_permissions():
    """Endpoint thủ công để apply DocPerm. Chỉ admin gọi được."""
    _require_admin()
    ensure_csvc_roles()
    return {"ok": True, "applied_for": list(ROLE_DOCTYPE_PERMS.keys())}


@frappe.whitelist()
def list_roles():
    """Trả về danh sách role + label/description/permissions. Chỉ admin gọi được."""
    _require_admin()
    try:
        frappe.db.rollback()
    except Exception:
        pass
    for r in CSVC_ROLES:
        _ensure_role(r)
    return {
        "roles": CSVC_ROLES,
        "labels": ROLE_LABEL,
        "descriptions": ROLE_DESCRIPTION,
        "permissions": ROLE_PERMISSIONS,
        "permission_keys": PERMISSION_KEYS,
    }


@frappe.whitelist()
def get_my_permissions():
    """Trả về quyền user hiện tại (global perms + dynamic sector grants).

    Response:
      user, roles (CSVC), permissions (global keys), is_admin,
      sector_grants: {sector_key: {can_view: bool, can_edit: bool}}  ← động theo DB
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    from appgeo.api.auth import assert_user_enabled

    assert_user_enabled(user)

    my_roles = set(frappe.get_roles(user))
    csvc_roles_held = [r for r in my_roles if r in CSVC_ROLES]
    is_admin = user == "Administrator" or "System Manager" in my_roles or "CSVC Admin" in my_roles

    # Global permission keys (admin/users, maps/view, reports/view, ...) — kept for non-sector UI gates
    if is_admin:
        global_perms = list(PERMISSION_KEYS)
    else:
        global_perms = set()
        for r in csvc_roles_held:
            if r in ROLE_PERMISSIONS:
                # Chỉ lấy các key KHÔNG phải sector-specific (csvc:<sector>:*)
                for k in ROLE_PERMISSIONS[r]:
                    if not _is_sector_perm_key(k):
                        global_perms.add(k)
        global_perms = sorted(global_perms)

    # Dynamic sector grants
    from .permissions import _facility_assignments_for, get_assigned_facilities, is_facility_scoped

    if is_admin:
        # Admin → toàn quyền mọi sector đang active (bao gồm can_admin)
        sector_rows = frappe.db.sql(
            'SELECT sector_key FROM "tabDP Sector" WHERE is_active = 1',
            as_dict=True,
        )
        sector_grants = {
            r["sector_key"]: {"can_view": True, "can_edit": True, "can_admin": True}
            for r in sector_rows
        }
    else:
        grant_rows = frappe.db.sql(
            '''
            SELECT sector_key, can_view, can_edit,
                   COALESCE(can_admin, 0) AS can_admin
            FROM "tabDP User Sector Permission"
            WHERE "user" = %(u)s
            ''',
            {"u": user}, as_dict=True,
        )

        assignments = _facility_assignments_for(user)
        sector_grants = {}
        for r in grant_rows:
            sk = r["sector_key"]
            can_admin = bool(r["can_admin"])
            can_edit = bool(r["can_edit"]) or can_admin
            can_view = bool(r["can_view"]) or can_edit
            sector_grants[sk] = {
                "can_admin": can_admin,
                "can_edit": can_edit,
                "can_view": can_view,
            }

        for sk, facs in assignments.items():
            if sk in sector_grants or not facs:
                continue
            sector_grants[sk] = {
                "can_admin": False,
                "can_edit": any(
                    a.get("can_edit") or a.get("is_leader") or a.get("editable_sub_table_keys")
                    for a in facs
                ),
                "can_view": True,
            }

    from .permissions import (
        get_facility_grants_for_user,
        accessible_facility_count,
        allowed_sector_keys,
        get_nav_access,
    )

    facility_grants = get_facility_grants_for_user(user) if not is_admin else {}

    facility_scoped_sectors = []
    sector_facility_counts: dict[str, int] = {}
    if not is_admin:
        assignment_rows = frappe.db.sql(
            '''
            SELECT DISTINCT COALESCE(NULLIF(fu.sector_key, ''), ft.sector) AS sector_key
            FROM "tabDP Facility User" fu
            JOIN "tabDP Facility" f ON f.name = fu.facility
            JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
            WHERE fu."user" = %(u)s
            ''',
            {"u": user}, as_dict=True,
        )
        facility_scoped_sectors = [
            r["sector_key"] for r in assignment_rows
            if r.get("sector_key") and is_facility_scoped(user, r["sector_key"])
        ]
        for sk in allowed_sector_keys("view"):
            sector_facility_counts[sk] = accessible_facility_count(user, sk)

    return {
        "user": user,
        "roles": csvc_roles_held,
        "permissions": global_perms,
        "is_admin": is_admin,
        "sector_grants": sector_grants,
        "facility_scoped_sectors": facility_scoped_sectors,
        "assigned_facilities": get_assigned_facilities(user) if facility_scoped_sectors else [],
        "facility_grants": facility_grants,
        "sector_facility_counts": sector_facility_counts,
        "nav_access": get_nav_access(user),
    }


def _is_sector_perm_key(key: str) -> bool:
    """csvc:<sector_slug>:view|edit — sector-specific, không phải global."""
    parts = key.split(":")
    return (
        len(parts) == 3
        and parts[0] == "csvc"
        and parts[2] in ("view", "edit")
        and parts[1] not in ("admin", "maps", "reports")
    )


@frappe.whitelist()
def list_users(search=None, role=None, limit=200, offset=0, only_enabled=0, csvc_only=1):
    """Danh sách user. csvc_only=1 → chỉ hiển thị CSVC roles. Chỉ admin gọi được."""
    _require_admin()

    filters = []
    if int(only_enabled or 0):
        filters.append(["enabled", "=", 1])
    if search:
        filters.append(["full_name", "like", f"%{search}%"])
    filters.append(["name", "not in", ["Guest", "Administrator"]])

    capped_limit = min(max(int(limit or 200), 1), 500)
    rows = frappe.get_all(
        "User", filters=filters,
        fields=["name", "full_name", "email", "enabled", "user_type", "mobile_no", "phone"],
        order_by="full_name asc",
        limit_page_length=capped_limit,
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )

    user_names = [r["name"] for r in rows]
    role_map = {}
    if user_names:
        rs = frappe.get_all("Has Role",
            filters={"parent": ["in", user_names], "parenttype": "User"},
            fields=["parent", "role"], limit_page_length=0, ignore_permissions=True)
        for r in rs:
            role_map.setdefault(r["parent"], []).append(r["role"])

    csvc_only_flag = int(csvc_only or 0) == 1
    csvc_set = set(CSVC_ROLES)

    if role:
        rows = [r for r in rows if role in role_map.get(r["name"], [])]

    for r in rows:
        all_roles = role_map.get(r["name"], [])
        if csvc_only_flag:
            r["roles"] = [x for x in all_roles if x in csvc_set]
            r["other_roles_count"] = len([x for x in all_roles if x not in csvc_set and x not in EXCLUDED_DISPLAY_ROLES])
        else:
            r["roles"] = [x for x in all_roles if x not in EXCLUDED_DISPLAY_ROLES]
            r["other_roles_count"] = 0

    total = frappe.db.count("User", filters=filters)
    return {"data": rows, "total": total}


def _normalize_user_email(email: str) -> str:
    """Chuẩn hoá email user — Frappe lưu name/email dạng chữ thường."""
    return (email or "").strip().lower()


def _validate_user_email(email: str) -> None:
    if not email:
        frappe.throw("Email không được trống", frappe.ValidationError)
    if not _EMAIL_RE.match(email):
        frappe.throw(
            "Email không đúng định dạng. Vui lòng nhập địa chỉ email hợp lệ.",
            frappe.ValidationError,
        )


MIN_PASSWORD_LENGTH = 6
MAX_PASSWORD_LENGTH = 24


def _validate_password(password: str | None, label: str = "Mật khẩu") -> str:
    pwd = (password or "").strip()
    if not pwd:
        frappe.throw(f"{label} không được trống", frappe.ValidationError)
    if len(pwd) < MIN_PASSWORD_LENGTH:
        frappe.throw(
            f"{label} phải có ít nhất {MIN_PASSWORD_LENGTH} ký tự",
            frappe.ValidationError,
        )
    if len(pwd) > MAX_PASSWORD_LENGTH:
        frappe.throw(
            f"{label} không được vượt quá {MAX_PASSWORD_LENGTH} ký tự",
            frappe.ValidationError,
        )
    return pwd


def _normalize_mobile(mobile_no: str | None) -> str | None:
    """Chuẩn hoá SĐT; trống → None (tránh trùng unique constraint)."""
    mobile = (mobile_no or "").strip()
    return mobile or None


def _ensure_unique_mobile(mobile: str | None, exclude_user: str | None = None):
    if not mobile:
        return
    rows = frappe.db.sql(
        '''
        SELECT name FROM "tabUser"
        WHERE mobile_no = %(m)s AND name != %(ex)s
        LIMIT 1
        ''',
        {"m": mobile, "ex": exclude_user or ""},
        as_dict=True,
    )
    if rows:
        frappe.throw(
            f"Số điện thoại {mobile} đã được dùng bởi tài khoản {rows[0]['name']}",
            frappe.DuplicateEntryError,
        )


@frappe.whitelist()
def set_user_roles(user_email, roles):
    """Gán CSVC roles cho user. Giữ nguyên các role khác."""
    _require_admin()
    user_email = _normalize_user_email(user_email)
    if isinstance(roles, str):
        import json
        roles = json.loads(roles)
    if not isinstance(roles, list):
        frappe.throw("roles phải là list")

    ensure_csvc_roles()
    csvc_set = set(CSVC_ROLES)
    new_csvc_roles = [r for r in roles if r in csvc_set]

    doc = frappe.get_doc("User", user_email)
    preserved = [r.role for r in doc.roles if r.role not in csvc_set]
    doc.set("roles", [])
    for r in preserved + new_csvc_roles:
        if not frappe.db.exists("Role", r):
            _ensure_role(r)
        doc.append("roles", {"role": r})
    doc.save(ignore_permissions=True)
    frappe.db.commit()
    return {"ok": True, "roles": [r.role for r in doc.roles], "csvc_roles": new_csvc_roles}


@frappe.whitelist()
def set_user_enabled(user_email, enabled=1):
    _require_admin()
    user_email = _normalize_user_email(user_email)
    if user_email == "Administrator":
        frappe.throw("Không thể vô hiệu hóa Administrator")
    enabled_int = int(enabled)
    frappe.db.set_value("User", user_email, "enabled", enabled_int, update_modified=False)
    if not enabled_int:
        from frappe.sessions import clear_sessions

        clear_sessions(user=user_email, force=True)
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist()
def create_user(email, full_name=None, first_name=None, last_name=None,
                mobile_no=None, password=None, roles=None):
    _require_admin()
    email = _normalize_user_email(email)
    _validate_user_email(email)
    if frappe.db.exists("User", email):
        frappe.throw(f"User {email} đã tồn tại")

    mobile = _normalize_mobile(mobile_no)
    _ensure_unique_mobile(mobile)

    ensure_csvc_roles()

    if not first_name and full_name:
        parts = full_name.strip().split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""

    doc = frappe.get_doc({
        "doctype": "User", "email": email,
        "first_name": first_name or email.split("@")[0],
        "last_name": last_name or "",
        "mobile_no": mobile, "enabled": 1,
        "user_type": "System User", "send_welcome_email": 0,
    })

    if isinstance(roles, str):
        import json
        try:
            roles = json.loads(roles)
        except Exception:
            roles = [roles]
    csvc_set = set(CSVC_ROLES)
    for r in (roles or []):
        if r not in csvc_set:
            continue
        if not frappe.db.exists("Role", r):
            _ensure_role(r)
        doc.append("roles", {"role": r})

    if not doc.roles:
        doc.append("roles", {"role": DEFAULT_SYSTEM_USER_ROLE})

    try:
        doc.insert(ignore_permissions=True)
    except frappe.DuplicateEntryError:
        raise
    except Exception as exc:
        err = str(exc)
        if "mobile_no" in err and "already exists" in err:
            frappe.throw(
                "Số điện thoại này đã được dùng cho tài khoản khác. "
                "Hãy nhập số khác hoặc để trống.",
                frappe.DuplicateEntryError,
            )
        raise

    if password:
        password = _validate_password(password, "Mật khẩu")
        try:
            from frappe.utils.password import update_password
            update_password(doc.name, password)
        except Exception as e:
            frappe.log_error(f"create_user password: {e}", "CSVC Users")

    frappe.db.commit()
    return {"ok": True, "name": doc.name, "email": doc.name}


@frappe.whitelist()
def reset_password(user_email, new_password):
    _require_admin()
    user_email = _normalize_user_email(user_email)
    new_password = _validate_password(new_password, "Mật khẩu mới")
    from frappe.utils.password import update_password
    update_password(user_email, new_password)
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist(methods=["POST"])
def delete_user(user_email):
    """Xóa tài khoản người dùng và dữ liệu phân quyền Dataplatform liên quan.

    Chỉ admin. Không cho xóa Administrator/Guest hoặc chính tài khoản đang đăng nhập.
    """
    _require_admin()
    user_email = _normalize_user_email(user_email)
    if not user_email:
        frappe.throw("Email không được trống", frappe.ValidationError)
    if user_email in ("Administrator", "Guest"):
        frappe.throw("Không thể xóa tài khoản hệ thống", frappe.ValidationError)
    if user_email == frappe.session.user:
        frappe.throw("Không thể xóa tài khoản đang đăng nhập", frappe.ValidationError)
    if not frappe.db.exists("User", user_email):
        frappe.throw(f"Người dùng '{user_email}' không tồn tại", frappe.DoesNotExistError)

    full_name = frappe.db.get_value("User", user_email, "full_name") or user_email

    # Dọn dữ liệu Dataplatform trước khi xóa User (FK / orphan rows)
    frappe.db.sql(
        'DELETE FROM "tabDP User Sector Permission" WHERE "user" = %(u)s',
        {"u": user_email},
    )
    frappe.db.sql(
        'DELETE FROM "tabDP Facility User" WHERE "user" = %(u)s',
        {"u": user_email},
    )
    if frappe.db.table_exists("DP Work Assignment"):
        frappe.db.sql(
            '''
            DELETE FROM "tabDP Work Assignment"
            WHERE assignee = %(u)s OR assigner = %(u)s
            ''',
            {"u": user_email},
        )

    from frappe.sessions import clear_sessions

    clear_sessions(user=user_email, force=True)
    frappe.delete_doc("User", user_email, ignore_permissions=True, force=True)
    frappe.db.commit()

    try:
        from .permissions import invalidate_user_grants_cache

        invalidate_user_grants_cache()
    except Exception:
        pass

    try:
        from .system_log import log_system_action

        log_system_action(
            action="Delete",
            entity_type="user",
            entity_id=user_email,
            entity_label=full_name,
            description=f"Xóa tài khoản «{full_name}» ({user_email})",
        )
    except Exception:
        pass

    return {"ok": True, "name": user_email}
