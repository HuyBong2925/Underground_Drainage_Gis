import frappe
from appgeo.streetlight_management.api.proxy import get_directories, get_schema_metadata

frappe.init(site="appgeo.dthub.cloud")
frappe.connect()

dirs = get_directories().get("data", [])
for d in dirs:
    print(f"Dir: {d.get('name')} ({d.get('id')})")
    schema = get_schema_metadata(d.get("id"))
    for p in schema.get("data", {}).get("listProperties", []):
        if "loại" in p.get("nameProperties", "").lower() or "cột" in p.get("nameProperties", "").lower():
            print("  ", p.get("nameProperties"), "->", p.get("codeProperties"))
