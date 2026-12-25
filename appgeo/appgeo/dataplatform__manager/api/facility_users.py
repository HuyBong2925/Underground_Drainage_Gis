"""API quản lý tài khoản gán cho từng cơ sở.

Người được thêm tài khoản vào cơ sở:
- Admin hệ thống
- Cán bộ quản trị lĩnh vực (quyền A trên lĩnh vực đó)

Tài khoản có thể được gán vào cơ sở:
- Mọi tài khoản đã tạo, trừ admin hệ thống và cán bộ quản trị lĩnh vực (A)
- Cán bộ có quyền E trên chính lĩnh vực của cơ sở cũng không gán được (đã có quyền sửa lĩnh vực)
- Cán bộ chỉ có V, hoặc E ở lĩnh vực khác, hoặc chưa được phân quyền → có thể gán
- Mặc định chỉ xem; admin/A có thể bật quyền sửa (can_edit) từng cơ sở
"""
import frappe
import uuid
import json
from datetime import datetime

from .permissions import (
    _is_admin_user,
    _parse_editable_sub_table_keys,
    can_assign_facility_tasks,
    can_manage_facility_accounts,
    has_sector_perm,
    require_facility_access,
    sector_of_facility,
    invalidate_user_grants_cache,
)
from .system_log import log_system_action
from .work_tasks import reconcile_work_for_user

_ASSIGNABLE_WHERE = '''
  u.enabled = 1
  AND u.name NOT IN ('Administrator', 'Guest')
  AND NOT EXISTS (
    SELECT 1 FROM "tabHas Role" hr
    WHERE hr.parent = u.name
      AND hr.parenttype = 'User'
      AND hr.role IN ('System Manager', 'CSVC Admin')
  )
  AND NOT EXISTS (
    SELECT 1 FROM "tabDP User Sector Permission" p
    WHERE p."user" = u.name
      AND (
        COALESCE(p.can_admin, 0) = 1
        OR (
          COALESCE(p.can_edit, 0) = 1
          AND p.sector_key = %(sector)s
        )
      )
  )
  AND NOT EXISTS (
    SELECT 1 FROM "tabDP Facility User" fu
    WHERE fu.facility = %(facility)s AND fu."user" = u.name
  )
'''


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _new_name():
    return f"DP-FU-{uuid.uuid4().hex[:10].upper()}"


def _require_assign_tasks(facility: str):
    """Admin/A lĩnh vực hoặc lãnh đạo cơ sở — giao nhiệm vụ bảng con."""
    sector = sector_of_facility(facility) or ""
    if not sector:
        frappe.throw("Không xác định được lĩnh vực của cơ sở")
    require_facility_access(facility, "view")
    if not can_assign_facility_tasks(facility):
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Chỉ quản trị lĩnh vực hoặc lãnh đạo cơ sở mới được giao nhiệm vụ bảng con",
            frappe.PermissionError,
        )


def _require_manage(facility: str):
    """Chỉ admin hệ thống hoặc cán bộ quản trị lĩnh vực (A) được quản lý tài khoản."""
    sector = sector_of_facility(facility) or ""
    if not sector:
        frappe.throw("Không xác định được lĩnh vực của cơ sở")
    require_facility_access(facility, "view")
    if not can_manage_facility_accounts(sector):
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Chỉ quản trị hệ thống hoặc quản trị lĩnh vực mới được quản lý tài khoản cơ sở",
            frappe.PermissionError,
        )


def _is_assignable_user(user: str, facility: str) -> bool:
    """User hợp lệ để gán cơ sở: không admin hệ thống, không A, không E cùng lĩnh vực."""
    if user in ("Administrator", "Guest"):
        return False
    if _is_admin_user(user):
        return False
    sector = sector_of_facility(facility) or ""
    if not sector:
        return False
    rows = frappe.db.sql(
        '''
        SELECT 1
        FROM "tabDP User Sector Permission"
        WHERE "user" = %(u)s
          AND (
            COALESCE(can_admin, 0) = 1
            OR (
              COALESCE(can_edit, 0) = 1
              AND sector_key = %(sector)s
            )
          )
        LIMIT 1
        ''',
        {"u": user, "sector": sector}, as_dict=True,
    )
    return not rows


