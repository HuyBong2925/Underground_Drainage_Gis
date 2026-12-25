import frappe
from appgeo.underground_infrastructure.api import asset_proxy
from appgeo.underground_infrastructure.api.users import check_infrastructure_access
from appgeo.underground_infrastructure.permissions import require_permission


@frappe.whitelist()
def get_schema_metadata(id_directory: str):
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:view")
    return asset_proxy.get_schema_metadata(id_directory, "WATER_SUPPLY")


@frappe.whitelist()
def get_water_supply_assets(id_directories=None, id_project=None, id_area=None,
                             skip=0, count=0, search=""):
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:view")
    return asset_proxy.get_assets(
        id_directories=id_directories,
        id_project=id_project,
        id_area=id_area,
        skip=skip,
        count=count,
        search=search,
        infrastructure_type="WATER_SUPPLY",
    )


@frappe.whitelist()
def get_water_supply_asset(gis_id: str):
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:view")
    return asset_proxy.get_asset(gis_id, "WATER_SUPPLY")


@frappe.whitelist()
def upload_3d_model_s3():
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:edit")
    return asset_proxy.upload_3d_model_s3()


@frappe.whitelist()
def create_water_supply_asset():
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:edit")
    payload = frappe.request.json
    return asset_proxy.create_asset(payload, "WATER_SUPPLY")


@frappe.whitelist()
def bulk_create_water_supply_assets():
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:edit")
    payload = frappe.request.json
    raw_list = (
        payload.get("trees")
        or payload.get("water_supply_assets")
        or []
    )
    return asset_proxy.bulk_create_assets(raw_list, "WATER_SUPPLY")


@frappe.whitelist()
def update_water_supply_asset():
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:edit")
    payload = frappe.request.json
    return asset_proxy.update_asset(payload, "WATER_SUPPLY")


@frappe.whitelist()
def delete_water_supply_asset(gis_id: str, delete_3d_only: int = 0):
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:edit")
    return asset_proxy.delete_asset(gis_id, delete_3d_only, "WATER_SUPPLY")


@frappe.whitelist()
def get_directories():
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:view")
    return asset_proxy.get_directories("WATER_SUPPLY")


@frappe.whitelist()
def sync_all_3d_models():
    check_infrastructure_access("WATER_SUPPLY")
    require_permission("water_supply:edit")
    return asset_proxy.sync_all_3d_models("WATER_SUPPLY")


def _get_gis_batch(gis_ids: list) -> dict:
    return asset_proxy._get_gis_batch(gis_ids)
