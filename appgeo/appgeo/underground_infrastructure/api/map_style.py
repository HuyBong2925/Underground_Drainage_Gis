"""
Drainage Management — Map Style API
Trả về dữ liệu tài sản thoát nước đã merge style cho frontend/Cesium.

Endpoints:
  - get_map_style_config   → cấu hình style tĩnh (condition styles + defaults)
  - get_drainage_map_assets → danh sách tài sản + geometry + map_style đã merge
"""

import json
import frappe


# ──────────────────────────────────────────────────────────────────────────────
# Default style fallback theo asset_subtype
# ──────────────────────────────────────────────────────────────────────────────
DEFAULT_SUBTYPE_STYLE = {
    "Drain Pipe": {
        "render_geometry_type": "LineString",
        "cesium_render_type": "PolylineVolume",
        "line_color": "#1976D2",
        "line_width": 4,
        "line_dash": "solid",
        "pipe_diameter_m": 0.6,
        "default_depth_m": 1.5,
        "pipe_3d_color": "#78909C",
        "pipe_3d_opacity": 0.85,
    },
    "Drainage Channel": {
        "render_geometry_type": "LineString",
        "cesium_render_type": "Polyline",
        "line_color": "#2E7D32",
        "line_width": 5,
        "line_dash": "solid",
        "pipe_diameter_m": None,
        "default_depth_m": 0.0,
        "pipe_3d_color": "#2E7D32",
        "pipe_3d_opacity": 0.75,
    },
    "Catch Basin": {
        "render_geometry_type": "Point",
        "cesium_render_type": "Billboard",
        "default_2d": "/assets/icons/drainage/catch-basin.svg",
    },
    "Drain Inlet": {
        "render_geometry_type": "Point",
        "cesium_render_type": "Billboard",
        "default_2d": "/assets/icons/drainage/drain-inlet.svg",
    },
    "Drainage Outfall": {
        "render_geometry_type": "Point",
        "cesium_render_type": "Billboard",
        "default_2d": "/assets/icons/drainage/outfall.svg",
    },
    "Pumping Station": {
        "render_geometry_type": "Point",
        "cesium_render_type": "Billboard",
        "default_2d": "/assets/icons/drainage/pump-station.svg",
    },
    "Retention Pond": {
        "render_geometry_type": "Polygon",
        "cesium_render_type": "Polygon",
        "polygon_fill_color": "#90CAF9",
        "polygon_stroke_color": "#1565C0",
        "polygon_fill_opacity": 0.35,
    },
}


# ──────────────────────────────────────────────────────────────────────────────
# Public API
# ──────────────────────────────────────────────────────────────────────────────

@frappe.whitelist(allow_guest=False)
def get_map_style_config():
    """
    Trả về:
      - condition_styles: list Drainage Condition Style đang active
      - default_styles: DEFAULT_SUBTYPE_STYLE theo subtype
    """
    from appgeo.underground_infrastructure.permissions import require_permission
    require_permission("map:view")

    condition_styles = frappe.db.get_all(
        "Drainage Condition Style",
        filters={"is_active": 1},
        fields=[
            "name", "condition_level", "display_name",
            "color", "line_color", "icon_color",
            "polygon_fill_color", "polygon_stroke_color",
            "badge_text", "badge_color", "z_index", "blink",
        ],
        order_by="z_index asc",
    )

    return {
        "condition_styles": condition_styles,
        "default_styles": DEFAULT_SUBTYPE_STYLE,
    }


