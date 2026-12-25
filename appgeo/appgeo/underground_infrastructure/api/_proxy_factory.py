"""Factory sinh bộ endpoint whitelisted CRUD tài sản cho 1 loại hạ tầng ngầm,
dùng cho các module proxy theo-loại (vd electric_cable_proxy.py,
telecom_cable_proxy.py) — tránh copy-paste lại toàn bộ nội dung
proxy.py/water_supply_proxy.py cho mỗi loại hạ tầng mới.

proxy.py/water_supply_proxy.py (DRAINAGE/WATER_SUPPLY) giữ nguyên viết tay
để không phá vỡ endpoint đã có frontend gọi trực tiếp theo tên riêng
(get_drainage_assets, get_water_supply_assets...) — chỉ áp dụng factory này
cho các loại hạ tầng MỚI thêm sau Phase A/B.

Cách dùng trong 1 module proxy mới, vd electric_cable_proxy.py:

    from appgeo.underground_infrastructure.api._proxy_factory import build_asset_proxy_endpoints
    globals().update(build_asset_proxy_endpoints("ELECTRIC_CABLE", "electric_cable"))

Frappe whitelist resolve theo dotted path `module.function_name` bằng
getattr trên module đã import — không quan tâm __module__ gốc của hàm, nên
gán qua globals().update() ở module đích vẫn hoạt động đúng như định nghĩa
trực tiếp trong file đó.
"""
import frappe

from appgeo.underground_infrastructure.api import asset_proxy
from appgeo.underground_infrastructure.permissions import check_infrastructure_access, require_permission


def build_asset_proxy_endpoints(infrastructure_type: str, permission_prefix: str) -> dict:
    view_perm = f"{permission_prefix}:view"
    edit_perm = f"{permission_prefix}:edit"

    @frappe.whitelist()
    def get_schema_metadata(id_directory: str):
        check_infrastructure_access(infrastructure_type)
        require_permission(view_perm)
        return asset_proxy.get_schema_metadata(id_directory, infrastructure_type)

    @frappe.whitelist()
    def get_assets(id_directories=None, id_project=None, id_area=None,
                   catchment_zone=None, drainage_subzone=None,
                   skip=0, count=0, search=""):
        check_infrastructure_access(infrastructure_type)
        require_permission(view_perm)
        return asset_proxy.get_assets(
            id_directories=id_directories,
            id_project=id_project,
            id_area=id_area,
            catchment_zone=catchment_zone,
            drainage_subzone=drainage_subzone,
            skip=skip,
            count=count,
            search=search,
            infrastructure_type=infrastructure_type,
        )

    @frappe.whitelist()
    def get_asset(gis_id: str):
        check_infrastructure_access(infrastructure_type)
        require_permission(view_perm)
        return asset_proxy.get_asset(gis_id, infrastructure_type)

    @frappe.whitelist()
    def upload_3d_model_s3():
        check_infrastructure_access(infrastructure_type)
        require_permission(edit_perm)
        return asset_proxy.upload_3d_model_s3()

    @frappe.whitelist()
    def create_asset():
        check_infrastructure_access(infrastructure_type)
        require_permission(edit_perm)
        payload = frappe.request.json
        return asset_proxy.create_asset(payload, infrastructure_type)

    @frappe.whitelist()
    def bulk_create_assets():
        check_infrastructure_access(infrastructure_type)
        require_permission(edit_perm)
        payload = frappe.request.json
        raw_list = payload.get("assets") or []
        return asset_proxy.bulk_create_assets(raw_list, infrastructure_type)

    @frappe.whitelist()
    def update_asset():
        check_infrastructure_access(infrastructure_type)
        require_permission(edit_perm)
        payload = frappe.request.json
        return asset_proxy.update_asset(payload, infrastructure_type)

    @frappe.whitelist()
    def delete_asset(gis_id: str, delete_3d_only: int = 0):
        check_infrastructure_access(infrastructure_type)
        require_permission(edit_perm)
        return asset_proxy.delete_asset(gis_id, delete_3d_only, infrastructure_type)

    @frappe.whitelist()
    def get_directories():
        check_infrastructure_access(infrastructure_type)
        require_permission(view_perm)
        return asset_proxy.get_directories(infrastructure_type)

    @frappe.whitelist()
    def sync_all_3d_models():
        check_infrastructure_access(infrastructure_type)
        require_permission(edit_perm)
        return asset_proxy.sync_all_3d_models(infrastructure_type)

    def _get_gis_batch(gis_ids: list) -> dict:
        return asset_proxy._get_gis_batch(gis_ids)

    return {
        "get_schema_metadata": get_schema_metadata,
        f"get_{permission_prefix}_assets": get_assets,
        f"get_{permission_prefix}_asset": get_asset,
        "upload_3d_model_s3": upload_3d_model_s3,
        f"create_{permission_prefix}_asset": create_asset,
        f"bulk_create_{permission_prefix}_assets": bulk_create_assets,
        f"update_{permission_prefix}_asset": update_asset,
        f"delete_{permission_prefix}_asset": delete_asset,
        "get_directories": get_directories,
        "sync_all_3d_models": sync_all_3d_models,
        "_get_gis_batch": _get_gis_batch,
    }
