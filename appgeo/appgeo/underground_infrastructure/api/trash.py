"""Thùng rác / khôi phục dữ liệu xóa nhầm — đọc từ DocType "Deleted Document" mà Frappe
tự động ghi mỗi khi frappe.delete_doc(...) chạy (trừ khi delete_permanently=True — không
có chỗ nào trong appgeo dùng cờ này), chứ không tự lưu log xóa riêng.
"""
import json

import frappe
from frappe.utils import get_fullname

from appgeo.underground_infrastructure.api.audit import ALLOWED_DOCTYPES, _STRUCTURED_FIELDTYPES
from appgeo.underground_infrastructure.api.users import _require_admin

TRASH_DOCTYPES = ALLOWED_DOCTYPES | {"Drainage Work Log"}

# Field hay dùng làm "tên hiển thị" thay vì docname dạng hash — khớp cách các trang chi
# tiết đã tự resolve incident_code/work_order_code... (xem incidents/[id]/page.tsx).
_PREVIEW_FIELD_CANDIDATES = [
    "incident_code", "work_order_code", "acceptance_code",
    "inspection_code", "asset_code", "gis_id", "title",
]


def _preview_label(deleted_name, data_json):
    try:
        data = json.loads(data_json or "{}")
    except Exception:
        return deleted_name
    for field in _PREVIEW_FIELD_CANDIDATES:
        value = data.get(field)
        if value:
            return value
    return deleted_name


# Field nội bộ Frappe không có ý nghĩa nghiệp vụ — bỏ qua khi hiển thị chi tiết bản ghi
# đã xóa (giống cách các trang chi tiết ẩn field hệ thống, không phải field người dùng nhập).
_META_FIELD_SKIP = {
    "name", "owner", "creation", "modified", "modified_by", "docstatus", "idx",
    "doctype", "_user_tags", "_comments", "_assign", "_liked_by",
    "parent", "parentfield", "parenttype",
}


def _field_entries(doctype, data):
    """Danh sách field/label/value của bản ghi đã xóa, dùng cho màn xem chi tiết trước khi
    khôi phục — trả về THÔ (label tiếng Anh từ schema, value gốc), frontend tự dịch sang
    tiếng Việt bằng các bảng option đã có sẵn, giống cách get_change_history đang làm."""
    meta = frappe.get_meta(doctype)
    entries = []
    for fieldname, value in data.items():
        if fieldname in _META_FIELD_SKIP or fieldname.startswith("_"):
            continue
        if value in (None, "", [], {}):
            continue
        if isinstance(value, (list, dict)):
            continue  # bảng con — bỏ qua ở màn xem nhanh, không cần thiết cho v1
        field_meta = meta.get_field(fieldname)
        fieldtype = field_meta.fieldtype if field_meta else None
        if fieldtype in _STRUCTURED_FIELDTYPES:
            continue  # JSON/Text dài — hiển thị JSON thô không có ý nghĩa ở màn xem nhanh này
        label = meta.get_label(fieldname) or fieldname
        entries.append({"fieldname": fieldname, "label": label, "value": value})
    return entries


@frappe.whitelist()
def list_deleted(doctype: str = None, date_from: str = None, date_to: str = None,
                  limit: int = 50, offset: int = 0):
    _require_admin()

    doctypes = [doctype] if doctype in TRASH_DOCTYPES else list(TRASH_DOCTYPES)
    filters = [["deleted_doctype", "in", doctypes], ["restored", "!=", 1]]
    if date_from:
        filters.append(["creation", ">=", date_from])
    if date_to:
        filters.append(["creation", "<=", date_to])

    rows = frappe.get_list(
        "Deleted Document",
        filters=filters,
        fields=["name", "deleted_doctype", "deleted_name", "owner", "creation", "data"],
        order_by="creation desc",
        limit_page_length=int(limit or 50),
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )
    total = frappe.db.count("Deleted Document", filters=filters)

    result = [{
        "name": r.name,
        "doctype": r.deleted_doctype,
        "docname": r.deleted_name,
        "by": get_fullname(r.owner),
        "datetime": r.creation,
        "preview_label": _preview_label(r.deleted_name, r.data),
    } for r in rows]
    return {"data": result, "total": total}


