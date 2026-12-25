# -*- coding: utf-8 -*-
import frappe

# "Không thay thế" dùng chung cho mọi loại hạ tầng ngầm -> infrastructure_type=None.
DEFAULT_REPLACED_COMPONENTS = {
    "DRAINAGE": {
        "Nắp hố ga": "Nắp hố ga",
        "Khung thu": "Khung thu",
        "Đoạn cống": "Đoạn cống",
        "Van cửa xả": "Van cửa xả",
        "Máy bơm": "Máy bơm",
    },
    "WATER_SUPPLY": {
        "Đoạn ống": "Đoạn ống",
        "Van chặn": "Van chặn",
        "Van xả khí": "Van xả khí",
        "Van giảm áp": "Van giảm áp",
        "Trụ cứu hỏa": "Trụ cứu hỏa",
        "Đồng hồ đo": "Đồng hồ đo",
        "Phụ kiện ống": "Phụ kiện ống",
    },
    "ELECTRIC_CABLE": {
        "Đoạn cáp điện": "Đoạn cáp điện",
        "Hộp nối cáp": "Hộp nối cáp",
        "Tủ phân phối điện": "Tủ phân phối điện",
    },
    "TELECOM_CABLE": {
        "Đoạn cáp viễn thông": "Đoạn cáp viễn thông",
        "Hộp măng xông": "Hộp măng xông",
        "Tủ phân phối viễn thông": "Tủ phân phối viễn thông",
    },
    None: {
        "Không thay thế": "Không thay thế / Không có",
    },
}


def _seed(infrastructure_type, items):
    inserted = 0
    skipped = 0
    for value, display_name_vi in items.items():
        if frappe.db.exists("Underground Replaced Component", value):
            skipped += 1
            continue

        doc = frappe.get_doc({
            "doctype": "Underground Replaced Component",
            "component_name": value,
            "infrastructure_type": infrastructure_type,
            "display_name_vi": display_name_vi,
            "is_active": 1,
        })
        doc.insert(ignore_permissions=True)
        inserted += 1

    print(f"Done seeding Underground Replaced Component ({infrastructure_type}): {inserted} inserted, {skipped} skipped.")


def run():
    frappe.flags.ignore_permissions = True
    for infrastructure_type, items in DEFAULT_REPLACED_COMPONENTS.items():
        _seed(infrastructure_type, items)
    frappe.db.commit()
