import frappe


def execute():
    """Thêm cột `properties` (JSON) cho Underground Asset một lần khi migrate.
    Trước đây lệnh ALTER TABLE IF NOT EXISTS này chạy trên mỗi request tại
    api/asset_proxy.py (get_asset/create_asset/update_asset), gây lock schema
    không cần thiết dưới tải cao. Chuyển sang patch chạy một lần duy nhất.
    """
    frappe.db.sql('ALTER TABLE "tabUnderground Asset" ADD COLUMN IF NOT EXISTS properties JSON;')
    frappe.db.commit()
