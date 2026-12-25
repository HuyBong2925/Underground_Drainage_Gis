import json
import frappe


def run():
    """
    Run the backfill data migration script for Underground Incidents and Inspections.
    Applies the new hybrid JSON schema to historical data safely.
    
    Usage:
        bench --site bimspace.local execute appgeo.underground_infrastructure.migrate_incidents_json.run
    """
    frappe.flags.ignore_permissions = True
    print("Starting data migration...")
    
    # 1. Migrate Underground Incidents
    print("Migrating Underground Incidents...")
    incidents = frappe.get_all("Underground Incident", fields=["name", "flooding_depth_cm", "flooding_area_m2", "infrastructure_type"])
    migrated_incidents = 0
    for inc in incidents:
        details = {}
        if inc.flooding_depth_cm is not None:
            details["flooding_depth_cm"] = inc.flooding_depth_cm
        if inc.flooding_area_m2 is not None:
            details["flooding_area_m2"] = inc.flooding_area_m2
            
        frappe.db.set_value("Underground Incident", inc.name, {
            "infrastructure_type": "DRAINAGE",
            "incident_details": json.dumps(details, ensure_ascii=False)
        }, update_modified=False)
        migrated_incidents += 1

    # 2. Migrate Underground Inspections
    print("Migrating Underground Inspections...")
    inspections = frappe.get_all("Underground Inspection", fields=[
        "name", "flow_velocity_ms", "measured_flow_m3s", "water_level_m", 
        "rainfall_prior_24h_mm", "sediment_depth_cm", "sediment_fill_percent", "blockage_percent", "blockage_type"
    ])
    migrated_inspections = 0
    for insp in inspections:
        details = {}
        static_fields = [
            "flow_velocity_ms", "measured_flow_m3s", "water_level_m", 
            "rainfall_prior_24h_mm", "sediment_depth_cm", "sediment_fill_percent", 
            "blockage_percent", "blockage_type"
        ]
        for field in static_fields:
            val = insp.get(field)
            if val is not None:
                details[field] = val
                
        frappe.db.set_value("Underground Inspection", insp.name, {
            "infrastructure_type": "DRAINAGE",
            "inspection_details": json.dumps(details, ensure_ascii=False)
        }, update_modified=False)
        migrated_inspections += 1

    # 3. Migrate Underground Work Orders
    print("Migrating Underground Work Orders...")
    work_orders = frappe.get_all("Underground Work Order", fields=["name"])
    migrated_work_orders = 0
    for wo in work_orders:
        frappe.db.set_value("Underground Work Order", wo.name, {
            "infrastructure_type": "DRAINAGE"
        }, update_modified=False)
        migrated_work_orders += 1

    frappe.db.commit()
    print("Migration completed successfully!")
    print(f"Migrated: {migrated_incidents} incidents, {migrated_inspections} inspections, {migrated_work_orders} work orders.")
    return {
        "migrated_incidents": migrated_incidents,
        "migrated_inspections": migrated_inspections,
        "migrated_work_orders": migrated_work_orders
    }


def verify():
    """
    Verify the migrated data.
    
    Usage:
        bench --site bimspace.local execute appgeo.underground_infrastructure.migrate_incidents_json.verify
    """
    print("Verifying migration...")
    sample_inc = frappe.get_all("Underground Incident", fields=["name", "flooding_depth_cm", "incident_details", "infrastructure_type"], limit=5)
    print("Sample Incidents:")
    for doc in sample_inc:
        print(f"Name: {doc.name}, Type: {doc.infrastructure_type}, Static Depth: {doc.flooding_depth_cm}, JSON details: {doc.incident_details}")
        
    sample_insp = frappe.get_all("Underground Inspection", fields=["name", "sediment_depth_cm", "inspection_details", "infrastructure_type"], limit=5)
    print("Sample Inspections:")
    for doc in sample_insp:
        print(f"Name: {doc.name}, Type: {doc.infrastructure_type}, Static Depth: {doc.sediment_depth_cm}, JSON details: {doc.inspection_details}")
