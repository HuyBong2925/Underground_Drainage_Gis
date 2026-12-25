import frappe
import json
import time
import random
import requests

# ========================
# 🔧 Configuration & Flags
# ========================
USE_MOCK_API = False 
PROJECT_BASE_URL = frappe.conf.get("TILESET_BACKEND_BASE_URL")
API_KEY = frappe.conf.get("TILESET_API_KEY")
API_SECRET = frappe.conf.get("TILESET_API_SECRET")

def _simulate_delay():
    """Simulate network delay (300-1000ms)"""
    delay = random.uniform(0.3, 1.0)
    time.sleep(delay)

def _random_failure(rate=0.12):
    """Simulate random failure (default ~12%)"""
    if random.random() < rate:
        frappe.throw("Simulated network failure. Please retry.", exc=Exception)

def _call_central_api(method, endpoint, params=None, data=None):
    """Helper function để gọi Central API"""
    url = f"{PROJECT_BASE_URL}{endpoint}"
    headers = {
        "Authorization": f"token {API_KEY}:{API_SECRET}",
        "Accept": "application/json",
        "Content-Type": "application/json"
    }
    
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=headers, params=params)
        else:
            response = requests.post(url, headers=headers, json=data)
            
        response.raise_for_status()
        res_json = response.json()
        
        # Central API thường bọc data trong key 'message'
        return res_json.get("message", res_json)
    except requests.exceptions.RequestException as e:
        frappe.log_error(message=str(e), title="Central API Error")
        error_msg = str(e)
        if e.response is not None:
            error_msg = e.response.text
        frappe.throw(f"Lỗi khi kết nối Central API: {error_msg}")


def _extract_location_from_geojson(geojson_data):
    """Trích xuất tọa độ lat/lng từ GeoJSON"""
    if not geojson_data:
        return None
    
    try:
        # Handle string GeoJSON
        if isinstance(geojson_data, str):
            geojson_data = json.loads(geojson_data)
        
        geom = None
        if geojson_data.get("type") == "Feature":
            geom = geojson_data.get("geometry", {})
        elif geojson_data.get("type") == "FeatureCollection":
            features = geojson_data.get("features", [])
            if features:
                geom = features[0].get("geometry", {})
        elif geojson_data.get("type") in ("Point", "Polygon", "MultiPolygon", "LineString"):
            geom = geojson_data
        
        if not geom:
            return None
        
        coords = geom.get("coordinates", [])
        geom_type = geom.get("type", "")
        
        if geom_type == "Point" and len(coords) >= 2:
            return {"lat": coords[1], "lng": coords[0]}
        elif geom_type == "Polygon" and coords:
            # Use centroid of first ring
            ring = coords[0]
            avg_lng = sum(c[0] for c in ring) / len(ring)
            avg_lat = sum(c[1] for c in ring) / len(ring)
            return {"lat": avg_lat, "lng": avg_lng}
        elif geom_type == "LineString" and coords:
            avg_lng = sum(c[0] for c in coords) / len(coords)
            avg_lat = sum(c[1] for c in coords) / len(coords)
            return {"lat": avg_lat, "lng": avg_lng}
    except Exception:
        pass
    
    return None


def _format_planning_area(area):
    """Format planning area cho frontend"""
    geojson = area.get("geojson") or area.get("geojson_data")
    if isinstance(geojson, str):
        try:
            geojson = json.loads(geojson)
        except Exception:
            geojson = None
    
    return {
        "name": area.get("name", ""),
        "area_name": area.get("area_name", ""),
        "geojson": geojson,
    }


# ========================
# 📦 GET PROJECTS
# ========================
@frappe.whitelist(allow_guest=True)
def get_projects(status=None):
    """Get all projects"""
    if USE_MOCK_API:
        _simulate_delay()
        return {"success": True, "data": []}

    # Thực tế: Gọi Central API
    params = {"page": 1, "page_size": 200}
    if status:
        params["filters"] = json.dumps({"status": status})

    try:
        res = _call_central_api("GET", "/api/method/geo_area_dthub.api.area_plan_api.get_projects", params=params)
        
        projects_data = res.get("data", [])
        data = []
        
        # Map dữ liệu trả về sang format frontend mong đợi
        for p in projects_data:
            data.append({
                "id": p.get("name"),
                "title": p.get("project_name", ""),
                "status": p.get("status", "Draft"),
                "description": p.get("notes", ""),
                "trees_count": p.get("trees_count", 0),
                "created_by": p.get("owner", ""),
                "created_at": p.get("creation", ""),
                "updated_at": p.get("modified", ""),
            })

        return {"success": True, "data": data}
    except Exception as e:
        frappe.log_error(message=str(e), title="Get Projects Error")
        return {"success": False, "data": [], "message": f"Lỗi khi lấy danh sách dự án: {str(e)}"}

