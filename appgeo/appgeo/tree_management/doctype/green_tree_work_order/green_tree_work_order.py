import frappe
from frappe.model.document import Document


class GreenTreeWorkOrder(Document):
    def after_insert(self):
        if not self.plan:
            return

        plan_status = frappe.db.get_value('Green Tree Plan', self.plan, 'plan_status')
        if plan_status != 'Approved':
            return

        frappe.db.set_value('Green Tree Plan', self.plan, 'plan_status', 'In Progress')

        plan = frappe.get_doc('Green Tree Plan', self.plan)

        for row in (plan.related_incidents or []):
            if row.incident:
                frappe.db.set_value('Green Tree Incident', row.incident, 'status', 'Assigned')

        for row in (plan.related_inspections or []):
            if row.inspection:
                frappe.db.set_value('Green Tree Inspection', row.inspection, 'status', 'Assigned')
