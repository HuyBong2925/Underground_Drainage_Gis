"""
Seed mock Water Supply Asset (geometry + business data) để test tính năng map ngay,
vì hiện chưa có dữ liệu thật (gismap.dthub.cloud không có directory Cấp nước).
Dữ liệu thật sẽ thêm sau qua flow tạo asset bình thường khi có.

Usage:
    bench --site bimspace.local execute appgeo.underground_infrastructure.seed_mock_assets.run
"""

import json
import uuid
import random

import frappe

DEFAULT_LNG = 108.2068
DEFAULT_LAT = 16.0471

# 3 mock asset mỗi subtype, lệch nhẹ quanh tâm bản đồ mặc định (Đà Nẵng)
ASSETS_PER_SUBTYPE = 3


def _random_point():
    return [
        DEFAULT_LNG + random.uniform(-0.03, 0.03),
        DEFAULT_LAT + random.uniform(-0.03, 0.03),
    ]


def _random_line():
    p1 = _random_point()
    p2 = [p1[0] + random.uniform(-0.01, 0.01), p1[1] + random.uniform(-0.01, 0.01)]
    return [p1, p2]


def _mock_geometry(asset_subtype):
    if asset_subtype == "Water Pipe":
        return {"type": "LineString", "coordinates": _random_line()}
    return {"type": "Point", "coordinates": _random_point()}


def run():
    frappe.flags.ignore_permissions = True

    layers = frappe.get_all(
        "Underground GIS Layer",
        filters={"infrastructure_type": "WATER_SUPPLY", "is_active": 1},
        fields=["asset_subtype", "gis_directory_id", "display_name_vi"],
    )
    if not layers:
        print("Chưa có Underground GIS Layer cho WATER_SUPPLY — chạy patch seed_gis_layers trước.")
        return

    created = 0
    for layer in layers:
        existing_count = frappe.db.count("Underground Asset", {
            "infrastructure_type": "WATER_SUPPLY",
            "asset_subtype": layer.asset_subtype
        })
        if existing_count >= ASSETS_PER_SUBTYPE:
            continue

        for i in range(ASSETS_PER_SUBTYPE - existing_count):
            geometry = _mock_geometry(layer.asset_subtype)
            doc = frappe.get_doc({
                "doctype": "Underground Asset",
                "gis_id": str(uuid.uuid4()),
                "infrastructure_type": "WATER_SUPPLY",
                "id_directory": layer.gis_directory_id,
                "asset_name": f"{layer.display_name_vi} mẫu {existing_count + i + 1}",
                "asset_code": f"MOCK-{layer.asset_subtype.upper().replace(' ', '')}-{existing_count + i + 1}",
                "asset_subtype": layer.asset_subtype,
                "is_active": 1,
                "geojson_data": json.dumps(geometry),
            })
            doc.insert(ignore_permissions=True)
            created += 1

    frappe.db.commit()
    print(f"Đã seed {created} Water Supply Asset mock vào Underground Asset.")
