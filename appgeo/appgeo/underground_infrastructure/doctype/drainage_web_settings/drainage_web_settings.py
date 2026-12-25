# -*- coding: utf-8 -*-
import frappe
from frappe.model.document import Document


class DrainageWebSettings(Document):
	def validate(self):
		if self.default_map_lat is not None and not (-90 <= self.default_map_lat <= 90):
			frappe.throw("Vĩ độ (lat) phải trong khoảng -90 đến 90")
		if self.default_map_lng is not None and not (-180 <= self.default_map_lng <= 180):
			frappe.throw("Kinh độ (lng) phải trong khoảng -180 đến 180")
		if self.default_map_zoom is not None and not (1 <= self.default_map_zoom <= 22):
			frappe.throw("Mức zoom bản đồ phải trong khoảng 1 đến 22")
