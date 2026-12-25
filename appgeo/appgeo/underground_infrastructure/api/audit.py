"""Lịch sử thay đổi (audit trail) cho các doctype cốt lõi của hạ tầng ngầm — đọc dữ liệu
từ Version doctype của Frappe (tự động ghi khi track_changes=1), không tự lưu log riêng.
"""
import ast
import hashlib
import json

import frappe
from frappe.sessions import delete_session
from frappe.utils import get_fullname

from appgeo.underground_infrastructure.api.users import _require_admin

ALLOWED_DOCTYPES = {
    "Underground Asset",
    "Underground Incident",
    "Underground Inspection",
    "Underground Work Order",
    "Drainage Acceptance",
}

# Field kiểu JSON/text dài — Frappe so sánh CHUỖI THÔ nên chỉ cần khác định dạng lưu (dict Python
# {'a': 1} vs JSON {"a": 1}, hoặc thứ tự key khác) dù giá trị thực chất giống hệt nhau vẫn bị tính
# là "đã đổi", gây nhiễu khó theo dõi. Với các field này, parse rồi so sánh theo GIÁ TRỊ thay vì
# chuỗi, chỉ liệt kê đúng phần con thực sự khác.
_STRUCTURED_FIELDTYPES = {"JSON", "Code", "Text Editor", "Long Text", "Markdown Editor", "HTML Editor"}


def _try_parse_structured(value):
    if isinstance(value, (dict, list)):
        return value
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return json.loads(value)
    except Exception:
        pass
    try:
        return ast.literal_eval(value)
    except Exception:
        return None


def _extract_entries(meta, changed):
    """Chuyển danh sách 'changed' thô của 1 Version thành các entry field/old/new đã lọc
    nhiễu do định dạng lưu JSON/structured khác nhau. Dùng chung cho get_change_history
    (1 bản ghi) và list_change_history (nhiều bản ghi, xem toàn hệ thống)."""
    entries = []
    for entry in changed:
        if not isinstance(entry, (list, tuple)) or len(entry) < 3:
            continue
        fieldname, old_value, new_value = entry[0], entry[1], entry[2]
        label = meta.get_label(fieldname) or fieldname
        field_meta = meta.get_field(fieldname)
        fieldtype = field_meta.fieldtype if field_meta else None

        if fieldtype in _STRUCTURED_FIELDTYPES:
            old_parsed = _try_parse_structured(old_value)
            new_parsed = _try_parse_structured(new_value)
            if old_parsed is not None and new_parsed is not None:
                if old_parsed == new_parsed:
                    continue  # chỉ khác định dạng lưu, giá trị thực chất không đổi
                if isinstance(old_parsed, dict) and isinstance(new_parsed, dict):
                    for k in sorted(set(old_parsed) | set(new_parsed)):
                        ov, nv = old_parsed.get(k), new_parsed.get(k)
                        if ov != nv:
                            entries.append({
                                "fieldname": f"{fieldname}.{k}",
                                "label": f"{label} - {k}",
                                "old": ov,
                                "new": nv,
                            })
                    continue
            entries.append({"fieldname": fieldname, "label": label, "old": None, "new": "(đã cập nhật)"})
            continue

        entries.append({"fieldname": fieldname, "label": label, "old": old_value, "new": new_value})
    return entries


@frappe.whitelist()
def get_change_history(doctype: str, docname: str):
    if doctype not in ALLOWED_DOCTYPES:
        frappe.throw("Doctype không hợp lệ")

    # Version mặc định chỉ System Manager/Administrator đọc được — nhưng ai xem được tài
    # liệu gốc thì cũng được xem lịch sử thay đổi của nó, nên check quyền trên chính
    # doctype/docname gốc (đã tự áp permission_query_conditions + role permission đăng ký
    # sẵn cho doctype này) rồi mới ignore_permissions khi query Version.
    frappe.has_permission(doctype, "read", docname, throw=True)

    meta = frappe.get_meta(doctype)
    versions = frappe.get_list(
        "Version",
        filters={"ref_doctype": doctype, "docname": docname},
        fields=["name", "owner", "creation", "data"],
        order_by="creation desc",
        limit_page_length=0,
        ignore_permissions=True,
    )

    result = []
    for v in versions:
        try:
            data = json.loads(v.data or "{}")
        except Exception:
            continue
        changed = data.get("changed") or []
        if not changed:
            continue  # version chỉ chứa creation info (lần lưu đầu tiên), không có field thay đổi

        # Trả về DANH SÁCH THAY ĐỔI THÔ (fieldname/label tiếng Anh từ schema + giá trị gốc) thay vì
        # ghép sẵn thành chuỗi — để frontend tự dịch label/value sang tiếng Việt bằng các bảng
        # option (DRAIN_INCIDENT_TYPE_OPTIONS, getOptionLabel...) đã có sẵn cho từng doctype, tránh
        # lặp lại các bảng dịch đó ở backend.
        entries = _extract_entries(meta, changed)
        if not entries:
            continue
        result.append({
            "datetime": v.creation,
            "by": get_fullname(v.owner),
            "changes": entries,
        })
    return result


