"""My Tasks API cho Drainage Management.

Trả về Underground Work Orders được phân cho user hiện tại.
"""
import json

import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES
from appgeo.underground_infrastructure.permissions import require_permission, check_infrastructure_access

# Role được quản lý phiếu công việc (giao việc, huỷ...) theo từng loại hạ tầng —
# sinh từ registry; giữ thêm các tên role "Admin" cũ cho DRAINAGE/WATER_SUPPLY
# để tương thích site có sẵn role đó.
_MANAGE_ROLES_BY_TYPE = {
    t["code"]: {f"{t['role_prefix']} Manager", f"{t['role_prefix']} Admin"}
    for t in INFRASTRUCTURE_TYPES
}

# Role được xem TOÀN BỘ phiếu công việc của một phân hệ (không chỉ việc được
# giao đích danh) — Manager/Viewer/Acceptance Officer + các tên role cũ.
_BROAD_ROLES_BY_TYPE = {
    t["code"]: {
        f"{t['role_prefix']} Manager",
        f"{t['role_prefix']} Viewer",
        f"{t['role_prefix']} Acceptance Officer",
        f"{t['role_prefix']} Admin",
        f"{t['role_prefix']} Dispatcher",
        f"{t['role_prefix']} Reports Admin",
        f"{t['role_prefix']} Acceptance Admin",
    }
    for t in INFRASTRUCTURE_TYPES
}


def _can_manage_work_order(user, wo):
    """Manager của phân hệ nào chỉ quản lý phiếu CV phân hệ đó.
    System Manager/App Super Admin quản lý tất cả."""
    roles = set(frappe.get_roles(user))
    if roles & {"System Manager", "App Super Admin"}:
        return True
    manage_roles = _MANAGE_ROLES_BY_TYPE.get(wo.infrastructure_type or "DRAINAGE", set())
    return bool(roles & manage_roles)


@frappe.whitelist()
def get_my_tasks(status=None, limit=50, offset=0):
    """Trả về phiếu công việc thoát nước được phân cho user hiện tại."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    full_name = frappe.db.get_value("User", user, "full_name") or ""

    or_conditions = [["assigned_person", "=", user]]
    if full_name:
        or_conditions.append(["assigned_person", "=", full_name])

    extra_filter = {}
    if status:
        extra_filter["status"] = status

    work_orders = frappe.get_all(
        "Underground Work Order",
        or_filters=or_conditions,
        filters=extra_filter or None,
        fields=[
            "name", "work_order_code", "work_type",
            "assigned_unit", "assigned_person", "issued_by",
            "issue_date", "expected_start_date", "expected_end_date",
            "priority_level", "status", "description",
        ],
        order_by="modified desc",
        limit_page_length=int(limit or 50),
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )

    def _sql_count(extra_where=""):
        rows = frappe.db.sql(
            f"""SELECT COUNT(*) AS c FROM "tabUnderground Work Order"
                WHERE (assigned_person = %(u)s OR assigned_person = %(n)s){extra_where}""",
            {"u": user, "n": full_name},
            as_dict=True,
        )
        return rows[0]["c"] if rows else 0

    total_wo = _sql_count()
    in_progress = _sql_count(" AND status = 'In Progress'")
    completed = _sql_count(" AND status IN ('Accepted Completed', 'Closed')")
    overdue_rows = frappe.db.sql(
        """SELECT COUNT(*) AS c FROM "tabUnderground Work Order"
           WHERE (assigned_person = %(u)s OR assigned_person = %(n)s)
             AND expected_end_date IS NOT NULL
             AND expected_end_date::date < CURRENT_DATE
             AND status NOT IN ('Accepted Completed', 'Closed', 'Cancelled', 'Failed')""",
        {"u": user, "n": full_name},
        as_dict=True,
    )
    overdue = overdue_rows[0]["c"] if overdue_rows else 0

    return {
        "work_orders": work_orders,
        "summary": {
            "total": total_wo,
            "in_progress": in_progress,
            "completed": completed,
            "overdue": overdue,
        },
    }


@frappe.whitelist(methods=["POST"])
def accept_work_order(work_order):
    """Người được giao việc xác nhận tiếp nhận phiếu công việc (New/Assigned -> Accepted)."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    wo = frappe.get_doc("Underground Work Order", work_order)
    full_name = frappe.db.get_value("User", user, "full_name") or ""
    if wo.assigned_person and wo.assigned_person not in (user, full_name):
        if not _can_manage_work_order(user, wo):
            frappe.throw("Bạn không có quyền tiếp nhận phiếu này", frappe.PermissionError)

    if wo.status not in ("New", "Assigned"):
        frappe.throw("Phiếu công việc không ở trạng thái có thể tiếp nhận")

    wo.status = "Accepted"
    wo.save(ignore_permissions=True)
    frappe.db.commit()
    return {"ok": True, "work_order_status": wo.status}


