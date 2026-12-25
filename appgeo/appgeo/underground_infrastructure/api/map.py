import frappe
from appgeo.underground_infrastructure.api.users import check_infrastructure_access
from appgeo.underground_infrastructure.permissions import require_permission


@frappe.whitelist()
def get_asset_markers(area=None, catchment_zone=None, subzone=None,
                      asset_subtype=None, condition_level=None, limit=500):
    check_infrastructure_access("DRAINAGE")
    require_permission("map:view")
    conditions = ["da.is_active = 1", "da.infrastructure_type = 'DRAINAGE'"]
    values = {"limit": int(limit)}

    if area:
        conditions.append("da.area_code = %(area)s")
        values["area"] = area
    if catchment_zone:
        conditions.append("da.catchment_zone = %(catchment_zone)s")
        values["catchment_zone"] = catchment_zone
    if subzone:
        conditions.append("da.drainage_subzone = %(subzone)s")
        values["subzone"] = subzone
    if asset_subtype:
        conditions.append("da.asset_subtype = %(asset_subtype)s")
        values["asset_subtype"] = asset_subtype

    where = " AND ".join(conditions)

    if condition_level:
        values["condition_level"] = condition_level
        return frappe.db.sql(f"""
            WITH latest_ins AS (
                SELECT dia.asset as drainage_asset,
                       di.condition_level,
                       di.blockage_percent
                FROM `tabUnderground Inspection Asset` dia
                INNER JOIN `tabUnderground Inspection` di ON di.name = dia.parent
                WHERE di.inspection_date = (
                    SELECT MAX(di2.inspection_date)
                    FROM `tabUnderground Inspection` di2
                    INNER JOIN `tabUnderground Inspection Asset` dia2 ON dia2.parent = di2.name
                    WHERE dia2.asset = dia.asset
                )
            )
            SELECT
                da.name, da.gis_id, da.asset_code, da.asset_name,
                da.asset_subtype, da.area_code,
                da.catchment_zone, da.drainage_subzone,
                li.condition_level, li.blockage_percent
            FROM `tabUnderground Asset` da
            INNER JOIN latest_ins li ON li.drainage_asset = da.name
            WHERE {where}
            AND li.condition_level = %(condition_level)s
            LIMIT %(limit)s
        """, values, as_dict=True)

    return frappe.db.sql(f"""
        SELECT
            da.name, da.gis_id, da.asset_code, da.asset_name,
            da.asset_subtype, da.area_code,
            da.catchment_zone, da.drainage_subzone
        FROM `tabUnderground Asset` da
        WHERE {where}
        LIMIT %(limit)s
    """, values, as_dict=True)


@frappe.whitelist()
def get_incident_markers(status=None, flooding_only=False, limit=200):
    check_infrastructure_access("DRAINAGE")
    require_permission("map:view")
    conditions = ["inc.infrastructure_type = 'DRAINAGE'"]
    values = {"limit": int(limit)}

    if status:
        conditions.append("inc.status = %(status)s")
        values["status"] = status
    else:
        conditions.append("inc.status NOT IN ('Closed','Cancelled')")

    if flooding_only:
        conditions.append("inc.flooding_confirmed = 1")

    where = " AND ".join(conditions)

    return frappe.db.sql(f"""
        SELECT
            inc.name, inc.incident_code, inc.incident_type,
            inc.incident_level, inc.incident_datetime,
            inc.status, inc.flooding_confirmed, inc.flooding_depth_cm,
            inc.affected_subzone, inc.affected_catchment,
            inc.location_description
        FROM `tabUnderground Incident` inc
        WHERE {where}
        ORDER BY inc.incident_datetime DESC
        LIMIT %(limit)s
    """, values, as_dict=True)


@frappe.whitelist()
def get_flood_event_markers(status=None, limit=50):
    check_infrastructure_access("DRAINAGE")
    require_permission("map:view")
    filters = {}
    if status:
        filters["status"] = status
    else:
        filters["status"] = ["in", ["Active", "Receding"]]

    return frappe.db.get_all("Flood Event",
        filters=filters,
        fields=[
            "name", "event_code", "event_name",
            "start_datetime", "catchment_zone",
            "max_flooding_depth_cm", "flooding_area_ha",
            "status",
        ],
        order_by="start_datetime desc",
        limit=int(limit)
    )


@frappe.whitelist()
def get_network_topology(subzone=None, catchment_zone=None, limit=1000):
    check_infrastructure_access("DRAINAGE")
    require_permission("map:view")
    conditions = ["da.is_active = 1", "da.infrastructure_type = 'DRAINAGE'"]
    values = {"limit": int(limit)}

    if subzone:
        conditions.append("da.drainage_subzone = %(subzone)s")
        values["subzone"] = subzone
    if catchment_zone:
        conditions.append("da.catchment_zone = %(catchment_zone)s")
        values["catchment_zone"] = catchment_zone

    where = " AND ".join(conditions)

    return frappe.db.sql(f"""
        SELECT
            da.name, da.gis_id, da.asset_code, da.asset_name,
            da.asset_subtype,
            da.upstream_asset, da.downstream_asset,
            da.drainage_subzone, da.catchment_zone
        FROM `tabUnderground Asset` da
        WHERE {where}
        AND (da.upstream_asset IS NOT NULL OR da.downstream_asset IS NOT NULL)
        LIMIT %(limit)s
    """, values, as_dict=True)
