import frappe
import requests
import json

EXTERNAL_API_BASE = "https://gismap.dthub.cloud"
target_parent_id = "bb300315-82a8-cd11-626e-3a203f6aa4a7"

# ========================
# 🔐 SERVER B CONFIG
# ========================
SERVER_B_BASE_URL = frappe.conf.get("TILESET_BACKEND_BASE_URL")
SERVER_B_API_KEY = frappe.conf.get("TILESET_API_KEY")       # TODO: move to site_config
SERVER_B_API_SECRET = frappe.conf.get("TILESET_API_SECRET") # TODO: move to site_config


def get_server_b_headers(content_type="application/json"):
    headers = {
        "Authorization": f"token {SERVER_B_API_KEY}:{SERVER_B_API_SECRET}",
        "Accept": "application/json"
    }
    if content_type:
        headers["Content-Type"] = content_type
    return headers

# ========================
# 🔐 RBAC CHECK
# ========================
def check_scope_permission(user, project_id=None, road_id=None, region_id=None, action="read"):
    filters = {"user": user}

    if project_id:
        filters["project_id"] = project_id
    if road_id:
        filters["road_id"] = road_id
    if region_id:
        filters["region_id"] = region_id

    scopes = frappe.get_all(
        "Tree Filter Scope",
        filters=filters,
        fields=["name", "permissions"]
    )

    if not scopes:
        frappe.throw("Permission denied")

    for scope in scopes:
        if action in scope.permissions:
            return True

    frappe.throw("Permission denied")


# ========================
# 🧾 LOGGING
# ========================
def log_proxy(endpoint, method, request_payload, response_payload, status_code):
    doc = frappe.get_doc({
        "doctype": "Tree Proxy Log",
        "endpoint": endpoint,
        "method": method,
        "request_payload": json.dumps(request_payload),
        "response_payload": json.dumps(response_payload),
        "status_code": status_code
    })
    doc.insert(ignore_permissions=True)


# ========================
# 🌐 SCHEMA METADATA
# ========================
@frappe.whitelist()
def get_schema_metadata(idDirectory):
    url = f"{EXTERNAL_API_BASE}/api/HTKT/PropertiesDirectory/get-directoryById-app?id={idDirectory}"

    res = requests.get(url)
    data = res.json()

    if "result" not in data:
        return {"success": False, "data": []}

    # log_proxy(url, "GET", {"idDirectory": idDirectory}, data, res.status_code)

    return {"success": True, "data": data["result"]}


