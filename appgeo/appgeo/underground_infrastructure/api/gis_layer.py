import re
import frappe

# Helper dùng chung cho api/proxy.py và api/water_supply_proxy.py
# để lấy thông tin "lớp bản đồ" (Underground GIS Layer) từ DB của mình, thay cho gọi gismap.dthub.cloud.
#
# Các hàm *_admin bên dưới được whitelist để frontend (trang Quản lý Lớp bản đồ) tự thêm/sửa/xoá
# lớp trực tiếp, không cần qua Desk hay phụ thuộc gismap.dthub.cloud.


def _layer_property_dict(p):
    return {
        "nameProperties": p.name_properties,
        "codeProperties": p.code_properties,
        "typeProperties": p.type_properties,
        "isShow": bool(p.is_show),
        "isView": False,
        "defalutValue": p.default_value or "",
        "orderProperties": p.order_properties,
        "typeSystem": 3,
    }


def get_layers(infrastructure_type: str):
    """Danh sách layer (giống shape item của gismap get-list-layer-has-setting)."""
    layers = frappe.get_all(
        "Underground GIS Layer",
        filters={"infrastructure_type": infrastructure_type, "is_active": 1},
        fields=["name", "asset_subtype", "gis_directory_id", "display_name_vi"],
        order_by="display_name_vi asc",
    )
    return [
        {
            "id": layer.gis_directory_id,
            "idDirectory": None,
            "isDeleted": False,
            "name": layer.display_name_vi or layer.asset_subtype,
            "asset_subtype": layer.asset_subtype,
            "level": 2,
            "type": "file",
            "parentId": None,
            "search": "",
            "nameTypeDirectory": None,
            "codeTypeDirectory": None,
            "verssionTypeDirectory": 0,
            "idImplement": None,
            "listProperties": None,
            "count": 0,
            "image2D": None,
            "tags": None,
        }
        for layer in layers
    ]


def get_layer_by_directory_id(gis_directory_id: str):
    """Trả về Underground GIS Layer doc theo gis_directory_id (dùng cho get_schema_metadata)."""
    name = frappe.db.get_value("Underground GIS Layer", {"gis_directory_id": gis_directory_id}, "name")
    if not name:
        return None
    return frappe.get_doc("Underground GIS Layer", name)


def get_layer_properties(infrastructure_type: str, asset_subtype: str):
    """listProperties (schema) của 1 layer theo asset_subtype, dùng để gắn vào response asset."""
    if not asset_subtype:
        return []
    layer_name = frappe.db.get_value(
        "Underground GIS Layer",
        {"infrastructure_type": infrastructure_type, "asset_subtype": asset_subtype},
        "name",
    )
    if not layer_name:
        return []
    doc = frappe.get_doc("Underground GIS Layer", layer_name)
    return [_layer_property_dict(p) for p in doc.layer_properties]


def _slugify(text: str) -> str:
    text = (text or "").strip().lower()
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "layer"


def _layer_to_admin_dict(doc):
    return {
        "name": doc.name,
        "infrastructure_type": doc.infrastructure_type,
        "asset_subtype": doc.asset_subtype,
        "gis_directory_id": doc.gis_directory_id,
        "display_name_vi": doc.display_name_vi,
        "is_active": doc.is_active,
        "layer_properties": [
            {
                "name_properties": p.name_properties,
                "code_properties": p.code_properties,
                "type_properties": p.type_properties,
                "default_value": p.default_value,
                "order_properties": p.order_properties,
                "is_show": p.is_show,
            }
            for p in doc.layer_properties
        ],
    }


@frappe.whitelist()
def list_layers_admin(infrastructure_type: str):
    """Danh sách đầy đủ layer (kèm name/is_active) để hiển thị + quản lý trên trang Admin."""
    frappe.has_permission("Underground GIS Layer", "read", throw=True)
    layers = frappe.get_all(
        "Underground GIS Layer",
        filters={"infrastructure_type": infrastructure_type},
        fields=["name", "asset_subtype", "gis_directory_id", "display_name_vi", "is_active"],
        order_by="display_name_vi asc",
    )
    return {"success": True, "data": layers}


@frappe.whitelist()
def get_layer_admin(name: str):
    frappe.has_permission("Underground GIS Layer", "read", throw=True)
    doc = frappe.get_doc("Underground GIS Layer", name)
    return {"success": True, "data": _layer_to_admin_dict(doc)}


@frappe.whitelist()
def create_layer_admin(infrastructure_type: str, asset_subtype: str, display_name_vi: str = "",
                        gis_directory_id: str = "", layer_properties=None):
    frappe.has_permission("Underground GIS Layer", "create", throw=True)
    import json
    if isinstance(layer_properties, str):
        layer_properties = json.loads(layer_properties) if layer_properties else []

    gis_directory_id = gis_directory_id or _slugify(f"{infrastructure_type}-{asset_subtype}")
    if frappe.db.exists("Underground GIS Layer", {"gis_directory_id": gis_directory_id}):
        frappe.throw(f"Mã lớp '{gis_directory_id}' đã tồn tại, vui lòng chọn mã khác.")

    doc = frappe.new_doc("Underground GIS Layer")
    doc.infrastructure_type = infrastructure_type
    doc.asset_subtype = asset_subtype
    doc.gis_directory_id = gis_directory_id
    doc.display_name_vi = display_name_vi or asset_subtype
    doc.is_active = 1
    for prop in (layer_properties or []):
        doc.append("layer_properties", {
            "name_properties": prop.get("name_properties"),
            "code_properties": prop.get("code_properties"),
            "type_properties": prop.get("type_properties") or "string",
            "default_value": prop.get("default_value"),
            "order_properties": prop.get("order_properties") or 0,
            "is_show": 1 if prop.get("is_show", True) else 0,
        })
    doc.insert()
    frappe.db.commit()
    return {"success": True, "data": _layer_to_admin_dict(doc)}


@frappe.whitelist()
def update_layer_admin(name: str, display_name_vi: str = None, is_active=None, layer_properties=None):
    frappe.has_permission("Underground GIS Layer", "write", throw=True)
    import json
    if isinstance(layer_properties, str):
        layer_properties = json.loads(layer_properties) if layer_properties else None

    doc = frappe.get_doc("Underground GIS Layer", name)
    if display_name_vi is not None:
        doc.display_name_vi = display_name_vi
    if is_active is not None:
        doc.is_active = 1 if int(is_active) else 0
    if layer_properties is not None:
        doc.set("layer_properties", [])
        for prop in layer_properties:
            doc.append("layer_properties", {
                "name_properties": prop.get("name_properties"),
                "code_properties": prop.get("code_properties"),
                "type_properties": prop.get("type_properties") or "string",
                "default_value": prop.get("default_value"),
                "order_properties": prop.get("order_properties") or 0,
                "is_show": 1 if prop.get("is_show", True) else 0,
            })
    doc.save()
    frappe.db.commit()
    return {"success": True, "data": _layer_to_admin_dict(doc)}


@frappe.whitelist()
def delete_layer_admin(name: str):
    frappe.has_permission("Underground GIS Layer", "delete", throw=True)
    frappe.delete_doc("Underground GIS Layer", name)
    frappe.db.commit()
    return {"success": True}
