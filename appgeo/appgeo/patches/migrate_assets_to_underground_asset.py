import frappe

# Migrate dữ liệu thật từ "Drainage Asset"/"Water Supply Asset" và "Drainage Asset Spec"/
# "Water Supply Asset Spec" sang 2 DocType gộp chung "Underground Asset"/"Underground Asset Spec".
#
# QUAN TRỌNG: giữ nguyên cột `name` của từng record khi copy sang bảng mới — đây là điều kiện sống
# còn để các Link field ở doctype khác (Flood Event Asset, Drainage Pump Operation Log, Catchment
# Zone, Drainage Subzone, Underground Work Order Asset...) không bị đứt tham chiếu. Dùng raw SQL
# INSERT...SELECT để copy chính xác từng cột, kể cả cột PostGIS `geom` (không phải field Frappe
# thường nên không thể copy qua ORM).
#
# Patch này CHỈ COPY dữ liệu — KHÔNG xoá bảng cũ, không đổi code đọc/viết nào. Việc đó làm ở Phase 2
# sau khi xác nhận dữ liệu migrate đúng trên môi trường thật.

ASSET_COLUMNS = [
    "name", "creation", "modified", "modified_by", "owner", "docstatus", "idx",
    '"_user_tags"', '"_comments"', '"_assign"', '"_liked_by"',
    "gis_id", "id_directory", "asset_code", "asset_name", "asset_subtype",
    "spec_id", "project_id", "area_code", "road_id",
    "management_units_id", "execution_units_id", "upstream_asset", "downstream_asset",
    "model3d_id", "model3d_url", "model3d_properties", "is_active", "notes", "properties", "geom",
]

SPEC_COLUMNS = [
    "name", "creation", "modified", "modified_by", "owner", "docstatus", "idx",
    '"_user_tags"', '"_comments"', '"_assign"', '"_liked_by"',
    "spec_code", "spec_name", "asset_subtype", "manufacturer", "standard_code", "nominal_size",
    "rated_capacity", "design_lifespan_years", "unit_cost", "default_2d", "default_model_3d_url",
    "default_3d_properties", "render_geometry_type", "cesium_render_type",
    "line_color", "line_width", "line_dash",
    "pipe_diameter_m", "default_depth_m", "pipe_3d_color", "pipe_3d_opacity",
    "polygon_fill_color", "polygon_stroke_color", "polygon_fill_opacity",
    "style_json", "is_active", "notes",
]


# Các DocType nguồn (Drainage/Water Supply Asset, Asset Spec) đã bị xoá khỏi code.
# Trên site MỚI (chưa từng cài các DocType này) thì các bảng dưới đây không tồn tại —
# phải kiểm tra trước khi SELECT, nếu không "bench migrate" sẽ crash vì bảng không có.
# Trên site CŨ đã có data thật, bảng vẫn còn nguyên (Frappe không tự DROP TABLE khi xoá
# DocType code) nên patch vẫn copy data như bình thường, không mất gì.


def _migrate_assets():
    if not frappe.db.table_exists("Drainage Asset") and not frappe.db.table_exists("Water Supply Asset"):
        return

    dest_cols = ", ".join(ASSET_COLUMNS) + ", infrastructure_type, catchment_zone, drainage_subzone"

    if frappe.db.table_exists("Drainage Asset"):
        # Drainage Asset có sẵn catchment_zone/drainage_subzone -> copy nguyên
        frappe.db.sql(f'''
            INSERT INTO "tabUnderground Asset" ({dest_cols})
            SELECT {", ".join(ASSET_COLUMNS)}, 'DRAINAGE', catchment_zone, drainage_subzone
            FROM "tabDrainage Asset"
            ON CONFLICT (name) DO NOTHING
        ''')

    if frappe.db.table_exists("Water Supply Asset"):
        # Water Supply Asset không có catchment_zone/drainage_subzone -> NULL
        frappe.db.sql(f'''
            INSERT INTO "tabUnderground Asset" ({dest_cols})
            SELECT {", ".join(ASSET_COLUMNS)}, 'WATER_SUPPLY', NULL, NULL
            FROM "tabWater Supply Asset"
            ON CONFLICT (name) DO NOTHING
        ''')


def _migrate_specs():
    has_drainage_spec = frappe.db.table_exists("Drainage Asset Spec")
    has_water_supply_spec = frappe.db.table_exists("Water Supply Asset Spec")
    if not has_drainage_spec and not has_water_supply_spec:
        return

    # spec_code có unique constraint trên cả 2 bảng nguồn -> nếu trùng giữa Drainage và Water Supply,
    # insert thẳng sẽ vi phạm unique constraint của bảng đích. name (hash) mới là khoá thật được Link
    # tới (Drainage Asset.spec_id / Water Supply Asset.spec_id) — đổi spec_code không ảnh hưởng Link.
    dup_set = set()
    if has_drainage_spec and has_water_supply_spec:
        dup_codes = frappe.db.sql('''
            SELECT d.spec_code FROM "tabDrainage Asset Spec" d
            INNER JOIN "tabWater Supply Asset Spec" w ON w.spec_code = d.spec_code
        ''', as_dict=True)
        dup_set = {r.spec_code for r in dup_codes}
        if dup_set:
            frappe.log_error(
                f"Trùng spec_code giữa Drainage Asset Spec và Water Supply Asset Spec: {sorted(dup_set)}. "
                "Đã tự thêm hậu tố '-WS' cho bản Water Supply khi migrate sang Underground Asset Spec.",
                "migrate_assets_to_underground_asset"
            )

    dest_cols = ", ".join(SPEC_COLUMNS) + ", infrastructure_type"

    if has_drainage_spec:
        frappe.db.sql(f'''
            INSERT INTO "tabUnderground Asset Spec" ({dest_cols})
            SELECT {", ".join(SPEC_COLUMNS)}, 'DRAINAGE'
            FROM "tabDrainage Asset Spec"
            ON CONFLICT (name) DO NOTHING
        ''')

    if has_water_supply_spec:
        if dup_set:
            dup_list = list(dup_set)
            placeholders = ", ".join(["%s"] * len(dup_list))
            spec_code_expr = f"(CASE WHEN spec_code IN ({placeholders}) THEN spec_code || '-WS' ELSE spec_code END)"
        else:
            dup_list = []
            spec_code_expr = "spec_code"

        spec_cols_ws = ", ".join(
            spec_code_expr if c == "spec_code" else c for c in SPEC_COLUMNS
        )
        frappe.db.sql(f'''
            INSERT INTO "tabUnderground Asset Spec" ({dest_cols})
            SELECT {spec_cols_ws}, 'WATER_SUPPLY'
            FROM "tabWater Supply Asset Spec"
            ON CONFLICT (name) DO NOTHING
        ''', tuple(dup_list))


def execute():
    _migrate_assets()
    _migrate_specs()
    frappe.db.commit()
