"""API công việc — đồng bộ từ phân quyền và danh sách riêng từng user.

Mỗi user chỉ xem công việc của chính mình (assignee hoặc assigner).
Admin KHÔNG được xem công việc người khác qua API này.

Nguồn công việc (assignment_source) — mở rộng bằng cách thêm handler
trong ASSIGNMENT_SOURCE_HANDLERS và _collect_desired_tasks().
"""
from __future__ import annotations

import json
import uuid
from datetime import date, datetime, timedelta
from typing import Any

import frappe

from ..setup.ensure_schema import ensure_work_menu_read_schema
from .permissions import _parse_editable_sub_table_keys

# Số ngày mặc định tính hạn hoàn thành khi giao việc từ phân quyền
DEFAULT_DUE_DAYS = 30

ACTIVE_STATUSES = ("assigned", "in_progress")
TERMINAL_STATUSES = ("done", "cancelled")

# Registry mã nguồn — thêm mã mới khi mở rộng quyền
ASSIGNMENT_SOURCES = (
    "facility_sub_table",
    "facility_full_edit",
    "sector_edit",
    "sector_admin",
)


def _require_auth() -> str:
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    return user


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _new_name() -> str:
    return f"DP-WA-{uuid.uuid4().hex[:10].upper()}"


def _default_due_date() -> date:
    return date.today() + timedelta(days=DEFAULT_DUE_DAYS)


def _sector_label(sector_key: str) -> str:
    rows = frappe.db.sql(
        'SELECT sector_name FROM "tabDP Sector" WHERE sector_key = %(sk)s LIMIT 1',
        {"sk": sector_key},
        as_dict=True,
    )
    return (rows[0]["sector_name"] if rows else None) or sector_key


def _user_display(user: str) -> str:
    rows = frappe.db.sql(
        'SELECT full_name FROM "tabUser" WHERE name = %(u)s LIMIT 1',
        {"u": user},
        as_dict=True,
    )
    return (rows[0]["full_name"] if rows else None) or user


def _sub_table_label(sector_key: str, table_key: str) -> str:
    """Nhãn bảng con — lấy từ schema loại cơ sở; fallback slug → title."""
    root_key = (table_key or "").split("::")[0]
    rows = frappe.db.sql(
        '''
        SELECT sub_table_schema::text AS schema
        FROM "tabDP Facility Type"
        WHERE sector = %(s)s AND sub_table_schema IS NOT NULL
        ''',
        {"s": sector_key},
        as_dict=True,
    )
    for row in rows:
        try:
            schema = json.loads(row.get("schema") or "[]")
        except (TypeError, ValueError):
            continue

        def walk(tables):
            for tbl in tables or []:
                if not isinstance(tbl, dict):
                    continue
                if tbl.get("key") == root_key and tbl.get("label"):
                    return tbl["label"]
                found = walk(tbl.get("sub_tables"))
                if found:
                    return found
            return None

        label = walk(schema)
        if label:
            return label

    return root_key.replace("_", " ").title()


def _facility_info(facility_id: str) -> dict:
    rows = frappe.db.sql(
        '''
        SELECT f.facility_name, f.facility_type, ft.sector AS sector_key
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE f.name = %(f)s
        LIMIT 1
        ''',
        {"f": facility_id},
        as_dict=True,
    )
    if not rows:
        return {"facility_name": facility_id, "sector_key": ""}
    return rows[0]


def _task_spec(
    *,
    dedup_key: str,
    assignment_source: str,
    assignee: str,
    title: str,
    description: str = "",
    sector_key: str = "",
    facility: str = "",
    facility_name: str = "",
    sub_table_key: str = "",
    sub_table_label: str = "",
    source_entity_type: str = "",
    source_entity_id: str = "",
) -> dict[str, Any]:
    sk = sector_key or ""
    return {
        "dedup_key": dedup_key,
        "assignment_source": assignment_source,
        "title": title,
        "description": description,
        "sector_key": sk,
        "sector_name": _sector_label(sk) if sk else "",
        "facility": facility or None,
        "facility_name": facility_name or None,
        "sub_table_key": sub_table_key or None,
        "sub_table_label": sub_table_label or None,
        "source_entity_type": source_entity_type,
        "source_entity_id": source_entity_id,
    }