@frappe.whitelist()
def list_facility_users(facility: str):
    """Danh sách tài khoản đã gán cho cơ sở."""
    _require_auth()
    require_facility_access(facility, "view")

    rows = frappe.db.sql(
        '''
        SELECT fu."user", u.full_name, u.email, u.enabled,
               COALESCE(fu.can_edit, 0) AS can_edit,
               COALESCE(fu.is_leader, 0) AS is_leader,
               fu.editable_sub_table_keys
        FROM "tabDP Facility User" fu
        JOIN "tabUser" u ON u.name = fu."user"
        WHERE fu.facility = %(facility)s
        ORDER BY COALESCE(fu.is_leader, 0) DESC, u.full_name NULLS LAST, u.name
        ''',
        {"facility": facility}, as_dict=True,
    )
    for r in rows:
        r["editable_sub_table_keys"] = _parse_editable_sub_table_keys(
            r.get("editable_sub_table_keys")
        )
    return rows


@frappe.whitelist()
def search_assignable_users(facility: str, search: str = "", limit: int = 20, offset: int = 0):
    """Tìm user có thể gán vào cơ sở (trừ admin hệ thống, A, E cùng lĩnh vực).

    Hỗ trợ autocomplete + phân trang (infinite scroll).
    """
    _require_auth()
    _require_manage(facility)

    sector = sector_of_facility(facility) or ""
    if not sector:
        frappe.throw("Không xác định được lĩnh vực của cơ sở")

    limit = min(max(int(limit), 1), 50)
    offset = max(int(offset), 0)
    search = (search or "").strip()

    params = {
        "facility": facility,
        "sector": sector,
        "limit": limit,
        "offset": offset,
    }
    search_clause = ""
    if search:
        params["search"] = f"%{search}%"
        search_clause = '''
          AND (
            u.name ILIKE %(search)s
            OR COALESCE(u.full_name, '') ILIKE %(search)s
            OR COALESCE(u.email, '') ILIKE %(search)s
          )
        '''

    rows = frappe.db.sql(
        f'''
        SELECT u.name AS "user", u.full_name, u.email, u.enabled
        FROM "tabUser" u
        WHERE {_ASSIGNABLE_WHERE}
          {search_clause}
        ORDER BY u.full_name NULLS LAST, u.name
        LIMIT %(limit)s OFFSET %(offset)s
        ''',
        params, as_dict=True,
    )

    count_params = {k: v for k, v in params.items() if k not in ("limit", "offset")}
    total_row = frappe.db.sql(
        f'''
        SELECT COUNT(*) AS cnt
        FROM "tabUser" u
        WHERE {_ASSIGNABLE_WHERE}
          {search_clause}
        ''',
        count_params, as_dict=True,
    )
    total = total_row[0]["cnt"] if total_row else 0
    return {"data": rows, "total": total}


