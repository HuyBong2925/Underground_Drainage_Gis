import json
import frappe
from frappe.model.document import Document
from frappe.utils import now_datetime
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.status_lock import (
    check_edit_lock,
    check_delete_lock,
    check_owner_lock,
    check_owner_delete_lock,
)

RESOLVED_STATUSES = {"Resolved", "Closed"}

# Sự cố đã xử lý/đã đóng/đã hủy -> khóa sửa + khóa xóa.
LOCKED_STATUSES = {"Resolved", "Closed", "Cancelled"}


class UndergroundIncident(Document):
    def before_insert(self):
        if not self.incident_code:
            self.incident_code = generate_drainage_code(
                "DI", "Underground Incident", "incident_code"
            )

    def on_trash(self):
        check_delete_lock(self, LOCKED_STATUSES, label="sự cố")
        check_owner_delete_lock(self, label="sự cố")

    def before_save(self):
        check_edit_lock(
            self, LOCKED_STATUSES,
            allowed_fields=("status", "resolved_datetime", "incident_details"),
            label="sự cố",
        )
        check_owner_lock(self, label="sự cố")
        if not self.infrastructure_type:
            self.infrastructure_type = "DRAINAGE"

        # Tự động điền "Thời gian giải quyết" khi trạng thái vừa chuyển sang
        # Resolved/Closed mà chưa có giá trị — người dùng vẫn có thể tự sửa tay
        # sau đó (chỉ set khi resolved_datetime đang trống, không ghi đè).
        previous_status = self.get_doc_before_save().status if not self.is_new() and self.get_doc_before_save() else None
        if self.status in RESOLVED_STATUSES and not self.resolved_datetime:
            self.resolved_datetime = now_datetime()
        elif self.status not in RESOLVED_STATUSES and previous_status in RESOLVED_STATUSES:
            # Trạng thái bị mở lại (vd Resolved -> In Progress): xoá mốc giải quyết cũ
            # để không hiển thị sai lệch, cho phép hệ thống tự điền lại lần sau.
            self.resolved_datetime = None

        # Synchronize static fields to/from JSON details for Drainage incidents to maintain backward compatibility
        if self.infrastructure_type == "DRAINAGE":
            details = {}
            if self.incident_details:
                try:
                    details = json.loads(self.incident_details) if isinstance(self.incident_details, str) else self.incident_details
                except Exception:
                    details = {}

            # Sync from static columns to JSON
            if self.flooding_depth_cm is not None:
                details["flooding_depth_cm"] = self.flooding_depth_cm
            if self.flooding_area_m2 is not None:
                details["flooding_area_m2"] = self.flooding_area_m2
            self.incident_details = json.dumps(details, ensure_ascii=False)

            # Sync from JSON back to static columns for SQL reporting compatibility
            if "flooding_depth_cm" in details:
                self.flooding_depth_cm = details["flooding_depth_cm"]
            if "flooding_area_m2" in details:
                self.flooding_area_m2 = details["flooding_area_m2"]


def get_permission_query_conditions(user=None):
    from appgeo.underground_infrastructure.permissions import get_permission_query_conditions_asset

    return get_permission_query_conditions_asset(user)

