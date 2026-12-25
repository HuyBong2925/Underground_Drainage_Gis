from __future__ import annotations

from datetime import date, timedelta

import frappe

from appgeo.streetlight_management import constants as C


APP_NAME = "geo-lights-web"
OWNER = "Administrator"
PROVINCE = "Đà Nẵng"
WARD = "Sơn Trà"


def _today(offset: int = 0) -> str:
    return (date.today() + timedelta(days=offset)).isoformat()


def _table_exists(doctype: str) -> bool:
    return frappe.db.table_exists(doctype)


def _upsert(doctype: str, key_field: str, data: dict, child_tables: dict[str, list[dict]] | None = None) -> str | None:
    if not _table_exists(doctype):
        return None

    key_value = data.get(key_field)
    name = frappe.db.get_value(doctype, {key_field: key_value}, "name") if key_value else None
    if not name and data.get("name") and frappe.db.exists(doctype, data.get("name")):
        name = data.get("name")
    if not name and key_value and frappe.db.exists(doctype, key_value):
        name = key_value

    if name:
        doc = frappe.get_doc(doctype, name)
        for field, value in data.items():
            if field != "doctype":
                doc.set(field, value)
        if child_tables:
            for table_field, rows in child_tables.items():
                doc.set(table_field, [])
                for row in rows:
                    doc.append(table_field, row)
        doc.flags.ignore_permissions = True
        doc.save(ignore_permissions=True)
        return doc.name

    doc = frappe.get_doc({"doctype": doctype, **data})
    if child_tables:
        for table_field, rows in child_tables.items():
            for row in rows:
                doc.append(table_field, row)
    doc.flags.ignore_permissions = True
    doc.insert(ignore_permissions=True)
    return doc.name


def _seed_categories() -> dict[str, int]:
    """Seed all category tables for streetlight and green tree management."""
    category_sets = {
        "Streetlight Incident Type": ("incident_type", [
            ("Lamp Out", "Bong den khong sang"),
            ("Flickering", "Den chop tat"),
            ("Pole Damaged", "Cot den hu hong"),
            ("Cable Exposed", "Day dien ho"),
            ("Controller Fault", "Tu dieu khien loi"),
            ("Accident Impact", "Va cham giao thong"),
        ]),
        "Streetlight Incident Source": ("incident_source", [
            ("Field", "Nhan vien hien truong"),
            ("Report", "Phan anh noi bo"),
            ("Sensor", "Cam bien/IoT"),
            ("Citizen", "Nguoi dan phan anh"),
            ("Patrol", "Tuan tra dinh ky"),
        ]),
        "Streetlight Inspection Type": ("inspection_type", [
            ("Routine", "Kiem tra thuong xuyen"),
            ("Emergency", "Kiem tra khan cap"),
            ("Periodic", "Kiem tra dinh ky"),
            ("Handover", "Kiem tra ban giao"),
        ]),
        "Streetlight Electrical Status": ("electrical_status_name", [
            ("Good", "He thong dien tot"),
            ("Dim", "Anh sang yeu"),
            ("Flickering", "Chap chon"),
            ("Out", "Khong sang"),
            ("Damaged", "Hu hong"),
        ]),
        "Streetlight Pole Condition": ("pole_condition_name", [
            ("Good", "Cot tot"),
            ("Rust", "Ri set"),
            ("Damaged", "Hu hong"),
            ("Leaning", "Nghieng"),
            ("Broken", "Gay/do"),
        ]),
        "Streetlight Wiring Condition": ("wiring_condition_name", [
            ("Good", "Day dan tot"),
            ("Worn", "Cu mon"),
            ("Exposed", "Ho day"),
            ("Damaged", "Hu hong"),
        ]),
        "Streetlight Plan Type": ("plan_type_name", [
            ("Routine Maintenance", "Bao tri dinh ky"),
            ("Repair Campaign", "Dot sua chua"),
            ("LED Upgrade", "Nang cap LED"),
            ("Emergency Response", "Xu ly khan cap"),
        ]),
        "Streetlight Work Action Type": ("action_type_name", [
            ("Inspect", "Kiem tra"),
            ("Repair", "Sua chua"),
            ("Replace", "Thay the"),
            ("Clean", "Ve sinh"),
            ("Upgrade", "Nang cap"),
        ]),
        "Acceptance Result": ("result_name", [
            ("Pass", "Dat nghiem thu"),
            ("Fail", "Khong dat"),
            ("Conditional Pass", "Dat co dieu kien"),
        ]),
        "Priority Level": ("priority_level_name", [
            ("Low", "Thap"),
            ("Medium", "Trung binh"),
            ("High", "Cao"),
            ("Very High", "Rat cao"),
        ]),
        "Safety Level": ("safety_level_name", [
            ("Good", "An toan"),
            ("Needs Attention", "Can theo doi"),
            ("Faulty", "Loi"),
            ("Critical", "Nguy cap"),
        ]),
    }

    touched: dict[str, int] = {}
    for doctype, (key_field, rows) in category_sets.items():
        count = 0
        for value, description in rows:
            if _upsert(doctype, key_field, {
                key_field: value,
                "description": description,
                "is_active": 1,
            }):
                count += 1
        touched[doctype] = count
    return touched