@frappe.whitelist(methods=["POST"])
def add_facility_user(facility: str, user: str):
    """Gán user vào quản lý cơ sở (mặc định chỉ xem)."""
    _require_auth()
    _require_manage(facility)

    user = (user or "").strip()
    if not user:
        frappe.throw("user không được trống")

    if not _is_assignable_user(user, facility):
        frappe.throw(
            "Tài khoản không hợp lệ, là quản trị lĩnh vực (A), "
            "hoặc đã có quyền sửa (E) trên lĩnh vực của cơ sở này"
        )

    sector = sector_of_facility(facility) or ""

    exists = frappe.db.sql(
        '''
        SELECT name FROM "tabDP Facility User"
        WHERE facility = %(f)s AND "user" = %(u)s
        ''',
        {"f": facility, "u": user}, as_dict=True,
    )
    if exists:
        frappe.throw("Tài khoản đã được gán cho cơ sở này")

    now = _now()
    me = frappe.session.user
    name = _new_name()
    frappe.db.sql(
        '''
        INSERT INTO "tabDP Facility User"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           "user", facility, sector_key, can_edit)
        VALUES
          (%(name)s, %(now)s, %(now)s, %(me)s, %(me)s, 0, 0,
           %(u)s, %(f)s, %(sk)s, 0)
        ''',
        {"name": name, "now": now, "me": me, "u": user, "f": facility, "sk": sector},
    )
    frappe.db.commit()
    invalidate_user_grants_cache()
    reconcile_work_for_user(user, assigner=frappe.session.user)
    fac_name = frappe.db.sql(
        'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
        {"f": facility},
        as_dict=True,
    )
    fac_label = (fac_name[0]["facility_name"] if fac_name else None) or facility
    log_system_action(
        action="Create",
        entity_type="facility_user",
        entity_id=name,
        entity_label=user,
        sector_key=sector,
        description=f"Gán tài khoản «{user}» vào cơ sở «{fac_label}»",
    )
    return {"name": name, "user": user, "facility": facility, "can_edit": 0}


@frappe.whitelist(methods=["POST"])
def set_facility_user_edit(facility: str, user: str, can_edit: int = 0):
    """Bật/tắt quyền sửa cơ sở cho tài khoản đã gán."""
    _require_auth()
    _require_manage(facility)

    user = (user or "").strip()
    if not user:
        frappe.throw("user không được trống")

    edit_flag = 1 if int(can_edit or 0) else 0
    updated = frappe.db.sql(
        '''
        UPDATE "tabDP Facility User"
        SET can_edit = %(ce)s, modified = %(now)s, modified_by = %(me)s
        WHERE facility = %(f)s AND "user" = %(u)s
        RETURNING name
        ''',
        {
            "ce": edit_flag,
            "now": _now(),
            "me": frappe.session.user,
            "f": facility,
            "u": user,
        },
        as_dict=True,
    )
    if not updated:
        frappe.throw("Tài khoản chưa được gán cho cơ sở này")

    frappe.db.commit()
    invalidate_user_grants_cache()
    reconcile_work_for_user(user, assigner=frappe.session.user)
    sector = sector_of_facility(facility) or ""
    fac_name = frappe.db.sql(
        'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
        {"f": facility},
        as_dict=True,
    )
    fac_label = (fac_name[0]["facility_name"] if fac_name else None) or facility
    log_system_action(
        action="Update",
        entity_type="facility_user",
        entity_id=updated[0]["name"],
        entity_label=user,
        sector_key=sector,
        description=f"{'Bật' if edit_flag else 'Tắt'} quyền sửa cho «{user}» tại cơ sở «{fac_label}»",
        changes=[{
            "field": "Quyền sửa",
            "old_value": "Không" if edit_flag else "Có",
            "new_value": "Có" if edit_flag else "Không",
        }],
    )
    return {"user": user, "facility": facility, "can_edit": edit_flag}


@frappe.whitelist(methods=["POST"])
def set_all_facility_users_edit(facility: str, can_edit: int = 0):
    """Bật/tắt quyền sửa cho tất cả tài khoản đã gán cơ sở."""
    _require_auth()
    _require_manage(facility)

    edit_flag = 1 if int(can_edit or 0) else 0
    now = _now()
    me = frappe.session.user
    updated = frappe.db.sql(
        '''
        UPDATE "tabDP Facility User"
        SET can_edit = %(ce)s, modified = %(now)s, modified_by = %(me)s
        WHERE facility = %(f)s
        RETURNING name, "user"
        ''',
        {"ce": edit_flag, "now": now, "me": me, "f": facility},
        as_dict=True,
    )
    if not updated:
        frappe.throw("Chưa có tài khoản nào được gán cho cơ sở này")

    frappe.db.commit()
    invalidate_user_grants_cache()
    assigner = frappe.session.user
    for row in updated:
        reconcile_work_for_user(row["user"], assigner=assigner)
    sector = sector_of_facility(facility) or ""
    fac_name = frappe.db.sql(
        'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
        {"f": facility},
        as_dict=True,
    )
    fac_label = (fac_name[0]["facility_name"] if fac_name else None) or facility
    log_system_action(
        action="Update",
        entity_type="facility_user",
        entity_id=facility,
        entity_label=fac_label,
        sector_key=sector,
        description=(
            f"{'Bật' if edit_flag else 'Tắt'} quyền sửa cho tất cả tài khoản tại cơ sở «{fac_label}»"
        ),
    )
    return {
        "facility": facility,
        "can_edit": edit_flag,
        "updated_count": len(updated),
    }