# ========================
# 📦 GET PLAN AREA
# ========================
@frappe.whitelist(allow_guest=True)
def get_plan_areas(status=None):
    """Get all projects"""
    if USE_MOCK_API:
        _simulate_delay()
        return {"success": True, "data": []}

    # Thực tế: Gọi Central API
    params = {"page": 1, "page_size": 200}
    if status:
        params["filters"] = json.dumps({"status": status})

    try:
        res = _call_central_api("GET", "/api/method/geo_area_dthub.api.area_plan_api.get_planning_areas", params=params)
        
        projects_data = res.get("data", [])

        return {"success": True, "data": projects_data}
    except Exception as e:
        frappe.log_error(message=str(e), title="Get Projects Error")
        return {"success": False, "data": [], "message": f"Lỗi khi lấy danh sách dự án: {str(e)}"}


# ========================
# 🔍 GET PROJECT BY ID
# ========================
@frappe.whitelist()
def get_project(id):
    """Get a single project by ID"""
    if USE_MOCK_API:
        _simulate_delay()
        return {"success": True, "data": {}}

    try:
        res = _call_central_api("GET", "/api/method/geo_area_dthub.api.area_plan_api.get_project_detail", params={"project_id": id})
    except Exception as e:
        frappe.log_error(message=str(e), title="Get Project Error")
        return {"success": False, "data": [], "message": f"Lỗi khi lấy chi tiết dự án: {str(e)}"}

    p_info = res.get("data", {}).get("project_info", {})
    p_areas = res.get("data", {}).get("planning_areas", [])
    p_attachments = res.get("data", {}).get("attachments", [])
    
    # Trích xuất location từ planning area đầu tiên
    location = None
    if p_areas:
        first_area = p_areas[0]
        geojson = first_area.get("geojson") or first_area.get("geojson_data")
        location = _extract_location_from_geojson(geojson)
    
    if location:
        location["address"] = ""
    
    # Format planning areas
    planning_areas = [_format_planning_area(area) for area in p_areas]
    
    # Format attachments
    attachments = []
    for att in p_attachments:
        attachments.append({
            "name": att.get("name", ""),
            "file_name": att.get("file_name", ""),
            "file_url": att.get("file_url", ""),
        })
    
    data = {
        "id": p_info.get("name"),
        "title": p_info.get("project_name", ""),
        "description": p_info.get("notes", ""),
        "status": p_info.get("status", "Draft"),
        "trees_count": p_info.get("trees_count", 0),
        "created_by": p_info.get("owner", ""),
        "created_at": p_info.get("creation", ""),
        "updated_at": p_info.get("modified", ""),
        "submitted_at": p_info.get("submitted_at"),
        "approved_at": p_info.get("approved_at"),
        "rejected_at": p_info.get("rejected_at"),
        "rejection_reason": p_info.get("rejection_reason"),
        "external_project_id": p_info.get("external_project_id"),
        "planning_areas": planning_areas,
        "attachments": attachments,
    }
    
    if location:
        data["location"] = location

    return {"success": True, "data": data}


