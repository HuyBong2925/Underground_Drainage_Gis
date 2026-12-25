"""API quản lý DP Master Item — danh mục dùng chung (ngành hàng, khu vực, ...).

Sub-table column field_type 'Link Master' tham chiếu master_key trong bảng này.
"""
import frappe
import json
import uuid
from datetime import datetime

from .permissions import is_dp_admin


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _require_admin():
    """Danh mục dùng chung (Master Item) áp dụng cho mọi lĩnh vực — chỉ admin hệ thống được sửa/xoá."""
    _require_auth()
    if not is_dp_admin():
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ quản trị hệ thống mới được sửa danh mục dùng chung", frappe.PermissionError)


@frappe.whitelist()
def list_master_keys():
    """Trả về danh sách master_key đã có trong DB (dùng cho dropdown chọn bảng)."""
    _require_auth()
    rows = frappe.db.sql(
        '''
        SELECT master_key, COUNT(*) AS cnt
        FROM "tabDP Master Item"
        WHERE is_active = 1
        GROUP BY master_key
        ORDER BY master_key
        ''',
        as_dict=True,
    )
    return rows


@frappe.whitelist()
def list_master_items(master_key=None, scope=None, search=None, limit=500):
    """Trả về items cho 1 master_key (kèm scope nếu có).

    Sort: order_idx ASC, label ASC.
    """
    _require_auth()
    if not master_key:
        frappe.throw("Thiếu master_key")

    where = ['master_key = %(mk)s', 'is_active = 1']
    capped_limit = min(max(int(limit or 500), 1), 2000)
    params = {"mk": master_key, "limit": capped_limit}

    if scope:
        # Lấy items thuộc scope HOẶC global (scope null/empty)
        where.append("(scope = %(sc)s OR scope IS NULL OR scope = '')")
        params["sc"] = scope
    if search:
        where.append("(label ILIKE %(s)s OR code ILIKE %(s)s)")
        params["s"] = f"%{search}%"

    rows = frappe.db.sql(
        f'''
        SELECT name, master_key, code, label, scope, order_idx, extra_data
        FROM "tabDP Master Item"
        WHERE {' AND '.join(where)}
        ORDER BY order_idx ASC, label ASC
        LIMIT %(limit)s
        ''',
        params, as_dict=True,
    )
    return rows


@frappe.whitelist(methods=["POST"])
def save_master_item(data):
    _require_admin()
    if isinstance(data, str):
        data = json.loads(data)

    master_key = (data.get("master_key") or "").strip()
    label = (data.get("label") or "").strip()
    if not master_key or not label:
        frappe.throw("Thiếu master_key hoặc label")

    code = data.get("code") or ""
    scope = data.get("scope") or ""
    order_idx = int(data.get("order_idx") or 0)
    is_active = int(data.get("is_active", 1))
    extra_data = data.get("extra_data") or {}
    if not isinstance(extra_data, (dict, list)):
        extra_data = {}

    name = data.get("name")
    now = _now()
    user = frappe.session.user

    if name and frappe.db.sql('SELECT name FROM "tabDP Master Item" WHERE name=%(n)s',
                              {"n": name}, as_dict=True):
        frappe.db.sql(
            '''
            UPDATE "tabDP Master Item"
            SET master_key=%(mk)s, code=%(c)s, label=%(l)s, scope=%(sc)s,
                order_idx=%(o)s, is_active=%(a)s, extra_data=%(ex)s,
                modified=%(now)s, modified_by=%(u)s
            WHERE name=%(n)s
            ''',
            {"n": name, "mk": master_key, "c": code, "l": label, "sc": scope,
             "o": order_idx, "a": is_active,
             "ex": json.dumps(extra_data, ensure_ascii=False),
             "now": now, "u": user},
        )
        frappe.db.commit()
        return {"name": name, "action": "updated"}
    else:
        new_name = f"DP-MI-{uuid.uuid4().hex[:10].upper()}"
        frappe.db.sql(
            '''
            INSERT INTO "tabDP Master Item"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               master_key, code, label, scope, order_idx, is_active, extra_data)
            VALUES
              (%(n)s, %(now)s, %(now)s, %(u)s, %(u)s, 0, 0,
               %(mk)s, %(c)s, %(l)s, %(sc)s, %(o)s, %(a)s, %(ex)s)
            ''',
            {"n": new_name, "now": now, "u": user,
             "mk": master_key, "c": code, "l": label, "sc": scope,
             "o": order_idx, "a": is_active,
             "ex": json.dumps(extra_data, ensure_ascii=False)},
        )
        frappe.db.commit()
        return {"name": new_name, "action": "created"}


@frappe.whitelist(methods=["POST"])
def delete_master_item(name):
    _require_admin()
    if not name or not frappe.db.exists("DP Master Item", name):
        frappe.throw("Không tìm thấy danh mục", frappe.DoesNotExistError)
    frappe.db.sql('DELETE FROM "tabDP Master Item" WHERE name=%(n)s', {"n": name})
    frappe.db.commit()
    return {"ok": True}