@frappe.whitelist(methods=["POST"])
def set_facility_user_leader(facility: str, user: str, is_leader: int = 0):
    """Đánh dấu/bỏ đánh dấu lãnh đạo cơ sở (mỗi cơ sở tối đa một người)."""
    _require_auth()
    _require_manage(facility)

    user = (user or "").strip()
    if not user:
        frappe.throw("user không được trống")

    leader_flag = 1 if int(is_leader or 0) else 0
    exists = frappe.db.sql(
        '''
        SELECT name FROM "tabDP Facility User"
        WHERE facility = %(f)s AND "user" = %(u)s
        ''',
        {"f": facility, "u": user}, as_dict=True,
    )
    if not exists:
        frappe.throw("Tài khoản chưa được gán cho cơ sở này")

    now = _now()
    me = frappe.session.user
    if leader_flag:
        frappe.db.sql(
            '''
            UPDATE "tabDP Facility User"
            SET is_leader = 0, modified = %(now)s, modified_by = %(me)s
            WHERE facility = %(f)s AND "user" != %(u)s
            ''',
            {"now": now, "me": me, "f": facility, "u": user},
        )

    frappe.db.sql(
        '''
        UPDATE "tabDP Facility User"
        SET is_leader = %(il)s, modified = %(now)s, modified_by = %(me)s
        WHERE facility = %(f)s AND "user" = %(u)s
        ''',
        {"il": leader_flag, "now": now, "me": me, "f": facility, "u": user},
    )
    frappe.db.commit()
    invalidate_user_grants_cache()
    reconcile_work_for_user(user, assigner=frappe.session.user)
    sector = sector_of_facility(facility) or ""
    fac_name = frappe.db.sql(
        'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
        {"f": facility},
        as_dict=True,
    )
    fac_label = (fac_name[0]["facility_name"] if fac_name else None) or facility
    log_system_action(
        action="Update",
        entity_type="facility_user",
        entity_id=exists[0]["name"],
        entity_label=user,
        sector_key=sector,
        description=(
            f"{'Đặt' if leader_flag else 'Gỡ'} lãnh đạo cơ sở «{user}» tại «{fac_label}»"
        ),
        changes=[{
            "field": "Lãnh đạo cơ sở",
            "old_value": "Không" if leader_flag else "Có",
            "new_value": "Có" if leader_flag else "Không",
        }],
    )
    return {"user": user, "facility": facility, "is_leader": leader_flag}


