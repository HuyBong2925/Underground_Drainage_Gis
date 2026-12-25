"""Khóa chỉnh sửa/xóa chứng từ nghiệp vụ theo trạng thái và theo người sở hữu.

Dùng chung cho các controller (Underground Incident/Inspection/Work Order,
Drainage Acceptance/Work Log, Flood Event). Mọi luồng sửa/xóa từ frontend đều
đi qua Frappe REST resource API nên chặn ở before_save/on_trash là đủ kín.

Bypass: System Manager, App Super Admin, hoặc code nội bộ set
doc.flags.ignore_status_lock = True.
"""
import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES

BYPASS_ROLES = {"System Manager", "App Super Admin"}

# Field hệ thống Frappe — luôn bỏ qua khi so sánh thay đổi.
_SYSTEM_FIELDS = {
    "modified", "modified_by", "owner", "creation", "idx", "docstatus",
    "_user_tags", "_comments", "_assign", "_liked_by",
}


def _can_bypass():
    if getattr(frappe.flags, "in_migrate", False) or getattr(frappe.flags, "in_patch", False):
        return True
    user = getattr(frappe.session, "user", None)
    if not user or user == "Administrator":
        return True
    return bool(set(frappe.get_roles(user)) & BYPASS_ROLES)


def _status_label(doc, status):
    """Nhãn hiển thị của trạng thái — Select options không có label VI ở BE,
    trả về nguyên giá trị (message FE đã có nhãn VI riêng)."""
    return status or "?"


def _changed_fields(doc, before):
    """Danh sách fieldname đã thay đổi so với bản trong DB (bỏ field hệ thống).
    Child table: coi là thay đổi nếu số dòng khác hoặc nội dung dòng khác."""
    changed = []
    for df in doc.meta.fields:
        fieldname = df.fieldname
        if fieldname in _SYSTEM_FIELDS:
            continue
        if df.fieldtype in ("Section Break", "Column Break", "Tab Break", "HTML", "Button", "Heading"):
            continue
        if df.fieldtype in ("Table", "Table MultiSelect"):
            old_rows = [
                {k: v for k, v in row.as_dict().items() if k not in _SYSTEM_FIELDS and not k.startswith("_") and k not in ("name", "parent", "parentfield", "parenttype", "doctype")}
                for row in (before.get(fieldname) or [])
            ]
            new_rows = [
                {k: v for k, v in row.as_dict().items() if k not in _SYSTEM_FIELDS and not k.startswith("_") and k not in ("name", "parent", "parentfield", "parenttype", "doctype")}
                for row in (doc.get(fieldname) or [])
            ]
            if old_rows != new_rows:
                changed.append(fieldname)
            continue
        old_val = before.get(fieldname)
        new_val = doc.get(fieldname)
        if old_val == new_val:
            continue
        # Chuẩn hoá các cặp tương đương hay gặp qua REST: None vs "",
        # số vs chuỗi số ("5" vs 5, 5 vs 5.0), datetime vs chuỗi ISO.
        if (old_val in (None, "")) and (new_val in (None, "")):
            continue
        try:
            if float(old_val) == float(new_val):
                continue
        except (TypeError, ValueError):
            pass
        if str(old_val) == str(new_val):
            continue
        changed.append(fieldname)
    return changed


def check_edit_lock(doc, locked_statuses, allowed_fields=(), status_field="status", label=None):
    """Chặn sửa khi trạng thái CŨ (trong DB) thuộc tập khóa và có field ngoài
    allowed_fields bị thay đổi. Gọi từ before_save/validate."""
    if doc.is_new() or doc.flags.get("ignore_status_lock") or _can_bypass():
        return

    before = doc.get_doc_before_save()
    if before is None:
        old_status = frappe.db.get_value(doc.doctype, doc.name, status_field)
        if old_status not in locked_statuses:
            return
        # Không có bản before đầy đủ -> chặn an toàn mọi thay đổi
        frappe.throw(
            f"Không thể chỉnh sửa {label or doc.doctype} khi đang ở trạng thái "
            f"'{_status_label(doc, old_status)}'."
        )

    old_status = before.get(status_field)
    if old_status not in locked_statuses:
        return

    changed = _changed_fields(doc, before)
    blocked = [f for f in changed if f not in set(allowed_fields)]
    if blocked:
        frappe.throw(
            f"Không thể chỉnh sửa {label or doc.doctype} khi đang ở trạng thái "
            f"'{_status_label(doc, old_status)}'. (Các trường bị chặn: {', '.join(blocked[:5])})"
        )


def check_delete_lock(doc, locked_statuses, status_field="status", label=None):
    """Chặn xóa khi trạng thái hiện tại thuộc tập khóa. Gọi từ on_trash."""
    if doc.flags.get("ignore_status_lock") or _can_bypass():
        return
    status = doc.get(status_field)
    if status in locked_statuses:
        frappe.throw(
            f"Không thể xóa {label or doc.doctype} khi đang ở trạng thái "
            f"'{_status_label(doc, status)}'."
        )


# ─── Lớp sở hữu: chỉ sửa bản ghi do mình tạo ────────────────────────────────

# Role suffix bị giới hạn theo owner (mọi phân hệ trong registry).
_OWNER_LIMITED_SUFFIXES = ("Operator", "Acceptance Officer")

# Role suffix được sửa mọi bản ghi trong phân hệ.
_SUPERVISOR_SUFFIXES = ("Manager", "Admin")

_OWNER_LIMITED_ROLES = {
    f"{t['role_prefix']} {suffix}"
    for t in INFRASTRUCTURE_TYPES
    for suffix in _OWNER_LIMITED_SUFFIXES
}
_SUPERVISOR_ROLES = {
    f"{t['role_prefix']} {suffix}"
    for t in INFRASTRUCTURE_TYPES
    for suffix in _SUPERVISOR_SUFFIXES
}


def check_owner_lock(doc, label=None):
    """Backup guard phía controller (DocPerm if_owner là lớp chính): user chỉ có
    role owner-limited (Operator/Acceptance Officer) mà không có role giám sát
    nào -> chỉ được sửa bản ghi do chính mình tạo. Gọi từ before_save."""
    if doc.is_new() or doc.flags.get("ignore_status_lock") or _can_bypass():
        return
    user = frappe.session.user
    roles = set(frappe.get_roles(user))
    if roles & _SUPERVISOR_ROLES or "Infrastructure Viewer" in roles:
        return
    if not roles & _OWNER_LIMITED_ROLES:
        return
    if doc.owner and doc.owner != user:
        frappe.throw(
            f"Bạn chỉ được chỉnh sửa {label or doc.doctype} do chính mình tạo."
        )


def check_owner_delete_lock(doc, label=None):
    """Operator/Acceptance Officer chỉ được xóa bản ghi do chính mình tạo. Gọi từ on_trash."""
    if doc.flags.get("ignore_status_lock") or _can_bypass():
        return
    user = frappe.session.user
    roles = set(frappe.get_roles(user))
    if roles & _SUPERVISOR_ROLES:
        return
    if not roles & _OWNER_LIMITED_ROLES:
        return
    if doc.owner and doc.owner != user:
        frappe.throw(
            f"Bạn chỉ được xóa {label or doc.doctype} do chính mình tạo."
        )