def _collect_facility_tasks(assignee: str) -> dict[str, dict]:
    """Sinh spec công việc từ tabDP Facility User."""
    rows = frappe.db.sql(
        '''
        SELECT fu.name, fu.facility, fu.sector_key,
               COALESCE(fu.can_edit, 0) AS can_edit,
               COALESCE(fu.is_leader, 0) AS is_leader,
               fu.editable_sub_table_keys,
               f.facility_name,
               COALESCE(NULLIF(fu.sector_key, ''), ft.sector) AS resolved_sector
        FROM "tabDP Facility User" fu
        JOIN "tabDP Facility" f ON f.name = fu.facility
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE fu."user" = %(u)s
        ''',
        {"u": assignee},
        as_dict=True,
    )
    out: dict[str, dict] = {}
    for r in rows:
        if r.get("is_leader"):
            continue
        sector_key = r.get("resolved_sector") or ""
        fac = r["facility"]
        fac_name = r.get("facility_name") or fac
        fu_name = r["name"]

        if r.get("can_edit"):
            dk = f"facility_full_edit:{fac}:{assignee}"
            out[dk] = _task_spec(
                dedup_key=dk,
                assignment_source="facility_full_edit",
                assignee=assignee,
                title=f"Cập nhật dữ liệu cơ sở «{fac_name}»",
                description="Quyền sửa toàn bộ thông tin và bảng con của cơ sở.",
                sector_key=sector_key,
                facility=fac,
                facility_name=fac_name,
                source_entity_type="facility_user",
                source_entity_id=fu_name,
            )
            continue

        for key in _parse_editable_sub_table_keys(r.get("editable_sub_table_keys")):
            label = _sub_table_label(sector_key, key)
            dk = f"facility_sub_table:{fac}:{assignee}:{key}"
            out[dk] = _task_spec(
                dedup_key=dk,
                assignment_source="facility_sub_table",
                assignee=assignee,
                title=f"Nhập/sửa bảng «{label}» — {fac_name}",
                description=f"Cập nhật dữ liệu bảng {label} tại cơ sở {fac_name}.",
                sector_key=sector_key,
                facility=fac,
                facility_name=fac_name,
                sub_table_key=key,
                sub_table_label=label,
                source_entity_type="facility_user",
                source_entity_id=fu_name,
            )
    return out


def _collect_sector_tasks(assignee: str) -> dict[str, dict]:
    """Sinh spec công việc từ tabDP User Sector Permission (E/A)."""
    rows = frappe.db.sql(
        '''
        SELECT name, sector_key,
               COALESCE(can_edit, 0) AS can_edit,
               COALESCE(can_admin, 0) AS can_admin
        FROM "tabDP User Sector Permission"
        WHERE "user" = %(u)s
        ''',
        {"u": assignee},
        as_dict=True,
    )
    out: dict[str, dict] = {}
    for r in rows:
        sk = r.get("sector_key") or ""
        if not sk:
            continue
        sec_label = _sector_label(sk)
        perm_name = r["name"]

        if r.get("can_admin"):
            dk = f"sector_admin:{sk}:{assignee}"
            out[dk] = _task_spec(
                dedup_key=dk,
                assignment_source="sector_admin",
                assignee=assignee,
                title=f"Quản trị lĩnh vực «{sec_label}»",
                description="Quản lý cấu hình, loại cơ sở và tài khoản trong lĩnh vực.",
                sector_key=sk,
                source_entity_type="sector_permission",
                source_entity_id=perm_name,
            )
        elif r.get("can_edit"):
            dk = f"sector_edit:{sk}:{assignee}"
            out[dk] = _task_spec(
                dedup_key=dk,
                assignment_source="sector_edit",
                assignee=assignee,
                title=f"Cập nhật dữ liệu lĩnh vực «{sec_label}»",
                description="Quyền sửa dữ liệu các cơ sở trong lĩnh vực.",
                sector_key=sk,
                source_entity_type="sector_permission",
                source_entity_id=perm_name,
            )
    return out


