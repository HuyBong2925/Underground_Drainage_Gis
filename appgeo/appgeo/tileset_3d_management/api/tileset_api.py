# Copyright (c) 2026, dthub and contributors
# For license information, please see license.txt

import json
import frappe
from frappe import _

# from dthub_3dtileset.api.service.tileset_service import get_s3_client
from appgeo.tileset_3d_management.api.service.tileset_service import get_s3_client

@frappe.whitelist(allow_guest=False)
def upload_model_to_s3(app_name: str):
    """
    API 1: Upload trực tiếp file 3D (.glb/.gltf) lên bucket S3.
    Yêu cầu request dạng multipart/form-data với trường 'file'.
    Trả về URL đầy đủ của file trên S3.
    """
    if not frappe.request or not getattr(frappe.request, "files", None):
        return {"status": "error", "message": "Không tìm thấy file đính kèm trong request."}

    uploaded_file = frappe.request.files.get("file")
    if not uploaded_file:
        return {"status": "error", "message": "Tham số 'file' bị trống."}

    try:
        # Lấy client S3 và tên bucket từ cấu hình
        s3_client, bucket_name = get_s3_client()
        
        # Lấy filename
        file_name = uploaded_file.filename
        # Đảm bảo filename an toàn để dùng làm key trên S3
        safe_filename = file_name.replace(" ", "_").replace("/", "_")
        s3_key = f"models/{app_name}/{safe_filename}"
        
        # Upload thẳng luồng dữ liệu (stream) lên S3
        s3_client.upload_fileobj(
            uploaded_file.stream, 
            bucket_name, 
            s3_key,
            ExtraArgs={'ContentType': uploaded_file.content_type}
        )
        
        # Ghép URL trả về cho Client
        endpoint_url = s3_client.meta.endpoint_url
        file_url = f"{endpoint_url}/{bucket_name}/{s3_key}"
        
        return {
            "status": "ok",
            "message": "Upload file lên S3 thành công.",
            "file_url": file_url
        }

    except Exception as e:
        frappe.log_error(title=f"Lỗi Upload S3 ({app_name})", message=frappe.get_traceback())
        return {"status": "error", "message": str(e)}

@frappe.whitelist(allow_guest=False)
def create_model(
    app_name: str,
    model_name: str,
    model_location: str = None,
    source: str = "dthub",
    id_osm: str = None,
    external_link: str = None,
    asset_data: str = None,
    scale: float = None,
    bearing: float = None,
    elevation: float = None,
    model_3d_file: str = None,
    is_default: bool = False,
):
    """
    Whitelisted API tổng quát để tạo mới một bản ghi Model3D App.

    Tham số:
        app_name        : Tên ứng dụng chứa model.
        model_name      : Tên hiển thị của model.
        model_location  : Chuỗi GeoJSON mô tả vị trí (có thể None khi is_default=True).
        source          : Nguồn dữ liệu ("dthub" hoặc "ion").
        id_osm          : ID OpenStreetMap tương ứng (tùy chọn).
        external_link   : Đường dẫn ngoài liên quan (tùy chọn).
        asset_data      : JSON metadata bổ sung (tùy chọn).
        scale           : Hệ số tỉ lệ của model (tùy chọn).
        bearing         : Góc xoay theo phương vị (tùy chọn).
        elevation       : Độ cao (tùy chọn).
        model_3d_file   : Đường dẫn file 3D đã upload (tùy chọn).
        is_default      : Nếu True, dùng cấu hình mặc định từ frappe.conf
                          thay vì upload file.

    Trả về:
        dict: { "status": "ok", "model_id": "<UUID>" }
    """

    # ------------------------------------------------------------------ #
    # Bước 1 – Xử lý logic is_default                                     #
    # ------------------------------------------------------------------ #
    if frappe.utils.cint(is_default):
        # Lấy đường dẫn file model mặc định từ frappe.conf.
        # Cấu hình này được khai báo trong site_config.json:
        # "default_model_3d_file": "/files/default_model.glb"
        default_file = getattr(frappe.conf, "default_model_3d_file", None)
        if not default_file:
            frappe.throw(
                _("Chưa cấu hình 'default_model_3d_file' trong site_config.json."),
                exc=frappe.ValidationError,
            )

        model_3d_file = default_file

        # Chỉ gán các properties nếu user không truyền vào, giữ nguyên location
        scale = scale
        bearing = bearing
        elevation = elevation

    # ------------------------------------------------------------------ #
    # Bước 2 – Xây dựng dict dữ liệu để tạo Document                     #
    # ------------------------------------------------------------------ #
    data = {
        "doctype": "Model3D App",
        "app_name": app_name,
        "model_name": model_name,
        "model_location": model_location,
        "source": source,
        "id_osm": id_osm,
        "external_link": external_link,
        "asset_data": asset_data,
        "scale": scale,
        "bearing": bearing,
        "elevation": elevation,
        "model_3d_file": model_3d_file,
        # Trạng thái đồng bộ mặc định: PENDING – sẽ cập nhật sau khi
        # Background Job hoàn thành.
        "sync_status": "PENDING",
    }

    # ------------------------------------------------------------------ #
    # Bước 3 – Chèn bản ghi vào CSDL                                     #
    # ------------------------------------------------------------------ #
    try:
        doc = frappe.get_doc(data)

        # ignore_permissions=False để đảm bảo Frappe kiểm tra quyền hạn
        # của người dùng đang gọi API.
        doc.insert(ignore_permissions=False)
        frappe.logger().info(f"Model3D App created with ID: {doc.name}")

    except Exception as exc:
        frappe.log_error(
            title=f"create_model – Lỗi insert Model3D App ({app_name})",
            message=frappe.get_traceback(),
        )
        raise exc

    # ------------------------------------------------------------------ #
    # Bước 4 – Trả về phản hồi thành công                                #
    # ------------------------------------------------------------------ #
    return {
        "status": "ok",
        "message": _("Tạo Model3D App thành công. Đang xử lý Tileset ở nền."),
        "model_id": doc.name,
    }
    
