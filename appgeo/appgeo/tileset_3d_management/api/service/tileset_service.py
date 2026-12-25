# Copyright (c) 2026, dthub and contributors
# For license information, please see license.txt

from __future__ import annotations

import json
import os
import shutil
import datetime
import urllib.parse
from io import BytesIO

import boto3
import numpy as np
import frappe
from frappe import _

# ============================================================================
# S3 / MINIO CONFIGURATION & I/O (IN-MEMORY)
# ============================================================================

def get_s3_client():
    """Lấy cấu hình S3 từ Database của app DFP External Storage."""
    s3_settings_name = frappe.db.get_value(
        "DFP External Storage", 
        {"type": "S3 Compatible", "enabled": 1}, 
        "name"
    )
    
    if not s3_settings_name:
        raise ValueError("Chưa tìm thấy cấu hình S3 đang được bật trong hệ thống (DFP External Storage).")

    s3_doc = frappe.get_doc("DFP External Storage", s3_settings_name)

    endpoint = s3_doc.endpoint
    access_key = s3_doc.access_key
    secret_key = s3_doc.get_password("secret_key")
    region_name = s3_doc.region or "auto"
    bucket_name = s3_doc.bucket_name
    
    # Đảm bảo có http/https
    if not endpoint.startswith("http"):
        protocol = "https" if s3_doc.secure else "http"
        endpoint_url = f"{protocol}://{endpoint}"
    else:
        endpoint_url = endpoint

    client = boto3.client(
        's3',
        endpoint_url=endpoint_url,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name=region_name
    )
    
    return client, bucket_name

# ============================================================================
# WGS84 CONSTANTS
# ============================================================================

_A  = 6_378_137.0                           # bán trục lớn (m)
_B  = 6_356_752.314_245                     # bán trục nhỏ (m)
_E2 = 1.0 - (_B / _A) ** 2                 # e² (eccentricity squared)

_M_PER_DEG_LAT = 111_132.92                 # ~m / độ vĩ
_DEFAULT_SIZE_M = 200.0                     # kích thước hộp mặc định (m)
_DEFAULT_H_RANGE = 50.0                     # khoảng chiều cao mặc định (m)
_BBOX_PADDING   = 1.05                      # thêm 5% padding


# ============================================================================
# COORDINATE MATH (NumPy)
# ============================================================================

def _geodetic_to_ecef(lat_deg: float, lon_deg: float, h: float = 0.0) -> np.ndarray:
    """
    Chuyển (lat, lon, h) WGS84 → ECEF Cartesian [x, y, z] (mét).

    Công thức chuẩn sử dụng bán kính cong mặt cắt dọc N.
    """
    lat = np.radians(lat_deg)
    lon = np.radians(lon_deg)

    sin_lat, cos_lat = np.sin(lat), np.cos(lat)
    sin_lon, cos_lon = np.sin(lon), np.cos(lon)

    N = _A / np.sqrt(1.0 - _E2 * sin_lat ** 2)   # prime vertical radius

    x = (N + h) * cos_lat * cos_lon
    y = (N + h) * cos_lat * sin_lon
    z = (N * (1.0 - _E2) + h) * sin_lat

    return np.array([x, y, z], dtype=np.float64)