def _collect_desired_tasks(assignee: str) -> dict[str, dict]:
    """Tập công việc cần có theo quyền hiện tại — mở rộng thêm collector mới."""
    desired: dict[str, dict] = {}
    desired.update(_collect_facility_tasks(assignee))
    desired.update(_collect_sector_tasks(assignee))
    return desired


def _get_existing_by_dedup(assignee: str) -> dict[str, dict]:
    rows = frappe.db.sql(
        '''
        SELECT name, dedup_key, status, assigner
        FROM "tabDP Work Assignment"
        WHERE assignee = %(u)s AND dedup_key IS NOT NULL
        ''',
        {"u": assignee},
        as_dict=True,
    )
    return {r["dedup_key"]: r for r in rows if r.get("dedup_key")}


def _insert_task(assignee: str, assigner: str, spec: dict) -> None:
    now = _now()
    due = _default_due_date()
    name = _new_name()
    frappe.db.sql(
        '''
        INSERT INTO "tabDP Work Assignment"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           assignee, assigner, assignment_source, dedup_key,
           source_entity_type, source_entity_id,
           sector_key, sector_name, facility, facility_name,
           sub_table_key, sub_table_label,
           title, description, status, priority, due_date, assigned_at)
        VALUES
          (%(name)s, %(now)s, %(now)s, %(assigner)s, %(assigner)s, 0, 0,
           %(assignee)s, %(assigner)s, %(src)s, %(dk)s,
           %(set)s, %(sei)s,
           %(sk)s, %(sn)s, %(fac)s, %(fn)s,
           %(stk)s, %(stl)s,
           %(title)s, %(desc)s, 'assigned', 'normal', %(due)s, %(now)s)
        ''',
        {
            "name": name,
            "now": now,
            "assigner": assigner,
            "assignee": assignee,
            "src": spec["assignment_source"],
            "dk": spec["dedup_key"],
            "set": spec.get("source_entity_type") or "",
            "sei": spec.get("source_entity_id") or "",
            "sk": spec.get("sector_key") or "",
            "sn": spec.get("sector_name") or "",
            "fac": spec.get("facility"),
            "fn": spec.get("facility_name"),
            "stk": spec.get("sub_table_key"),
            "stl": spec.get("sub_table_label"),
            "title": spec["title"],
            "desc": spec.get("description") or "",
            "due": due,
        },
    )


def _reactivate_task(name: str, assigner: str, spec: dict) -> None:
    now = _now()
    due = _default_due_date()
    frappe.db.sql(
        '''
        UPDATE "tabDP Work Assignment"
        SET status = 'assigned',
            assigner = %(assigner)s,
            title = %(title)s,
            description = %(desc)s,
            sector_key = %(sk)s,
            sector_name = %(sn)s,
            facility = %(fac)s,
            facility_name = %(fn)s,
            sub_table_key = %(stk)s,
            sub_table_label = %(stl)s,
            due_date = %(due)s,
            assigned_at = %(now)s,
            completed_at = NULL,
            modified = %(now)s,
            modified_by = %(assigner)s
        WHERE name = %(name)s
        ''',
        {
            "name": name,
            "assigner": assigner,
            "title": spec["title"],
            "desc": spec.get("description") or "",
            "sk": spec.get("sector_key") or "",
            "sn": spec.get("sector_name") or "",
            "fac": spec.get("facility"),
            "fn": spec.get("facility_name"),
            "stk": spec.get("sub_table_key"),
            "stl": spec.get("sub_table_label"),
            "due": due,
            "now": now,
        },
    )


