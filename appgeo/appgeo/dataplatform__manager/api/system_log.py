"""Nhật ký hệ thống Dataplatform — ghi và truy vấn thao tác CRUD.

Quyền xem:
- Quản trị hệ thống (Administrator / System Manager / CSVC Admin): xem toàn bộ
- Quản trị lĩnh vực (can_admin): chỉ xem log thuộc lĩnh vực được quản trị
"""
import json
import uuid
from datetime import datetime

import frappe

from .permissions import _grants_for, is_dp_admin, pg_array_literal, allowed_sector_keys

ENTITY_LABELS = {
    "sector": "Lĩnh vực",
    "facility_type": "Loại cơ sở",
    "facility": "Cơ sở",
    "sub_row": "Dòng bảng con",
    "sub_table_key": "Trường thông tin",
    "user_perm": "Phân quyền",
    "facility_user": "Tài khoản cơ sở",
    "user": "Người dùng",
}

ACTION_LABELS = {
    "Create": "Tạo mới",
    "Update": "Cập nhật",
    "Delete": "Xóa",
}


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _new_name():
    return f"DP-SL-{uuid.uuid4().hex[:10].upper()}"


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def can_view_system_log(user: str | None = None) -> bool:
    user = user or frappe.session.user
    if is_dp_admin():
        return True
    grants = _grants_for(user)
    return any(g.get("can_admin") for g in grants.values())


def _admin_sector_keys(user: str | None = None) -> list[str]:
    """Danh sách sector_key user có quyền admin (A)."""
    user = user or frappe.session.user
    if is_dp_admin():
        rows = frappe.db.sql(
            'SELECT sector_key FROM "tabDP Sector" WHERE is_active = 1',
            as_dict=True,
        )
        return [r["sector_key"] for r in rows]
    grants = _grants_for(user)
    return [sk for sk, g in grants.items() if g.get("can_admin")]


def _require_log_viewer():
    _require_auth()
    if not can_view_system_log():
        frappe.local.response.http_status_code = 403
        frappe.throw(
            "Chỉ quản trị hệ thống hoặc quản trị lĩnh vực mới được xem nhật ký",
            frappe.PermissionError,
        )


def _resolve_sector_name(sector_key: str | None) -> str:
    if not sector_key:
        return ""
    rows = frappe.db.sql(
        'SELECT sector_name FROM "tabDP Sector" WHERE sector_key = %(k)s',
        {"k": sector_key},
        as_dict=True,
    )
    return rows[0]["sector_name"] if rows else sector_key


def _resolve_full_name(user: str) -> str:
    rows = frappe.db.sql(
        'SELECT full_name FROM "tabUser" WHERE name = %(u)s',
        {"u": user},
        as_dict=True,
    )
    return (rows[0]["full_name"] if rows else None) or user


def _format_value(val) -> str | None:
    if val is None:
        return None
    if isinstance(val, (dict, list)):
        text = json.dumps(val, ensure_ascii=False)
        return text[:500] + ("…" if len(text) > 500 else "")
    text = str(val).strip()
    if not text:
        return None
    return text[:500] + ("…" if len(text) > 500 else "")


def diff_fields(
    old: dict,
    new: dict,
    fields: list[str | tuple[str, str]],
) -> list[dict]:
    """So sánh old/new theo danh sách field (hoặc tuple field, label)."""
    changes = []
    for item in fields:
        if isinstance(item, tuple):
            field, label = item
        else:
            field, label = item, item
        old_v = _format_value(old.get(field))
        new_v = _format_value(new.get(field))
        if old_v != new_v:
            changes.append({
                "field": label,
                "old_value": old_v,
                "new_value": new_v,
            })
    return changes


def log_system_action(
    *,
    action: str,
    entity_type: str,
    entity_id: str = "",
    entity_label: str = "",
    sector_key: str = "",
    description: str = "",
    changes: list | None = None,
    user: str | None = None,
):
    """Ghi 1 dòng nhật ký. Không throw nếu ghi thất bại."""
    try:
        user = user or frappe.session.user
        full_name = _resolve_full_name(user)
        sector_name = _resolve_sector_name(sector_key) if sector_key else ""
        now = _now()
        changes_json = json.dumps(changes or [], ensure_ascii=False)

        frappe.db.sql(
            '''
            INSERT INTO "tabDP System Log"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               "user", full_name, action, entity_type, entity_id, entity_label,
               sector_key, sector_name, description, changes, logged_at)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
               %(user)s, %(full_name)s, %(action)s, %(entity_type)s, %(entity_id)s,
               %(entity_label)s, %(sector_key)s, %(sector_name)s, %(description)s,
               %(changes)s, %(now)s)
            ''',
            {
                "name": _new_name(),
                "now": now,
                "user": user,
                "full_name": full_name,
                "action": action,
                "entity_type": entity_type,
                "entity_id": entity_id or "",
                "entity_label": entity_label or "",
                "sector_key": sector_key or "",
                "sector_name": sector_name,
                "description": description or "",
                "changes": changes_json,
            },
        )
    except Exception:
        frappe.logger("dataplatform_system_log").error(
            "Failed to write system log",
            exc_info=True,
        )


