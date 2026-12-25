import frappe
from frappe.model.document import Document

from appgeo.streetlight_management import constants as C


class StreetlightAcceptance(Document):
    def on_update(self):
        if not self.work_order or not self.acceptance_result:
            return

        is_pass = self.acceptance_result in C.PASS_RESULTS

        if is_pass:
            self._handle_pass()
        else:
            self._handle_fail()

    def _handle_pass(self):
        frappe.db.set_value('Streetlight Work Order', self.work_order, 'status', C.WO_ACCEPTED)

        plan_name = frappe.db.get_value('Streetlight Work Order', self.work_order, 'plan')
        if plan_name:
            frappe.db.set_value('Streetlight Plan', plan_name, 'status', C.PLAN_COMPLETED)

            plan = frappe.get_doc('Streetlight Plan', plan_name)
            for row in (getattr(plan, "related_incidents", None) or []):
                if row.incident:
                    frappe.db.set_value('Streetlight Incident', row.incident, 'status', C.INCIDENT_RESOLVED)
            for row in (getattr(plan, "related_inspections", None) or []):
                if row.inspection:
                    frappe.db.set_value('Streetlight Inspection', row.inspection, 'status', C.INSPECTION_RESOLVED)

    def _handle_fail(self):
        frappe.db.set_value('Streetlight Work Order', self.work_order, 'status', C.WO_FAILED)

        # Reset tiến độ tất cả nhật ký thi công về 0%
        work_logs = frappe.get_all(
            'Streetlight Work Log',
            filters={'work_order': self.work_order},
            fields=['name']
        )
        for log in work_logs:
            frappe.db.set_value('Streetlight Work Log', log.name, 'progress_percent', 0)
