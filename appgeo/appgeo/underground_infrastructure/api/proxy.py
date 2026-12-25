import frappe
from appgeo.underground_infrastructure.api import asset_proxy
from appgeo.underground_infrastructure.api.users import check_infrastructure_access
from appgeo.underground_infrastructure.permissions import require_permission


@frappe.whitelist()
def get_schema_metadata(id_directory: str):
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:view")
    return asset_proxy.get_schema_metadata(id_directory, "DRAINAGE")


@frappe.whitelist()
def get_drainage_assets(id_directories=None, id_project=None, id_area=None,
                        catchment_zone=None, drainage_subzone=None,
                        skip=0, count=0, search=""):
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:view")
    return asset_proxy.get_assets(
        id_directories=id_directories,
        id_project=id_project,
        id_area=id_area,
        catchment_zone=catchment_zone,
        drainage_subzone=drainage_subzone,
        skip=skip,
        count=count,
        search=search,
        infrastructure_type="DRAINAGE",
    )


@frappe.whitelist()
def get_drainage_asset(gis_id: str):
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:view")
    return asset_proxy.get_asset(gis_id, "DRAINAGE")


@frappe.whitelist()
def upload_3d_model_s3():
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:edit")
    return asset_proxy.upload_3d_model_s3()


@frappe.whitelist()
def create_drainage_asset():
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:edit")
    payload = frappe.request.json
    return asset_proxy.create_asset(payload, "DRAINAGE")


@frappe.whitelist()
def bulk_create_drainage_assets():
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:edit")
    payload = frappe.request.json
    raw_list = (
        payload.get("drainage_assets")
        or payload.get("trees")
        or []
    )
    return asset_proxy.bulk_create_assets(raw_list, "DRAINAGE")


@frappe.whitelist()
def update_drainage_asset():
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:edit")
    payload = frappe.request.json
    return asset_proxy.update_asset(payload, "DRAINAGE")


@frappe.whitelist()
def delete_drainage_asset(gis_id: str, delete_3d_only: int = 0):
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:edit")
    return asset_proxy.delete_asset(gis_id, delete_3d_only, "DRAINAGE")


@frappe.whitelist()
def get_directories():
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:view")
    return asset_proxy.get_directories("DRAINAGE")


@frappe.whitelist()
def sync_all_3d_models():
    check_infrastructure_access("DRAINAGE")
    require_permission("drainage:edit")
    return asset_proxy.sync_all_3d_models("DRAINAGE")


def _get_gis_batch(gis_ids: list) -> dict:
    return asset_proxy._get_gis_batch(gis_ids)
