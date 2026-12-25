import frappe
from frappe.model.document import Document


class GreenTreePlan(Document):
    def on_update(self):
        self._update_linked_incident_inspection_status()

    def _update_linked_incident_inspection_status(self):
        for row in (self.related_incidents or []):
            if row.incident:
                current = frappe.db.get_value('Green Tree Incident', row.incident, 'status')
                if current == 'New':
                    frappe.db.set_value('Green Tree Incident', row.incident, 'status', 'Planned')

        for row in (self.related_inspections or []):
            if row.inspection:
                current = frappe.db.get_value('Green Tree Inspection', row.inspection, 'status')
                if current == 'New':
                    frappe.db.set_value('Green Tree Inspection', row.inspection, 'status', 'Planned')


@frappe.whitelist()
def approve_plan(plan_name: str) -> dict:
    doc = frappe.get_doc('Green Tree Plan', plan_name)
    if doc.plan_status != 'Pending Approval':
        frappe.throw(f'Chỉ có thể duyệt kế hoạch ở trạng thái "Chờ duyệt". Trạng thái hiện tại: {doc.plan_status}')
    frappe.db.set_value('Green Tree Plan', plan_name, 'plan_status', 'Approved')
    return {'success': True, 'plan_status': 'Approved'}
