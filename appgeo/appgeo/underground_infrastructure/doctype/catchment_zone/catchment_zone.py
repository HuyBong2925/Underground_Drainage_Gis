import frappe
from frappe.model.document import Document
from appgeo.underground_infrastructure.boundary_utils import apply_boundary_fields, write_boundary_history


class CatchmentZone(Document):
    def validate(self):
        apply_boundary_fields(self)

    def on_update(self):
        write_boundary_history(self)

    def on_trash(self):
        if frappe.db.exists("Drainage Subzone", {"catchment_zone": self.name, "is_active": 1}):
            frappe.throw("Cannot delete Catchment Zone while active Drainage Subzones still reference it")
        if frappe.db.exists("Underground Asset", {"catchment_zone": self.name, "is_active": 1, "infrastructure_type": "DRAINAGE"}):
            frappe.throw("Cannot delete Catchment Zone while active Drainage Assets still reference it")
