import json
import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.utils import generate_drainage_code
from appgeo.underground_infrastructure.status_lock import (
    check_edit_lock,
    check_delete_lock,
    check_owner_lock,
    check_owner_delete_lock,
)

# Phiếu kiểm tra đã xử lý/đã đóng -> khóa sửa + khóa xóa.
LOCKED_STATUSES = {"Resolved", "Closed"}


class UndergroundInspection(Document):
    def before_insert(self):
        if not self.inspection_code:
            self.inspection_code = generate_drainage_code(
                "KT", "Underground Inspection", "inspection_code"
            )

    def on_trash(self):
        check_delete_lock(self, LOCKED_STATUSES, label="phiếu kiểm tra")
        check_owner_delete_lock(self, label="phiếu kiểm tra")

    def before_save(self):
        check_edit_lock(
            self, LOCKED_STATUSES,
            allowed_fields=("status", "inspection_details"),
            label="phiếu kiểm tra",
        )
        check_owner_lock(self, label="phiếu kiểm tra")
        if not self.infrastructure_type:
            self.infrastructure_type = "DRAINAGE"

        # Synchronize static fields to/from JSON details for Drainage inspections to maintain backward compatibility
        if self.infrastructure_type == "DRAINAGE":
            details = {}
            if self.inspection_details:
                try:
                    details = json.loads(self.inspection_details) if isinstance(self.inspection_details, str) else self.inspection_details
                except Exception:
                    details = {}

            # Sync from static columns to JSON
            static_fields = [
                "flow_velocity_ms", "measured_flow_m3s", "water_level_m", 
                "rainfall_prior_24h_mm", "sediment_depth_cm", "sediment_fill_percent", 
                "blockage_percent", "blockage_type"
            ]
            for field in static_fields:
                val = getattr(self, field, None)
                if val is not None:
                    details[field] = val
            self.inspection_details = json.dumps(details, ensure_ascii=False)

            # Sync from JSON back to static columns for SQL reporting compatibility
            for field in static_fields:
                if field in details:
                    setattr(self, field, details[field])


def get_permission_query_conditions(user=None):
    from appgeo.underground_infrastructure.permissions import get_permission_query_conditions_asset

    return get_permission_query_conditions_asset(user)