@frappe.whitelist(allow_guest=False)
def get_drainage_map_assets(
    id_directories=None,
    area=None,
    catchment_zone=None,
    subzone=None,
):
    from appgeo.underground_infrastructure.api.users import check_infrastructure_access
    from appgeo.underground_infrastructure.permissions import require_permission
    check_infrastructure_access("DRAINAGE")
    require_permission("map:view")

    # ── 1. Lấy danh sách Drainage Asset ──────────────────────────────────────
    conditions = ["da.is_active = 1", "da.gis_id IS NOT NULL", "da.gis_id != ''", "da.infrastructure_type = 'DRAINAGE'"]
    values: dict = {}

    if area:
        conditions.append("da.area_code = %(area)s")
        values["area"] = area
    if catchment_zone:
        conditions.append("da.catchment_zone = %(catchment_zone)s")
        values["catchment_zone"] = catchment_zone
    if subzone:
        conditions.append("da.drainage_subzone = %(subzone)s")
        values["subzone"] = subzone

    # id_directories có thể là JSON string từ query param
    dir_list = _parse_json_list(id_directories)

    if dir_list:
        placeholders = ", ".join(f"%(dir_{i})s" for i in range(len(dir_list)))
        conditions.append(f"da.id_directory IN ({placeholders})")
        for i, d in enumerate(dir_list):
            values[f"dir_{i}"] = d

    where = " AND ".join(conditions)
    assets = frappe.db.sql(
        f"""
        SELECT
            da.name, da.gis_id, da.id_directory,
            da.asset_code, da.asset_name, da.asset_subtype,
            da.spec_id, da.catchment_zone, da.drainage_subzone,
            da.model3d_url, da.model3d_properties
        FROM `tabUnderground Asset` da
        WHERE {where}
        LIMIT 2000
        """,
        values,
        as_dict=True,
    )

    if not assets:
        return []

    # ── 2. Lấy Drainage Asset Spec (batch) ───────────────────────────────────
    spec_ids = list({a["spec_id"] for a in assets if a.get("spec_id")})
    spec_map: dict = {}
    if spec_ids:
        spec_rows = frappe.db.get_all(
            "Underground Asset Spec",
            filters=[["name", "in", spec_ids]],
            fields=[
                "name", "spec_code", "render_geometry_type", "cesium_render_type",
                "default_2d", "default_model_3d_url", "default_3d_properties",
                "line_color", "line_width", "line_dash",
                "pipe_diameter_m", "default_depth_m", "pipe_3d_color", "pipe_3d_opacity",
                "polygon_fill_color", "polygon_stroke_color", "polygon_fill_opacity",
            ],
        )
        spec_map = {s["name"]: s for s in spec_rows}

    # ── 3. Lấy condition level mới nhất theo tài sản ─────────────────────────
    asset_names = [a["name"] for a in assets]
    condition_map = _get_latest_conditions(asset_names)

    # ── 4. Lấy Drainage Condition Style ──────────────────────────────────────
    condition_style_map = _get_condition_style_map()

    # ── 5. Lấy trạm bơm đang hoạt động ──────────────────────────────────────
    active_pump_set = _get_active_pump_set()

    # ── 6. Lấy geometry từ GIS Map (batch) ───────────────────────────────────
    gis_ids = [a["gis_id"] for a in assets]
    geometry_map = _get_geometry_batch(gis_ids)

    # ── 7. Merge và build kết quả ─────────────────────────────────────────────
    result = []
    for asset in assets:
        gis_id = asset["gis_id"]
        geometry = geometry_map.get(gis_id)
        if not geometry:
            continue  # bỏ qua nếu không có geometry

        spec = spec_map.get(asset.get("spec_id") or "")
        condition_level = condition_map.get(asset["name"])
        condition_style = condition_style_map.get(condition_level) if condition_level else None
        is_pump_active = gis_id in active_pump_set

        map_style = merge_map_style(
            asset=asset,
            spec=spec,
            condition_style=condition_style,
            is_pump_active=is_pump_active,
        )

        result.append({
            "gis_id": gis_id,
            "frappe_name": asset["name"],
            "asset_code": asset.get("asset_code"),
            "asset_name": asset.get("asset_name"),
            "asset_subtype": asset.get("asset_subtype"),
            "spec_id": asset.get("spec_id"),
            "geometry": geometry,
            "latest_condition_level": condition_level,
            "is_pump_active": is_pump_active,
            "map_style": map_style,
            "model3d_url": asset.get("model3d_url"),
            "model3d_properties": asset.get("model3d_properties"),
        })

    return result


# ──────────────────────────────────────────────────────────────────────────────
# Internal helpers
# ──────────────────────────────────────────────────────────────────────────────