def _seed_common() -> dict[str, int]:
    """Seed common master data: Units, Areas, Routes, and Attachment Groups for Son Tra ward, Da Nang."""
    
    # Organization Units
    units = [
        ("ST-MGMT", "Trung tam Quan ly Chieu sang Sơn Trà", "Government Management Office", "Tran Minh Hieu"),
        ("ST-OPS-A", "Doi Van hanh Chieu sang A Sơn Trà", "Execution Unit", "Pham Thi Lan"),
        ("ST-OPS-B", "Doi Van hanh Chieu sang B Sơn Trà", "Execution Unit", "Nguyen Quoc Tuan"),
        ("ST-SUP", "To Giam sat Ky thuat Sơn Trà", "Supervision Unit", "Hoang Van Duc"),
    ]
    
    for code, name, unit_type, contact in units:
        _upsert("Unit", "unit_code", {
            "unit_code": code,
            "unit_name": name,
            "unit_type": unit_type,
            "contact_person": contact,
            "phone_number": "0905" + code[-1] * 4,
            "email": f"{code.lower()}@sontradanang.vn",
            "address": f"Phuong {WARD}, Thanh pho {PROVINCE}",
            "service_scope": "Quan ly va van hanh he thong den duong pho",
            "is_active": 1,
            "app_name": APP_NAME,
        })
        _upsert("Streetlight Unit", "unit_code", {
            "unit_code": code,
            "unit_name": name,
            "unit_type": unit_type,
            "contact_person": contact,
            "phone_number": "0905" + code[-1] * 4,
            "email": f"{code.lower()}@sontradanang.vn",
            "address": f"Phuong {WARD}, Thanh pho {PROVINCE}",
            "is_active": 1,
            "description": f"Seed data for {WARD}, {PROVINCE}",
        })

    # Areas in Son Tra ward with realistic coordinates (16.0°N - 16.1°N, 107.9°E - 108.0°E)
    areas = [
        ("ST-AREA-001", "Khu vuc Duong Nui Thanh", "Road Segment", "Tran Phu", 16.0620, 107.9875, 185000),
        ("ST-AREA-002", "Khu vuc Pho Tran Hung Dao", "Main Street", "Son Tra", 16.0680, 107.9920, 156000),
        ("ST-AREA-003", "Khu vuc Duong Hoang Hoa Tham", "Road Segment", "Son Tra", 16.0590, 107.9850, 124000),
        ("ST-AREA-004", "Khu dan cu Thao Dien", "Residential Area", "Son Tra", 16.0510, 107.9780, 98000),
        ("ST-AREA-005", "Khu vuc Duong Man Thiep", "Road Segment", "Son Tra", 16.0750, 107.9980, 87000),
        ("ST-AREA-006", "Khu vuc Pho De Tham", "Main Street", "Tran Phu", 16.0650, 107.9900, 95000),
        ("ST-AREA-007", "Cong vien Xuan Phuong Sơn Trà", "Park", "Son Tra", 16.0550, 107.9850, 120000),
        ("ST-AREA-008", "Khu vuc Thu Bao A", "Harbor Area", "Son Tra", 16.0480, 107.9750, 145000),
    ]
    
    for code, name, area_type, ward_actual, lat, lon, area_m2 in areas:
        _upsert("Area", "area_code", {
            "area_code": code,
            "area_name": name,
            "area_type": area_type,
            "ward_name": ward_actual,
            "province_name": PROVINCE,
            "management_unit": "ST-MGMT",
            "geometry_type": "Point",
            "geo_json": f'{{"type":"Point","coordinates":[{lon:.6f},{lat:.6f}]}}',
            "area_m2": area_m2,
            "description": f"Area in {WARD} ward, {PROVINCE} - Seed data",
            "is_active": 1,
            "app_name": APP_NAME,
        })

    # Routes in Son Tra ward
    routes = [
        ("ST-RT-001", "Duong Nui Thanh", "Main Road", "Son Tra", 4.2),
        ("ST-RT-002", "Pho Tran Hung Dao", "Main Street", "Son Tra", 3.8),
        ("ST-RT-003", "Duong Hoang Hoa Tham", "Road Segment", "Son Tra", 2.5),
        ("ST-RT-004", "Duong Man Thiep", "Road Segment", "Son Tra", 3.1),
        ("ST-RT-005", "Pho De Tham", "Main Street", "Tran Phu", 2.8),
        ("ST-RT-006", "Duong Ngo Quyen", "Road Segment", "Tran Phu", 1.9),
        ("ST-RT-007", "Duong Phan Boi Chau", "Road Segment", "Son Tra", 2.3),
        ("ST-RT-008", "Duong Ly Thai To", "Road Segment", "Son Tra", 2.0),
        ("ST-RT-009", "Duong Co Giang", "Road Segment", "Son Tra", 1.5),
        ("ST-RT-010", "Pho Hoang Sa", "Main Street", "Son Tra", 1.8),
    ]
    
    for code, name, route_type, ward_actual, length in routes:
        _upsert("Route", "route_code", {
            "route_code": code,
            "route_name": name,
            "route_type": route_type,
            "ward_name": ward_actual,
            "length_km": length,
            "description": f"Route in {WARD} ward - Seed data",
            "is_active": 1,
        })

    # Attachment Groups
    if _table_exists("Attachment Group"):
        for code, name in [
            ("ST-ATT-INSPECTION", "Anh kiem tra den duong Sơn Trà"),
            ("ST-ATT-WORK", "Anh thi cong den duong Sơn Trà"),
            ("ST-ATT-MODEL", "Model 3D den duong Sơn Trà"),
        ]:
            _upsert("Attachment Group", "attachment_group_code", {
                "attachment_group_code": code,
                "attachment_group_name": name,
                "description": f"Seed data for {WARD}, {PROVINCE}",
                "is_active": 1,
            })

    return {
        "Unit": len(units),
        "Streetlight Unit": len(units),
        "Area": len(areas),
        "Route": len(routes)
    }