# ========================
# 🌳 GET TREES
# ========================
@frappe.whitelist()
def get_trees(projectId='', roadId='', area_code='', idDirectory=[''], page=0, limit=0, search=''):
    # user = frappe.session.user

    # check_scope_permission(user, projectId, roadId, regionId, "read")

    # params = {
    #     "projectId": projectId,
    #     "roadId": roadId,
    #     "regionId": regionId,
    #     "idDirectory": idDirectory
    # }

    #print(f"Sending request to {projectId}")

    page = int(page)
    limit = int(limit)
    skipnumber = (page - 1) * limit
    countnumber = limit
    
    payload = frappe.request.json

    id_directories = payload.get("idDirectories", [])
    project_id = payload.get("projectId")
    area_code = payload.get("area_code")

    body = {
        "idDirectories": id_directories,
        "idProject": project_id,
        "idArea": area_code,
        "skipnumber": skipnumber,
        "countnumber": countnumber,
        "search": search
    }

    # url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-number-object-by-IdDirectory-app?id={idDirectory}&skipnumber={skipnumber}&countnumber={countnumber}&search={search}"
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/GetAllObjectByIdAPP"
    # res = requests.get(url, params=params)
   
    try:
        #print(f"Sending request to {url} with body: {body}")
        res = requests.post(url, json=body, timeout=60)
        #print(f"Request body: {body}")
    except requests.exceptions.Timeout:
        frappe.log_error(f"get_trees timeout after 60s: {url}", "Proxy Timeout")
        return { "success": False, "data": [], "total": 0, "error": "External API timeout" }
    except requests.exceptions.RequestException as e:
        frappe.log_error(f"get_trees request failed: {e}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": str(e) }

    if not res.ok:
        frappe.log_error(f"get_trees external API returned {res.status_code}: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": f"External API error: {res.status_code}" }

    try:
        data = res.json()
        print(f"returned: {data}")
    except Exception as e:
        frappe.log_error(f"get_trees JSON parse error: {e}. Body: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": "Invalid JSON response from external API" }

    if data.get("code") == "ok":
        result = data.get("result", {})
        # Get roadId, regionId, projectId list from tree_mapping based on treeId in result
        tree_ids = [tree.get("id") for tree in result.get("lstResult", [])]
        tree_mappings = frappe.db.get_values(
            "Tree Mapping",
            filters={"tree_id": ("in", tree_ids)},
            fieldname=["tree_id", "road_id", "area_code", "project_id", "model3d_id", "model3d_url", "model3d_properties","species_id"],
            as_dict=True
        )
        mapping_dict = {
            m["tree_id"]: m
            for m in tree_mappings
        }
        species_ids = frappe.db.get_values(
            "Green Tree Species",
            filters={"name": ("in", [m["species_id"] for m in tree_mappings if m.get("species_id")])},
            fieldname=["name", "species_name","default_model_3d_url","default_3d_properties","default_2d"],
            as_dict=True
        )
        species_dict = {
            s["name"]: s
            for s in species_ids
        }
        trees = result.get("lstResult", [])

        for tree in trees:
            mapping = mapping_dict.get(tree.get("id"))
            # tree["species_default_2d"]=frappe
            if mapping:
                tree["projectId"] = mapping.get("project_id")
                tree["roadId"] = mapping.get("road_id")
                tree["area_code"] = mapping.get("area_code")
                tree["model3dId"] = mapping.get("model3d_id")
                tree["model3d_url"] = mapping.get("model3d_url")
                tree["model3d_properties"] = mapping.get("model3d_properties")
                tree["species_default_2d"] = species_dict.get(mapping.get("species_id"))
            else:
                tree["projectId"] = None
                tree["roadId"] = None
                tree["area_code"] = None
                tree["model3dId"] = None
                tree["model3d_url"] = None
                tree["model3d_properties"] = None
                tree["species_default_2d"] = None

        return {
            "success": True,
            "data": trees,
            "total": result.get("total", 0)
        }

    # log_proxy(url, "GET", params, data, res.status_code)

    return {"success": False, "data": [], "total": 0}

