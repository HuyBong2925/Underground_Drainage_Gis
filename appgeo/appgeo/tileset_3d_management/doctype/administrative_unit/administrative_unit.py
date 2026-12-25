# Copyright (c) 2026, dthub and contributors
# For license information, please see license.txt

import frappe
import json
from frappe.model.document import Document

class AdministrativeUnit(Document):
    def onload(self):
        """
        Hook này chạy khi form được load lên giao diện.
        Truy vấn ngược từ cột geom (PostGIS) ra dạng GeoJSON để hiển thị lên UI.
        """
        if self.name:
            result = frappe.db.sql("""
                SELECT ST_AsGeoJSON(geom) 
                FROM "tabAdministrative Unit" 
                WHERE name = %s
            """, self.name)
            
            if result and result[0][0]:
                # Gán dữ liệu vào trường ảo để Frappe hiển thị lên bản đồ
                self.geojson_data = result[0][0]

    def on_update(self):
        """
        Hook này chạy sau khi record được lưu.
        Chỉ cập nhật vào cột PostGIS, raw data sẽ tự động bị huỷ (không lưu) vì là is_virtual=1.
        """
        self.update_postgis_geom()

    def update_postgis_geom(self):
        if not self.geojson_data:
            # Nếu người dùng xoá dữ liệu trên UI, ta cũng set null cho cột geom
            frappe.db.sql("""
                UPDATE "tabAdministrative Unit" SET geom = NULL WHERE name = %s
            """, self.name)
            return

        try:
            geo_data = json.loads(self.geojson_data)
            
            # Bóc tách phần hình học (Geometry)
            geometry_dict = None
            if geo_data.get('type') == 'FeatureCollection' and geo_data.get('features'):
                geometry_dict = geo_data['features'][0].get('geometry')
            elif geo_data.get('type') == 'Feature':
                geometry_dict = geo_data.get('geometry')
            elif geo_data.get('type') in ['Point', 'Polygon', 'MultiPolygon', 'LineString']:
                geometry_dict = geo_data

            if geometry_dict:
                geom_json_str = json.dumps(geometry_dict)
                frappe.db.sql("""
                    UPDATE "tabAdministrative Unit"
                    SET geom = ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)
                    WHERE name = %s
                """, (geom_json_str, self.name))

        except Exception as e:
            frappe.log_error(f"Lỗi parse GeoJSON Administrative Unit {self.name}", str(e))