def _seed_green_tree_species() -> list[str]:
    """Seed green tree species data appropriate for Da Nang climate."""
    species_data = [
        ("DL-SPECIES-001", "Dua nuoc (Coconut)", "Cocos nucifera", "Tropical", "High", "Fruit tree"),
        ("DL-SPECIES-002", "Xoai (Mango)", "Mangifera indica", "Tropical", "High", "Fruit tree"),
        ("DL-SPECIES-003", "Keo lai (Alstonia)", "Alstonia scholaris", "Tropical", "High", "Timber tree"),
        ("DL-SPECIES-004", "Phuong (Flame tree)", "Delonix regia", "Tropical", "High", "Ornamental"),
        ("DL-SPECIES-005", "Trai tong (Acacia)", "Acacia auriculiformis", "Tropical", "High", "Timber tree"),
        ("DL-SPECIES-006", "Tram (Cajeput)", "Melaleuca leucadendra", "Tropical", "High", "Timber tree"),
        ("DL-SPECIES-007", "Khay non (Parasol tree)", "Albizia chinensis", "Tropical", "Medium", "Shade tree"),
        ("DL-SPECIES-008", "Dai (Cassia siamea)", "Cassia siamea", "Tropical", "High", "Shade tree"),
    ]
    
    names = []
    for code, name, scientific_name, climate, hardy_level, category in species_data:
        result = _upsert("Green Tree Species", "species_code", {
            "species_code": code,
            "species_name": name,
            "scientific_name": scientific_name,
            "climate_zone": climate,
            "hardiness_level": hardy_level,
            "tree_category": category,
            "average_height": 10 if category in ("Fruit tree", "Shade tree") else 8,
            "average_crown_diameter": 7 if category in ("Fruit tree", "Shade tree") else 5,
            "lifespan_years": 50 if "timber" in category.lower() else 40,
            "description": f"Tree species in {PROVINCE} climate",
            "is_active": 1,
        })
        if result:
            names.append(result)
    
    return names


