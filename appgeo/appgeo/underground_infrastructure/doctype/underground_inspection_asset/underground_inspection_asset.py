import frappe
from frappe.model.document import Document


class UndergroundInspectionAsset(Document):
    def onload(self):
        if getattr(self, "asset", None):
            self.drainage_asset = self.asset
            self.water_supply_asset = self.asset

    def before_save(self):
        if not getattr(self, "asset", None):
            self.asset = getattr(self, "drainage_asset", None) or getattr(self, "water_supply_asset", None)