@frappe.whitelist()
def get_my_work_order_detail(name):
    """Chi tiết Work Order + work logs và acceptances."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    wo = frappe.get_doc("Underground Work Order", name)
    full_name = frappe.db.get_value("User", user, "full_name") or ""
    if wo.assigned_person and wo.assigned_person not in (user, full_name):
        if not _can_manage_work_order(user, wo):
            frappe.throw("Bạn không có quyền xem chi tiết phiếu này", frappe.PermissionError)

    logs = frappe.get_all(
        "Drainage Work Log",
        filters={"work_order": name},
        fields=["name", "work_log_code", "log_datetime", "executor_name",
                "action_type", "work_result", "progress_percent", "issue_found", "creation",
                "component_replaced", "sediment_volume_m3", "material_used"],
        order_by="creation desc",
        limit_page_length=50,
        ignore_permissions=True,
    )
    for log in logs:
        log["before_images"] = frappe.get_all(
            "Drainage Work Log Before Image",
            filters={"parent": log["name"]},
            fields=["file_url", "image_label"],
            order_by="idx asc",
            ignore_permissions=True,
        )
        log["after_images"] = frappe.get_all(
            "Drainage Work Log After Image",
            filters={"parent": log["name"]},
            fields=["file_url", "image_label"],
            order_by="idx asc",
            ignore_permissions=True,
        )

    acceptances = frappe.get_all(
        "Drainage Acceptance",
        filters={"work_order": name},
        fields=["name", "acceptance_code", "acceptance_date", "accepted_by",
                "acceptance_unit", "acceptance_result", "acceptance_note",
                "rework_required", "rework_note", "creation"],
        order_by="creation desc",
        limit_page_length=50,
        ignore_permissions=True,
    )
    for acc in acceptances:
        acc["acceptance_images"] = frappe.get_all(
            "Drainage Acceptance Image",
            filters={"parent": acc["name"]},
            fields=["file_url", "image_label"],
            order_by="idx asc",
            ignore_permissions=True,
        )

    drainage_assets = []
    for r in (wo.get("asset_list") or []):
        asset_id = r.get("asset")
        asset_code = frappe.db.get_value("Underground Asset", asset_id, "asset_code") if asset_id else None

        drainage_assets.append({
            "asset": asset_id,
            "asset_code": asset_code,
            "target_component": r.get("target_component"),
            "planned_action": r.get("planned_action"),
            "note": r.get("note"),
            "source_incident": r.get("source_incident"),
            "source_inspection": r.get("source_inspection"),
            "work_status": r.get("work_status"),
        })

    return {
        "name": wo.name,
        "work_order_code": wo.work_order_code,
        "work_type": wo.work_type,
        "assigned_unit": wo.assigned_unit,
        "assigned_person": wo.assigned_person,
        "issued_by": wo.issued_by,
        "issue_date": str(wo.issue_date) if wo.issue_date else None,
        "accepted_date": str(wo.accepted_date) if getattr(wo, "accepted_date", None) else None,
        "expected_start_date": str(wo.expected_start_date) if wo.expected_start_date else None,
        "expected_end_date": str(wo.expected_end_date) if wo.expected_end_date else None,
        "completion_date": str(wo.completion_date) if getattr(wo, "completion_date", None) else None,
        "priority_level": wo.priority_level,
        "status": wo.status,
        "description": wo.description,
        "drainage_assets": drainage_assets,
        "logs": logs,
        "acceptances": acceptances,
    }


@frappe.whitelist()
def get_my_work_order_plan_items(work_order):
    """Danh sách các công việc nhỏ (asset con) thuộc phiếu CV này, để chọn khi nộp
    kết quả. Đọc thẳng asset_list của WO (không còn phụ thuộc Plan Item)."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    wo = frappe.get_doc("Underground Work Order", work_order)
    full_name = frappe.db.get_value("User", user, "full_name") or ""
    if wo.assigned_person and wo.assigned_person not in (user, full_name):
        if not _can_manage_work_order(user, wo):
            frappe.throw("Bạn không có quyền xem phiếu này", frappe.PermissionError)

    items = []
    for row in (wo.asset_list or []):
        asset_id = row.asset
        asset_code = frappe.db.get_value("Underground Asset", asset_id, "asset_code") if asset_id else None

        items.append({
            "asset": asset_id,
            "asset_code": asset_code,
            "planned_action": row.planned_action,
            "target_subtype": None,
            "work_status": row.work_status,
            "priority_level": wo.priority_level,
            "estimated_work_date": wo.expected_end_date,
            "note": row.note,
            "source_incident": row.source_incident,
            "source_inspection": row.source_inspection,
        })

    return {"items": items}


