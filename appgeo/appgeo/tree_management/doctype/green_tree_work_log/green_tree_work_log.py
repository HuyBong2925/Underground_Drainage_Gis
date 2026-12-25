import frappe
from frappe.model.document import Document


class GreenTreeWorkLog(Document):
    def on_update(self):
        if not self.work_order:
            return

        progress = self.progress_percent or 0

        if progress >= 100:
            new_status = 'Completed Pending Acceptance'
        else:
            new_status = 'In Progress'

        current_status = frappe.db.get_value('Green Tree Work Order', self.work_order, 'status')

        # Không hạ cấp trạng thái nếu đã ở trạng thái cao hơn
        non_downgradeable = {'Accepted Completed', 'Completed Pending Acceptance'}
        if current_status in non_downgradeable and new_status == 'In Progress':
            return

        frappe.db.set_value('Green Tree Work Order', self.work_order, 'status', new_status)
