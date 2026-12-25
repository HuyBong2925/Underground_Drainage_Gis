"""Admin API quản lý quyền truy cập sector của user (dynamic per-sector).

Chỉ admin gọi được. Một user có nhiều dòng trong tabDP User Sector Permission,
mỗi dòng = grant 1 sector với can_view / can_edit / can_admin độc lập.

can_admin: quyền quản trị lĩnh vực — cho phép người dùng cấu hình danh mục,
loại cơ sở của lĩnh vực đó. Ngăn người không đủ trình độ vào setup lung tung.
"""
import frappe
import json
import uuid
from datetime import datetime

from .permissions import is_dp_admin, invalidate_user_grants_cache
from .system_log import log_system_action
from .work_tasks import reconcile_work_for_user


def _require_admin():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    if not is_dp_admin():
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ quản trị hệ thống mới được quản lý quyền", frappe.PermissionError)


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


@frappe.whitelist()
def list_users():
    """Danh sách user (cho admin chọn để gán quyền). Bao gồm user đã khóa."""
    _require_admin()
    rows = frappe.db.sql(
        '''
        SELECT name, full_name, email, enabled
        FROM "tabUser"
        WHERE name NOT IN ('Administrator', 'Guest')
        ORDER BY enabled DESC, full_name NULLS LAST, name
        ''',
        as_dict=True,
    )
    return rows


@frappe.whitelist()
def get_user_sector_perms(user: str):
    """Trả về danh sách grants của 1 user.

    Format: [{sector_key, can_view, can_edit, can_admin}]
    """
    _require_admin()
    rows = frappe.db.sql(
        '''
        SELECT sector_key, can_view, can_edit,
               COALESCE(can_admin, 0) AS can_admin
        FROM "tabDP User Sector Permission"
        WHERE "user" = %(u)s
        ''',
        {"u": user}, as_dict=True,
    )
    return rows


@frappe.whitelist(methods=["POST"])
def save_user_sector_perms(user: str, grants):
    """Bulk replace grants của 1 user.

    grants: list[{sector_key, can_view, can_edit, can_admin}] (JSON string hoặc list).
    Behavior: xóa toàn bộ grants cũ của user, insert lại theo danh sách mới.
    Bỏ qua entries không có quyền nào.

    can_admin=1 tự động implies can_view=1 và can_edit=1.
    can_edit=1 tự động implies can_view=1.
    """
    _require_admin()
    if isinstance(grants, str):
        grants = json.loads(grants)
    if not isinstance(grants, list):
        frappe.throw("grants phải là một danh sách")

    # Verify user tồn tại
    user_exists = frappe.db.sql(
        'SELECT name FROM "tabUser" WHERE name = %(u)s', {"u": user}, as_dict=True,
    )
    if not user_exists:
        frappe.throw(f"Người dùng '{user}' không tồn tại")

    # Verify sector keys tồn tại
    valid_sectors = {
        r["sector_key"] for r in frappe.db.sql(
            'SELECT sector_key FROM "tabDP Sector"', as_dict=True,
        )
    }

    now = _now()
    me = frappe.session.user

    old_grants = frappe.db.sql(
        '''
        SELECT sector_key, can_view, can_edit,
               COALESCE(can_admin, 0) AS can_admin
        FROM "tabDP User Sector Permission"
        WHERE "user" = %(u)s
        ''',
        {"u": user},
        as_dict=True,
    )
    old_map = {r["sector_key"]: r for r in old_grants}

    # Xóa toàn bộ grants cũ
    frappe.db.sql('DELETE FROM "tabDP User Sector Permission" WHERE "user" = %(u)s', {"u": user})

    inserted = 0
    for g in grants:
        sk = (g.get("sector_key") or "").strip()
        if not sk or sk not in valid_sectors:
            continue
        ca = 1 if g.get("can_admin") else 0
        ce = 1 if (g.get("can_edit") or ca) else 0   # admin implies edit
        cv = 1 if (g.get("can_view") or ce) else 0   # edit implies view
        if cv == 0 and ce == 0 and ca == 0:
            continue
        name = f"DP-USP-{uuid.uuid4().hex[:10].upper()}"
        frappe.db.sql(
            '''
            INSERT INTO "tabDP User Sector Permission"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               "user", sector_key, can_view, can_edit, can_admin)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(me)s, %(me)s, 0, 0,
               %(u)s, %(sk)s, %(cv)s, %(ce)s, %(ca)s)
            ''',
            {"name": name, "now": now, "me": me, "u": user, "sk": sk,
             "cv": cv, "ce": ce, "ca": ca},
        )
        inserted += 1

    frappe.db.commit()
    invalidate_user_grants_cache()
    reconcile_work_for_user(user, assigner=me)

    target_user_name = frappe.db.sql(
        'SELECT full_name FROM "tabUser" WHERE name = %(u)s',
        {"u": user},
        as_dict=True,
    )
    display = (target_user_name[0]["full_name"] if target_user_name else None) or user

    affected_sectors = set(old_map.keys())
    for g in grants:
        sk = (g.get("sector_key") or "").strip()
        if sk:
            affected_sectors.add(sk)

    for sk in affected_sectors:
        if sk not in valid_sectors:
            continue
        old_g = old_map.get(sk, {})
        new_g = next((g for g in grants if (g.get("sector_key") or "").strip() == sk), None)
        if new_g:
            na = 1 if new_g.get("can_admin") else 0
            ne = 1 if (new_g.get("can_edit") or na) else 0
            nv = 1 if (new_g.get("can_view") or ne) else 0
        else:
            nv = ne = na = 0

        ov = int(old_g.get("can_view") or 0)
        oe = int(old_g.get("can_edit") or 0)
        oa = int(old_g.get("can_admin") or 0)

        if (ov, oe, oa) == (nv, ne, na):
            continue

        def _perm_label(v, e, a):
            parts = []
            if a:
                parts.append("A")
            if e:
                parts.append("E")
            if v:
                parts.append("V")
            return "/".join(parts) if parts else "Không có quyền"

        log_system_action(
            action="Update",
            entity_type="user_perm",
            entity_id=user,
            entity_label=display,
            sector_key=sk,
            description=f"Cập nhật phân quyền «{display}» tại lĩnh vực {sk}",
            changes=[{
                "field": "Quyền",
                "old_value": _perm_label(ov, oe, oa),
                "new_value": _perm_label(nv, ne, na),
            }],
        )

    return {"user": user, "inserted": inserted}


@frappe.whitelist()
def list_all_user_grants():
    """Tổng hợp: mỗi user kèm sectors có quyền (cho admin xem nhanh).

    Trả về cả user đã bị khóa (enabled=0) để admin có thể mở khóa.
    """
    _require_admin()
    rows = frappe.db.sql(
        '''
        SELECT u.name AS "user", u.full_name, u.email, u.enabled, u.mobile_no,
               COALESCE(
                 json_agg(
                   json_build_object(
                     'sector_key', p.sector_key,
                     'can_view', p.can_view,
                     'can_edit', p.can_edit,
                     'can_admin', COALESCE(p.can_admin, 0)
                   )
                 ) FILTER (WHERE p.sector_key IS NOT NULL),
                 '[]'::json
               ) AS grants
        FROM "tabUser" u
        LEFT JOIN "tabDP User Sector Permission" p ON p."user" = u.name
        WHERE u.name NOT IN ('Administrator', 'Guest')
        GROUP BY u.name, u.full_name, u.email, u.enabled, u.mobile_no
        ORDER BY u.enabled DESC, u.full_name NULLS LAST, u.name
        ''',
        as_dict=True,
    )
    return rows