def _cancel_task(name: str) -> None:
    now = _now()
    me = frappe.session.user
    frappe.db.sql(
        '''
        UPDATE "tabDP Work Assignment"
        SET status = 'cancelled', modified = %(now)s, modified_by = %(me)s
        WHERE name = %(name)s AND status NOT IN ('done', 'cancelled')
        ''',
        {"name": name, "now": now, "me": me},
    )


def reconcile_work_for_user(assignee: str, assigner: str | None = None) -> dict:
    """Đồng bộ công việc từ quyền hiện tại — idempotent."""
    if assignee in ("Administrator", "Guest"):
        return {"created": 0, "reactivated": 0, "cancelled": 0}

    assigner = assigner or frappe.session.user
    if assigner == "Guest":
        assigner = "Administrator"

    desired = _collect_desired_tasks(assignee)
    existing = _get_existing_by_dedup(assignee)
    stats = {"created": 0, "reactivated": 0, "cancelled": 0}

    for dk, spec in desired.items():
        row = existing.get(dk)
        if not row:
            _insert_task(assignee, assigner, spec)
            stats["created"] += 1
        elif row["status"] == "cancelled":
            _reactivate_task(row["name"], assigner, spec)
            stats["reactivated"] += 1
        elif row["status"] in TERMINAL_STATUSES and row["status"] == "done":
            pass
        elif row["status"] in ACTIVE_STATUSES:
            pass

    for dk, row in existing.items():
        if dk not in desired and row["status"] not in TERMINAL_STATUSES:
            _cancel_task(row["name"])
            stats["cancelled"] += 1

    frappe.db.commit()
    return stats


# Đồng bộ việc (reconcile) chạy nhiều truy vấn + ghi DB — quá tốn kém nếu chạy lại trên
# MỌI lần load danh sách/summary (vd: user bấm phân trang, đổi filter, refresh liên tục).
# Throttle theo user: chỉ reconcile lại sau mỗi RECONCILE_THROTTLE_SEC giây.
# Các nơi gọi reconcile ngay sau khi mutate quyền (facility_users.py, sector_perms.py)
# vẫn gọi thẳng reconcile_work_for_user() (không qua throttle) để phản ánh tức thời.
RECONCILE_THROTTLE_SEC = 30


def _reconcile_work_for_user_throttled(user: str) -> None:
    if user in ("Administrator", "Guest"):
        return
    cache_key = f"dp_work_reconciled::{user}"
    if frappe.cache().get_value(cache_key):
        return
    reconcile_work_for_user(user)
    frappe.cache().set_value(cache_key, 1, expires_in_sec=RECONCILE_THROTTLE_SEC)


def _serialize_task(row: dict) -> dict:
    return {
        "name": row.get("name"),
        "title": row.get("title"),
        "description": row.get("description"),
        "status": row.get("status"),
        "priority": row.get("priority"),
        "assignment_source": row.get("assignment_source"),
        "sector_key": row.get("sector_key"),
        "sector_name": row.get("sector_name"),
        "facility": row.get("facility"),
        "facility_name": row.get("facility_name"),
        "sub_table_key": row.get("sub_table_key"),
        "sub_table_label": row.get("sub_table_label"),
        "assignee": row.get("assignee"),
        "assignee_name": row.get("assignee_name"),
        "assigner": row.get("assigner"),
        "assigner_name": row.get("assigner_name"),
        "due_date": str(row["due_date"]) if row.get("due_date") else None,
        "assigned_at": str(row["assigned_at"]) if row.get("assigned_at") else None,
        "completed_at": str(row["completed_at"]) if row.get("completed_at") else None,
        "is_overdue": _is_overdue_row(row),
    }


def _is_overdue_row(row: dict) -> bool:
    if row.get("status") not in ACTIVE_STATUSES:
        return False
    due = row.get("due_date")
    if not due:
        return False
    if isinstance(due, str):
        due = date.fromisoformat(due[:10])
    return due < date.today()


