import frappe


def execute():
    """Thêm cột PostGIS geom cho Underground Asset (DocType gộp chung Drainage Asset +
    Water Supply Asset) — mirror add_postgis_geometry_column.py.
    """
    frappe.db.sql('ALTER TABLE "tabUnderground Asset" ADD COLUMN IF NOT EXISTS geom geometry(Geometry,4326)')
    frappe.db.sql('CREATE INDEX IF NOT EXISTS idx_underground_asset_geom ON "tabUnderground Asset" USING GIST (geom)')
    frappe.db.commit()