@frappe.whitelist(methods=["POST"])
def submit_work_result(work_order, action_type=None, executor_name=None,
                       execution_team=None, work_result=None,
                       progress_percent=None, issue_found=None,
                       log_datetime=None, before_images=None, after_images=None,
                       completed_assets=None, component_replaced=None,
                       component_replaced_type=None,
                       sediment_volume_m3=None, material_used=None):
    """Nộp kết quả công việc → tạo Drainage Work Log.

    `completed_assets` (list asset name của các công việc nhỏ vừa hoàn thành) được
    dùng để đánh dấu dòng asset_list tương ứng trên chính WO là "Completed" và tự
    tính progress_percent theo tỉ lệ đã hoàn thành/tổng số asset của phiếu CV này.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    wo = frappe.get_doc("Underground Work Order", work_order)
    full_name = frappe.db.get_value("User", user, "full_name") or ""
    if wo.assigned_person and wo.assigned_person not in (user, full_name):
        if not _can_manage_work_order(user, wo):
            frappe.throw("Bạn không có quyền nộp kết quả cho phiếu này", frappe.PermissionError)

    if isinstance(before_images, str):
        try:
            before_images = json.loads(before_images)
        except Exception:
            before_images = []
    if isinstance(after_images, str):
        try:
            after_images = json.loads(after_images)
        except Exception:
            after_images = []
    if isinstance(completed_assets, str):
        try:
            completed_assets = json.loads(completed_assets)
        except Exception:
            completed_assets = []
    completed_assets = set(completed_assets or [])

    # Đánh dấu các asset con đã hoàn thành ngay trên asset_list của WO và tự tính
    # tiến độ theo tỉ lệ đã hoàn thành/tổng số asset của phiếu CV này.
    computed_progress = None
    if wo.asset_list:
        for row in wo.asset_list:
            if row.asset in completed_assets and row.work_status not in ("Completed", "Accepted"):
                frappe.db.set_value(
                    "Underground Work Order Asset", row.name, "work_status", "Completed",
                    update_modified=False,
                )
                row.work_status = "Completed"

        completed_count = sum(1 for row in wo.asset_list if row.work_status in ("Completed", "Accepted"))
        computed_progress = completed_count / len(wo.asset_list) * 100

    final_progress = computed_progress if computed_progress is not None else progress_percent

    auto_code = f"WL-{frappe.utils.now_datetime().strftime('%Y%m%d%H%M%S%f')[:-3]}"

    log = frappe.get_doc({
        "doctype": "Drainage Work Log",
        "work_log_code": auto_code,
        "work_order": work_order,
        "log_datetime": log_datetime or frappe.utils.now_datetime(),
        "executor_name": executor_name or user,
        "execution_team": execution_team,
        "action_type": action_type,
        "work_result": work_result,
        "progress_percent": final_progress,
        "issue_found": issue_found,
        "component_replaced": component_replaced,
        "component_replaced_type": component_replaced_type or "Underground Replaced Component",
        "sediment_volume_m3": float(sediment_volume_m3) if sediment_volume_m3 is not None and str(sediment_volume_m3).strip() != "" else None,
        "material_used": material_used,
    })

    for img in (before_images or []):
        log.append("before_images", {"file_url": img.get("file_url"), "image_label": img.get("image_label")})
    for img in (after_images or []):
        log.append("after_images", {"file_url": img.get("file_url"), "image_label": img.get("image_label")})

    log.insert(ignore_permissions=True)

    wo_update_warning = None
    if final_progress is not None:
        try:
            p = float(final_progress)
        except (TypeError, ValueError):
            p = None
        if p is not None:
            try:
                if p >= 100 and wo.status not in ("Completed Pending Acceptance", "Accepted Completed", "Closed"):
                    wo.status = "Completed Pending Acceptance"
                elif p > 0 and wo.status in ("New", "Assigned", "Accepted"):
                    wo.status = "In Progress"
                # Luồng hệ thống (nộp kết quả thi công) — bypass khóa trạng thái WO.
                wo.flags.ignore_status_lock = True
                wo.save(ignore_permissions=True)
            except Exception:
                # Không nuốt lỗi âm thầm: Work Log đã lưu thành công (dòng trên) nhưng
                # cập nhật trạng thái WO thất bại — ghi Error Log để chẩn đoán, tải lại
                # wo từ DB để response phản ánh đúng trạng thái thật (tránh trả về giá trị
                # trong bộ nhớ chưa được lưu, khiến caller tưởng đã cập nhật thành công).
                frappe.log_error(
                    title="[appgeo] submit_work_result: cập nhật trạng thái Work Order thất bại",
                    message=frappe.get_traceback(),
                )
                wo.reload()
                wo_update_warning = "Đã lưu nhật ký thi công, nhưng cập nhật trạng thái phiếu công việc thất bại — vui lòng kiểm tra lại."

    frappe.db.commit()
    response = {"ok": True, "name": log.name, "work_order_status": wo.status, "progress_percent": final_progress}
    if wo_update_warning:
        response["work_order_update_warning"] = wo_update_warning
    return response


@frappe.whitelist()
def list_visible_work_orders(status=None, search=None, work_type=None, priority=None, unit=None, limit=50, offset=0):
    """Admin xem toàn bộ, user thường chỉ xem của mình.
    Trả về {data: [...], total: int, can_view_all: bool, user: str}.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    roles = set(frappe.get_roles(user))
    full_bypass = bool(roles & {"System Manager", "App Super Admin", "Infrastructure Viewer"})

    # Các loại hạ tầng user được xem toàn bộ phiếu công việc (theo role broad).
    visible_types = [
        code for code, broad_roles in _BROAD_ROLES_BY_TYPE.items()
        if roles & broad_roles
    ]
    is_admin = full_bypass or bool(visible_types)

    filters = {}
    or_filters = None
    if full_bypass or len(visible_types) == len(_BROAD_ROLES_BY_TYPE):
        pass
    elif len(visible_types) == 1:
        filters["infrastructure_type"] = visible_types[0]
    elif visible_types:
        filters["infrastructure_type"] = ["in", visible_types]
    else:
        full_name = frappe.db.get_value("User", user, "full_name") or ""
        or_filters = [["assigned_person", "=", user]]
        if full_name:
            or_filters.append(["assigned_person", "=", full_name])

    if status:
        filters["status"] = status
    if work_type:
        filters["work_type"] = work_type
    if priority:
        filters["priority_level"] = priority
    if unit:
        filters["assigned_unit"] = unit

    fields = [
        "name", "work_order_code", "work_type",
        "assigned_unit", "assigned_person", "issued_by",
        "issue_date", "expected_start_date", "expected_end_date",
        "priority_level", "status", "description",
    ]

    common_kwargs = dict(
        filters=filters or None,
        or_filters=or_filters,
        fields=fields,
        order_by="modified desc",
        ignore_permissions=True,
    )

    # Tổng số (không giới hạn trang) để phân trang
    all_records = frappe.get_all(
        "Underground Work Order",
        **common_kwargs,
        limit_page_length=0,
    )

    # Lọc theo search trên Python vì Frappe không hỗ trợ OR search trên nhiều field
    if search:
        search_lower = search.lower()
        all_records = [
            r for r in all_records
            if search_lower in (r.get("work_order_code") or "").lower()
            or search_lower in (r.get("description") or "").lower()
        ]

    total = len(all_records)
    limit_int = int(limit or 50)
    offset_int = int(offset or 0)
    data = all_records[offset_int: offset_int + limit_int]

    return {
        "data": data,
        "total": total,
        "can_view_all": is_admin,
        "user": user,
    }