def _list_tasks_where(
    where_clause: str,
    params: dict,
    *,
    limit: int,
    offset: int,
    order_by: str = "assigned_at DESC",
) -> dict:
    user = _require_auth()
    _reconcile_work_for_user_throttled(user)

    limit = min(max(int(limit), 1), 100)
    offset = max(int(offset), 0)

    count_row = frappe.db.sql(
        f'''
        SELECT COUNT(*) AS cnt
        FROM "tabDP Work Assignment" wa
        WHERE {where_clause}
        ''',
        params,
        as_dict=True,
    )
    total = int(count_row[0]["cnt"] or 0) if count_row else 0

    rows = frappe.db.sql(
        f'''
        SELECT wa.*,
               ua.full_name AS assignee_name,
               ug.full_name AS assigner_name
        FROM "tabDP Work Assignment" wa
        LEFT JOIN "tabUser" ua ON ua.name = wa.assignee
        LEFT JOIN "tabUser" ug ON ug.name = wa.assigner
        WHERE {where_clause}
        ORDER BY {order_by}
        LIMIT %(limit)s OFFSET %(offset)s
        ''',
        {**params, "limit": limit, "offset": offset},
        as_dict=True,
    )
    return {
        "data": [_serialize_task(r) for r in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@frappe.whitelist()
def list_my_tasks(limit: int = 50, offset: int = 0, status: str = ""):
    """Việc của tôi — chỉ assignee = user hiện tại."""
    user = _require_auth()
    params: dict = {
        "user": user,
        "cancelled": "cancelled",
    }
    where = 'wa.assignee = %(user)s AND wa.status != %(cancelled)s'
    params["cancelled"] = "cancelled"

    status = (status or "").strip()
    if status:
        where += " AND wa.status = %(status)s"
        params["status"] = status

    return _list_tasks_where(where, params, limit=limit, offset=offset)


@frappe.whitelist()
def list_delegated_tasks(limit: int = 50, offset: int = 0, status: str = ""):
    """Việc đã giao — chỉ assigner = user hiện tại."""
    user = _require_auth()
    params: dict = {"user": user, "cancelled": "cancelled"}
    where = 'wa.assigner = %(user)s AND wa.status != %(cancelled)s'

    status = (status or "").strip()
    if status:
        where += " AND wa.status = %(status)s"
        params["status"] = status

    return _list_tasks_where(
        where,
        params,
        limit=limit,
        offset=offset,
        order_by="assigned_at DESC",
    )


@frappe.whitelist()
def list_overdue_tasks(limit: int = 50, offset: int = 0):
    """Quá hạn — việc của user hiện tại (assignee) đã quá hạn."""
    user = _require_auth()
    params = {
        "user": user,
        "today": date.today(),
    }
    where = '''
        wa.assignee = %(user)s
        AND wa.status IN ('assigned', 'in_progress')
        AND wa.due_date IS NOT NULL
        AND wa.due_date < %(today)s
    '''
    return _list_tasks_where(
        where,
        params,
        limit=limit,
        offset=offset,
        order_by="wa.due_date ASC, wa.assigned_at DESC",
    )


@frappe.whitelist()
def get_work_summary():
    """KPI công việc — chỉ của user hiện tại (assignee)."""
    user = _require_auth()
    _reconcile_work_for_user_throttled(user)

    today = date.today()
    week_start = today - timedelta(days=today.weekday())

    row = frappe.db.sql(
        '''
        SELECT
          COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress,
          COUNT(*) FILTER (WHERE status = 'assigned') AS pending,
          COUNT(*) FILTER (
            WHERE status IN ('assigned', 'in_progress')
              AND due_date IS NOT NULL AND due_date < %(today)s
          ) AS overdue,
          COUNT(*) FILTER (WHERE status = 'done') AS done_total,
          COUNT(*) FILTER (
            WHERE status = 'done'
              AND completed_at >= %(week_start)s
          ) AS done_this_week
        FROM "tabDP Work Assignment"
        WHERE assignee = %(user)s AND status != 'cancelled'
        ''',
        {"user": user, "today": today, "week_start": week_start},
        as_dict=True,
    )
    stats = row[0] if row else {}

    delegated_row = frappe.db.sql(
        '''
        SELECT COUNT(*) AS cnt
        FROM "tabDP Work Assignment"
        WHERE assigner = %(user)s AND status NOT IN ('done', 'cancelled')
        ''',
        {"user": user},
        as_dict=True,
    )

    return {
        "in_progress": int(stats.get("in_progress") or 0),
        "pending": int(stats.get("pending") or 0),
        "overdue": int(stats.get("overdue") or 0),
        "done_total": int(stats.get("done_total") or 0),
        "done_this_week": int(stats.get("done_this_week") or 0),
        "delegated_active": int(delegated_row[0]["cnt"] or 0) if delegated_row else 0,
    }


@frappe.whitelist()
def get_delegated_summary():
    """KPI công việc đã giao — chỉ assigner = user hiện tại."""
    user = _require_auth()
    today = date.today()

    row = frappe.db.sql(
        '''
        SELECT
          COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress,
          COUNT(*) FILTER (WHERE status = 'assigned') AS pending,
          COUNT(*) FILTER (
            WHERE status IN ('assigned', 'in_progress')
              AND due_date IS NOT NULL AND due_date < %(today)s
          ) AS overdue,
          COUNT(*) FILTER (WHERE status = 'done') AS done_total
        FROM "tabDP Work Assignment"
        WHERE assigner = %(user)s AND status != 'cancelled'
        ''',
        {"user": user, "today": today},
        as_dict=True,
    )
    stats = row[0] if row else {}
    return {
        "in_progress": int(stats.get("in_progress") or 0),
        "pending": int(stats.get("pending") or 0),
        "overdue": int(stats.get("overdue") or 0),
        "done_total": int(stats.get("done_total") or 0),
    }


@frappe.whitelist(methods=["POST"])
def update_task_status(name: str, status: str):
    """Cập nhật trạng thái — assignee đổi tiến độ; assigner có thể huỷ."""
    user = _require_auth()
    name = (name or "").strip()
    status = (status or "").strip()
    if status not in ("assigned", "in_progress", "done", "cancelled"):
        frappe.throw("Trạng thái không hợp lệ")

    rows = frappe.db.sql(
        '''
        SELECT name, assignee, assigner, status AS cur_status
        FROM "tabDP Work Assignment"
        WHERE name = %(n)s
        LIMIT 1
        ''',
        {"n": name},
        as_dict=True,
    )
    if not rows:
        frappe.throw("Không tìm thấy công việc")

    task = rows[0]
    if user != task["assignee"] and user != task["assigner"]:
        frappe.local.response.http_status_code = 403
        frappe.throw("Bạn không có quyền cập nhật công việc này", frappe.PermissionError)

    if status == "cancelled" and user != task["assigner"] and user != task["assignee"]:
        frappe.throw("Chỉ người giao hoặc người nhận mới huỷ được việc")

    if status in ("in_progress", "done") and user != task["assignee"]:
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ người nhận việc mới cập nhật tiến độ", frappe.PermissionError)

    now = _now()
    completed_at = now if status == "done" else None
    frappe.db.sql(
        '''
        UPDATE "tabDP Work Assignment"
        SET status = %(st)s,
            completed_at = %(done)s,
            modified = %(now)s,
            modified_by = %(me)s
        WHERE name = %(n)s
        ''',
        {"st": status, "done": completed_at, "now": now, "me": user, "n": name},
    )
    frappe.db.commit()
    return {"name": name, "status": status}


# ─── Menu badge (chấm đỏ sidebar) ───────────────────────────────────────────

WORK_MENU_SECTIONS = ("my", "delegated")
_EPOCH = "1970-01-01 00:00:00"


def _menu_read_name(user: str, section: str) -> str:
    return f"{user}__{section}"


def _get_last_seen(user: str, section: str) -> str | None:
    rows = frappe.db.sql(
        '''
        SELECT last_seen_at
        FROM "tabDP Work Menu Read"
        WHERE "user" = %(u)s AND section = %(s)s
        LIMIT 1
        ''',
        {"u": user, "s": section},
        as_dict=True,
    )
    if not rows or not rows[0].get("last_seen_at"):
        return None
    return str(rows[0]["last_seen_at"])


def _upsert_last_seen(user: str, section: str, seen_at: str | None = None) -> None:
    seen_at = seen_at or _now()
    name = _menu_read_name(user, section)
    exists = frappe.db.exists("DP Work Menu Read", name)
    if exists:
        frappe.db.sql(
            '''
            UPDATE "tabDP Work Menu Read"
            SET last_seen_at = %(seen)s, modified = %(seen)s, modified_by = %(u)s
            WHERE name = %(name)s
            ''',
            {"seen": seen_at, "u": user, "name": name},
        )
    else:
        frappe.db.sql(
            '''
            INSERT INTO "tabDP Work Menu Read"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               "user", section, last_seen_at)
            VALUES
              (%(name)s, %(seen)s, %(seen)s, %(u)s, %(u)s, 0, 0,
               %(u)s, %(s)s, %(seen)s)
            ''',
            {"name": name, "seen": seen_at, "u": user, "s": section},
        )


def _bootstrap_menu_read(user: str) -> None:
    """Lần đầu dùng — đánh dấu đã xem để không bật chấm đỏ hàng loạt."""
    now = _now()
    for section in WORK_MENU_SECTIONS:
        if not _get_last_seen(user, section):
            _upsert_last_seen(user, section, now)
    frappe.db.commit()


def _count_my_unread(user: str, last_seen: str) -> int:
    row = frappe.db.sql(
        '''
        SELECT COUNT(*) AS cnt
        FROM "tabDP Work Assignment"
        WHERE assignee = %(u)s
          AND (
            (status != 'cancelled' AND assigned_at > %(seen)s)
            OR (status = 'cancelled' AND modified > %(seen)s AND modified_by != %(u)s)
          )
        ''',
        {"u": user, "seen": last_seen},
        as_dict=True,
    )
    return int(row[0]["cnt"] or 0) if row else 0


def _count_delegated_unread(user: str, last_seen: str) -> int:
    row = frappe.db.sql(
        '''
        SELECT COUNT(*) AS cnt
        FROM "tabDP Work Assignment"
        WHERE assigner = %(u)s
          AND assignee != %(u)s
          AND status != 'cancelled'
          AND modified > %(seen)s
          AND modified_by != %(u)s
        ''',
        {"u": user, "seen": last_seen},
        as_dict=True,
    )
    return int(row[0]["cnt"] or 0) if row else 0


@frappe.whitelist()
def get_work_menu_badges():
    """Chấm đỏ sidebar — my / delegated / tổng."""
    user = _require_auth()
    ensure_work_menu_read_schema()
    _bootstrap_menu_read(user)

    my_seen = _get_last_seen(user, "my") or _EPOCH
    del_seen = _get_last_seen(user, "delegated") or _EPOCH

    my_count = _count_my_unread(user, my_seen)
    del_count = _count_delegated_unread(user, del_seen)

    return {
        "my": my_count > 0,
        "delegated": del_count > 0,
        "any": (my_count + del_count) > 0,
        "my_count": my_count,
        "delegated_count": del_count,
    }


@frappe.whitelist(methods=["POST"])
def mark_work_section_seen(section: str):
    """Đánh dấu đã xem mục menu — chấm đỏ biến mất sau khi user vào trang."""
    user = _require_auth()
    ensure_work_menu_read_schema()
    section = (section or "").strip()
    if section not in WORK_MENU_SECTIONS:
        frappe.throw("Mục menu không hợp lệ")

    _upsert_last_seen(user, section)
    frappe.db.commit()
    return get_work_menu_badges()
