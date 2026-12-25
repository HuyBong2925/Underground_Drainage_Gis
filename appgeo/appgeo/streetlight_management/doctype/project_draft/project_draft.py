import frappe
from frappe.model.document import Document


class ProjectDraft(Document):
    def validate(self):
        if self.trees_count and self.trees_count < 0:
            frappe.throw("Trees count cannot be negative")

    def before_save(self):
        # Only allow editing if status is DRAFT
        if not self.is_new() and self.get_db_value("status") != "DRAFT":
            if self.status == self.get_db_value("status"):
                frappe.throw("Cannot edit a project that is not in DRAFT status")
