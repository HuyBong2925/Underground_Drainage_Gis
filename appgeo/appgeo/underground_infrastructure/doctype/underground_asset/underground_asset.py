import frappe
import json
from frappe.model.document import Document


class UndergroundAsset(Document):
    def onload(self):
        """Đọc cột PostGIS geom ra field ảo geojson_data để hiển thị lên UI/API."""
        if self.name:
            result = frappe.db.sql("""
                SELECT ST_AsGeoJSON(geom)
                FROM "tabUnderground Asset"
                WHERE name = %s
            """, self.name)

            if result and result[0][0]:
                self.geojson_data = result[0][0]

    def on_update(self):
        """Ghi field ảo geojson_data vào cột PostGIS geom (geojson_data không lưu vì is_virtual=1)."""
        self.update_postgis_geom()

    def update_postgis_geom(self):
        if not self.geojson_data:
            frappe.db.sql("""
                UPDATE "tabUnderground Asset" SET geom = NULL WHERE name = %s
            """, self.name)
            return

        try:
            geo_data = json.loads(self.geojson_data) if isinstance(self.geojson_data, str) else self.geojson_data

            geometry_dict = None
            if geo_data.get('type') == 'FeatureCollection' and geo_data.get('features'):
                geometry_dict = geo_data['features'][0].get('geometry')
            elif geo_data.get('type') == 'Feature':
                geometry_dict = geo_data.get('geometry')
            elif geo_data.get('type') in ['Point', 'Polygon', 'MultiPolygon', 'LineString', 'MultiLineString', 'MultiPoint']:
                geometry_dict = geo_data

            if geometry_dict:
                geom_json_str = json.dumps(geometry_dict)
                frappe.db.sql("""
                    UPDATE "tabUnderground Asset"
                    SET geom = ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)
                    WHERE name = %s
                """, (geom_json_str, self.name))

        except Exception as e:
            frappe.log_error(f"Lỗi parse GeoJSON Underground Asset {self.name}", str(e))