def _seed_streetlight_types() -> list[str]:
    """Seed streetlight types suitable for Son Tra ward."""
    types = [
        ("ST-LT-LED-060", "Den LED duong pho 60W", "Road Lighting", "LED", 60, 8, 7800, 4000),
        ("ST-LT-LED-090", "Den LED truc chinh 90W", "Road Lighting", "LED", 90, 9, 12000, 4000),
        ("ST-LT-LED-120", "Den LED nut giao 120W", "Road Lighting", "LED", 120, 10, 16500, 5000),
        ("ST-LT-SOLAR-050", "Den nang luong mat troi 50W", "Park Lighting", "LED", 50, 6, 6500, 3000),
        ("ST-LT-HPS-150", "Den HPS hien huu 150W", "Road Lighting", "HPS", 150, 10, 15000, 2200),
    ]
    
    names = []
    for code, name, category, lamp_type, wattage, height, flux, color_temp in types:
        result = _upsert("Streetlight Type", "type_code", {
            "type_code": code,
            "type_name": name,
            "lighting_category": category,
            "lamp_type": lamp_type,
            "wattage": wattage,
            "pole_height": height,
            "luminous_flux": flux,
            "color_temperature": color_temp,
            "average_lifespan": 50000 if lamp_type == "LED" else 24000,
            "description": f"Streetlight type for {WARD} ward",
            "maintenance_notes": "Kiem tra dau noi, ve sinh mat den va driver.",
            "risk_notes": "Theo doi qua nhiet va suy giam quang thong.",
            "default_model_3d_url": "",
            "default_3d_properties": {"scale": 1, "bearing": 0},
            "default_2d": "",
            "is_active": 1,
        })
        if result:
            names.append(result)
    
    return names


def _seed_streetlight_assets(type_names: list[str]) -> list[str]:
    """Seed 80-100 streetlight assets for Son Tra ward with realistic distribution."""
    areas = ["ST-AREA-001", "ST-AREA-002", "ST-AREA-003", "ST-AREA-004", "ST-AREA-005", "ST-AREA-006", "ST-AREA-007", "ST-AREA-008"]
    routes = ["ST-RT-001", "ST-RT-002", "ST-RT-003", "ST-RT-004", "ST-RT-005", "ST-RT-006", "ST-RT-007", "ST-RT-008", "ST-RT-009", "ST-RT-010"]
    
    # Status distribution: 70% Active, 15% Faulty, 10% Inactive, 5% Under Maintenance
    statuses = ["Active"] * 70 + ["Faulty"] * 15 + ["Inactive"] * 10 + ["Under Maintenance"] * 5
    
    safety_by_status = {
        "Active": "Good",
        "Faulty": "Faulty",
        "Inactive": "Needs Attention",
        "Under Maintenance": "Needs Attention",
        "Decommissioned": "Critical",
        "Replaced": "Good",
    }
    
    names = []
    for i in range(1, 101):
        status = statuses[i - 1]
        type_name = type_names[(i - 1) % len(type_names)]
        route = routes[(i - 1) % len(routes)]
        area = areas[(i - 1) % len(areas)]
        code = f"ST-LIGHT-{i:03d}"
        wattage = [60, 90, 120, 50, 150][(i - 1) % 5]
        
        result = _upsert("Streetlight Asset", "light_code", {
            "light_code": code,
            "light_number": f"LD-ST-{i:03d}",
            "light_name": f"Den duong Sơn Trà {i:03d}",
            "streetlight_type": type_name,
            "area": area,
            "route": route,
            "location_type": ["Roadside", "Median", "Park", "Intersection"][(i - 1) % 4],
            "location_description": f"Vi tri cot den {i:03d} tren {route}",
            "management_unit": "ST-MGMT",
            "light_status": status,
            "priority_level": "Very High" if status == "Faulty" and i % 3 == 0 else ("High" if status in ("Faulty", "Inactive") else "Medium"),
            "power_source": "Solar" if "SOLAR" in type_name else "Grid",
            "control_mode": ["Timer", "Smart", "Sensor", "Manual"][(i - 1) % 4],
            "wattage": wattage,
            "lamp_type": "HPS" if wattage == 150 else "LED",
            "pole_height": [6, 8, 9, 10][(i - 1) % 4],
            "pole_material": "Steel",
            "installation_date": _today(-1200 + i * 8),
            "warranty_expiry": _today(365 + i * 3),
            "external_light_id": f"IOT-ST-{i:04d}",
            "last_inspection_date": _today(-((i % 25) + 1)),
            "latest_safety_level": safety_by_status[status],
        })
        if result:
            names.append(result)
    
    return names