@frappe.whitelist()
def get_deleted_detail(name: str):
    """Xem trước toàn bộ nội dung 1 bản ghi trong Thùng rác trước khi khôi phục."""
    _require_admin()

    dd = frappe.get_doc("Deleted Document", name)
    if dd.deleted_doctype not in TRASH_DOCTYPES:
        frappe.throw("Không thể xem loại dữ liệu này")

    try:
        data = json.loads(dd.data or "{}")
    except Exception:
        data = {}

    return {
        "name": dd.name,
        "doctype": dd.deleted_doctype,
        "docname": dd.deleted_name,
        "by": get_fullname(dd.owner),
        "datetime": dd.creation,
        "fields": _field_entries(dd.deleted_doctype, data),
    }


def _restore_work_order_children(old_wo_name, new_wo_name):
    """Khôi phục Nhật ký thi công + Nghiệm thu bị cascade-delete cùng Work Order (xem
    delete_work_order_cascade ở my_tasks.py), và nối lại Sự cố -> Work Order đã bị gỡ
    liên kết lúc xóa. Field link trỏ sang TÊN MỚI vì autoname=hash không giữ tên cũ."""
    restored = []
    for child_doctype in ("Drainage Work Log", "Drainage Acceptance"):
        children = frappe.get_all(
            "Deleted Document",
            filters={"deleted_doctype": child_doctype, "restored": ["!=", 1]},
            fields=["name", "data"],
            limit_page_length=0,
            ignore_permissions=True,
        )
        for cd in children:
            try:
                payload = json.loads(cd.data)
            except Exception:
                continue
            if payload.get("work_order") != old_wo_name:
                continue
            payload["work_order"] = new_wo_name
            child_doc = frappe.get_doc(payload)
            child_doc.insert(ignore_permissions=True)
            frappe.db.set_value("Deleted Document", cd.name, {"restored": 1, "new_name": child_doc.name})
            restored.append({"doctype": child_doctype, "name": child_doc.name})

    # Nối lại related_work_order trên Sự cố — tra trong Version history (ai từng bị đổi
    # related_work_order từ old_wo_name -> None đúng lúc cascade-delete), vì giá trị cũ
    # không còn ở bảng sống nữa sau khi bị gỡ.
    versions = frappe.get_all(
        "Version",
        filters={"ref_doctype": "Underground Incident"},
        fields=["docname", "data"],
        limit_page_length=0,
        ignore_permissions=True,
    )
    for v in versions:
        try:
            changed = json.loads(v.data or "{}").get("changed") or []
        except Exception:
            continue
        for entry in changed:
            if (isinstance(entry, (list, tuple)) and len(entry) >= 3
                    and entry[0] == "related_work_order" and entry[1] == old_wo_name):
                frappe.db.set_value(
                    "Underground Incident", v.docname, "related_work_order",
                    new_wo_name, update_modified=False,
                )
                restored.append({"doctype": "Underground Incident", "name": v.docname, "relinked": True})
                break
    return restored


@frappe.whitelist(methods=["POST"])
def restore_deleted(name: str):
    _require_admin()

    dd = frappe.get_doc("Deleted Document", name)
    if dd.deleted_doctype not in TRASH_DOCTYPES:
        frappe.throw("Không thể khôi phục loại dữ liệu này")

    old_name = dd.deleted_name
    restored_doc = frappe.get_doc(json.loads(dd.data))
    restored_doc.insert(ignore_permissions=True)  # autoname=hash -> Frappe sinh tên MỚI
    new_name = restored_doc.name
    frappe.db.set_value("Deleted Document", name, {"restored": 1, "new_name": new_name})

    restored_children = []
    if dd.deleted_doctype == "Underground Work Order":
        restored_children = _restore_work_order_children(old_name, new_name)

    frappe.db.commit()
    return {"name": new_name, "restored_children": restored_children}