@frappe.whitelist()
def list_change_history(doctype: str = None, date_from: str = None, date_to: str = None,
                         search: str = None, limit: int = 50, offset: int = 0):
    """Nhật ký hoạt động toàn hệ thống — liệt kê thay đổi trên nhiều bản ghi/nhiều doctype
    cùng lúc (khác get_change_history chỉ tra 1 bản ghi). Chỉ admin xem được (không check
    quyền theo từng doc vì đây là view tổng hợp toàn hệ thống, không phải xem 1 tài liệu cụ thể)."""
    _require_admin()

    doctypes = [doctype] if doctype in ALLOWED_DOCTYPES else list(ALLOWED_DOCTYPES)
    filters = [["ref_doctype", "in", doctypes]]
    if date_from:
        filters.append(["creation", ">=", date_from])
    if date_to:
        filters.append(["creation", "<=", date_to])
    if search:
        filters.append(["owner", "like", f"%{search}%"])

    versions = frappe.get_list(
        "Version",
        filters=filters,
        fields=["name", "ref_doctype", "docname", "owner", "creation", "data"],
        order_by="creation desc",
        limit_page_length=int(limit or 50),
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )
    total = frappe.db.count("Version", filters=filters)

    result = []
    for v in versions:
        try:
            data = json.loads(v.data or "{}")
        except Exception:
            continue
        changed = data.get("changed") or []
        if not changed:
            continue
        entries = _extract_entries(frappe.get_meta(v.ref_doctype), changed)
        if not entries:
            continue
        result.append({
            "datetime": v.creation,
            "by": get_fullname(v.owner),
            "doctype": v.ref_doctype,
            "docname": v.docname,
            "changes": entries,
        })
    return {"data": result, "total": total}


@frappe.whitelist()
def list_login_history(status: str = None, search: str = None, date_from: str = None,
                        date_to: str = None, limit: int = 50, offset: int = 0):
    """Lịch sử đăng nhập/đăng xuất — đọc từ Activity Log mà Frappe core tự ghi (auth.py:
    add_authentication_log), không tự lưu log riêng. Chỉ admin xem được."""
    _require_admin()

    filters = [["operation", "in", ["Login", "Logout"]]]
    if status in ("Success", "Failed"):
        filters.append(["status", "=", status])
    if search:
        filters.append(["user", "like", f"%{search}%"])
    if date_from:
        filters.append(["creation", ">=", date_from])
    if date_to:
        filters.append(["creation", "<=", date_to])

    rows = frappe.get_list(
        "Activity Log",
        filters=filters,
        fields=["name", "user", "full_name", "operation", "status", "ip_address", "subject", "creation"],
        order_by="creation desc",
        limit_page_length=int(limit or 50),
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )
    total = frappe.db.count("Activity Log", filters=filters)
    return {"data": rows, "total": total}


def _sid_hash(sid: str) -> str:
    return hashlib.sha256(sid.encode()).hexdigest()


@frappe.whitelist()
def list_online_sessions(search: str = None, limit: int = 50, offset: int = 0):
    """Phiên đăng nhập đang hoạt động — đọc trực tiếp bảng Sessions của Frappe (không có
    log riêng). Không trả sid thô (bí mật, tương đương token đăng nhập) — chỉ trả sid_hash
    để định danh khi cần thu hồi, đúng pattern frappe.core.doctype.user.user.clear_session."""
    _require_admin()

    Sessions = frappe.qb.DocType("Sessions")
    query = frappe.qb.from_(Sessions).select(
        Sessions.user, Sessions.sid, Sessions.ipaddress, Sessions.lastupdate, Sessions.sessiondata
    ).orderby(Sessions.lastupdate, order=frappe.qb.desc)
    if search:
        query = query.where(Sessions.user.like(f"%{search}%"))
    # Bảng Sessions thường nhỏ (vài chục-trăm dòng đang hoạt động) — lọc/phân trang ở
    # Python cho đơn giản, không cần LIMIT/OFFSET ở tầng SQL.
    all_rows = query.run(as_dict=True)

    current_sid = frappe.session.sid
    result = []
    for r in all_rows:
        try:
            data = json.loads(r.sessiondata or "{}")
        except Exception:
            data = {}
        result.append({
            "sid_hash": _sid_hash(r.sid),
            "user": r.user,
            "full_name": get_fullname(r.user),
            "ip_address": r.ipaddress or data.get("session_ip") or "",
            "user_agent": data.get("user_agent") or "",
            "last_active": r.lastupdate,
            "is_current": r.sid == current_sid,
        })

    total = len(result)
    return {"data": result[int(offset or 0):int(offset or 0) + int(limit or 50)], "total": total}


@frappe.whitelist(methods=["POST"])
def revoke_session(sid_hash: str):
    """Đăng xuất từ xa 1 phiên — dùng đúng frappe.sessions.delete_session() mà core dùng
    nội bộ, chỉ bỏ giới hạn 'chỉ tự đăng xuất chính mình' của clear_session() gốc."""
    _require_admin()

    if sid_hash == _sid_hash(frappe.session.sid):
        frappe.throw("Không thể tự đăng xuất phiên hiện tại của chính bạn")

    Sessions = frappe.qb.DocType("Sessions")
    all_sids = frappe.qb.from_(Sessions).select(Sessions.sid, Sessions.user).run(as_dict=True)
    match = next((r for r in all_sids if _sid_hash(r.sid) == sid_hash), None)
    if not match:
        frappe.throw("Phiên đăng nhập không tồn tại hoặc đã hết hạn")

    delete_session(sid=match.sid, reason="Đăng xuất từ xa bởi quản trị viên", user=match.user)
    frappe.db.commit()
    return {"success": True}