# ========================
# 🌳 GET ALL OBJECTS BY ID APP V1 (with string result parsing)
# ========================
@frappe.whitelist()
def get_all_objects_by_id_app_v1(projectId='', roadId='', area_code='', idDirectory=[''], page=0, limit=0, search=''):
    """
    API v1 endpoint that parses string-formatted result from backend.
    Result comes as: { "code": "ok", "message": "", "result": "{\"total\":503,\"lstResult\":[...]}" }
    """
    page = int(page)
    limit = int(limit)
    skipnumber = (page - 1) * limit
    countnumber = limit
    
    payload = frappe.request.json

    id_directories = payload.get("idDirectories", [])
    project_id = payload.get("projectId")
    area_code = payload.get("area_code")

    body = {
        "idDirectories": id_directories,
        "idProject": project_id,
        "idArea": area_code,
        "skipnumber": skipnumber,
        "countnumber": countnumber,
        "search": search
    }

    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/GetAllObjectByIdAPP_v1"
   
    try:
        res = requests.post(url, json=body)
    except requests.exceptions.Timeout:
        frappe.log_error(f"get_all_objects_by_id_app_v1 timeout after 60s: {url}", "Proxy Timeout")
        return { "success": False, "data": [], "total": 0, "error": "External API timeout" }
    except requests.exceptions.RequestException as e:
        frappe.log_error(f"get_all_objects_by_id_app_v1 request failed: {e}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": str(e) }

    if not res.ok:
        frappe.log_error(f"get_all_objects_by_id_app_v1 external API returned {res.status_code}: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": f"External API error: {res.status_code}" }

    try:
        data = res.json()
    except Exception as e:
        frappe.log_error(f"get_all_objects_by_id_app_v1 JSON parse error: {e}. Body: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "total": 0, "error": "Invalid JSON response from external API" }

    if data.get("code") == "ok":
        # ⭐ PARSE STRING RESULT (v1 returns result as string)
        result_str = data.get("result", "{}")
        try:
            if isinstance(result_str, str):
                result = json.loads(result_str)
            else:
                result = result_str
        except json.JSONDecodeError as e:
            frappe.log_error(f"get_all_objects_by_id_app_v1 result string parse error: {e}. Result: {str(result_str)[:500]}", "Proxy Error")
            return { "success": False, "data": [], "total": 0, "error": "Failed to parse result string" }

        # Get roadId, regionId, projectId list from tree_mapping based on treeId in result
        tree_ids = [tree.get("id") for tree in result.get("lstResult", [])]
        
        if not tree_ids:
            return { "success": True, "data": [], "total": result.get("total", 0) }
        
        tree_mappings = frappe.db.get_values(
            "Tree Mapping",
            filters={"tree_id": ("in", tree_ids)},
            fieldname=["tree_id", "road_id", "area_code", "project_id", "model3d_id", "model3d_url", "model3d_properties","species_id"],
            as_dict=True
        )
        mapping_dict = {
            m["tree_id"]: m
            for m in tree_mappings
        }
        
        species_ids = frappe.db.get_values(
            "Green Tree Species",
            filters={"name": ("in", [m["species_id"] for m in tree_mappings if m.get("species_id")])},
            fieldname=["name", "species_name","default_model_3d_url","default_3d_properties","default_2d"],
            as_dict=True
        )
        species_dict = {
            s["name"]: s
            for s in species_ids
        }
        
        trees = result.get("lstResult", [])

        for tree in trees:
            mapping = mapping_dict.get(tree.get("id"))
            if mapping:
                tree["projectId"] = mapping.get("project_id")
                tree["roadId"] = mapping.get("road_id")
                tree["area_code"] = mapping.get("area_code")
                tree["model3dId"] = mapping.get("model3d_id")
                tree["model3d_url"] = mapping.get("model3d_url")
                tree["model3d_properties"] = mapping.get("model3d_properties")
                tree["species_default_2d"] = species_dict.get(mapping.get("species_id"))
            else:
                tree["projectId"] = None
                tree["roadId"] = None
                tree["area_code"] = None
                tree["model3dId"] = None
                tree["model3d_url"] = None
                tree["model3d_properties"] = None
                tree["species_default_2d"] = None

        return {
            "success": True,
            "data": trees,
            "total": result.get("total", 0)
        }

    return {"success": False, "data": [], "total": 0}

# ========================
# 🔄 GET TREE DETAIL
# ========================
@frappe.whitelist()
def get_tree(id):
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-object?id={id}"

    res = requests.get(url) #, cookies={"cookie": GISMAP_COOKIE})
    data = res.json()

    if data.get("code") == "ok":
        tree_3d_properties = frappe.db.get_value("Tree Mapping", {"tree_id": id}, ["model3d_url", "model3d_properties"], as_dict=True)
        object3D = {
            "model_3d_file": tree_3d_properties["model3d_url"],
            "is_default": False,
            "bearing": tree_3d_properties["model3d_properties"].get("bearing", 0.0),
            "scale": tree_3d_properties["model3d_properties"].get("scale", 1.0),
            "elevation": tree_3d_properties["model3d_properties"].get("elevation", 0.0),
            "source": "dthub",
            "app_name": "urban-admin-web",
        }
        data = data.get("result", {})
        data["object3D"] = object3D
        return {
            "success": True, 
            "data": data,
        }

    return {"success": False, "data": {}}

# ========================
# 📤 UPLOAD 3D MODEL TO S3
# ========================
@frappe.whitelist()
def upload_3d_model_s3():
    file = frappe.request.files.get("file")
    app_name = frappe.form_dict.get("app_name", "urban-admin-web")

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


# ========================
# 🌱 CREATE TREE
# ========================
@frappe.whitelist()
def create_tree():
    # user = frappe.session.user
    payload = frappe.request.json

    projectId = payload.get("projectId")
    roadId = payload.get("roadId")
    area_code = payload.get("area_code")
    treeId = payload.get("id")
    name1 = payload.get("nameObject") if payload.get("nameObject") else ""
    object3D = payload.get("object3D")
    geometry = payload.get("geometry")
    species_id = payload.get("species_id")
    management_units_id = payload.get("management_units_id")
    execution_units_id = payload.get("execution_units_id")

    model3d_properties = { "scale": object3D.get("scale", 1.0), "bearing": object3D.get("bearing", 0.0), "elevation": object3D.get("elevation", 0.0) } if object3D else {}

    # ✅ validation
    # if not (projectId or roadId or regionId):
    #     frappe.throw("At least one of projectId, roadId, or regionId is required")

    # check_scope_permission(user, projectId, roadId, regionId, "write")

    payload.pop("projectId", None)
    payload.pop("roadId", None)
    payload.pop("regionId", None)
    payload.pop("species_id", None)
    payload.pop("management_units_id", None)
    payload.pop("execution_units_id", None)
    # Set object3D to None
    payload["object3D"] = None

    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/create-object"
    res = requests.post(url, json=payload)

    data = res.json()

    if res.status_code != 200:
        frappe.throw("External API failed")

    actual_tree_id = data.get("result", {}).get("id")

    # ========================
    # 💾 SAVE TO tree_mapping
    # ========================
    try:
        insert_fields = {
            "doctype": "Tree Mapping",
            "tree_id": actual_tree_id,
            "road_id": roadId,
            "project_id": projectId,
            "area_code": area_code,
            "name1": name1,
            "species_id": species_id,
            "management_units_id": management_units_id,
            "execution_units_id": execution_units_id,
        }
        if model3d_properties:
            insert_fields.update({
                "model3d_properties": model3d_properties
            })
        doc = frappe.get_doc(insert_fields)

        doc.insert(ignore_permissions=True)
        frappe.db.commit()

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Tree Mapping Insert Error")

    # # ========================
    # # 🏢 CREATE 3D MODEL ON SERVER B
    # # ========================
    if object3D:
        try:
            model_location_str = json.dumps(geometry) if geometry else None
            model_3d_file = object3D.get("model_3d_file")
            model_payload = {
                "app_name": object3D.get("app_name", "urban-admin-web"),
                "model_name": name1 or actual_tree_id,
                "model_location": model_location_str,
                "source": object3D.get("source", "dthub"),
                "scale": object3D.get("scale", 1.0),
                "bearing": object3D.get("bearing", 0.0),
                "elevation": object3D.get("elevation", 0.0),
                "model_3d_file": model_3d_file,
                "is_default": object3D.get("is_default", False),
            }
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
            b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
            b_data = b_res.json().get("message", {})

            model_id = b_data.get("model_id")
            if model_id:
                update_fields = {"model3d_id": model_id}
                # Lưu URL file S3 nếu người dùng đã upload file .glb riêng
                if model_3d_file:
                    update_fields["model3d_url"] = model_3d_file
                frappe.db.set_value(
                    "Tree Mapping",
                    {"tree_id": actual_tree_id},
                    update_fields
                )
                frappe.db.commit()

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Server B create_model Error")

    # # log_proxy(url, "POST", payload, data, res.status_code)

    return {"success": True, "data": actual_tree_id}

# ========================
# 🔄 BULK CREATE TREES
# ========================
@frappe.whitelist()
def bulk_create_trees():
    original_payload = frappe.request.json
    api_payload = []

    # ========================
    # 🧹 PREPARE API PAYLOAD
    # ========================
    original_payload = original_payload.get("trees", [])
    if isinstance(original_payload, str):
        original_payload = json.loads(original_payload)
    for item in original_payload:
        api_item = item.copy()

        api_item.pop("projectId", None)
        api_item.pop("roadId", None)
        api_item.pop("area_code", None)
        api_item["object3D"] = None

        api_payload.append(api_item)

    # ========================
    # 🌐 CALL EXTERNAL API
    # ========================
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/create-list-object"
    res = requests.post(url, json=api_payload)

    if res.status_code != 200:
        frappe.throw("External API failed")

    data = res.json()

    result = data.get("result", {})
    list_objects = result.get("listobject", [])

    # ========================
    # 🌿 PRE-FETCH SPECIES 3D DATA
    # ========================
    species_ids = list({item.get("species_id") for item in original_payload if item.get("species_id")})
    species_list = frappe.db.get_values(
        "Green Tree Species",
        filters={"name": ("in", species_ids)},
        fieldname=["name", "default_model_3d_url", "default_3d_properties"],
        as_dict=True
    ) if species_ids else []
    species_dict = {s["name"]: s for s in species_list}

    # ========================
    # 💾 SAVE TO DB
    # ========================
    coord_mapping = {
        (obj["geometry"]["coordinates"][0], obj["geometry"]["coordinates"][1]): obj
        for obj in list_objects
    }
    for item in original_payload:
        try:
            coords = item.get("geometry", {}).get("coordinates", [])
            key = tuple(coords) if coords else None

            api_obj = coord_mapping.get(key, {})
            actual_tree_id = api_obj.get("id") or item.get("id")
            species_id = item.get("species_id")
            species = species_dict.get(species_id, {})

            # Lấy thông tin 3D từ Green Tree Species
            default_3d_props = species.get("default_3d_properties") or {}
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
            model3d_url = species.get("default_model_3d_url") or ""

            doc = frappe.get_doc({
                "doctype": "Tree Mapping",
                "tree_id": actual_tree_id,
                "road_id": item.get("roadId"),
                "project_id": item.get("projectId"),
                "area_code": item.get("area_code"),
                "name1": item.get("nameObject") or "",
                "species_id": species_id,
                "management_units_id": item.get("management_units_id"),
                "execution_units_id": item.get("execution_units_id"),
                "model3d_url": model3d_url,
                "model3d_properties": model3d_properties,
            })
            doc.insert(ignore_permissions=True)

            # ========================
            # 🏢 CREATE 3D MODEL ON SERVER B
            # ========================
            if model3d_url:
                try:
                    geometry = item.get("geometry")
                    model_location_str = json.dumps(geometry) if geometry else None
                    name1 = item.get("nameObject") or actual_tree_id
                    model_payload = {
                        "app_name": "urban-admin-web",
                        "model_name": name1,
                        "model_location": model_location_str,
                        "source": "dthub",
                        "scale": model3d_properties.get("scale", 1.0),
                        "bearing": model3d_properties.get("bearing", 0.0),
                        "elevation": model3d_properties.get("elevation", 0.0),
                        "model_3d_file": model3d_url,
                        "is_default": False if model3d_url else True,
                    }
                    b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                    b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
                    b_data = b_res.json().get("message", {})

                    model_id = b_data.get("model_id")
                    if model_id:
                        frappe.db.set_value(
                            "Tree Mapping",
                            {"tree_id": actual_tree_id},
                            {"model3d_id": model_id}
                        )
                except Exception:
                    frappe.log_error(frappe.get_traceback(), "Server B create_model Error (bulk)")

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Tree Mapping Insert Error")

    frappe.db.commit()

    return {"success": True, "data": data}


# ========================
# 🔄 UPDATE TREE
# ========================
@frappe.whitelist()
def update_tree():
    # user = frappe.session.user
    payload = frappe.request.json

    projectId = payload.get("projectId")
    roadId = payload.get("roadId")
    area_code = payload.get("area_code")
    treeId = payload.get("id")
    name1 = payload.get("nameObject") if payload.get("nameObject") else ""
    object3D = payload.get("object3D")
    geometry = payload.get("geometry")
    species_id = payload.get("species_id")
    management_units_id = payload.get("management_units_id")
    execution_units_id = payload.get("execution_units_id")

    model3d_properties = { "scale": object3D.get("scale", 1.0), "bearing": object3D.get("bearing", 0.0), "elevation": object3D.get("elevation", 0.0) } if object3D else {}

    # check_scope_permission(user, projectId, roadId, regionId, "write")

    payload.pop("projectId", None)
    payload.pop("roadId", None)
    payload.pop("area_code", None)
    payload.pop("object3D", None)
    payload.pop("species_id", None)
    payload.pop("management_units_id", None)
    payload.pop("execution_units_id", None)

    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/update-object"
    res = requests.post(url, json=payload)
    data = res.json()

    if res.status_code != 200:
        frappe.throw("External API failed")

    try:
        existing_name = frappe.db.exists(
            "Tree Mapping",
            {"tree_id": treeId}
        )

        if existing_name:
            # 👉 Update
            doc = frappe.get_doc("Tree Mapping", existing_name)
            doc.road_id = roadId
            doc.project_id = projectId
            doc.area_code = area_code
            doc.name1 = name1
            doc.species_id = species_id
            doc.management_units_id = management_units_id
            doc.execution_units_id = execution_units_id
            if model3d_properties:
                doc.model3d_properties = model3d_properties

            doc.save(ignore_permissions=True)

        else:
            # 👉 Insert mới
            doc = frappe.get_doc({
                "doctype": "Tree Mapping",
                "tree_id": treeId,
                "road_id": roadId,
                "project_id": projectId,
                "area_code": area_code,
                "name1": name1,
                "species_id": species_id,
                "management_units_id": management_units_id,
                "execution_units_id": execution_units_id,
            })
            if model3d_properties:
                doc.model3d_properties = model3d_properties

            doc.insert(ignore_permissions=True)

        frappe.db.commit()

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Tree Mapping Upsert Error")

    # ========================
    # 🏢 UPDATE 3D MODEL ON SERVER B
    # ========================
    if object3D:
        try:
            # Get existing model3d_id from Tree Mapping
            existing_model_id = frappe.db.get_value(
                "Tree Mapping",
                {"tree_id": treeId},
                "model3d_id"
            )

            model_location_str = json.dumps(geometry) if geometry else None
            model_3d_file = object3D.get("model_3d_file")

            if existing_model_id:
                # Update existing model
                update_payload = {
                    "model_id": existing_model_id,
                    "model_name": name1 or treeId,
                    "model_location": model_location_str,
                    "scale": object3D.get("scale", 1.0),
                    "bearing": object3D.get("bearing", 0.0),
                    "elevation": object3D.get("elevation", 0.0),
                    "model_3d_file": model_3d_file,
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.update_model"
                b_res = requests.post(b_url, json=update_payload, headers=get_server_b_headers())
                b_data = b_res.json().get("message", {})

                # Cập nhật model3d_url nếu file đã thay đổi
                if model_3d_file:
                    frappe.db.set_value(
                        "Tree Mapping",
                        {"tree_id": treeId},
                        "model3d_url",
                        model_3d_file
                    )
                    frappe.db.commit()

            else:
                # No existing model → create new one
                model_payload = {
                    "app_name": object3D.get("app_name", "urban-admin-web"),
                    "model_name": name1 or treeId,
                    "model_location": model_location_str,
                    "source": object3D.get("source", "dthub"),
                    "scale": object3D.get("scale", 1.0),
                    "bearing": object3D.get("bearing", 0.0),
                    "elevation": object3D.get("elevation", 0.0),
                    "model_3d_file": model_3d_file,
                    "is_default": object3D.get("is_default", False),
                }
                b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.create_model"
                b_res = requests.post(b_url, json=model_payload, headers=get_server_b_headers())
                b_data = b_res.json().get("message", {})

                model_id = b_data.get("model_id")
                if model_id:
                    update_fields = {"model3d_id": model_id}
                    # Lưu URL file S3 nếu người dùng đã upload file .glb riêng
                    if model_3d_file:
                        update_fields["model3d_url"] = model_3d_file
                    frappe.db.set_value(
                        "Tree Mapping",
                        {"tree_id": treeId},
                        update_fields
                    )
                    frappe.db.commit()

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Server B update_model Error")

    # log_proxy(url, "PUT", payload, data, res.status_code)

    return {"success": True, "data": data}


# ========================
# ❌ DELETE TREE
# ========================
@frappe.whitelist()
def delete_tree(tree_id, delete_3d=False):
    # user = frappe.session.user

    # check_scope_permission(user, projectId, roadId, regionId, "write")

    # ========================
    # 🏢 DELETE 3D MODEL ON SERVER B FIRST
    # ========================
    delete_3d = str(delete_3d).lower() == "true"
    try:
        doc = frappe.get_doc("Tree Mapping", {"tree_id": tree_id})

        if doc.model3d_id:
            b_url = f"{SERVER_B_BASE_URL}/api/method/appgeo.tileset_3d_management.api.tileset_api.delete_model"
            b_res = requests.post(
                b_url,
                json={"model_id": doc.model3d_id},
                headers=get_server_b_headers()
            )
            if b_res.status_code != 200:
                frappe.log_error(b_res.text, "Server B delete_model Error")
            
            doc.model3d_id = None
            doc.save(ignore_permissions=True)
            frappe.db.commit()
        

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Server B delete_model Lookup Error")

    # ========================
    # 🗺️ DELETE FROM GISMAP
    # ========================
    if not delete_3d:
        url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/delete-object?id={tree_id}"
        res = requests.delete(url) #, headers={"Cookie": GISMAP_COOKIE, "RequestVerificationToken": GISMAP_VERIFY_TOKEN})

        if res.status_code != 200:
            frappe.throw("External API failed")

        try:
            data = res.json() if res.text.strip() else {}
        except Exception:
            data = {}

        # ========================
        # 🗑️ DELETE FROM tree_mapping
        # ========================
        try:
            existing_name = frappe.db.exists(
                "Tree Mapping",
                {"tree_id": tree_id}
            )

            if existing_name:
                doc = frappe.get_doc("Tree Mapping", existing_name)
                doc.delete(ignore_permissions=True)
                frappe.db.commit()

            return {"success": True}

        except Exception:
            frappe.log_error(frappe.get_traceback(), "Tree Mapping Delete Error")
            return {"success": False}

    # log_proxy(url, "DELETE", payload, data, res.status_code)




# ========================
# 📤 EXPORT DATA
# ========================
@frappe.whitelist()
def export_data(format="json", filters=None):
    user = frappe.session.user

    filters = json.loads(filters or "{}")

    projectId = filters.get("projectId")
    roadId = filters.get("roadId")
    regionId = filters.get("regionId")

    check_scope_permission(user, projectId, roadId, regionId, "read")

    url = f"{EXTERNAL_API_BASE}/trees/export"
    res = requests.get(url, params=filters)

    data = res.json()

    log_proxy(url, "GET", filters, data, res.status_code)

    # format transform
    if format == "json":
        return data

    elif format == "txt":
        return {"data": json.dumps(data)}

    elif format == "xml":
        xml = "<data>"
        for item in data:
            xml += "<item>"
            for k, v in item.items():
                xml += f"<{k}>{v}</{k}>"
            xml += "</item>"
        xml += "</data>"
        return {"data": xml}

    else:
        frappe.throw("Unsupported format")

# ========================
# GET DIRETORIES
# ========================
@frappe.whitelist()
def get_directories():

    url = f"{EXTERNAL_API_BASE}/api/khaithac/khaiThacDirectory/get-list-layer-has-setting"

    try:
        res = requests.get(url, timeout=30)
    except requests.exceptions.RequestException as e:
        frappe.log_error(f"get_directories request failed: {e}", "Proxy Error")
        return { "success": False, "data": [], "error": str(e) }

    if not res.ok:
        frappe.log_error(f"get_directories external API returned {res.status_code}: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "error": f"External API error: {res.status_code}" }

    try:
        data = res.json()
    except Exception as e:
        frappe.log_error(f"get_directories JSON parse error: {e}. Body: {res.text[:500]}", "Proxy Error")
        return { "success": False, "data": [], "error": "Invalid JSON response from external API" }

    if "result" not in data:
        return { "success": False, "data": [] }
        
    # List comprehension to filter the items
    filtered_items = [
        item for item in data["result"] 
        if item.get("parentId") == target_parent_id
    ]
    
    return { "success": True, "data": filtered_items }

# ========================
# 🔄 SYNC ALL 3D MODELS
# ========================
@frappe.whitelist()
def sync_all_3d_models():
    filters = [
        ["model3d_id", "=", None],
        ["model3d_id", "=", ""]
    ]
    trees = frappe.db.get_all(
        "Tree Mapping",
        fields=["tree_id", "model3d_id", "model3d_url", "name1"],
        filters=filters
    )
    url = f"{EXTERNAL_API_BASE}/api/HTKT/ManagementData/get-geometry-by-list-id"
    ids = [tree.get("tree_id") for tree in trees]
    res = requests.post(url, json={"ids": ids})
    data = res.json()
    trees_geometry_map = {
        item.get("id"): item.get("geometry")
        for item in data.get("result", [])
    }
    synced_count = 0

    for tree in trees:
        tree_id = tree.get("tree_id")
        model3d_id = tree.get("model3d_id")

        name_object = tree.get("name1") or tree_id
        geometry = trees_geometry_map.get(tree_id)
        model3d_url = tree.get("model3d_url")

        # Tọa độ không gian
        model_location_str = json.dumps(geometry) if geometry else None

        # Payload đẩy lên server B (các góc xoay, scale mặc định)
        model_payload = {
            "app_name": "urban-admin-web",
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
                # Cập nhật hoặc tạo mới vào bảng Tree Mapping
                existing_name = frappe.db.exists("Tree Mapping", {"tree_id": tree_id})
                if existing_name:
                    doc = frappe.get_doc("Tree Mapping", existing_name)
                    doc.model3d_id = new_model_id
                    if model3d_url:
                        doc.model3d_url = model3d_url
                    doc.save(ignore_permissions=True)
                else:
                    doc = frappe.get_doc({
                        "doctype": "Tree Mapping",
                        "tree_id": tree_id,
                        "model3d_id": new_model_id,
                        "model3d_url": model3d_url,
                        "name1": name_object
                    })
                    doc.insert(ignore_permissions=True)

                frappe.db.commit()
                synced_count += 1

        except Exception as e:
            frappe.log_error(frappe.get_traceback(), f"Sync 3D Model Error for Tree {tree_id}")

    return {"success": True, "synced_count": synced_count}