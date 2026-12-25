import frappe
from frappe.model.document import Document

from appgeo.streetlight_management import constants as C


class StreetlightWorkLog(Document):
    def on_update(self):
        if not self.work_order:
            return

        progress = self.progress_percent or 0

        if progress >= 100:
            new_status = C.WO_PENDING_ACCEPTANCE
        else:
            new_status = C.WO_IN_PROGRESS

        current_status = frappe.db.get_value('Streetlight Work Order', self.work_order, 'status')

        # Không hạ cấp trạng thái nếu đã ở trạng thái cao hơn
        non_downgradeable = {C.WO_ACCEPTED, C.WO_PENDING_ACCEPTANCE}
        if current_status in non_downgradeable and new_status == C.WO_IN_PROGRESS:
            return

        frappe.db.set_value('Streetlight Work Order', self.work_order, 'status', new_status)
