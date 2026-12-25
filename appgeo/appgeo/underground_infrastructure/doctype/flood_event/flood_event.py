import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.status_lock import check_edit_lock, check_delete_lock

# Sự kiện ngập đã rút/đã đóng -> khóa sửa + khóa xóa.
LOCKED_STATUSES = {"Resolved", "Closed"}


class FloodEvent(Document):
    def before_insert(self):
        if not self.event_code:
            self.event_code = generate_drainage_code(
                "FE", "Flood Event", "event_code"
            )

    def before_save(self):
        check_edit_lock(
            self, LOCKED_STATUSES,
            allowed_fields=("status",),
            label="sự kiện ngập",
        )

    def on_trash(self):
        check_delete_lock(self, LOCKED_STATUSES, label="sự kiện ngập")