@frappe.whitelist(methods=["POST"])
def set_facility_user_sub_tables(facility: str, user: str, table_keys=None):
    """Giao nhiệm vụ: chỉ định bảng con user được sửa tại cơ sở (can_edit=0, gán key cụ thể)."""
    _require_auth()
    _require_assign_tasks(facility)

    user = (user or "").strip()
    if not user:
        frappe.throw("user không được trống")

    if isinstance(table_keys, str):
        try:
            table_keys = json.loads(table_keys)
        except Exception:
            table_keys = []
    if not isinstance(table_keys, list):
        table_keys = []

    keys = []
    seen = set()
    for k in table_keys:
        key = str(k or "").strip()
        if key and key not in seen:
            seen.add(key)
            keys.append(key)

    exists = frappe.db.sql(
        '''
        SELECT name, COALESCE(is_leader, 0) AS is_leader
        FROM "tabDP Facility User"
        WHERE facility = %(f)s AND "user" = %(u)s
        ''',
        {"f": facility, "u": user}, as_dict=True,
    )
    if not exists:
        frappe.throw("Tài khoản chưa được gán cho cơ sở này")
    if exists[0].get("is_leader"):
        frappe.throw("Không giao nhiệm vụ bảng con cho lãnh đạo cơ sở (đã có toàn quyền)")

    keys_json = json.dumps(keys, ensure_ascii=False)
    now = _now()
    me = frappe.session.user
    frappe.db.sql(
        '''
        UPDATE "tabDP Facility User"
        SET editable_sub_table_keys = %(keys)s,
            modified = %(now)s, modified_by = %(me)s
        WHERE facility = %(f)s AND "user" = %(u)s
        ''',
        {"keys": keys_json, "now": now, "me": me, "f": facility, "u": user},
    )
    frappe.db.commit()
    invalidate_user_grants_cache()
    reconcile_work_for_user(user, assigner=frappe.session.user)
    sector = sector_of_facility(facility) or ""
    fac_name = frappe.db.sql(
        'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
        {"f": facility},
        as_dict=True,
    )
    fac_label = (fac_name[0]["facility_name"] if fac_name else None) or facility
    log_system_action(
        action="Update",
        entity_type="facility_user",
        entity_id=exists[0]["name"],
        entity_label=user,
        sector_key=sector,
        description=(
            f"Giao nhiệm vụ bảng con cho «{user}» tại cơ sở «{fac_label}»: "
            + (", ".join(keys) if keys else "(không có)")
        ),
        changes=[{
            "field": "Bảng con được sửa",
            "old_value": "—",
            "new_value": ", ".join(keys) if keys else "Không",
        }],
    )
    return {"user": user, "facility": facility, "editable_sub_table_keys": keys}


@frappe.whitelist()
def get_facility_account_access(facility: str):
    """Frontend: quyền quản lý tài khoản vs giao nhiệm vụ tại cơ sở."""
    _require_auth()
    sector = sector_of_facility(facility) or ""
    if not sector or not has_sector_perm(sector, "view"):
        return {"can_manage": False, "can_assign_tasks": False}
    return {
        "can_manage": can_manage_facility_accounts(sector),
        "can_assign_tasks": can_assign_facility_tasks(facility),
    }


@frappe.whitelist(methods=["POST"])
def remove_facility_user(facility: str, user: str):
    """Xóa gán user khỏi cơ sở."""
    _require_auth()
    _require_manage(facility)

    user = (user or "").strip()
    if not user:
        frappe.throw("user không được trống")

    sector = sector_of_facility(facility) or ""
    fac_name = frappe.db.sql(
        'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
        {"f": facility},
        as_dict=True,
    )
    fac_label = (fac_name[0]["facility_name"] if fac_name else None) or facility

    frappe.db.sql(
        '''
        DELETE FROM "tabDP Facility User"
        WHERE facility = %(f)s AND "user" = %(u)s
        ''',
        {"f": facility, "u": user},
    )
    frappe.db.commit()
    invalidate_user_grants_cache()
    reconcile_work_for_user(user, assigner=frappe.session.user)
    log_system_action(
        action="Delete",
        entity_type="facility_user",
        entity_id=f"{facility}:{user}",
        entity_label=user,
        sector_key=sector,
        description=f"Gỡ tài khoản «{user}» khỏi cơ sở «{fac_label}»",
    )
    return {"removed": user, "facility": facility}


@frappe.whitelist()
def can_manage_accounts(facility: str):
    """Frontend check: user có quyền quản lý tài khoản cơ sở không."""
    _require_auth()
    sector = sector_of_facility(facility) or ""
    if not sector or not has_sector_perm(sector, "view"):
        return {"can_manage": False}
    return {"can_manage": can_manage_facility_accounts(sector)}