def _enu_basis(lat_deg: float, lon_deg: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Trả về bộ 3 vector đơn vị East / North / Up tại điểm (lat, lon).
    Đây là các cột của ma trận xoay ENU → ECEF.
    """
    lat = np.radians(lat_deg)
    lon = np.radians(lon_deg)

    sin_lat, cos_lat = np.sin(lat), np.cos(lat)
    sin_lon, cos_lon = np.sin(lon), np.cos(lon)

    east  = np.array([-sin_lon,               cos_lon,             0.0      ])
    north = np.array([-sin_lat * cos_lon,     -sin_lat * sin_lon,  cos_lat  ])
    up    = np.array([ cos_lat * cos_lon,      cos_lat * sin_lon,  sin_lat  ])

    return east, north, up


def build_transform_matrix(
    lat_deg: float,
    lon_deg: float,
    height: float = 0.0,
    heading_deg: float = 0.0,
    scale: float = 1.0,
) -> np.ndarray:
    """
    Xây dựng ma trận biến đổi 4×4 (column-major, ECEF) cho model GLB (Y-up).

    Khớp chính xác với ``Cesium.Transforms.headingPitchRollToFixedFrame``
    với pitch = roll = 0.

    Args:
        lat_deg, lon_deg : Toạ độ địa lý (độ).
        height           : Chiều cao ellipsoid (m), dùng elevation của doc.
        heading_deg      : Góc phương vị (độ), chiều kim đồng hồ từ Bắc.
        scale            : Hệ số tỉ lệ đồng nhất.

    Returns:
        np.ndarray shape (4, 4), dtype float64 – ma trận column-major.
        Truy cập dạng list 16 phần tử: ``mat.T.ravel().tolist()``
        (Cesium nhận mảng theo column-major, NumPy mặc định row-major nên
        cần transpose trước khi ravel).
    """
    position = _geodetic_to_ecef(lat_deg, lon_deg, height)
    east, north, up = _enu_basis(lat_deg, lon_deg)

    # Xoay heading quanh trục Up.
    # Điều chỉnh -90° để 0°=Bắc khớp với quy ước Cesium.
    h_rad = np.radians(heading_deg - 90.0)
    cos_h, sin_h = np.cos(h_rad), np.sin(h_rad)

    # Col 0: cosH * east - sinH * north
    col0 = scale * (cos_h * east  - sin_h * north)
    # Col 1: sinH * east + cosH * north
    col1 = scale * (sin_h * east  + cos_h * north)
    # Col 2: up (không xoay)
    col2 = scale * up
    # Col 3: vị trí (translation)
    col3 = position

    # Xây dựng ma trận 4×4 dạng cột (column-major layout nội tâm)
    mat = np.eye(4, dtype=np.float64)
    mat[:3, 0] = col0
    mat[:3, 1] = col1
    mat[:3, 2] = col2
    mat[:3, 3] = col3

    return mat


def matrix_to_cesium_list(mat: np.ndarray) -> list[float]:
    """
    Chuyển ma trận NumPy 4×4 → list 16 float theo thứ_tự column-major
    mà 3D Tiles / Cesium yêu cầu.

    NumPy lưu theo row-major, nên ta phải Fortran-order (column-major) flatten.
    """
    return mat.flatten(order="F").tolist()


def calculate_bounding_region(
    lat_deg: float,
    lon_deg: float,
    height: float = 0.0,
    scale: float = 1.0,
    size_m: float = _DEFAULT_SIZE_M,
    height_range_m: float = _DEFAULT_H_RANGE,
) -> list[float]:
    """
    Tính Bounding Region chuẩn 3D Tiles:
        [west_rad, south_rad, east_rad, north_rad, min_height_m, max_height_m]

    Args:
        lat_deg, lon_deg : Toạ độ tâm (độ).
        height           : Chiều cao tâm (m).
        scale            : Hệ số tỉ lệ model.
        size_m           : Kích thước mặt bằng (m), áp dụng cả East-West & North-South.
        height_range_m   : Khoảng chiều cao hộp (m).
    """
    safe_scale = max(float(scale), 0.1)

    half_m = (size_m * safe_scale * _BBOX_PADDING) / 2.0
    h_total = height_range_m * safe_scale * _BBOX_PADDING

    # mét → độ
    lat_offset = half_m / _M_PER_DEG_LAT
    # Độ kinh thu hẹp dần khi gần cực (nhân cos lat)
    lon_offset = half_m / (_M_PER_DEG_LAT * np.cos(np.radians(lat_deg)))

    west  = np.radians(lon_deg - lon_offset)
    east  = np.radians(lon_deg + lon_offset)
    south = np.radians(lat_deg - lat_offset)
    north = np.radians(lat_deg + lat_offset)
    min_h = height - h_total / 3.0   # lấn xuống 1/3 để bắt phần nền
    max_h = height + h_total

    return [float(west), float(south), float(east), float(north), min_h, max_h]




def _upsert_child_node_s3(
    s3_client, bucket_name: str, s3_object_key: str,
    *,
    model_id: str, model_name: str, model_file_uri: str,
    bounding_region: list[float], transform_flat: list[float],
    scale: float, bearing: float, elevation: float,
    external_link: str | None, geometric_error: float = 100.0,
) -> None:
    """Đọc tileset.json từ MinIO vào RAM, cập nhật Node, rồi ghi đè lại lên MinIO."""
    # 1. Đọc file từ MinIO
    try:
        response = s3_client.get_object(Bucket=bucket_name, Key=s3_object_key)
        tileset = json.loads(response['Body'].read().decode('utf-8'))
    except s3_client.exceptions.NoSuchKey:
        tileset = {"asset": {"version": "1.0"}, "geometricError": 1000, "root": {"children": []}}

    tileset.setdefault("root", {})
    tileset["root"].setdefault("children", [])

    # 2. Xóa node cũ nếu có (De-duplicate)
    tileset["root"]["children"] = [
        c for c in tileset["root"]["children"]
        if c.get("extras", {}).get("id") != model_id
    ]

    # 3. Thêm node mới
    node = {
        "boundingVolume": {"region": bounding_region},
        "transform": transform_flat,
        "geometricError": geometric_error,
        "content": {"uri": model_file_uri},
        "extras": {
            "id": model_id,
            "name": model_name,
            "scale": scale,
            "bearing": bearing,
            "height": elevation,
            "syncedAt": datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "link": external_link,
        },
    }
    tileset["root"]["children"].append(node)

    # 4. Ghi đè lại lên MinIO (In-Memory)
    json_bytes = json.dumps(tileset, ensure_ascii=False, indent=2).encode('utf-8')
    s3_client.put_object(
        Bucket=bucket_name,
        Key=s3_object_key,
        Body=BytesIO(json_bytes),
        ContentType='application/json'
    )

# ============================================================================
# UTILITIES: CUSTOM LOG 
# ============================================================================

class RequestLogger:
    """Class hỗ trợ ghi log cho từng bản ghi với định dạng <timestamp>_<model_id>.log"""
    def __init__(self, model_id: str):
        self.model_id = model_id
        
        # SỬA Ở ĐÂY: Trỏ đường dẫn lưu log vào thư mục của Site thay vì App
        # Đường dẫn mới sẽ là: frappe-bench/sites/urban.local/logs/3dtileset_jobs/
        site_path = frappe.utils.get_site_path()
        self.log_dir = os.path.join(site_path, "logs", "3dtileset_jobs")
        
        # Tạo thư mục nếu chưa có
        os.makedirs(self.log_dir, exist_ok=True)
        
        # Tên file: YYYYMMDD_HHMMSS_<model_id>.log
        timestamp = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
        self.log_file = os.path.join(self.log_dir, f"{timestamp}_{model_id}.log")

    def info(self, message: str):
        self._write_log("INFO", message)

    def error(self, message: str):
        self._write_log("ERROR", message)
        # Đồng thời bắn lỗi văng vào Frappe Error Log DB để tiện check UI
        frappe.log_error(title=f"Tileset {self.model_id} Error", message=message + "\n" + frappe.get_traceback())

    def _write_log(self, level: str, message: str):
        now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        log_line = f"[{now_str}] [{level}] {message}\n"
        with open(self.log_file, "a", encoding="utf-8") as f:
            f.write(log_line)
            
def _ensure_s3_tileset_template(app_name: str, s3_client, bucket_name: str) -> str:
    """Kiểm tra và copy thư mục tilesets_template lên MinIO nếu chưa tồn tại."""
    if not app_name:
        raise ValueError("Thiếu app_name để xác định thư mục tileset.")

    s3_base_prefix = f"tilesets/{app_name}/"
    
    # Kiểm tra nhanh xem thư mục (prefix) đã có dữ liệu chưa
    response = s3_client.list_objects_v2(Bucket=bucket_name, Prefix=s3_base_prefix, MaxKeys=1)
    
    if 'Contents' not in response:
        template_dir = frappe.get_app_path("dthub_3dtileset", "public", "tilesets_template")
        if not os.path.exists(template_dir):
            raise FileNotFoundError(f"Không tìm thấy template gốc tại: {template_dir}")
            
        frappe.logger().info(f"Bắt đầu khởi tạo cây thư mục tileset mới cho {app_name} trên S3...")
        
        for root, dirs, files in os.walk(template_dir):
            for file in files:
                local_path = os.path.join(root, file)
                relative_path = os.path.relpath(local_path, template_dir)
                s3_key = os.path.join(s3_base_prefix, relative_path).replace("\\", "/")
                
                # Upload thẳng file cấu trúc lên S3
                s3_client.upload_file(local_path, bucket_name, s3_key)
                
    return s3_base_prefix

def _get_s3_tileset_key(app_name: str, tileset_rel_path: str, s3_client, bucket_name: str) -> str:
    """Lấy đường dẫn S3 Key cho file tileset.json cụ thể."""
    if not tileset_rel_path:
        raise ValueError("Đơn vị hành chính chưa được cấu hình tileset_path.")

    s3_base_prefix = _ensure_s3_tileset_template(app_name, s3_client, bucket_name)
    return os.path.join(s3_base_prefix, tileset_rel_path.lstrip("/")).replace("\\", "/")

# ============================================================================
# BACKGROUND JOB
# ============================================================================

@frappe.whitelist(allow_guest=False)
def generate_tileset_for_model(model_id: str, app_name: str | None = None) -> None:
    """
    Background Job: tính toán và ghi child node 3D Tileset cho một Model3D App.

    Quy trình:
        1. Đọc bản ghi ``Model3D App``.
        2. Kiểm tra ``model_3d_file`` không rỗng.
        3. Truy vấn PostGIS (ST_Contains) tìm ``Administrative Unit``.
        4. Trích tọa độ (lon, lat, elevation) từ GeoJSON của Frappe.
        5. Tính Transform Matrix 4×4 (NumPy → flat list column-major).
        6. Tính Bounding Region 6 phần tử.
        7. Upsert vào tileset.json (chỉ với source="dthub").
        8. Cập nhật ``sync_status = SUCCESS`` hoặc ``ERROR``.

    Args:
        model_id : ``name`` (UUID) của bản ghi ``Model3D App``.
        app_name : Tên app, chỉ dùng cho logging.
    """
    
    logger = RequestLogger(model_id)
    logger.info(f"Bắt đầu xử lý Model3D App: {model_id}, origin_app: {app_name}")
    # ── Bước 1: Lấy doc ──────────────────────────────────────────────────
    try:
        doc = frappe.get_doc("Model3D App", model_id)
        current_app_name = app_name or doc.app_name
    except frappe.DoesNotExistError:
        logger.error(f"Không tìm thấy Model3D App có name = [{model_id}] trong DB.")
        return

    try:
        # ── Bước 2: Kiểm tra file 3D ─────────────────────────────────────
        if not doc.model_3d_file:
            logger.error(f"Model3D App {model_id} chưa gắn file 3D (model_3d_file trống).")
            raise ValueError("Chưa gắn file 3D (model_3d_file trống).")

        # ── Bước 3: Tìm Administrative Unit qua PostGIS ──────────────────
        rows = frappe.db.sql(
            """
            SELECT
                u.name         AS unit_id,
                u.unit_name    AS unit_name,
                u.tileset_path AS tileset_path
            FROM
                "tabAdministrative Unit" u
                JOIN "tabModel3D App"    m ON ST_Contains(u.geom, m.geom)
            WHERE
                m.name = %(model_id)s
            LIMIT 1
            """,
            {"model_id": model_id},
            as_dict=True,
        )

        if not rows:
            logger.error(f"Không tìm thấy Administrative Unit chứa Model3D App {model_id}. Kiểm tra tọa độ model_location.")
            raise ValueError("Không tìm thấy Administrative Unit chứa Model3D App.")

        unit        = rows[0]
        logger.info(f"Thuộc Administrative Unit: {unit.unit_name} | Đường dẫn đăng lý: {unit.tileset_path}")

        if not unit.tileset_path:
            logger.info(f"Đơn vị {unit.unit_name} chưa cấu hình tileset_path.")

        # ── Bước 4: Trích tọa độ từ GeoJSON ──────────────────────────────
        # Vì model_location là virtual, ta lấy thẳng từ cột 'geom'.
        # Sử dụng ST_Centroid để hỗ trợ cả Point và Polygon, ST_X/ST_Y để lấy lon/lat.
        coords = frappe.db.sql("""
            SELECT 
                ST_X(ST_Centroid(geom)) as lon, 
                ST_Y(ST_Centroid(geom)) as lat
            FROM "tabModel3D App"
            WHERE name = %s
        """, (model_id,), as_dict=True)

        if not coords or coords[0].get("lon") is None:
            logger.error(f"Cột geom bị trống hoặc lỗi khi trích xuất cho model {model_id}.")
            raise ValueError("Không lấy được tọa độ không gian từ CSDL.")

        lon = float(coords[0]["lon"])
        lat = float(coords[0]["lat"])
        elevation  = float(doc.elevation or 0.0)
        scale      = float(doc.scale     or 1.0)
        bearing    = float(doc.bearing   or 0.0)
        logger.info(f"Toạ độ trích xuất - Lon: {lon}, Lat: {lat}, Elevation: {elevation}, Scale: {scale}, Bearing: {bearing}")

        # ── Bước 5: Transform Matrix (NumPy) ──────────────────────────────
        mat          = build_transform_matrix(lat, lon, elevation, bearing, scale)
        transform_16 = matrix_to_cesium_list(mat)   # list[16], column-major

        # ── Bước 6: Bounding Region ───────────────────────────────────────
        bounding_region = calculate_bounding_region(lat, lon, elevation, scale)

        # ── Bước 7: Ghi tileset.json (chỉ với source="dthub") ────────────
        if doc.source == "dthub":
            s3_client, bucket_name = get_s3_client()
            
            # 1. Lấy (hoặc tạo template) đường dẫn S3 Key của file tileset tổng
            s3_tileset_key = _get_s3_tileset_key(current_app_name, unit.tileset_path, s3_client, bucket_name)
            logger.info(f"Đường dẫn S3 Tileset cần ghi: {s3_tileset_key}")
            
            # 2. Xử lý đường dẫn tương đối cho URI của Model
            parsed_url = urllib.parse.urlparse(doc.model_3d_file)
            
            # Bóc tách ra Object Key của model (VD: models_urban/my_model.glb)
            s3_model_key = parsed_url.path.lstrip(f"/{bucket_name}/")
            
            # Tính khoảng cách tương đối trên cấu trúc thư mục S3
            s3_tileset_dir = os.path.dirname(s3_tileset_key)
            relative_model_uri = os.path.relpath(s3_model_key, s3_tileset_dir).replace("\\", "/")
            logger.info(f"URI Model tương đối để Cesium đọc: {relative_model_uri}")
            
            # 3. Tiến hành Upsert In-Memory
            _upsert_child_node_s3(
                s3_client=s3_client,
                bucket_name=bucket_name,
                s3_object_key=s3_tileset_key,
                model_id=model_id,
                model_name=doc.model_name or model_id,
                model_file_uri=relative_model_uri,
                bounding_region=bounding_region,
                transform_flat=transform_16,
                scale=scale,
                bearing=bearing,
                elevation=elevation,
                external_link=doc.external_link or None,
            )
            logger.info("Upsert (ghi) nội dung lên S3 tileset.json thành công!")
        else:
            logger.info(f"Model source = '{doc.source}' (Không phải dthub), bỏ qua thao tác file tileset.json.")

        # ── Bước 8: Cập nhật SUCCESS ──────────────────────────────────────
        doc.db_set("sync_status", "SUCCESS", update_modified=True)
        frappe.db.commit()
        logger.info("Quy trình thành công (Trạng thái -> SUCCESS).")

    except Exception as e:
        logger.error(f"Xảy ra lỗi trong luồng sinh Model: {str(e)}")
        try:
            doc.db_set("sync_status", "ERROR", update_modified=True)
            frappe.db.commit()
            logger.info("Đã đánh dấu trạng thái -> ERROR.")
        except Exception as db_e:
            logger.error(f"Xảy ra lỗi khi cập nhật trạng thái ERROR: {str(db_e)}")


# ================= DELETE LOGIC ==================
def _remove_child_node_s3(s3_client, bucket_name: str, s3_object_key: str, model_id: str) -> bool:
    """
    Đọc file tileset.json từ S3 vào RAM, tìm và xóa node có extras.id trùng với model_id,
    sau đó ghi đè ngược lại lên S3.
    """
    try:
        # 1. Đọc file từ MinIO/S3
        response = s3_client.get_object(Bucket=bucket_name, Key=s3_object_key)
        tileset = json.loads(response['Body'].read().decode('utf-8'))
    except s3_client.exceptions.NoSuchKey:
        return False # File không tồn tại trên S3, không có gì để xóa
    except Exception as e:
        frappe.log_error("Lỗi đọc S3 khi xóa node", str(e))
        raise e

    children = tileset.get("root", {}).get("children", [])
    original_len = len(children)

    # 2. Lọc giữ lại các node KHÔNG khớp ID
    filtered_children = [c for c in children if c.get("extras", {}).get("id") != model_id]

    if len(filtered_children) == original_len:
        return False  # Không tìm thấy node tương ứng để xóa

    tileset["root"]["children"] = filtered_children

    # 3. Ghi lại lên S3 (In-Memory)
    json_bytes = json.dumps(tileset, ensure_ascii=False, indent=2).encode('utf-8')
    s3_client.put_object(
        Bucket=bucket_name,
        Key=s3_object_key,
        Body=BytesIO(json_bytes),
        ContentType='application/json'
    )
    return True


def remove_model_from_tileset(model_id: str) -> None:
    """
    Tìm file tileset.json chứa model thông qua PostGIS và tiến hành xóa node trực tiếp trên S3.
    Hàm này chạy đồng bộ (synchronous) khi bản ghi DB VẪN CÒN TỒN TẠI.
    """
    doc = frappe.get_doc("Model3D App", model_id)
    
    # Truy vấn PostGIS để lấy tileset_path
    rows = frappe.db.sql(
        """
        SELECT u.tileset_path
        FROM "tabAdministrative Unit" u
        JOIN "tabModel3D App" m ON ST_Contains(u.geom, m.geom)
        WHERE m.name = %(model_id)s
        LIMIT 1
        """,
        {"model_id": model_id},
        as_dict=True,
    )

    if not rows or not rows[0].get("tileset_path"):
        # Có thể model nằm ngoài ranh giới đơn vị hành chính
        return

    tileset_rel_path = rows[0]["tileset_path"]
    
    # Lấy S3 Client và xác định S3 Key
    s3_client, bucket_name = get_s3_client()
    s3_tileset_key = _get_s3_tileset_key(doc.app_name, tileset_rel_path, s3_client, bucket_name)

    # Thực hiện xóa node trên S3 thay vì local file
    _remove_child_node_s3(s3_client, bucket_name, s3_tileset_key, model_id)
    
    
# ============ SYNC-ALL ============
@frappe.whitelist(allow_guest=False)
def sync_all_pending_or_error_job(app_name: str) -> None:
    """
    Job lấy tất cả models của app đang ở trạng thái PENDING hoặc ERROR và đồng bộ lại.
    Tái sử dụng hàm generate_tileset_for_model để xử lý từng model.
    """
    logger = RequestLogger(f"sync_all_{app_name}")
    logger.info(f"Bắt đầu Sync-All (PENDING/ERROR) cho app: {app_name}")

    # Lấy danh sách ID (name) cần sync
    models_to_sync = frappe.get_all(
        "Model3D App",
        filters={
            "app_name": app_name,
            "sync_status": ["in", ["PENDING", "ERROR"]]
        },
        pluck="name"
    )

    if not models_to_sync:
        logger.info(f"Không có model nào cần đồng bộ cho app {app_name}. Hệ thống đang cập nhật tốt.")
        return

    logger.info(f"Phát hiện {len(models_to_sync)} models cần xử lý. Bắt đầu vòng lặp...")

    success_count = 0
    for model_id in models_to_sync:
        try:
            # Chạy trực tiếp tuần tự trong luồng của Job tổng này
            # (Tránh spam ra hàng trăm job con làm đầy queue)
            generate_tileset_for_model(model_id=model_id, app_name=app_name)
            success_count += 1
        except Exception as e:
            logger.error(f"Sync lỗi tại model {model_id}: {str(e)}")

    logger.info(f"Đồng bộ hoàn tất. Thành công {success_count}/{len(models_to_sync)}.")