def _seed_streetlight_mappings(streetlight_assets: list[str], type_names: list[str]) -> list[str]:
    """Seed Streetlight Mapping rows so map/detail screens can resolve assets back to metadata."""
    areas = ["ST-AREA-001", "ST-AREA-002", "ST-AREA-003", "ST-AREA-004", "ST-AREA-005", "ST-AREA-006", "ST-AREA-007", "ST-AREA-008"]
    routes = ["ST-RT-001", "ST-RT-002", "ST-RT-003", "ST-RT-004", "ST-RT-005", "ST-RT-006", "ST-RT-007", "ST-RT-008", "ST-RT-009", "ST-RT-010"]
    names = []

    for i, asset_name in enumerate(streetlight_assets, start=1):
        result = _upsert("Streetlight Mapping", "tree_id", {
            "tree_id": asset_name,
            "project_id": "GEO-LIGHTS-DEMO",
            "area_code": areas[(i - 1) % len(areas)],
            "road_id": routes[(i - 1) % len(routes)],
            "name1": asset_name,
            "model3d_id": f"MODEL-LIGHT-{i:03d}",
            "model3d_url": "",
            "model3d_properties": {"scale": 1, "bearing": (i * 15) % 360, "elevation": 0},
            "species_id": type_names[(i - 1) % len(type_names)] if type_names else "",
            "management_units_id": "ST-MGMT",
            "execution_units_id": "ST-OPS-A" if i % 2 else "ST-OPS-B",
            "image_2d_url": "",
        })
        if result:
            names.append(result)

    return names


def _seed_green_tree_assets(species_names: list[str]) -> list[str]:
    """Seed 150-200 green tree assets for Son Tra ward."""
    areas = ["ST-AREA-001", "ST-AREA-002", "ST-AREA-003", "ST-AREA-004", "ST-AREA-005", "ST-AREA-006", "ST-AREA-007", "ST-AREA-008"]
    
    # Status distribution: 75% Healthy, 15% Sick, 10% Dead
    statuses = ["Healthy"] * 75 + ["Sick"] * 15 + ["Dead"] * 10
    
    safety_by_status = {
        "Healthy": "Good",
        "Sick": "Needs Attention",
        "Dead": "Critical",
        "Dormant": "Needs Attention",
    }
    
    names = []
    for i in range(1, 151):
        status = statuses[i - 1]
        species = species_names[(i - 1) % len(species_names)]
        area = areas[(i - 1) % len(areas)]
        code = f"ST-TREE-{i:03d}"
        
        result = _upsert("Green Tree Asset", "tree_code", {
            "tree_code": code,
            "tree_number": f"T-ST-{i:03d}",
            "tree_name": f"Cay xanh Sơn Trà {i:03d}",
            "species": species,
            "area": area,
            "location_type": ["Street", "Park", "Residential", "Public Space"][(i - 1) % 4],
            "location_description": f"Vi tri cay {i:03d}",
            "management_unit": "ST-MGMT",
            "tree_status": status,
            "health_status": ["Good", "Fair", "Poor"][(i - 1) % 3] if status != "Dead" else "Poor",
            "crown_condition": ["Full", "Partial", "Sparse"][(i - 1) % 3],
            "trunk_diameter_cm": 20 + (i % 50),
            "height_m": 8 + (i % 12),
            "installation_date": _today(-2000 + i * 10),
            "last_inspection_date": _today(-((i % 30) + 1)),
            "latest_safety_level": safety_by_status[status],
        })
        if result:
            names.append(result)
    
    return names


def _chunks(items: list[str], size: int) -> list[list[str]]:
    return [items[i:i + size] for i in range(0, len(items), size)]


