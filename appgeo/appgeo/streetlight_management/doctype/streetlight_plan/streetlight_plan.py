import frappe
from frappe.model.document import Document

from appgeo.streetlight_management import constants as C


class StreetlightPlan(Document):
    def on_update(self):
        self._update_linked_incident_inspection_status()

    def _update_linked_incident_inspection_status(self):
        """Khi gắn Sự cố / Phiếu kiểm tra vào kế hoạch, chuyển những cái còn
        'Mới tiếp nhận' sang 'Đã lên kế hoạch'."""
        for row in (getattr(self, "related_incidents", None) or []):
            if row.incident:
                current = frappe.db.get_value('Streetlight Incident', row.incident, 'status')
                if current == C.INCIDENT_NEW:
                    frappe.db.set_value('Streetlight Incident', row.incident, 'status', C.INCIDENT_PLANNED)

        for row in (getattr(self, "related_inspections", None) or []):
            if row.inspection:
                current = frappe.db.get_value('Streetlight Inspection', row.inspection, 'status')
                if current == C.INSPECTION_NEW:
                    frappe.db.set_value('Streetlight Inspection', row.inspection, 'status', C.INSPECTION_PLANNED)


@frappe.whitelist()
def approve_plan(plan_name: str) -> dict:
    doc = frappe.get_doc('Streetlight Plan', plan_name)
    if doc.status != C.PLAN_PENDING:
        frappe.throw(f'Chỉ có thể duyệt kế hoạch ở trạng thái "{C.PLAN_PENDING}". Trạng thái hiện tại: {doc.status}')
    frappe.db.set_value('Streetlight Plan', plan_name, 'status', C.PLAN_APPROVED)
    return {'success': True, 'status': C.PLAN_APPROVED}