@frappe.whitelist(methods=["POST"])
def delete_work_order_cascade(name, force=0):
    """Xóa Work Order và các child records liên quan.
    - force=0: trả về các record liên kết để confirm
    - force=1: thực sự xóa (logs + acceptances) và unlink incidents
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    wo = frappe.get_doc("Underground Work Order", name)
    if not _can_manage_work_order(user, wo):
        frappe.throw("Bạn không có quyền xóa", frappe.PermissionError)

    force_int = int(force or 0)

    if force_int == 0:
        incidents = frappe.get_all(
            "Underground Incident",
            filters={"related_work_order": name},
            fields=["name", "incident_code"],
            ignore_permissions=True,
            limit_page_length=0,
        )
        work_logs_count = frappe.db.count("Drainage Work Log", filters={"work_order": name})
        acceptances = frappe.get_all(
            "Drainage Acceptance",
            filters={"work_order": name},
            fields=["name", "acceptance_code"],
            ignore_permissions=True,
            limit_page_length=0,
        )
        return {
            "ok": False,
            "needs_confirmation": True,
            "linked": {
                "incidents": incidents,
                "work_logs_count": work_logs_count,
                "acceptances": acceptances,
            }
        }

    # force_int == 1: Xóa cascade
    # Xóa Drainage Work Log
    logs_deleted = 0
    for rec in frappe.get_all("Drainage Work Log", filters={"work_order": name}, fields=["name"], limit_page_length=0):
        frappe.delete_doc("Drainage Work Log", rec["name"], ignore_permissions=True)
        logs_deleted += 1

    # Xóa Drainage Acceptance
    acceptances_deleted = 0
    for rec in frappe.get_all("Drainage Acceptance", filters={"work_order": name}, fields=["name"], limit_page_length=0):
        frappe.delete_doc("Drainage Acceptance", rec["name"], ignore_permissions=True)
        acceptances_deleted += 1

    # Unlink Underground Incident
    incidents_to_unlink = frappe.get_all("Underground Incident", filters={"related_work_order": name}, fields=["name"], limit_page_length=0)
    incidents_unlinked = len(incidents_to_unlink)
    for inc in incidents_to_unlink:
        frappe.db.set_value("Underground Incident", inc["name"], "related_work_order", None, update_modified=False)

    frappe.delete_doc("Underground Work Order", name, ignore_permissions=True)
    frappe.db.commit()

    return {
        "ok": True,
        "deleted": {
            "work_order": name,
            "work_logs": logs_deleted,
            "acceptances": acceptances_deleted,
            "incidents_unlinked": incidents_unlinked,
        }
    }


@frappe.whitelist(methods=["POST"])
def delete_area_cascade(name, force=0):
    """Xóa Area và cập nhật (unlink) các record liên quan.
    - force=0: trả về thống kê các record đang liên kết (để confirm)
    - force=1: thực hiện xóa Area và unlink FK trên các doctype liên quan
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    roles = frappe.get_roles(user)
    if not any(r in roles for r in ("System Manager", "Drainage Admin", "Streetlight Admin", "Green Tree Admin")):
        frappe.throw("Bạn không có quyền xóa", frappe.PermissionError)

    force_int = int(force or 0)

    # Thống kê liên kết
    linked = {}
    
    # 1. Underground Work Order (công việc thoát nước)
    dwo_count = frappe.db.count("Underground Work Order", filters={"area": name})
    if dwo_count:
        linked["Underground Work Order"] = dwo_count

    # 3. Streetlight Mapping (đèn đường)
    sm_count = 0
    if frappe.db.exists("DocType", "Streetlight Mapping"):
        sm_count = frappe.db.count("Streetlight Mapping", filters={"area": name})
        if sm_count:
            linked["Streetlight Mapping"] = sm_count

    # 4. Green Tree Mapping (cây xanh)
    gt_count = 0
    if frappe.db.exists("DocType", "Green Tree Mapping"):
        gt_count = frappe.db.count("Green Tree Mapping", filters={"area": name})
        if gt_count:
            linked["Green Tree Mapping"] = gt_count

    # 5. Green Tree Work Order (công việc cây xanh)
    gtwo_count = 0
    if frappe.db.exists("DocType", "Green Tree Work Order"):
        gtwo_count = frappe.db.count("Green Tree Work Order", filters={"area": name})
        if gtwo_count:
            linked["Green Tree Work Order"] = gtwo_count

    # 6. Streetlight Work Order (công việc đèn)
    slwo_count = 0
    if frappe.db.exists("DocType", "Streetlight Work Order"):
        slwo_count = frappe.db.count("Streetlight Work Order", filters={"area": name})
        if slwo_count:
            linked["Streetlight Work Order"] = slwo_count

    if force_int == 0:
        if linked:
            return {
                "ok": False,
                "needs_confirmation": True,
                "linked": linked
            }
        return {
            "ok": True,
            "needs_confirmation": False,
            "linked": {}
        }

    # force_int == 1: Tiến hành gỡ liên kết và xóa Area
    if dwo_count:
        frappe.db.sql('UPDATE "tabUnderground Work Order" SET area = NULL WHERE area = %(name)s', {"name": name})
    
    if sm_count:
        frappe.db.sql('UPDATE "tabStreetlight Mapping" SET area = NULL WHERE area = %(name)s', {"name": name})

    if gt_count:
        frappe.db.sql('UPDATE "tabGreen Tree Mapping" SET area = NULL WHERE area = %(name)s', {"name": name})

    if gtwo_count:
        frappe.db.sql('UPDATE "tabGreen Tree Work Order" SET area = NULL WHERE area = %(name)s', {"name": name})

    if slwo_count:
        frappe.db.sql('UPDATE "tabStreetlight Work Order" SET area = NULL WHERE area = %(name)s', {"name": name})

    frappe.delete_doc("Area", name, ignore_permissions=True)
    frappe.db.commit()

    return {
        "ok": True,
        "unlinked": linked
    }


