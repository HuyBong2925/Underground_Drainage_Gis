"""My Tasks API cho Streetlight Management.

Trả về Streetlight Work Orders được phân cho user hiện tại,
cùng các thao tác cập nhật + xóa cascade.
"""
import frappe


@frappe.whitelist()
def get_my_tasks(status=None, limit=50, offset=0):
    """Trả về phiếu công việc đèn đường được phân cho user hiện tại."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    full_name = frappe.db.get_value("User", user, "full_name") or ""

    or_conditions = [["assigned_person", "=", user]]
    if full_name:
        or_conditions.append(["assigned_person", "=", full_name])

    extra_filter = {}
    if status:
        extra_filter["status"] = status

    work_orders = frappe.get_all(
        "Streetlight Work Order",
        or_filters=or_conditions,
        filters=extra_filter or None,
        fields=[
            "name", "work_order_code", "plan", "work_type",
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
            f"""SELECT COUNT(*) AS c FROM "tabStreetlight Work Order"
                WHERE (assigned_person = %(u)s OR assigned_person = %(n)s){extra_where}""",
            {"u": user, "n": full_name},
            as_dict=True,
        )
        return rows[0]["c"] if rows else 0

    total_wo = _sql_count()
    in_progress = _sql_count(" AND status = 'Đang thực hiện'")
    completed = _sql_count(" AND status = 'Đã nghiệm thu đạt'")
    overdue_rows = frappe.db.sql(
        """SELECT COUNT(*) AS c FROM "tabStreetlight Work Order"
           WHERE (assigned_person = %(u)s OR assigned_person = %(n)s)
             AND expected_end_date IS NOT NULL
             AND expected_end_date::date < CURRENT_DATE
             AND status NOT IN ('Đã nghiệm thu đạt', 'Nghiệm thu không đạt')""",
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


@frappe.whitelist()
def list_visible_work_orders(status=None, search=None, work_type=None, priority=None, unit=None, limit=50, offset=0):
    """Admin xem toàn bộ, user thường chỉ xem của mình.
    Trả về {data: [...], total: int, can_view_all: bool, user: str}.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    roles = frappe.get_roles(user)
    is_admin = any(r in roles for r in (
        "System Manager", "Streetlight Admin", "Streetlight Manager",
        "Streetlight Dispatcher", "Streetlight Reports", "Streetlight Viewer",
        "Streetlight Acceptance",
    ))

    filters = {}
    or_filters = None
    if not is_admin:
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
        "name", "work_order_code", "plan", "work_type",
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
        "Streetlight Work Order",
        **common_kwargs,
        limit_page_length=0,
    )

    # Lọc theo search trên Python vì Frappe không hỗ trợ OR search trên nhiều field
    if search:
        search_lower = search.lower()
        all_records = [
            r for r in all_records
            if search_lower in (r.get("work_order_code") or "").lower()
            or search_lower in (r.get("plan") or "").lower()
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


@frappe.whitelist()
def get_my_work_order_detail(name):
    """Chi tiết Work Order + child rows."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    wo = frappe.get_doc("Streetlight Work Order", name)

    logs = frappe.get_all(
        "Streetlight Work Log",
        filters={"work_order": name},
        fields=["name", "work_log_code", "log_date", "executor_name",
                "work_result", "progress_percent", "issue_found", "creation"],
        order_by="creation desc",
        limit_page_length=50,
        ignore_permissions=True,
    )
    acceptances = frappe.get_all(
        "Streetlight Acceptance",
        filters={"work_order": name},
        fields=["name", "acceptance_code", "acceptance_date", "accepted_by",
                "acceptance_unit", "acceptance_result", "acceptance_note",
                "rework_required", "rework_note", "creation"],
        order_by="creation desc",
        limit_page_length=50,
        ignore_permissions=True,
    )

    lights = []
    for row in (wo.get("work_order_lights") or []):
        lights.append({
            "streetlight_mapping": row.get("streetlight_mapping"),
            "planned_action": row.get("planned_action"),
            "note": row.get("note"),
        })

    return {
        "name": wo.name,
        "work_order_code": wo.work_order_code,
        "plan": wo.plan,
        "work_type": wo.work_type,
        "assigned_unit": wo.assigned_unit,
        "assigned_person": wo.assigned_person,
        "issued_by": wo.issued_by,
        "issue_date": str(wo.issue_date) if wo.issue_date else None,
        "expected_start_date": str(wo.expected_start_date) if wo.expected_start_date else None,
        "expected_end_date": str(wo.expected_end_date) if wo.expected_end_date else None,
        "priority_level": wo.priority_level,
        "status": wo.status,
        "description": wo.description,
        "lights": lights,
        "logs": logs,
        "acceptances": acceptances,
    }


@frappe.whitelist(methods=["POST"])
def update_work_order(name, payload):
    """Cập nhật Work Order — cho phép assigned user hoặc admin."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    import json as _json
    if isinstance(payload, str):
        payload = _json.loads(payload)

    wo = frappe.get_doc("Streetlight Work Order", name)
    roles = frappe.get_roles(user)
    full_name = frappe.db.get_value("User", user, "full_name") or ""
    is_admin = any(r in roles for r in ("System Manager", "Streetlight Admin", "Streetlight Manager"))
    is_assigned = (wo.assigned_person in (user, full_name))

    if not is_admin and not is_assigned:
        frappe.throw("Bạn không có quyền cập nhật phiếu này", frappe.PermissionError)

    for k, v in (payload or {}).items():
        if hasattr(wo, k):
            setattr(wo, k, v)

    wo.save(ignore_permissions=True)
    frappe.db.commit()
    return wo.as_dict()


@frappe.whitelist(methods=["POST"])
def submit_work_result(work_order, executor_name=None, work_result=None,
                       progress_percent=None, issue_found=None,
                       log_datetime=None):
    """Nộp kết quả công việc → tạo Streetlight Work Log."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    auto_code = f"WL-{frappe.utils.now_datetime().strftime('%Y%m%d%H%M%S')}"

    log = frappe.get_doc({
        "doctype": "Streetlight Work Log",
        "work_log_code": auto_code,
        "work_order": work_order,
        "log_date": log_datetime or frappe.utils.now_datetime(),
        "executor_name": executor_name or user,
        "work_result": work_result,
        "progress_percent": progress_percent,
        "issue_found": issue_found,
    })
    log.insert(ignore_permissions=True)
    frappe.db.commit()
    return {"ok": True, "name": log.name}


@frappe.whitelist(methods=["POST"])
def delete_work_order_cascade(name):
    """Xóa Work Order và các child records liên quan."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    roles = frappe.get_roles(user)
    if not any(r in roles for r in ("System Manager", "Streetlight Admin", "Streetlight Manager")):
        frappe.throw("Bạn không có quyền xóa", frappe.PermissionError)

    # Xóa work logs và acceptances liên quan
    for dt in ("Streetlight Work Log", "Streetlight Acceptance"):
        for rec in frappe.get_all(dt, filters={"work_order": name}, fields=["name"]):
            frappe.delete_doc(dt, rec["name"], ignore_permissions=True)

    frappe.delete_doc("Streetlight Work Order", name, ignore_permissions=True)
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist(methods=["POST"])
def delete_area_cascade(name):
    """Xóa Area và cập nhật các đèn liên quan."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    roles = frappe.get_roles(user)
    if not any(r in roles for r in ("System Manager", "Streetlight Admin")):
        frappe.throw("Bạn không có quyền xóa", frappe.PermissionError)

    # Unlink lights from this area
    frappe.db.sql(
        """UPDATE "tabStreetlight Mapping" SET area = NULL
           WHERE area = %(name)s""",
        {"name": name},
    )
    frappe.delete_doc("Area", name, ignore_permissions=True)
    frappe.db.commit()
    return {"ok": True}
