# -*- coding: utf-8 -*-
import frappe

DEFAULT_PIPE_MATERIALS = {
    "HDPE": "HDPE",
    "Ductile Iron": "Gang dẻo",
    "Steel": "Thép",
    "uPVC": "uPVC",
    "Concrete": "Bê tông"
}

def run():
    frappe.flags.ignore_permissions = True
    inserted = 0
    skipped = 0

    print("Seeding Pipe Materials...")
    for material_name, display_name_vi in DEFAULT_PIPE_MATERIALS.items():
        if frappe.db.exists("Pipe Material", material_name):
            print(f"  Pipe Material '{material_name}' already exists, skipping...")
            skipped += 1
            continue

        doc = frappe.get_doc({
            "doctype": "Pipe Material",
            "material_name": material_name,
            "display_name_vi": display_name_vi,
            "description": f"Vật liệu ống {display_name_vi}",
            "is_active": 1
        })
        doc.insert(ignore_permissions=True)
        inserted += 1

    frappe.db.commit()
    print(f"Done seeding Pipe Materials: {inserted} inserted, {skipped} skipped.")
