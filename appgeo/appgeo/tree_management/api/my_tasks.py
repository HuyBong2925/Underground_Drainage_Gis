"""
"My Tasks" API for Tree Management - returns Green Tree Work Orders
assigned to the current user.
"""
import json

import frappe


@frappe.whitelist()
def get_my_tasks(status=None, limit=50, offset=0):
    """Trả về phiếu công việc cây xanh được phân cho user hiện tại.

    Match assigned_person bằng cả 2 cách (đối phó dữ liệu legacy):
      - = User.name (email)     — chuẩn
      - = User.full_name        — legacy text-based assignment
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    full_name = frappe.db.get_value("User", user, "full_name") or ""

    # Build OR filter
    or_conditions = [["assigned_person", "=", user]]
    if full_name:
        or_conditions.append(["assigned_person", "=", full_name])

    extra_filter = {}
    if status:
        extra_filter["status"] = status

    work_orders = frappe.get_all(
        "Green Tree Work Order",
        or_filters=or_conditions,
        filters=extra_filter or None,
        fields=[
            "name", "work_order_code", "plan", "plan_name", "work_type",
            "area", "assigned_unit", "assigned_person", "issued_by",
            "issue_date", "expected_start_date", "expected_end_date",
            "priority_level", "status", "description",
        ],
        order_by="modified desc",
        limit_page_length=int(limit or 50),
        limit_start=int(offset or 0),
        ignore_permissions=True,
    )

    # Stats summary
    def _sql_count(extra_where=""):
        rows = frappe.db.sql(
            f"""SELECT COUNT(*) AS c FROM "tabGreen Tree Work Order"
                WHERE (assigned_person = %(u)s OR assigned_person = %(n)s){extra_where}""",
            {"u": user, "n": full_name},
            as_dict=True,
        )
        return rows[0]["c"] if rows else 0

    total_wo = _sql_count()
    in_progress = _sql_count(" AND status = 'In Progress'")
    completed = _sql_count(" AND status IN ('Accepted Completed', 'Closed')")
    overdue_rows = frappe.db.sql(
        """SELECT COUNT(*) AS c FROM "tabGreen Tree Work Order"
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


@frappe.whitelist()
def get_my_work_order_detail(name):
    """Lấy chi tiết Work Order + child rows (trees, logs, acceptances)."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    wo = frappe.get_doc("Green Tree Work Order", name)

    logs = frappe.get_all(
        "Green Tree Work Log",
        filters={"work_order": name},
        fields=["name", "work_log_code", "log_datetime", "executor_name",
                "action_type", "work_result", "progress_percent", "issue_found", "creation"],
        order_by="creation desc",
        limit_page_length=50,
        ignore_permissions=True,
    )
    acceptances = frappe.get_all(
        "Green Tree Acceptance",
        filters={"work_order": name},
        fields=["name", "acceptance_code", "acceptance_date", "accepted_by",
                "acceptance_unit", "acceptance_result", "acceptance_note",
                "rework_required", "rework_note", "creation"],
        order_by="creation desc",
        limit_page_length=50,
        ignore_permissions=True,
    )
    return {
        "name": wo.name,
        "work_order_code": wo.work_order_code,
        "plan": wo.plan,
        "plan_name": wo.plan_name,
        "work_type": wo.work_type,
        "area": wo.area,
        "assigned_unit": wo.assigned_unit,
        "assigned_person": wo.assigned_person,
        "issued_by": wo.issued_by,
        "issue_date": str(wo.issue_date) if wo.issue_date else None,
        "expected_start_date": str(wo.expected_start_date) if wo.expected_start_date else None,
        "expected_end_date": str(wo.expected_end_date) if wo.expected_end_date else None,
        "completion_date": str(wo.completion_date) if getattr(wo, "completion_date", None) else None,
        "priority_level": wo.priority_level,
        "status": wo.status,
        "description": wo.description,
        "trees": [
            {
                "tree_mapping": r.get("tree_mapping"),
                "tree_code": r.get("tree_code"),
                "planned_action": r.get("planned_action"),
                "note": r.get("note"),
            } for r in (wo.get("work_order_trees") or [])
        ],
        "logs": logs,
        "acceptances": acceptances,
    }


@frappe.whitelist()
def submit_work_result(work_order, action_type=None, executor_name=None,
                       execution_team=None, work_result=None,
                       progress_percent=None, issue_found=None,
                       log_datetime=None, before_images=None, after_images=None):
    """User được giao việc nộp kết quả công việc → tạo Green Tree Work Log."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    wo = frappe.get_doc("Green Tree Work Order", work_order)
    if wo.assigned_person and wo.assigned_person != user:
        roles = frappe.get_roles(user)
        if not any(r in roles for r in ("System Manager", "Green Tree Admin", "Green Tree Manager")):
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

    executor_user = user
    if executor_name and frappe.db.exists("User", executor_name):
        executor_user = executor_name

    enriched_result = work_result or ""
    prefix_parts = []
    if action_type:
        prefix_parts.append(f"[{action_type}]")
    if execution_team:
        prefix_parts.append(f"(Đội: {execution_team})")
    if prefix_parts:
        enriched_result = " ".join(prefix_parts) + (" " + enriched_result if enriched_result else "")

    auto_code = f"WL-{frappe.utils.now_datetime().strftime('%Y%m%d%H%M%S%f')[:-3]}"

    log = frappe.get_doc({
        "doctype": "Green Tree Work Log",
        "work_log_code": auto_code,
        "work_order": work_order,
        "log_datetime": (log_datetime or frappe.utils.now_datetime()),
        "executor_name": executor_user,
        "work_result": enriched_result,
        "progress_percent": progress_percent,
        "issue_found": issue_found,
    })

    for img in (before_images or []):
        log.append("before_images", {"file_url": img.get("file_url"), "image_label": img.get("image_label")})
    for img in (after_images or []):
        log.append("after_images", {"file_url": img.get("file_url"), "image_label": img.get("image_label")})

    log.insert(ignore_permissions=True)

    if progress_percent is not None:
        try:
            p = float(progress_percent)
            if p >= 100 and wo.status not in ("Completed Pending Acceptance", "Accepted Completed", "Closed"):
                wo.status = "Completed Pending Acceptance"
            elif p > 0 and wo.status in ("New", "Assigned"):
                wo.status = "In Progress"
            wo.save(ignore_permissions=True)
        except Exception:
            pass

    frappe.db.commit()
    return {"ok": True, "name": log.name, "work_order_status": wo.status}
