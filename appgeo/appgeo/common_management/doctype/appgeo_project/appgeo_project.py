import frappe
from frappe.model.document import Document


class AppGeoProject(Document):
    def validate(self):
        if self.expected_start_date and self.expected_end_date:
            if self.expected_start_date > self.expected_end_date:
                frappe.throw("Ngày kết thúc phải sau ngày bắt đầu")
