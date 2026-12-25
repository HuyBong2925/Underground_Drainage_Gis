import frappe
from frappe.model.document import Document

# Các giá trị result_name được coi là "đạt"
PASS_RESULTS = {'Pass', 'Conditional Pass'}


class GreenTreeAcceptance(Document):
    def on_update(self):
        if not self.work_order or not self.acceptance_result:
            return

        is_pass = self.acceptance_result in PASS_RESULTS

        if is_pass:
            self._handle_pass()
        else:
            self._handle_fail()

    def _handle_pass(self):
        frappe.db.set_value('Green Tree Work Order', self.work_order, 'status', 'Accepted Completed')

        plan_name = frappe.db.get_value('Green Tree Work Order', self.work_order, 'plan')
        if plan_name:
            frappe.db.set_value('Green Tree Plan', plan_name, 'plan_status', 'Completed')

            plan = frappe.get_doc('Green Tree Plan', plan_name)
            for row in (plan.related_incidents or []):
                if row.incident:
                    frappe.db.set_value('Green Tree Incident', row.incident, 'status', 'Resolved')
            for row in (plan.related_inspections or []):
                if row.inspection:
                    frappe.db.set_value('Green Tree Inspection', row.inspection, 'status', 'Resolved')

    def _handle_fail(self):
        frappe.db.set_value('Green Tree Work Order', self.work_order, 'status', 'Failed')

        # Reset tiến độ tất cả nhật ký thi công về 0%
        work_logs = frappe.get_all(
            'Green Tree Work Log',
            filters={'work_order': self.work_order},
            fields=['name']
        )
        for log in work_logs:
            frappe.db.set_value('Green Tree Work Log', log.name, 'progress_percent', 0)
