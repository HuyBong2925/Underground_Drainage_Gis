import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.status_lock import check_owner_lock, check_owner_delete_lock


class DrainagePumpOperationLog(Document):
    def before_insert(self):
        if not self.log_code:
            self.log_code = generate_drainage_code(
                "PL", "Drainage Pump Operation Log", "log_code"
            )

    def before_save(self):
        check_owner_lock(self, label="nhật ký vận hành bơm")

    def on_trash(self):
        check_owner_delete_lock(self, label="nhật ký vận hành bơm")
