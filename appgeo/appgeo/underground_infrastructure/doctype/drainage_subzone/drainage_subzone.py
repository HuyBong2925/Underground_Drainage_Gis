import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.boundary_utils import apply_boundary_fields, write_boundary_history


class DrainageSubzone(Document):
    def validate(self):
        if not self.catchment_zone:
            frappe.throw("Catchment Zone is required")

        if self.catchment_zone:
            parent = frappe.get_doc("Catchment Zone", self.catchment_zone)
            if not self.area_code:
                self.area_code = parent.area_code
            if not self.management_units_id:
                self.management_units_id = parent.management_units_id

        apply_boundary_fields(self)

    def on_update(self):
        write_boundary_history(self)

    def on_trash(self):
        if frappe.db.exists("Underground Asset", {"drainage_subzone": self.name, "is_active": 1, "infrastructure_type": "DRAINAGE"}):
            frappe.throw("Cannot delete Drainage Subzone while active Drainage Assets still reference it")