@frappe.whitelist()
def get_my_log_access():
    """Frontend: kiểm tra quyền xem nhật ký + danh sách lĩnh vực được lọc."""
    _require_auth()
    can_view = can_view_system_log()
    sectors = []
    if can_view:
        keys = _admin_sector_keys()
        if keys:
            rows = frappe.db.sql(
                '''
                SELECT sector_key, sector_name
                FROM "tabDP Sector"
                WHERE sector_key = ANY(%(keys)s::text[])
                ORDER BY order_idx ASC, sector_name ASC
                ''',
                {"keys": pg_array_literal(keys)},
                as_dict=True,
            )
            sectors = rows
    return {
        "can_view": can_view,
        "is_global_admin": is_dp_admin(),
        "sectors": sectors,
    }


@frappe.whitelist()
def get_system_logs(
    sector_key=None,
    user=None,
    action=None,
    date_from=None,
    date_to=None,
    search=None,
    limit=50,
    offset=0,
):
    """Danh sách nhật ký có phân trang và lọc."""
    _require_log_viewer()

    limit = min(int(limit or 50), 100)
    offset = int(offset or 0)

    where = ["1=1"]
    params: dict = {}

    allowed_sectors = _admin_sector_keys()
    if not is_dp_admin():
        if not allowed_sectors:
            return {"data": [], "total": 0}
        params["allowed_sectors"] = pg_array_literal(allowed_sectors)
        where.append('l.sector_key = ANY(%(allowed_sectors)s::text[])')

    if sector_key:
        sk = str(sector_key).strip()
        if not is_dp_admin() and sk not in allowed_sectors:
            frappe.local.response.http_status_code = 403
            frappe.throw("Bạn không có quyền xem nhật ký lĩnh vực này", frappe.PermissionError)
        params["sector_key"] = sk
        where.append("l.sector_key = %(sector_key)s")

    if user:
        params["filter_user"] = str(user).strip()
        where.append('l."user" = %(filter_user)s')

    if action and action in ("Create", "Update", "Delete"):
        params["filter_action"] = action
        where.append("l.action = %(filter_action)s")

    if date_from:
        params["date_from"] = str(date_from).strip()
        where.append("l.logged_at >= %(date_from)s::timestamp")

    if date_to:
        params["date_to"] = str(date_to).strip()
        where.append("l.logged_at <= (%(date_to)s::timestamp + interval '1 day')")

    if search:
        params["search"] = f"%{str(search).strip()}%"
        where.append(
            '''(
              l.description ILIKE %(search)s
              OR l.entity_label ILIKE %(search)s
              OR l.entity_id ILIKE %(search)s
              OR l.full_name ILIKE %(search)s
              OR l."user" ILIKE %(search)s
            )'''
        )

    where_sql = " AND ".join(where)

    rows = frappe.db.sql(
        f'''
        SELECT l.name, l."user", l.full_name, l.action, l.entity_type,
               l.entity_id, l.entity_label, l.sector_key, l.sector_name,
               l.description, l.changes, l.logged_at
        FROM "tabDP System Log" l
        WHERE {where_sql}
        ORDER BY l.logged_at DESC
        LIMIT %(limit)s OFFSET %(offset)s
        ''',
        {**params, "limit": limit, "offset": offset},
        as_dict=True,
    )

    total_row = frappe.db.sql(
        f'SELECT COUNT(*) AS cnt FROM "tabDP System Log" l WHERE {where_sql}',
        params,
        as_dict=True,
    )
    total = int(total_row[0]["cnt"]) if total_row else 0

    for row in rows:
        row["entity_type_label"] = ENTITY_LABELS.get(row.get("entity_type"), row.get("entity_type"))
        row["action_label"] = ACTION_LABELS.get(row.get("action"), row.get("action"))
        if row.get("changes"):
            try:
                row["changes"] = json.loads(row["changes"])
            except (json.JSONDecodeError, TypeError):
                row["changes"] = []

    return {"data": rows, "total": total}


@frappe.whitelist(methods=["GET"])
def get_recent_activity(limit=10):
    """Hoạt động gần đây cho dashboard — chỉ quản trị hệ thống."""
    _require_auth()
    if not is_dp_admin():
        return {"items": []}

    limit = min(int(limit or 10), 20)
    params: dict = {"limit": limit}

    rows = frappe.db.sql(
        '''
        SELECT l.name, l."user", l.full_name, l.action, l.entity_type,
               l.entity_id, l.entity_label, l.sector_key, l.sector_name,
               l.description, l.logged_at
        FROM "tabDP System Log" l
        ORDER BY l.logged_at DESC
        LIMIT %(limit)s
        ''',
        params,
        as_dict=True,
    )

    items = []
    for row in rows:
        action_label = ACTION_LABELS.get(row.get("action"), row.get("action"))
        entity_label = ENTITY_LABELS.get(row.get("entity_type"), row.get("entity_type"))
        items.append({
            "name": row.get("name"),
            "logged_at": row.get("logged_at"),
            "user": row.get("user"),
            "full_name": row.get("full_name") or row.get("user"),
            "action": row.get("action"),
            "action_label": action_label,
            "entity_type": row.get("entity_type"),
            "entity_type_label": entity_label,
            "entity_label": row.get("entity_label") or row.get("entity_id") or "",
            "sector_key": row.get("sector_key"),
            "sector_name": row.get("sector_name"),
            "description": row.get("description") or "",
            "title": f"{action_label} {entity_label}".strip(),
        })

    return {"items": items}