@frappe.whitelist(allow_guest=False)
def update_model(model_id: str, **kwargs):
    """
    API cập nhật bản ghi Model3D App.
    Các thay đổi sẽ tự động kích hoạt hook `on_update` để tính toán lại tọa độ 
    và đưa vào hàng đợi tạo Tileset.
    """
    try:
        doc = frappe.get_doc("Model3D App", model_id)

        # Vì model_location là trường virtual, get_doc() sẽ không tự load dữ liệu.
        # Nếu payload request không có model_location, ta phải tự nạp lại từ DB (geom)
        # để tránh việc on_update -> update_postgis_geom gán nhầm geom = NULL.
        if "model_location" not in kwargs or kwargs["model_location"] is None:
            existing_geom = frappe.db.sql(
                """SELECT ST_AsGeoJSON(geom) FROM "tabModel3D App" WHERE name = %s""", 
                model_id
            )
            if existing_geom and existing_geom[0][0]:
                doc.model_location = existing_geom[0][0]
        # ------------------------------
        
        # Danh sách các trường được phép cập nhật
        allowed_fields = [
            "model_name", "model_location", "source",
            "id_osm", "external_link", "asset_data", "scale",
            "bearing", "elevation", "model_3d_file"
        ]
        
        updated = False
        for field in allowed_fields:
            if field in kwargs and kwargs[field] is not None:
                val = kwargs[field]
                # Đảm bảo model_location là string hoặc dict hợp lệ
                if field == "model_location" and isinstance(val, str):
                    try:
                        val = json.loads(val)
                    except ValueError:
                        pass # Để Frappe tự throw validation error nếu JSON sai
                
                doc.set(field, val)
                updated = True
                
        if updated:
            # Reset trạng thái về PENDING để chờ Job chạy lại
            doc.sync_status = "PENDING"
            # save() sẽ kích hoạt validate() và on_update()
            doc.save(ignore_permissions=False)
            
            return {
                "status": "ok",
                "message": _("Cập nhật thành công. Đang xử lý tileset."),
                "model_id": doc.name
            }
            
        return {"status": "ok", "message": "Không có dữ liệu mới để cập nhật."}

    except frappe.DoesNotExistError:
        return {"status": "error", "message": f"Không tìm thấy model với ID: {model_id}"}
    except Exception as e:
        frappe.log_error(title=f"Lỗi update Model {model_id}", message=frappe.get_traceback())
        return {"status": "error", "message": str(e)}

@frappe.whitelist(allow_guest=False)
def delete_model(model_id: str):
    """
    API xóa bản ghi Model3D App.
    Lệnh xóa sẽ kích hoạt hook `on_trash` -> tự động xóa node trong tileset.json trước.
    """
    try:
        # ignore_permissions=False để check quyền user, đảm bảo bảo mật
        frappe.delete_doc("Model3D App", model_id, ignore_permissions=False)
        return {
            "status": "ok", 
            "message": "Đã dọn dẹp file tileset.json và xóa model thành công khỏi Database."
        }
    except frappe.DoesNotExistError:
        return {"status": "error", "message": "Model không tồn tại hoặc đã bị xóa."}
    except Exception as e:
        # Lỗi từ on_trash (ví dụ: file bị khóa) sẽ lọt vào đây
        return {"status": "error", "message": str(e)}

@frappe.whitelist(allow_guest=False)
def sync_all(app_name: str):
    """
    API đồng bộ lại toàn bộ các Model đang có trạng thái PENDING hoặc ERROR.
    """
    if not app_name:
        return {"status": "error", "message": "Thiếu tham số app_name."}
        
    frappe.enqueue(
        'dthub_3dtileset.dthub_3dtileset.tasks.sync_all_pending_or_error_job',
        app_name=app_name,
        queue='long'
    )
    return {
        "status": "ok",
        "message": _(f"Đã đẩy yêu cầu đồng bộ toàn bộ app '{app_name}' vào hàng đợi.")
    }