def merge_map_style(asset: dict, spec, condition_style, is_pump_active: bool = False) -> dict:
    """
    Merge style theo thứ tự ưu tiên:
      DEFAULT_SUBTYPE_STYLE < Spec < Asset Custom Model < Condition Style < Pump Active override
    """
    subtype = asset.get("asset_subtype", "")
    style = dict(DEFAULT_SUBTYPE_STYLE.get(subtype, {}))

    if spec:
        spec_fields = [
            "render_geometry_type", "cesium_render_type",
            "default_2d", "default_model_3d_url", "default_3d_properties",
            "line_color", "line_width", "line_dash",
            "pipe_diameter_m", "default_depth_m", "pipe_3d_color", "pipe_3d_opacity",
            "polygon_fill_color", "polygon_stroke_color", "polygon_fill_opacity",
        ]
        for field in spec_fields:
            val = spec.get(field)
            if val is not None and val != "":
                style[field] = val

    # Override từ hình 3D tùy chỉnh của riêng tài sản
    if asset.get("model3d_url"):
        style["default_model_3d_url"] = asset["model3d_url"]
    if asset.get("model3d_properties"):
        style["default_3d_properties"] = asset["model3d_properties"]

    if condition_style:
        if condition_style.get("color"):
            style["color"] = condition_style["color"]
        if condition_style.get("line_color"):
            style["line_color"] = condition_style["line_color"]
        if condition_style.get("icon_color"):
            style["icon_color"] = condition_style["icon_color"]
        if condition_style.get("polygon_stroke_color"):
            style["polygon_stroke_color"] = condition_style["polygon_stroke_color"]
        if condition_style.get("badge_text"):
            style["badge_text"] = condition_style["badge_text"]
            style["badge_color"] = condition_style.get("badge_color")
        if condition_style.get("z_index") is not None:
            style["z_index"] = condition_style["z_index"]
        style["blink"] = bool(condition_style.get("blink"))

    if is_pump_active:
        style["badge_text"] = "ACTIVE"
        style["badge_color"] = "#00C853"
        style["icon_color"] = "#00C853"
        style["z_index"] = 120

    return style


def _get_latest_conditions(asset_names: list) -> dict:
    """Trả về {frappe_name: condition_level} mới nhất từ Underground Inspection."""
    if not asset_names:
        return {}
    placeholders = ", ".join(["%s"] * len(asset_names))
    rows = frappe.db.sql(
        f"""
        SELECT dia.asset as drainage_asset, di.condition_level
        FROM `tabUnderground Inspection Asset` dia
        INNER JOIN `tabUnderground Inspection` di ON di.name = dia.parent
        WHERE dia.asset IN ({placeholders})
          AND di.inspection_date = (
              SELECT MAX(di2.inspection_date)
              FROM `tabUnderground Inspection` di2
              INNER JOIN `tabUnderground Inspection Asset` dia2 ON dia2.parent = di2.name
              WHERE dia2.asset = dia.asset
          )
        """,
        tuple(asset_names),
        as_dict=True,
    )
    return {r["drainage_asset"]: r["condition_level"] for r in rows if r.get("drainage_asset")}


def _get_condition_style_map() -> dict:
    """Trả về {condition_level: style_dict} từ Drainage Condition Style."""
    rows = frappe.db.get_all(
        "Drainage Condition Style",
        filters={"is_active": 1},
        fields=[
            "condition_level", "color", "line_color", "icon_color",
            "polygon_fill_color", "polygon_stroke_color",
            "badge_text", "badge_color", "z_index", "blink",
        ],
    )
    return {r["condition_level"]: r for r in rows if r.get("condition_level")}


def _get_active_pump_set() -> set:
    """Trả về set gis_id của trạm bơm đang vận hành (operation_end IS NULL)."""
    rows = frappe.db.sql(
        """
        SELECT da.gis_id
        FROM `tabDrainage Pump Operation Log` pol
        INNER JOIN `tabUnderground Asset` da ON da.name = pol.pumping_station
        WHERE pol.operation_end IS NULL
          AND da.gis_id IS NOT NULL AND da.gis_id != ''
          AND da.infrastructure_type = 'DRAINAGE'
        """,
        as_dict=True,
    )
    return {r["gis_id"] for r in rows}


def _get_geometry_batch(gis_ids: list) -> dict:
    """
    Lấy geometry từ GIS Map theo batch gis_id.
    Trả về {gis_id: geometry_dict}.
    Gọi proxy GIS nội bộ — tái dùng pattern của proxy.py.
    """
    if not gis_ids:
        return {}

    try:
        from appgeo.underground_infrastructure.api.proxy import _get_gis_batch  # type: ignore
        return _get_gis_batch(gis_ids)
    except Exception:
        # fallback: trả về empty nếu GIS không khả dụng
        return {}


def _parse_json_list(value) -> list:
    """Parse chuỗi JSON list hoặc list thực sự thành list."""
    if not value:
        return []
    if isinstance(value, list):
        return value
    try:
        parsed = json.loads(value)
        return parsed if isinstance(parsed, list) else []
    except (json.JSONDecodeError, TypeError):
        return []
