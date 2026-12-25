# -*- coding: utf-8 -*-
"""Scheduler tasks cho Underground Infrastructure — cảnh báo phiếu công việc sắp/đã quá hạn."""
import frappe
from frappe.utils import nowdate, add_days, getdate

TERMINAL_STATUSES = ("Accepted Completed", "Closed", "Cancelled", "Failed")
UPCOMING_WINDOW_DAYS = 2


def _resolve_user(value):
	"""assigned_person/issued_by có thể lưu user id hoặc full_name (dữ liệu cũ không đồng nhất)."""
	if not value:
		return None
	if frappe.db.exists("User", value):
		return value
	return frappe.db.get_value("User", {"full_name": value}, "name")


def check_work_order_deadlines():
	"""Chạy hằng ngày: cảnh báo phiếu công việc sắp đến hạn (trong 2 ngày) hoặc đã quá hạn.
	Mỗi phiếu chỉ được thông báo 1 lần cho mỗi giai đoạn (Upcoming -> Overdue) để tránh spam,
	nhờ field deadline_notified_stage (reset về rỗng khi expected_end_date đổi, xem before_save)."""
	from appgeo.dataplatform__manager.api.notifications import push_notification

	today = getdate(nowdate())
	upcoming_threshold = add_days(today, UPCOMING_WINDOW_DAYS)

	rows = frappe.db.sql(
		"""
		SELECT name, work_order_code, assigned_person, issued_by, expected_end_date,
		       deadline_notified_stage
		FROM "tabUnderground Work Order"
		WHERE expected_end_date IS NOT NULL
		  AND status NOT IN %(terminal)s
		  AND DATE(expected_end_date) <= %(upcoming_threshold)s
		""",
		{"terminal": TERMINAL_STATUSES, "upcoming_threshold": upcoming_threshold},
		as_dict=True,
	)

	for row in rows:
		due_date = getdate(row.expected_end_date)
		is_overdue = due_date < today
		stage = "Overdue" if is_overdue else "Upcoming"

		if row.deadline_notified_stage == stage:
			continue
		if stage == "Upcoming" and row.deadline_notified_stage == "Overdue":
			continue

		recipient = _resolve_user(row.assigned_person) or _resolve_user(row.issued_by)
		if not recipient:
			continue

		if stage == "Overdue":
			title = "Phiếu công việc đã quá hạn"
			message = f"Phiếu công việc {row.work_order_code} đã quá hạn hoàn thành ({due_date})."
		else:
			title = "Phiếu công việc sắp đến hạn"
			message = f"Phiếu công việc {row.work_order_code} sắp đến hạn hoàn thành ({due_date})."

		push_notification(
			recipient=recipient,
			title=title,
			message=message,
			notif_type="status",
			ref_doctype="Underground Work Order",
			ref_name=row.name,
			ref_label=row.work_order_code,
			source_app="drainage",
		)

		frappe.db.set_value(
			"Underground Work Order", row.name, "deadline_notified_stage", stage,
			update_modified=False,
		)

	frappe.db.commit()