# ========================
# 🆕 CREATE PROJECT
# ========================
@frappe.whitelist()
def create_project():
    """Create a new project"""
    payload = json.loads(frappe.request.data) if frappe.request.data else {}

    if USE_MOCK_API:
        _simulate_delay()
        _random_failure()
        return {"success": True, "data": {"id": "MOCK123"}}

    # BƯỚC 1: Tạo Project
    api_payload = {
        "project_name": payload.get("title", "Untitled Project"),
        "notes": payload.get("description", ""),
        "status": "Draft",
    }
    
    res = _call_central_api("POST", "/api/method/geo_area_dthub.api.area_plan_api.create_project", data=api_payload)
    project_data = res.get("data", {})
    project_id = project_data.get("project_id")

    # BƯỚC 2: Thêm Planning Area nếu có GeoJSON geometry
    geometry = payload.get("geometry")
    if geometry:
        # Frontend gửi FeatureCollection → dùng trực tiếp
        geojson_data = geometry
        if isinstance(geojson_data, str):
            geojson_data = json.loads(geojson_data)
        
        _call_central_api("POST", "/api/method/geo_area_dthub.api.area_plan_api.add_planning_area_to_project", data={
            "project": project_id,
            "area_name": payload.get("address") or "Khu vực dự án",
            "geojson_data": geojson_data
        })
    else:
        # Fallback: dùng location (lat/lng) nếu có
        location = payload.get("location", {})
        if location.get("lat") and location.get("lng"):
            geojson_data = {
                "type": "Feature",
                "geometry": {
                    "type": "Point",
                    "coordinates": [location["lng"], location["lat"]]
                }
            }
            _call_central_api("POST", "/api/method/geo_area_dthub.api.area_plan_api.add_planning_area_to_project", data={
                "project": project_id,
                "area_name": "Khu vực mặc định",
                "geojson_data": geojson_data
            })

    return {
        "success": True,
        "data": {
            "id": project_id,
            "title": project_data.get("project_name", payload.get("title", "")),
            "status": "Draft",
        },
        "message": "Project created successfully on Central API",
    }


# ========================
# ✏️ UPDATE PROJECT
# ========================
@frappe.whitelist()
def update_project():
    """Update a project"""
    payload = json.loads(frappe.request.data) if frappe.request.data else {}
    project_id = payload.get("id")

    if not project_id:
        frappe.throw("Project ID is required")

    if USE_MOCK_API:
        _simulate_delay()
        _random_failure()
        return {"success": True, "data": {"id": project_id}}

    # Gọi API Cập nhật
    api_payload = {"project_id": project_id}
    if "title" in payload:
        api_payload["project_name"] = payload["title"]
    if "description" in payload:
        api_payload["notes"] = payload["description"]
    if "status" in payload:
        api_payload["status"] = payload["status"]

    res = _call_central_api("POST", "/api/method/geo_area_dthub.api.area_plan_api.update_project", data=api_payload)

    return {"success": True, "data": {"id": res.get("data", {}).get("project_id", project_id)}}


# ========================
# 🗑 DELETE PROJECT
# ========================
@frappe.whitelist()
def delete_project():
    """Delete a project"""
    payload = json.loads(frappe.request.data) if frappe.request.data else {}
    project_id = payload.get("id")

    if not project_id:
        frappe.throw("Project ID is required")

    if USE_MOCK_API:
        _simulate_delay()
        _random_failure()
        return {"success": True, "message": "Project deleted"}

    res = _call_central_api("POST", "/api/method/geo_area_dthub.api.area_plan_api.delete_project", data={
        "project_id": project_id,
        "force": 1
    })

    return {"success": True, "data": None, "message": "Project deleted on Central API"}


# ========================
# 📤 UPLOAD FILE
# ========================
@frappe.whitelist()
def upload_file():
    """Upload file attachment to a project"""
    project_id = frappe.form_dict.get("attached_to_name")
    
    if not project_id:
        frappe.throw("Project ID (attached_to_name) is required")
    
    # Forward the file to Central API
    file_data = frappe.request.files.get("file")
    if not file_data:
        frappe.throw("No file provided")
    
    url = f"{PROJECT_BASE_URL}/api/method/upload_file"
    headers = {
        "Authorization": f"token {API_KEY}:{API_SECRET}",
    }
    
    files = {
        "file": (file_data.filename, file_data.stream, file_data.content_type)
    }
    data = {
        "attached_to_doctype": "Project",
        "attached_to_name": project_id,
        "is_private": 0,
    }
    
    try:
        response = requests.post(url, headers=headers, files=files, data=data)
        response.raise_for_status()
        res_json = response.json()
        file_info = res_json.get("message", {})
        
        return {
            "success": True,
            "data": {
                "name": file_info.get("name", ""),
                "file_name": file_info.get("file_name", ""),
                "file_url": file_info.get("file_url", ""),
            },
            "message": "File uploaded successfully",
        }
    except requests.exceptions.RequestException as e:
        frappe.log_error(message=str(e), title="File Upload Error")
        frappe.throw(f"Lỗi upload file: {str(e)}")


# Các logic liên quan tới Submit / Change Requests / Activity Logs
# Bạn có thể giữ nguyên phần mock hiện tại hoặc tuỳ biến gọi API Central nếu bên Central có Endpoint tương ứng.