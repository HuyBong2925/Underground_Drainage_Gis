import frappe


def execute():
    # 1. tabUnderground Incident Asset
    try:
        frappe.db.sql("""
            UPDATE `tabUnderground Incident Asset`
            SET asset = COALESCE(drainage_asset, water_supply_asset)
            WHERE asset IS NULL OR asset = ''
        """)
    except Exception as e:
        frappe.log_error(str(e), "Migration patch: tabUnderground Incident Asset failed")

    # 2. tabUnderground Inspection Asset
    try:
        frappe.db.sql("""
            UPDATE `tabUnderground Inspection Asset`
            SET asset = COALESCE(drainage_asset, water_supply_asset)
            WHERE asset IS NULL OR asset = ''
        """)
    except Exception as e:
        frappe.log_error(str(e), "Migration patch: tabUnderground Inspection Asset failed")

    # 3. tabUnderground Plan Item
    try:
        frappe.db.sql("""
            UPDATE `tabUnderground Plan Item`
            SET asset = COALESCE(drainage_asset, water_supply_asset)
            WHERE asset IS NULL OR asset = ''
        """)
    except Exception as e:
        frappe.log_error(str(e), "Migration patch: tabUnderground Plan Item failed")

    # 4. tabUnderground Work Order Asset
    try:
        frappe.db.sql("""
            UPDATE `tabUnderground Work Order Asset`
            SET asset = COALESCE(drainage_asset, water_supply_asset)
            WHERE asset IS NULL OR asset = ''
        """)
    except Exception as e:
        frappe.log_error(str(e), "Migration patch: tabUnderground Work Order Asset failed")

    frappe.db.commit()