def _seed_operations(streetlight_assets: list[str]) -> dict[str, int]:
    """Seed inspections, incidents, plans, work orders, acceptance records, and streetlight mappings."""
    
    inspection_specs = [
        ("ST-INSP-001", -32, "Routine", "Good", "Good", "Good", "Good", "None", streetlight_assets[0:8]),
        ("ST-INSP-002", -29, "Periodic", "Dim", "Good", "Good", "Needs Attention", "Clean", streetlight_assets[8:16]),
        ("ST-INSP-003", -24, "Routine", "Flickering", "Rust", "Worn", "Faulty", "Repair", streetlight_assets[16:24]),
        ("ST-INSP-004", -21, "Emergency", "Out", "Damaged", "Exposed", "Critical", "Urgent Replacement", streetlight_assets[24:32]),
        ("ST-INSP-005", -18, "Routine", "Good", "Good", "Good", "Good", "None", streetlight_assets[32:40]),
        ("ST-INSP-006", -15, "Periodic", "Damaged", "Leaning", "Damaged", "Faulty", "Replace", streetlight_assets[40:48]),
        ("ST-INSP-007", -12, "Routine", "Good", "Rust", "Good", "Needs Attention", "Repair", streetlight_assets[48:56]),
        ("ST-INSP-008", -10, "Emergency", "Out", "Broken", "Damaged", "Critical", "Urgent Replacement", streetlight_assets[56:64]),
        ("ST-INSP-009", -8, "Routine", "Good", "Good", "Good", "Good", "Clean", streetlight_assets[64:72]),
        ("ST-INSP-010", -6, "Periodic", "Flickering", "Good", "Worn", "Faulty", "Repair", streetlight_assets[72:80]),
    ]
    
    for code, offset, itype, electrical, pole, wiring, safety, action, lights in inspection_specs:
        _upsert("Streetlight Inspection", "inspection_code", {
            "inspection_code": code,
            "inspection_date": _today(offset),
            "inspection_type": itype,
            "inspection_unit": "ST-SUP",
            "inspector_name": "Ky thuat vien Sơn Trà",
            "electrical_status": electrical,
            "pole_condition": pole,
            "wiring_condition": wiring,
            "safety_level": safety,
            "recommended_action": action,
            "description": f"Kiem tra mau {code}",
            "generate_incident": 1 if safety in ("Faulty", "Critical") else 0,
            "next_inspection_date": _today(60 + offset),
        }, {
            "inspection_lights": [{"streetlight_asset": n, "light_code": n, "note": "Kiem tra hien truong"} for n in lights],
        })

    incidents = [
        ("ST-INC-001", -20, "Lamp Out", "Citizen", "High", "Reported", "ST-AREA-002", streetlight_assets[16:18]),
        ("ST-INC-002", -18, "Flickering", "Sensor", "Medium", "Confirmed", "ST-AREA-003", streetlight_assets[18:20]),
        ("ST-INC-003", -16, "Cable Exposed", "Patrol", "Critical", "Assigned", "ST-AREA-004", streetlight_assets[20:22]),
        ("ST-INC-004", -14, "Pole Damaged", "Field", "High", "In Progress", "ST-AREA-005", streetlight_assets[48:50]),
        ("ST-INC-005", -12, "Controller Fault", "Report", "Medium", "Resolved", "ST-AREA-001", streetlight_assets[56:58]),
        ("ST-INC-006", -10, "Lamp Out", "Citizen", "Low", "Closed", "ST-AREA-006", streetlight_assets[64:66]),
        ("ST-INC-007", -8, "Accident Impact", "Patrol", "Critical", "Assigned", "ST-AREA-002", streetlight_assets[66:68]),
        ("ST-INC-008", -6, "Flickering", "Sensor", "Medium", "Reported", "ST-AREA-003", streetlight_assets[72:74]),
        ("ST-INC-009", -5, "Lamp Out", "Field", "High", "Confirmed", "ST-AREA-004", streetlight_assets[74:76]),
        ("ST-INC-010", -3, "Cable Exposed", "Citizen", "Critical", "In Progress", "ST-AREA-005", streetlight_assets[78:80]),
    ]
    
    for code, offset, incident_type, source, severity, status, area, lights in incidents:
        _upsert("Streetlight Incident", "incident_code", {
            "incident_code": code,
            "incident_date": _today(offset),
            "incident_type": incident_type,
            "incident_source": source,
            "reporter_name": "Nguoi dan/To tuan tra",
            "reporter_phone": "0901234567",
            "severity": severity,
            "area": area,
            "description": f"Su co mau {incident_type} tai {area}",
            "assigned_unit": "ST-OPS-A" if area in ("ST-AREA-001", "ST-AREA-002", "ST-AREA-003") else "ST-OPS-B",
            "status": C.normalize_incident_status(status),
            "resolved_date": _today(offset + 2) if C.normalize_incident_status(status) in (C.INCIDENT_RESOLVED, C.INCIDENT_CLOSED) else None,
            "resolution": "Da xu ly va kiem tra lai" if C.normalize_incident_status(status) in (C.INCIDENT_RESOLVED, C.INCIDENT_CLOSED) else "",
        }, {
            "incident_lights": [{"streetlight_asset": n, "light_code": n} for n in lights],
        })

    plan_specs = [
        ("ST-PLAN-001", "Bao tri den Khu vuc Duong Nui Thanh", "Routine Maintenance", "ST-AREA-001", "In Progress", -20, 25, streetlight_assets[0:16]),
        ("ST-PLAN-002", "Sua chua den loi Pho Tran Hung Dao", "Repair Campaign", "ST-AREA-002", "Approved", -10, 20, streetlight_assets[16:32]),
        ("ST-PLAN-003", "Nang cap LED Cong vien Xuan Phuong", "LED Upgrade", "ST-AREA-007", "In Progress", -5, 45, streetlight_assets[32:48]),
        ("ST-PLAN-004", "Xu ly khan cap day dien ho", "Emergency Response", "ST-AREA-004", "Completed", -25, -2, streetlight_assets[48:64]),
        ("ST-PLAN-005", "Ve sinh va can chinh cot den", "Routine Maintenance", "ST-AREA-005", "Pending Approval", 2, 40, streetlight_assets[64:80]),
    ]
    
    plan_names = []
    for code, name, ptype, area, status, start, end, lights in plan_specs:
        result = _upsert("Streetlight Plan", "plan_code", {
            "plan_code": code,
            "plan_name": name,
            "plan_type": ptype,
            "area": area,
            "management_unit": "ST-MGMT",
            "start_date": _today(start),
            "end_date": _today(end),
            "total_budget": 45000000 + len(lights) * 3500000,
            "created_by_person": "Tran Minh Hieu",
            "approved_by_person": "Hoang Van Duc" if C.normalize_plan_status(status) != C.PLAN_DRAFT else "",
            "status": C.normalize_plan_status(status),
            "description": f"Ke hoach mau {code}",
        }, {
            "plan_lights": [{
                "streetlight_asset": n,
                "light_code": n,
                "planned_action": ["Inspect", "Repair", "Replace", "Clean", "Upgrade"][i % 5],
                "estimated_date": _today(start + 5 + i),
                "note": "Hang muc trong ke hoach",
            } for i, n in enumerate(lights)],
        })
        if result:
            plan_names.append(result)

    work_order_specs = []
    for i, group in enumerate(_chunks(streetlight_assets[:80], 4), start=1):
        if plan_names:
            plan = plan_names[(i - 1) % len(plan_names)]
        else:
            plan = ""
        work_order_specs.append((
            f"ST-WO-{i:03d}",
            plan,
            ["Repair", "Replace", "Inspect", "Clean", "Upgrade"][i % 5],
            ["ST-AREA-001", "ST-AREA-002", "ST-AREA-003", "ST-AREA-004", "ST-AREA-005"][(i - 1) % 5],
            "ST-OPS-A" if i % 2 else "ST-OPS-B",
            ["New", "Assigned", "In Progress", "Completed Pending Acceptance", "Accepted Completed", "Closed"][i % 6],
            -18 + i,
            -10 + i if i % 5 == 0 else 12 + i,
            group,
        ))

    wo_names = []
    for code, plan, wtype, area, unit, status, issue_offset, due_offset, lights in work_order_specs:
        normalized_status = C.normalize_work_order_status(status)
        completion = _today(due_offset - 1) if normalized_status == C.WO_ACCEPTED else None
        result = _upsert("Streetlight Work Order", "work_order_code", {
            "work_order_code": code,
            "plan": plan,
            "plan_name": plan,
            "work_type": wtype,
            "area": area,
            "assigned_unit": unit,
            "assigned_person": "To thi cong Sơn Trà",
            "issued_by": "Trung tam Quan ly Chieu sang Sơn Trà",
            "issue_date": _today(issue_offset),
            "expected_start_date": _today(issue_offset + 1),
            "expected_end_date": _today(due_offset),
            "completion_date": completion,
            "priority_level": "High" if wtype in ("Repair", "Replace") else "Medium",
            "status": normalized_status,
            "description": f"Phieu cong viec mau {code}",
        }, {
            "work_order_lights": [{
                "streetlight_asset": n,
                "light_code": n,
                "planned_action": wtype if wtype in ("Repair", "Replace", "Inspect", "Clean", "Upgrade") else "Repair",
                "note": "Den trong phieu cong viec",
            } for n in lights],
        })
        if result:
            wo_names.append(result)

    for i, wo in enumerate([n for n in wo_names if n], start=1):
        if i > 20:
            break
        _upsert("Streetlight Work Log", "work_log_code", {
            "work_log_code": f"ST-WL-{i:03d}",
            "work_order": wo,
            "log_date": _today(-12 + i),
            "executor_name": "Doi thi cong Sơn Trà",
            "work_result": "Da thuc hien hang muc theo ke hoach",
            "progress_percent": min(100, 35 + i * 5),
            "issue_found": "Khong" if i % 4 else "Can thay driver",
        }, {
            "before_images": [{
                "file_url": f"https://appgeo.dthub.cloud/demo/worklogs/before-{i:03d}.jpg",
                "attachment_name": f"Before {i:03d}",
                "image_label": "Truoc thi cong",
            }],
            "after_images": [{
                "file_url": f"https://appgeo.dthub.cloud/demo/worklogs/after-{i:03d}.jpg",
                "attachment_name": f"After {i:03d}",
                "image_label": "Sau thi cong",
            }],
        })

    accepted_wos = [n for i, n in enumerate(wo_names, start=1) if n and i % 3 == 0]
    for i, wo in enumerate(accepted_wos, start=1):
        _upsert("Streetlight Acceptance", "acceptance_code", {
            "acceptance_code": f"ST-ACC-{i:03d}",
            "work_order": wo,
            "acceptance_date": _today(-6 + i),
            "accepted_by": "Can bo nghiem thu Sơn Trà",
            "acceptance_unit": "ST-SUP",
            "acceptance_result": C.normalize_acceptance_result("Conditional Pass" if i % 4 == 0 else "Pass"),
            "acceptance_note": "Nghiem thu du lieu mau Son Tra",
            "rework_required": 1 if i % 4 == 0 else 0,
            "rework_note": "Can bo sung anh hien truong" if i % 4 == 0 else "",
        })

    return {
        "Streetlight Inspection": len(inspection_specs),
        "Streetlight Incident": len(incidents),
        "Streetlight Plan": len(plan_specs),
        "Streetlight Work Order": len(work_order_specs),
        "Streetlight Work Log": min(20, len(wo_names)),
        "Streetlight Acceptance": len(accepted_wos),
    }


