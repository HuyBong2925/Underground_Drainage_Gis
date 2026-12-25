import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.status_lock import _can_bypass, check_owner_lock, check_owner_delete_lock


class DrainageWorkLog(Document):
    def before_insert(self):
        if not self.work_log_code:
            self.work_log_code = generate_drainage_code(
                "WL", "Drainage Work Log", "work_log_code"
            )

    def _work_order_terminal(self):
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
                "Không thể chỉnh sửa nhật ký thi công — phiếu công việc liên "
                "quan đã nghiệm thu xong/đã đóng."
            )
        check_owner_lock(self, label="nhật ký thi công")

    def on_trash(self):
        if self.flags.get("ignore_status_lock") or _can_bypass():
            return
        check_owner_delete_lock(self, label="nhật ký thi công")
        if self._work_order_terminal():
            frappe.throw(
                "Không thể xóa nhật ký thi công — phiếu công việc liên quan đã "
                "nghiệm thu xong/đã đóng."
            )
