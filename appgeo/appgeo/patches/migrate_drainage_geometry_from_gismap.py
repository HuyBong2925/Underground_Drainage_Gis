import json
import frappe
import requests

EXTERNAL_API_BASE = "https://gismap.dthub.cloud"
BATCH_SIZE = 200


def execute():
    """Kéo geometry thật của Drainage Asset từ gismap.dthub.cloud về cột PostGIS local (geom)
    một lần duy nhất, trước khi cắt hẳn phụ thuộc vào dịch vụ ngoài. Idempotent: chỉ xử lý
    asset có gis_id và geom còn NULL.
    """
    assets = frappe.db.sql("""
        SELECT name, gis_id FROM "tabDrainage Asset"
        WHERE gis_id IS NOT NULL AND gis_id != '' AND geom IS NULL
    """, as_dict=True)

    if not assets:
        return

    migrated = 0
    for i in range(0, len(assets), BATCH_SIZE):
        chunk = assets[i:i + BATCH_SIZE]
        ids = [a["gis_id"] for a in chunk]

        try:
            res = requests.post(
                f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-geometry-by-list-id",
                json={"ids": ids},
                timeout=60,
            )
            data = res.json()
        except Exception as e:
            frappe.log_error(f"migrate_drainage_geometry_from_gismap batch failed: {e}",
                              "Drainage Geometry Migration")
            continue

        geometry_map = {
            item.get("id"): item.get("geometry")
            for item in data.get("result", [])
            if item.get("id") and item.get("geometry")
        }

        for asset in chunk:
            geometry = geometry_map.get(asset["gis_id"])
            if not geometry:
                continue
            frappe.db.sql("""
                UPDATE "tabDrainage Asset"
                SET geom = ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)
                WHERE name = %s
            """, (json.dumps(geometry), asset["name"]))
            migrated += 1

    frappe.db.commit()
    frappe.logger("appgeo").info(
        f"migrate_drainage_geometry_from_gismap: migrated {migrated}/{len(assets)} Drainage Asset geometry"
    )
