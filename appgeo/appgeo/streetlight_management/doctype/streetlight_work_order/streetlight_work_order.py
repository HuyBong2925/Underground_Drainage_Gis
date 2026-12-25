import frappe
from frappe.model.document import Document

from appgeo.streetlight_management import constants as C


class StreetlightWorkOrder(Document):
    def after_insert(self):
        if not self.plan:
            return

        plan_status = frappe.db.get_value('Streetlight Plan', self.plan, 'status')
        if plan_status != C.PLAN_APPROVED:
            return

        # Kế hoạch đã duyệt → chuyển sang đang xử lý
        frappe.db.set_value('Streetlight Plan', self.plan, 'status', C.PLAN_IN_PROGRESS)

        plan = frappe.get_doc('Streetlight Plan', self.plan)

        # Sự cố / Phiếu kiểm tra của kế hoạch → đã phân công
        for row in (getattr(plan, "related_incidents", None) or []):
            if row.incident:
                frappe.db.set_value('Streetlight Incident', row.incident, 'status', C.INCIDENT_ASSIGNED)

        for row in (getattr(plan, "related_inspections", None) or []):
            if row.inspection:
                frappe.db.set_value('Streetlight Inspection', row.inspection, 'status', C.INSPECTION_ASSIGNED)