@frappe.whitelist()
def get_source_assignment_overview(source_type, source_name):
    """Cho biết mỗi tài sản của 1 Sự cố/Phiếu kiểm tra đang được Work Order nào/ai
    phụ trách — thay cho get_plan_assignment_overview() (đã bỏ cùng Plan). Dùng ở
    trang tạo Work Order để tránh giao trùng tài sản cho nhiều người.
    Trả về map {asset_name: {work_order, work_order_code, assigned_person, assigned_unit, status}}.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    require_permission("tasks:my")

    source_doctype = "Underground Incident" if source_type == "incident" else "Underground Inspection"
    if not frappe.db.exists(source_doctype, source_name):
        frappe.throw(f"Không tìm thấy {source_doctype} '{source_name}'")
    source_doc = frappe.get_doc(source_doctype, source_name)
    # "tasks:my" được cấp cho MỌI user đã đăng nhập — chặn thêm theo loại hạ tầng để
    # user chỉ có quyền 1 loại (vd ELECTRIC_CABLE) không tra cứu được nguồn của loại khác.
    check_infrastructure_access(source_doc.infrastructure_type)

    source_field = "source_incident" if source_type == "incident" else "source_inspection"
    from appgeo.underground_infrastructure.doctype.underground_work_order.underground_work_order import (
        get_work_order_names_for_source,
    )
    wo_names = get_work_order_names_for_source(source_field, source_name)
    if not wo_names:
        return {"assignments": {}}

    work_orders = frappe.get_all(
        "Underground Work Order",
        filters={"name": ["in", wo_names], "status": ["!=", "Cancelled"]},
        fields=["name", "work_order_code", "assigned_person", "assigned_unit", "status"],
        ignore_permissions=True,
    )

    assignments = {}
    for wo_row in work_orders:
        asset_rows = frappe.get_all(
            "Underground Work Order Asset",
            filters={"parent": wo_row.name},
            fields=["asset", "work_status", "source_incident", "source_inspection"],
            ignore_permissions=True,
        )
        for row in asset_rows:
            if not row.asset:
                continue
            # WO tạo từ nhiều nguồn (trang tạo thủ công): nếu dòng asset này có gắn
            # source riêng, chỉ tính vào overview khi khớp đúng nguồn đang hỏi.
            row_source = row.source_incident if source_type == "incident" else row.source_inspection
            if (row.source_incident or row.source_inspection) and row_source != source_name:
                continue
            assignments[row.asset] = {
                "work_order": wo_row.name,
                "work_order_code": wo_row.work_order_code,
                "assigned_person": wo_row.assigned_person,
                "assigned_unit": wo_row.assigned_unit,
                "status": row.work_status or "Assigned",
            }

    return {"assignments": assignments}



