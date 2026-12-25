import frappe
from frappe.model.document import Document

from appgeo.streetlight_management import constants as C


class StreetlightInspection(Document):
    def after_insert(self):
        if self.generate_incident:
            self._create_incident()

    def _create_incident(self):
        for row in self.inspection_lights:
            inc = frappe.new_doc("Streetlight Incident")
            inc.incident_code = frappe.generate_hash(length=8).upper()
            inc.incident_date = self.inspection_date
            inc.incident_type = "Inspection Finding"
            inc.severity = "Medium" if self.safety_level == "Needs Attention" else "High"
            inc.area = frappe.db.get_value("Streetlight Asset", row.streetlight_asset, "area")
            inc.status = C.INCIDENT_NEW
            inc.description = (
                f"Phát hiện qua kiểm tra {self.inspection_code}: {self.description or ''}"
            )
            inc.append("incident_lights", {"streetlight_asset": row.streetlight_asset})
            inc.insert(ignore_permissions=True)