def _seed_attachments() -> int:
    if not _table_exists("Attachment"):
        return 0
    count = 0
    for i in range(1, 25):
        result = _upsert("Attachment", "attachment_code", {
            "attachment_code": f"ST-ATT-{i:03d}",
            "attachment_name": f"Tap tin demo Sơn Trà {i:03d}",
            "attachment_group": "ST-ATT-INSPECTION" if i <= 12 else "ST-ATT-WORK",
            "file_type_group": "image",
            "app_name": APP_NAME,
            "tags": "seed,son-tra,da-nang",
            "source_doctype": "Streetlight Asset",
            "source_name": f"ST-LIGHT-{((i - 1) % 20) + 1:03d}",
            "file_name": f"son-tra-light-{i:03d}.jpg",
            "file_extension": "jpg",
            "mime_type": "image/jpeg",
            "file_size": 120000 + i * 1000,
            "s3_bucket": "son-tra",
            "s3_object_key": f"geo-lights/son-tra/{i:03d}.jpg",
            "file_url": f"https://appgeo.dthub.cloud/assets/son-tra/{i:03d}.jpg",
            "thumbnail_url": f"https://appgeo.dthub.cloud/assets/son-tra/thumb-{i:03d}.jpg",
            "preview_url": f"https://appgeo.dthub.cloud/assets/son-tra/{i:03d}.jpg",
            "is_public": 1,
            "is_primary": 1 if i == 1 else 0,
            "sort_order": i,
            "description": f"Attachment demo {WARD} {PROVINCE}",
            "uploaded_by": OWNER,
            "uploaded_unit_id": "ST-SUP",
            "uploaded_at": frappe.utils.now(),
            "capture_datetime": frappe.utils.now(),
            "is_active": 1,
            "note": "Seed data",
        })
        if result:
            count += 1
    return count


