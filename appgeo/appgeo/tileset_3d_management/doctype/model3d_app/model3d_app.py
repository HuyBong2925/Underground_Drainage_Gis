import frappe
import json
from frappe.model.document import Document
from appgeo.tileset_3d_management.api.service.tileset_service import remove_model_from_tileset
class Model3DApp(Document):
    def onload(self):
        if self.name:
            result = frappe.db.sql("""SELECT ST_AsGeoJSON(geom) FROM "tabModel3D App" WHERE name = %s""", self.name)
            if result and result[0][0]:
                self.model_location = result[0][0]

    def validate(self):
        if self.source == 'dthub' and not self.model_3d_file:
            frappe.throw("Bắt buộc phải tải lên Model 3D File (.glb/.gltf) đối với nguồn dữ liệu từ dthub.")

    def on_update(self):
        # 1. Cập nhật tọa độ từ ô nhập liệu vào Cột PostGIS trong DB
        self.update_postgis_geom()
        
        # 2. Đẩy vào Background Queue để tạo/cập nhật Tileset JSON
        if self.source == 'dthub':
            frappe.enqueue(
                'appgeo.tileset_3d_management.api.service.tileset_service.generate_tileset_for_model',
                model_id=self.name,
                app_name=self.app_name,
                queue='long',
                enqueue_after_commit=True # Đảm bảo DB commit xong xuôi (kể cả lệnh update PostGIS bên trên) mới chạy Job
            )

    def on_trash(self):
        # Dọn dẹp cấu hình trong tileset.json TRƯỚC KHI record bị xóa khỏi DB
        if self.source == 'dthub':
            try:
                # Xử lý đồng bộ, nếu lỗi sẽ quăng exception và chặn lệnh xóa DB
                remove_model_from_tileset(self.name)
            except Exception as e:
                frappe.log_error(title=f"Lỗi xóa Tileset Model {self.name}", message=frappe.get_traceback())
                frappe.throw(f"Không thể xóa cấu hình model trong file tileset.json. Lỗi: {str(e)}")

    def update_postgis_geom(self):
        # Vì model_location là trường ảo (virtual), nó sẽ mang giá trị None 
        # nếu request không cố tình gửi lên. Do đó, nếu nó rỗng, ta bỏ qua không làm gì cả
        # để tránh việc ghi đè NULL làm mất dữ liệu tọa độ cũ (Partial Update).
        if not self.model_location:
            return
        
        if self.model_location in ("", "{}", "null"):
            frappe.db.sql("""UPDATE "tabModel3D App" SET geom = NULL WHERE name = %s""", self.name)
            return

        try:
            geo_data = self.model_location
            while isinstance(geo_data, str):
                try:
                    parsed = json.loads(geo_data)
                    if parsed == geo_data:
                        break
                    geo_data = parsed
                except Exception:
                    break

            if not isinstance(geo_data, dict):
                frappe.throw(f"Dữ liệu bản đồ không hợp lệ. Mong đợi JSON Object, nhưng nhận được: {type(geo_data).__name__}")
                
            geometry_only = None
            
            if geo_data.get("type") == "FeatureCollection" and geo_data.get("features"):
                geometry_only = geo_data["features"][0].get("geometry")
            elif geo_data.get("type") == "Feature":
                geometry_only = geo_data.get("geometry")
            elif geo_data.get("type") in ["Point", "LineString", "Polygon", "MultiPoint", "MultiLineString", "MultiPolygon"]:
                geometry_only = geo_data
                
            if not geometry_only:
                frappe.throw("Không tìm thấy dữ liệu Geometry hợp lệ trong bản đồ.")

            geometry_str_for_sql = json.dumps(geometry_only)

            frappe.db.sql("""
                UPDATE "tabModel3D App" 
                SET geom = ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326) 
                WHERE name = %s
            """, (geometry_str_for_sql, self.name))
            
        except Exception as e:
            frappe.log_error(title=f"Lỗi update PostGIS Geom - {self.name}", message=str(e))
            frappe.throw(f"Lỗi khi cập nhật tọa độ hình học: {str(e)}")