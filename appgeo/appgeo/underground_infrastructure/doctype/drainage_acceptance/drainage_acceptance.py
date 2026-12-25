
import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.status_lock import _can_bypass, check_owner_lock, check_owner_delete_lock


PASS_RESULTS = {"Pass", "Conditional Pass"}


class DrainageAcceptance(Document):
    def before_insert(self):
        if not self.acceptance_code:
            self.acceptance_code = generate_drainage_code(
                "NT", "Drainage Acceptance", "acceptance_code"
            )

    def _work_order_terminal(self):
        """Trạng thái WO ĐỌC TỪ DB (trước khi on_update của chính biên bản này
        đẩy WO sang terminal) — nhờ đó lần save chốt kết quả không tự khóa mình."""
        from appgeo.underground_infrastructure.doctype.underground_work_order.underground_work_order import (
            TERMINAL_WO_STATUSES,
        )
        if not self.work_order:
            return False
        wo_status = frappe.db.get_value("Underground Work Order", self.work_order, "status")
        return wo_status in TERMINAL_WO_STATUSES

    def before_save(self):
        if self.is_new() or self.flags.get("ignore_status_lock") or _can_bypass():
            return
        if self._work_order_terminal():
            frappe.throw(
                "Không thể chỉnh sửa biên bản nghiệm thu — phiếu công việc liên "
                "quan đã nghiệm thu xong/đã đóng."
            )
        check_owner_lock(self, label="biên bản nghiệm thu")

    def on_trash(self):
        if self.flags.get("ignore_status_lock") or _can_bypass():
            return
        check_owner_delete_lock(self, label="biên bản nghiệm thu")
        if self._work_order_terminal():
            frappe.throw(
                "Không thể xóa biên bản nghiệm thu — phiếu công việc liên quan "
                "đã nghiệm thu xong/đã đóng."
            )

    def on_update(self):
        if not self.work_order or not self.acceptance_result:
            return

        result_label = str(self.acceptance_result).lower()
        is_pass = (
            self.acceptance_result in PASS_RESULTS
            or "đạt" in result_label
            or "pass" in result_label
        ) and "không đạt" not in result_label and "fail" not in result_label

        if is_pass:
            self._handle_pass()
        else:
            self._handle_fail()

    def _handle_pass(self):
        next_status = "Closed" if self.close_work_order else "Accepted Completed"
        wo = frappe.get_doc("Underground Work Order", self.work_order)
        wo.status = next_status
        # Luồng hệ thống (nghiệm thu chốt WO) — không áp khóa trạng thái của WO.
        wo.flags.ignore_status_lock = True
        # wo.save() trigger on_update() -> _auto_resolve_source(): nếu WO có
        # source_incident/source_inspection (luồng mới) và mọi WO anh em cùng
        # nguồn đã xong, tự chuyển Incident/Inspection nguồn sang Resolved.
        wo.save(ignore_permissions=True)

        self._notify_work_order_person(
            wo,
            title="Phiếu công việc đã nghiệm thu đạt",
            message=f"Phiếu công việc {wo.work_order_code} đã nghiệm thu đạt.",
        )

    def _handle_fail(self):
        wo = frappe.get_doc("Underground Work Order", self.work_order)
        wo.status = "Assigned" if wo.assigned_person else "New"
        
        # Reset all assets' work_status back to Assigned or Not Assigned so they can be reworked
        target_asset_status = "Assigned" if wo.assigned_person else "Not Assigned"
        for row in wo.asset_list or []:
            row.work_status = target_asset_status
            frappe.db.set_value("Underground Work Order Asset", row.name, "work_status", target_asset_status, update_modified=False)

        # Luồng hệ thống (nghiệm thu không đạt, reset WO + asset) — bypass khóa.
        wo.flags.ignore_status_lock = True
        wo.save(ignore_permissions=True)

        # Reset tiến độ tất cả nhật ký thi công về 0%
        work_logs = frappe.get_all(
            "Drainage Work Log",
            filters={"work_order": self.work_order},
            fields=["name"]
        )
        for log in work_logs:
            frappe.db.set_value("Drainage Work Log", log.name, "progress_percent", 0)

        message = f"Phiếu công việc {wo.work_order_code} nghiệm thu không đạt, cần làm lại."
        if self.rework_note:
            message += f" Lý do: {self.rework_note}"
        self._notify_work_order_person(wo, title="Nghiệm thu không đạt — cần làm lại", message=message)

    def _notify_work_order_person(self, wo, title, message):
        if not wo.assigned_person or not frappe.db.exists("User", wo.assigned_person):
            return
        from appgeo.dataplatform__manager.api.notifications import push_notification
        push_notification(
            recipient=wo.assigned_person,
            title=title,
            message=message,
            notif_type="acceptance",
            ref_doctype="Underground Work Order",
            ref_name=wo.name,
            ref_label=wo.work_order_code,
            source_app="drainage",
        )