def _counts() -> dict[str, int]:
    doctypes = [
        "Area", "Route", "Unit", "Attachment", "Attachment Group",
        "Streetlight Unit", "Streetlight Type", "Streetlight Asset", "Streetlight Mapping",
        "Streetlight Inspection", "Streetlight Incident", "Streetlight Plan",
        "Streetlight Work Order", "Streetlight Work Log", "Streetlight Acceptance",
    ]
    return {dt: frappe.db.count(dt) for dt in doctypes if _table_exists(dt)}


@frappe.whitelist()
def run() -> dict:
    """Main seed function for Son Tra, Da Nang."""
    before = _counts()
    
    touched = {
        "categories": _seed_categories(),
        "common": _seed_common(),
    }
    
    # Seed street lighting data
    type_names = _seed_streetlight_types()
    streetlight_assets = _seed_streetlight_assets(type_names)
    streetlight_mappings = _seed_streetlight_mappings(streetlight_assets, type_names)
    touched["Streetlight Type"] = len(type_names)
    touched["Streetlight Asset"] = len(streetlight_assets)
    touched["Streetlight Mapping"] = len(streetlight_mappings)
    
    # Seed operations (inspections, incidents, plans, work orders, etc.)
    touched["operations"] = _seed_operations(streetlight_assets)
    touched["Attachment"] = _seed_attachments()
    
    frappe.db.commit()
    after = _counts()
    
    return {
        "before": before,
        "touched": touched,
        "after": after,
        "summary": f"Successfully seeded data for {WARD} ward, {PROVINCE}"
    }
