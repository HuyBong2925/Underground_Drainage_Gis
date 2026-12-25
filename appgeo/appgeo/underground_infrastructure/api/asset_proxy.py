import frappe
import json
import uuid
import requests

from appgeo.underground_infrastructure.api.gis_layer import (
    get_layers,
    get_layer_by_directory_id,
    get_layer_properties,
)

SERVER_B_BASE_URL = frappe.conf.get("TILESET_BACKEND_BASE_URL")
SERVER_B_API_KEY = frappe.conf.get("TILESET_API_KEY")
SERVER_B_API_SECRET = frappe.conf.get("TILESET_API_SECRET")

BUSINESS_FIELDS = [
    "projectId", "area_code", "roadId",
    "catchment_zone", "drainage_subzone",
    "spec_id", "management_units_id", "execution_units_id",
    "asset_subtype",
    "upstream_asset", "downstream_asset",
]


def get_server_b_headers(content_type="application/json"):
    headers = {
        "Authorization": f"token {SERVER_B_API_KEY}:{SERVER_B_API_SECRET}",
        "Accept": "application/json"
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers


def get_schema_metadata(id_directory: str, infrastructure_type: str):
    layer = get_layer_by_directory_id(id_directory)
    if not layer:
        return {"success": False, "data": []}

    return {
        "success": True,
        "data": {"listProperties": get_layer_properties(infrastructure_type, layer.asset_subtype)},
    }


def get_assets(id_directories=None, id_project=None, id_area=None,
               catchment_zone=None, drainage_subzone=None,
               skip=0, count=0, search="", infrastructure_type=None):
    if isinstance(id_directories, str):
        id_directories = json.loads(id_directories)

    # Safely parse JSON body if passed directly in request body
    payload = frappe.request.json or {}
    if not catchment_zone:
        catchment_zone = payload.get("catchment_zone")
    if not drainage_subzone:
        drainage_subzone = payload.get("drainage_subzone")

    page = max(1, int(skip))
    limit = int(count)
    skipnumber = (page - 1) * limit

    filters = {"infrastructure_type": infrastructure_type}
    if id_directories:
        filters["id_directory"] = ["in", id_directories]
    if id_project:
        filters["project_id"] = id_project
    if id_area:
        filters["area_code"] = id_area
    if catchment_zone:
        filters["catchment_zone"] = catchment_zone
    if drainage_subzone:
        filters["drainage_subzone"] = drainage_subzone
    if search:
        filters["asset_name"] = ["like", f"%{search}%"]

    total_count = frappe.db.count("Underground Asset", filters=filters)

    # frappe.get_list (thay vì get_all) để áp dụng permission_query_conditions đã đăng ký
    # cho Underground Asset (hooks.py) làm lớp phòng vệ thứ 2, không chỉ dựa vào filter
    # infrastructure_type truyền thủ công ở trên.
    rows = frappe.get_list(
        "Underground Asset",
        filters=filters,
        fields=[
            "name", "gis_id", "asset_name", "id_directory", "asset_code", "asset_subtype",
            "project_id", "road_id", "area_code", "catchment_zone", "drainage_subzone",
            "spec_id", "model3d_id", "model3d_url", "model3d_properties",
        ],
        order_by="creation desc",
        start=skipnumber,
        page_length=limit or 0,
    )

    geometry_map = _get_gis_batch([r.gis_id for r in rows])

    # Batch-fetch spec properties
    spec_ids = list({r.spec_id for r in rows if r.spec_id})
    spec_dict = {}
    if spec_ids:
        spec_list = frappe.db.get_values(
            "Underground Asset Spec",
            filters={"name": ("in", spec_ids)},
            fieldname=[
                "name", "default_2d", "default_model_3d_url", "default_3d_properties",
                "line_color", "line_width", "line_dash",
                "pipe_diameter_m", "default_depth_m", "pipe_3d_color", "pipe_3d_opacity",
                "polygon_fill_color", "polygon_stroke_color", "polygon_fill_opacity",
            ],
            as_dict=True
        )
        spec_dict = {s["name"]: s for s in spec_list}

    processed_assets = []
    for r in rows:
        processed_assets.append({
            "id": r.gis_id,
            "nameObject": r.asset_name,
            "geometry": geometry_map.get(r.gis_id),
            "idDirectory": r.id_directory,
            "projectId": r.project_id,
            "roadId": r.road_id,
            "area_code": r.area_code,
            "model3dId": r.model3d_id,
            "model3d_url": r.model3d_url,
            "model3d_properties": r.model3d_properties,
            "asset_code": r.asset_code,
            "asset_subtype": r.asset_subtype,
            "catchment_zone": r.catchment_zone,
            "drainage_subzone": r.drainage_subzone,
            "spec_id": r.spec_id,
            "properties": spec_dict.get(r.spec_id),
        })

    return {"success": True, "data": processed_assets, "total": total_count}


def get_asset(gis_id: str, infrastructure_type: str):
    # Cột `properties` được đảm bảo tồn tại qua patch
    # appgeo.patches.add_properties_column_underground_asset (chạy 1 lần khi migrate).
    frappe_asset = frappe.db.get_value(
        "Underground Asset",
        {"gis_id": gis_id, "infrastructure_type": infrastructure_type},
        [
            "name", "asset_name", "id_directory", "asset_subtype",
            "model3d_url", "model3d_properties", "spec_id",
            "project_id", "road_id", "area_code",
            "catchment_zone", "drainage_subzone",
            "management_units_id", "execution_units_id"
        ],
        as_dict=True
    )
    if not frappe_asset:
        return {"success": False, "data": {}}

    # Chỉ đọc properties thật đã lưu — KHÔNG tự sinh/ghi đè dữ liệu mẫu vào DB từ một
    # endpoint chỉ cần quyền xem (get_asset được gọi bởi mọi endpoint *:view). Trước đây
    # lần đầu xem 1 tài sản chưa có properties sẽ bị ghi đè vĩnh viễn bằng dữ liệu giả.
    properties_raw = None
    try:
        properties_res = frappe.db.sql('SELECT properties FROM "tabUnderground Asset" WHERE gis_id = %s', gis_id)
        if properties_res and properties_res[0][0]:
            properties_raw = properties_res[0][0]
    except Exception:
        pass

    geometry_map = _get_gis_batch([gis_id])

    props = frappe_asset.get("model3d_properties") or {}
    if isinstance(props, str):
        try:
            props = json.loads(props)
        except Exception:
            props = {}

    spec_id = frappe_asset.get("spec_id")
    spec_properties = {}
    if spec_id:
        spec_doc = frappe.db.get_value(
            "Underground Asset Spec",
            {"name": spec_id},
            [
                "name", "spec_code", "spec_name", "manufacturer", "standard_code",
                "nominal_size", "rated_capacity", "design_lifespan_years", "unit_cost",
                "default_2d", "line_color", "line_width", "polygon_fill_color",
                "polygon_stroke_color", "polygon_fill_opacity"
            ],
            as_dict=True
        )
        if spec_doc:
            spec_properties = spec_doc

    object3D = {
        "model_3d_file": frappe_asset.get("model3d_url"),
        "is_default": False,
        "bearing": props.get("bearing", 0.0),
        "scale": props.get("scale", 1.0),
        "elevation": props.get("elevation", 0.0),
        "source": "dthub",
        "app_name": "geo-drainage-web",
    }

    saved_properties = {}
    if properties_raw:
        if isinstance(properties_raw, str):
            try:
                saved_properties = json.loads(properties_raw)
            except Exception:
                saved_properties = {}
        elif isinstance(properties_raw, dict):
            saved_properties = properties_raw

    list_properties = get_layer_properties(infrastructure_type, frappe_asset.get("asset_subtype"))
    for prop in list_properties:
        code = prop.get("codeProperties")
        if code and code in saved_properties:
            prop["defalutValue"] = saved_properties[code]

    result = {
        "id": gis_id,
        "nameObject": frappe_asset.get("asset_name"),
        "geometry": geometry_map.get(gis_id),
        "listProperties": list_properties,
        "idDirectory": frappe_asset.get("id_directory"),
        "properties": None,
        "tags": None,
        "isCheckImplementProperties": False,
        "qrCodeObject": gis_id,
        "totalCount": 0,
    }
    result["object3D"] = object3D
    result["spec_id"] = spec_id
    result["spec_properties"] = spec_properties
    result["projectId"] = frappe_asset.get("project_id")
    result["roadId"] = frappe_asset.get("road_id")
    result["area_code"] = frappe_asset.get("area_code")
    result["catchment_zone"] = frappe_asset.get("catchment_zone")
    result["drainage_subzone"] = frappe_asset.get("drainage_subzone")
    result["management_units_id"] = frappe_asset.get("management_units_id")
    result["execution_units_id"] = frappe_asset.get("execution_units_id")
    return {"success": True, "data": result}


def upload_3d_model_s3():
    file = frappe.request.files.get("file")
    app_name = frappe.form_dict.get("app_name", "geo-drainage-web")

    if not file:
        frappe.throw("No file provided")

    url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.upload_model_to_s3"
    headers = {
        "Authorization": f"token {SERVER_B_API_KEY}:{SERVER_B_API_SECRET}",
        "Accept": "application/json"
    }

    res = requests.post(
        url,
        headers=headers,
        files={"file": (file.filename, file.stream, file.content_type)},
        data={"app_name": app_name}
    )

    if res.status_code != 200:
        frappe.log_error(res.text, "Server B upload_model_to_s3 Error")
        frappe.throw("Failed to upload file to Server B")

    result = res.json().get("message", {})
    file_url = result.get("file_url")

    if not file_url:
        frappe.throw("Server B did not return a file_url")

    return {"success": True, "file_url": file_url}


def create_asset(payload, infrastructure_type: str):
    business = {f: payload.pop(f, None) for f in BUSINESS_FIELDS}
    object3D = payload.pop("object3D", None)
    geometry = payload.get("geometry")

    gis_id = str(uuid.uuid4())

    model3d_properties = {
        "scale": object3D.get("scale", 1.0),
        "bearing": object3D.get("bearing", 0.0),
        "elevation": object3D.get("elevation", 0.0),
    } if object3D else {}
    model3d_file = object3D.get("model_3d_file") if object3D else None

    properties_dict = {}
    for prop in (payload.get("listProperties") or []):
        code = prop.get("codeProperties")
        val = prop.get("defalutValue") or prop.get("defaultValue") or ""
        if code:
            properties_dict[code] = val

    doc = frappe.get_doc({
        "doctype": "Underground Asset",
        "gis_id": gis_id,
        "id_directory": payload.get("idDirectory"),
        "asset_name": payload.get("nameObject", ""),
        "asset_subtype": business.get("asset_subtype"),
        "area_code": business.get("area_code"),
        "road_id": business.get("roadId"),
        "project_id": business.get("projectId"),
        "catchment_zone": business.get("catchment_zone"),
        "drainage_subzone": business.get("drainage_subzone"),
        "spec_id": business.get("spec_id"),
        "management_units_id": business.get("management_units_id"),
        "execution_units_id": business.get("execution_units_id"),
        "upstream_asset": business.get("upstream_asset"),
        "downstream_asset": business.get("downstream_asset"),
        "model3d_url": model3d_file or "",
        "model3d_properties": json.dumps(model3d_properties) if model3d_properties else "{}",
        "properties": json.dumps(properties_dict) if properties_dict else "{}",
        "geojson_data": json.dumps(geometry) if geometry else None,
        "infrastructure_type": infrastructure_type,
    })
    doc.insert(ignore_permissions=True)
    try:
        frappe.db.sql('UPDATE "tabUnderground Asset" SET properties = %s WHERE name = %s', (json.dumps(properties_dict) if properties_dict else "{}", doc.name))
    except Exception as e:
        frappe.log_error("Failed to update properties via SQL", str(e))
    frappe.db.commit()

    if object3D:
        try:
            model_location_str = json.dumps(geometry) if geometry else None
            name1 = payload.get("nameObject") or gis_id
            model_payload = {
                "app_name": object3D.get("app_name", "geo-drainage-web"),
                "model_name": name1,
                "model_location": model_location_str,
                "source": object3D.get("source", "dthub"),
                "scale": object3D.get("scale", 1.0),
                "bearing": object3D.get("bearing", 0.0),
                "elevation": object3D.get("elevation", 0.0),
                "model_3d_file": model3d_file,
                "is_default": object3D.get("is_default", False),
            }
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
            b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
            b_data = b_res.json().get("message", {})

            model_id = b_data.get("model_id")
            if model_id:
                update_fields = {"model3d_id": model_id}
                if model3d_file:
                    update_fields["model3d_url"] = model3d_file
                frappe.db.set_value("Underground Asset", {"gis_id": gis_id}, update_fields)
                frappe.db.commit()

        except Exception:
            frappe.log_error(frappe.get_traceback(), f"Server B create_model Error ({infrastructure_type})")

    return {"success": True, "data": {"gis_id": gis_id, "frappe_name": doc.name}}


def bulk_create_assets(original_payload, infrastructure_type: str):
    if isinstance(original_payload, str):
        original_payload = json.loads(original_payload)

    spec_ids = list({item.get("spec_id") for item in original_payload if item.get("spec_id")})
    spec_list = frappe.db.get_values(
        "Underground Asset Spec",
        filters={"name": ("in", spec_ids)},
        fieldname=["name", "default_model_3d_url", "default_3d_properties"],
        as_dict=True
    ) if spec_ids else []
    spec_dict = {s["name"]: s for s in spec_list}

    created_ids = []

    for item in original_payload:
        try:
            actual_gis_id = str(uuid.uuid4())
            spec_id = item.get("spec_id")
            spec = spec_dict.get(spec_id, {})

            default_3d_props = spec.get("default_3d_properties") or {}
            if isinstance(default_3d_props, str):
                try:
                    default_3d_props = json.loads(default_3d_props)
                except Exception:
                    default_3d_props = {}

            model3d_properties = {
                "scale": default_3d_props.get("scale", 1.0),
                "bearing": default_3d_props.get("bearing", 0.0),
                "elevation": default_3d_props.get("elevation", 0.0),
            }
            model3d_url = spec.get("default_model_3d_url") or ""
            geometry = item.get("geometry")

            doc = frappe.get_doc({
                "doctype": "Underground Asset",
                "gis_id": actual_gis_id,
                "id_directory": item.get("idDirectory"),
                "asset_name": item.get("nameObject") or "",
                "road_id": item.get("roadId"),
                "project_id": item.get("projectId"),
                "area_code": item.get("area_code"),
                "asset_subtype": item.get("asset_subtype"),
                "catchment_zone": item.get("catchment_zone"),
                "drainage_subzone": item.get("drainage_subzone"),
                "spec_id": spec_id,
                "management_units_id": item.get("management_units_id"),
                "execution_units_id": item.get("execution_units_id"),
                "upstream_asset": item.get("upstream_asset"),
                "downstream_asset": item.get("downstream_asset"),
                "model3d_url": model3d_url,
                "model3d_properties": json.dumps(model3d_properties),
                "geojson_data": json.dumps(geometry) if geometry else None,
                "infrastructure_type": infrastructure_type,
            })
            doc.insert(ignore_permissions=True)
            created_ids.append(actual_gis_id)

            if model3d_url:
                try:
                    model_location_str = json.dumps(geometry) if geometry else None
                    name1 = item.get("nameObject") or actual_gis_id
                    model_payload = {
                        "app_name": "geo-drainage-web",
                        "model_name": name1,
                        "model_location": model_location_str,
                        "source": "dthub",
                        "scale": model3d_properties.get("scale", 1.0),
                        "bearing": model3d_properties.get("bearing", 0.0),
                        "elevation": model3d_properties.get("elevation", 0.0),
                        "model_3d_file": model3d_url,
                        "is_default": False,
                    }
                    b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                    b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
                    b_data = b_res.json().get("message", {})

                    model_id = b_data.get("model_id")
                    if model_id:
                        frappe.db.set_value(
                            "Underground Asset",
                            {"gis_id": actual_gis_id},
                            {"model3d_id": model_id}
                        )
                except Exception:
                    frappe.log_error(frappe.get_traceback(), f"Server B create_model Error (bulk {infrastructure_type})")

        except Exception:
            frappe.log_error(frappe.get_traceback(), f"Underground Asset Bulk Insert Error ({infrastructure_type})")

    frappe.db.commit()
    return {"success": True, "data": {"created": len(created_ids), "ids": created_ids}}


def update_asset(payload, infrastructure_type: str):
    gis_id = payload.get("id")
    name1 = payload.get("nameObject") or ""
    object3D = payload.get("object3D")
    geometry = payload.get("geometry")

    business = {f: payload.pop(f, None) for f in BUSINESS_FIELDS}

    model3d_properties = {
        "scale": object3D.get("scale", 1.0),
        "bearing": object3D.get("bearing", 0.0),
        "elevation": object3D.get("elevation", 0.0),
    } if object3D else {}
    model3d_file = object3D.get("model_3d_file") if object3D else None

    properties_dict = {}
    for prop in (payload.get("listProperties") or []):
        code = prop.get("codeProperties")
        val = prop.get("defalutValue") or prop.get("defaultValue") or ""
        if code:
            properties_dict[code] = val

    try:
        existing = frappe.db.exists("Underground Asset", {"gis_id": gis_id, "infrastructure_type": infrastructure_type})
        if existing:
            doc = frappe.get_doc("Underground Asset", existing)
            if name1:
                doc.asset_name = name1
            for frappe_field, biz_key in [
                ("area_code", "area_code"),
                ("road_id", "roadId"),
                ("project_id", "projectId"),
                ("asset_subtype", "asset_subtype"),
                ("catchment_zone", "catchment_zone"),
                ("drainage_subzone", "drainage_subzone"),
                ("spec_id", "spec_id"),
                ("management_units_id", "management_units_id"),
                ("execution_units_id", "execution_units_id"),
                ("upstream_asset", "upstream_asset"),
                ("downstream_asset", "downstream_asset"),
            ]:
                val = business.get(biz_key)
                if val is not None:
                    setattr(doc, frappe_field, val)
            if model3d_properties:
                doc.model3d_properties = json.dumps(model3d_properties)
            if geometry is not None:
                doc.geojson_data = json.dumps(geometry)
            doc.properties = json.dumps(properties_dict) if properties_dict else "{}"
            doc.save(ignore_permissions=True)
            try:
                frappe.db.sql('UPDATE "tabUnderground Asset" SET properties = %s WHERE name = %s', (json.dumps(properties_dict) if properties_dict else "{}", doc.name))
            except Exception as e:
                frappe.log_error("Failed to update properties via SQL", str(e))
        else:
            doc = frappe.get_doc({
                "doctype": "Underground Asset",
                "gis_id": gis_id,
                "asset_name": name1,
                "area_code": business.get("area_code"),
                "road_id": business.get("roadId"),
                "project_id": business.get("projectId"),
                "asset_subtype": business.get("asset_subtype"),
                "catchment_zone": business.get("catchment_zone"),
                "drainage_subzone": business.get("drainage_subzone"),
                "spec_id": business.get("spec_id"),
                "management_units_id": business.get("management_units_id"),
                "execution_units_id": business.get("execution_units_id"),
                "upstream_asset": business.get("upstream_asset"),
                "downstream_asset": business.get("downstream_asset"),
                "model3d_properties": json.dumps(model3d_properties) if model3d_properties else "{}",
                "properties": json.dumps(properties_dict) if properties_dict else "{}",
                "geojson_data": json.dumps(geometry) if geometry else None,
                "infrastructure_type": infrastructure_type,
            })
            doc.insert(ignore_permissions=True)
            try:
                frappe.db.sql('UPDATE "tabUnderground Asset" SET properties = %s WHERE name = %s', (json.dumps(properties_dict) if properties_dict else "{}", doc.name))
            except Exception as e:
                frappe.log_error("Failed to update properties via SQL", str(e))
        frappe.db.commit()
    except Exception:
        frappe.log_error(frappe.get_traceback(), f"Underground Asset Upsert Error ({infrastructure_type})")

    if object3D:
        try:
            existing_model_id = frappe.db.get_value(
                "Underground Asset",
                {"gis_id": gis_id, "infrastructure_type": infrastructure_type},
                "model3d_id"
            )
            model_location_str = json.dumps(geometry) if geometry else None

            if existing_model_id:
                update_payload = {
                    "model_id": existing_model_id,
                    "model_name": name1 or gis_id,
                    "model_location": model_location_str,
                    "scale": object3D.get("scale", 1.0),
                    "bearing": object3D.get("bearing", 0.0),
                    "elevation": object3D.get("elevation", 0.0),
                    "model_3d_file": model3d_file,
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.update_model"
                requests.post(b_url, json=update_payload, headers=get_server_b_headers())

                if model3d_file:
                    frappe.db.set_value(
                        "Underground Asset",
                        {"gis_id": gis_id, "infrastructure_type": infrastructure_type},
                        "model3d_url",
                        model3d_file
                    )
                    frappe.db.commit()
            else:
                model_payload = {
                    "app_name": object3D.get("app_name", "geo-drainage-web"),
                    "model_name": name1 or gis_id,
                    "model_location": model_location_str,
                    "source": object3D.get("source", "dthub"),
                    "scale": object3D.get("scale", 1.0),
                    "bearing": object3D.get("bearing", 0.0),
                    "elevation": object3D.get("elevation", 0.0),
                    "model_3d_file": model3d_file,
                    "is_default": object3D.get("is_default", False),
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
                b_data = b_res.json().get("message", {})

                model_id = b_data.get("model_id")
                if model_id:
                    update_fields = {"model3d_id": model_id}
                    if model3d_file:
                        update_fields["model3d_url"] = model3d_file
                    frappe.db.set_value(
                        "Underground Asset",
                        {"gis_id": gis_id, "infrastructure_type": infrastructure_type},
                        update_fields
                    )
                    frappe.db.commit()

        except Exception:
            frappe.log_error(frappe.get_traceback(), f"Server B update_model Error ({infrastructure_type})")

    return {"success": True}


def delete_asset(gis_id: str, delete_3d_only: int = 0, infrastructure_type: str = None):
    delete_3d_only = int(delete_3d_only or 0)

    try:
        existing = frappe.db.exists("Underground Asset", {"gis_id": gis_id, "infrastructure_type": infrastructure_type})
        if existing:
            doc = frappe.get_doc("Underground Asset", existing)
            if doc.model3d_id:
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.delete_model"
                b_res = requests.post(
                    b_url,
                    json={"model_id": doc.model3d_id},
                    headers=get_server_b_headers()
                )
                # 200 = xoá thành công; 404 = model đã không còn tồn tại trên Server B (coi như đã xoá).
                # Các mã lỗi khác: giữ nguyên liên kết local để tránh rò rỉ storage vĩnh viễn
                # (model vẫn còn trên Server B nhưng Frappe đã quên liên kết) và báo lỗi cho client.
                if b_res.status_code not in (200, 404):
                    frappe.log_error(b_res.text, f"Server B delete_model Error ({infrastructure_type})")
                    if not delete_3d_only:
                        # Vẫn cho phép tiếp tục xoá bản ghi Underground Asset ở dưới nếu không phải
                        # yêu cầu "chỉ xoá model 3D" — nhưng không được xoá liên kết model3d_id/url.
                        pass
                    else:
                        return {
                            "success": False,
                            "error": "Không thể xoá model 3D trên máy chủ lưu trữ. Vui lòng thử lại.",
                        }
                else:
                    doc.model3d_id = None
                    doc.model3d_url = ""
                    doc.save(ignore_permissions=True)
                    frappe.db.commit()
    except Exception:
        frappe.log_error(frappe.get_traceback(), f"Server B delete_model Lookup Error ({infrastructure_type})")
        if delete_3d_only:
            return {"success": False, "error": "Có lỗi xảy ra khi xoá model 3D. Vui lòng thử lại."}

    if delete_3d_only:
        return {"success": True}

    try:
        existing = frappe.db.exists("Underground Asset", {"gis_id": gis_id, "infrastructure_type": infrastructure_type})
        if existing:
            frappe.delete_doc("Underground Asset", existing, ignore_permissions=True)
            frappe.db.commit()
    except frappe.LinkExistsError:
        frappe.db.rollback()
        return {
            "success": False,
            "error": (
                "Không thể xoá vì tài sản này đang được liên kết với sự cố, phiếu kiểm tra, "
                "kế hoạch hoặc phiếu công việc khác. Vui lòng gỡ liên kết trước khi xoá."
            ),
        }
    except Exception:
        frappe.db.rollback()
        frappe.log_error(frappe.get_traceback(), f"Underground Asset Delete Error ({infrastructure_type})")
        return {"success": False, "error": "Có lỗi xảy ra khi xoá tài sản. Vui lòng thử lại."}

    return {"success": True}


def get_directories(infrastructure_type: str):
    return {"success": True, "data": get_layers(infrastructure_type)}


def sync_all_3d_models(infrastructure_type: str):
    assets = frappe.db.get_all(
        "Underground Asset",
        fields=["gis_id", "model3d_id", "model3d_url", "asset_name"],
        filters=[
            ["model3d_id", "in", [None, ""]],
            ["infrastructure_type", "=", infrastructure_type]
        ]
    )
    geometry_map = _get_gis_batch([a.get("gis_id") for a in assets])
    synced_count = 0

    for asset in assets:
        gis_id = asset.get("gis_id")
        model3d_url = asset.get("model3d_url")
        name_object = asset.get("asset_name") or gis_id
        geometry = geometry_map.get(gis_id)
        model_location_str = json.dumps(geometry) if geometry else None

        model_payload = {
            "app_name": "geo-drainage-web",
            "model_name": name_object,
            "model_location": model_location_str,
            "source": "dthub",
            "scale": 1.0,
            "bearing": 0.0,
            "elevation": 0.0,
            "model_3d_file": model3d_url,
            "is_default": False,
        }

        try:
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
            b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
            b_data = b_res.json().get("message", {})

            new_model_id = b_data.get("model_id")
            if new_model_id:
                existing = frappe.db.exists("Underground Asset", {"gis_id": gis_id})
                if existing:
                    doc = frappe.get_doc("Underground Asset", existing)
                    doc.model3d_id = new_model_id
                    if model3d_url:
                        doc.model3d_url = model3d_url
                    doc.save(ignore_permissions=True)
                    frappe.db.commit()
                    synced_count += 1

        except Exception:
            frappe.log_error(
                frappe.get_traceback(),
                f"Sync 3D Model Error for Underground Asset {gis_id} ({infrastructure_type})"
            )

    return {"success": True, "synced_count": synced_count}


def _get_gis_batch(gis_ids: list) -> dict:
    gis_ids = [g for g in (gis_ids or []) if g]
    if not gis_ids:
        return {}
    rows = frappe.db.sql(
        """
        SELECT gis_id, ST_AsGeoJSON(geom)
        FROM "tabUnderground Asset"
        WHERE gis_id IN %(gis_ids)s AND geom IS NOT NULL
        """,
        {"gis_ids": tuple(gis_ids)},
    )
    result = {}
    for gis_id, geom_json in rows:
        if geom_json:
            try:
                result[gis_id] = json.loads(geom_json)
            except Exception:
                continue
    return result
