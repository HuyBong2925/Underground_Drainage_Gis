from __future__ import annotations

from datetime import date, timedelta

import frappe

from appgeo.streetlight_management import constants as C


APP_NAME = "geo-lights-web"
OWNER = "Administrator"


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
    units = [
        ("DTG-MGMT", "Trung tam Quan ly Chieu sang DTG", "Government Management Office", "Nguyen Van Minh"),
        ("DTG-OPS-A", "Doi Van hanh Chieu sang A", "Execution Unit", "Tran Thi Hoa"),
        ("DTG-OPS-B", "Doi Van hanh Chieu sang B", "Execution Unit", "Le Quang Huy"),
        ("DTG-SUP", "To Giam sat Ky thuat DTG", "Supervision Unit", "Pham Anh Tuan"),
    ]
    for code, name, unit_type, contact in units:
        _upsert("Unit", "unit_code", {
            "unit_code": code,
            "unit_name": name,
            "unit_type": unit_type,
            "contact_person": contact,
            "phone_number": "0900000" + code[-1],
            "email": f"{code.lower()}@dtg.local",
            "address": "Thanh pho Quang Ngai",
            "service_scope": "Quan ly va van hanh he thong den duong",
            "is_active": 1,
            "app_name": APP_NAME,
        })
        _upsert("Streetlight Unit", "unit_code", {
            "unit_code": code,
            "unit_name": name,
            "unit_type": unit_type,
            "contact_person": contact,
            "phone_number": "0900000" + code[-1],
            "email": f"{code.lower()}@dtg.local",
            "address": "Thanh pho Quang Ngai",
            "is_active": 1,
            "description": "Seed data for GeoLights",
        })

    areas = [
        ("DTG-AREA-001", "Khu vuc Trung tam hanh chinh", "Ward", "Phuong Tran Phu", 185000),
        ("DTG-AREA-002", "Khu vuc Duong Hung Vuong", "Road Segment", "Phuong Tran Hung Dao", 92000),
        ("DTG-AREA-003", "Khu vuc Cong vien Ba To", "Park", "Phuong Le Hong Phong", 76000),
        ("DTG-AREA-004", "Khu dan cu Nam song Tra", "Residential Area", "Phuong Nghia Chanh", 143000),
        ("DTG-AREA-005", "Dai phan cach Quang Trung", "Median Strip", "Phuong Nguyen Nghiem", 28500),
        ("DTG-AREA-006", "Khu vuc Cho dem", "Other Public Area", "Phuong Tran Phu", 36000),
    ]
    for idx, (code, name, area_type, ward, area_m2) in enumerate(areas):
        lon = 108.80 + idx * 0.008
        lat = 15.11 + idx * 0.004
        _upsert("Area", "area_code", {
            "area_code": code,
            "area_name": name,
            "area_type": area_type,
            "ward_name": ward,
            "province_name": "Quang Ngai",
            "management_unit": "DTG-MGMT",
            "geometry_type": "Point",
            "geo_json": f'{{"type":"Point","coordinates":[{lon:.6f},{lat:.6f}]}}',
            "area_m2": area_m2,
            "description": "Du lieu mau GeoLights",
            "is_active": 1,
            "app_name": APP_NAME,
        })

    routes = [
        ("DTG-RT-001", "Duong Hung Vuong", "Main Road", "Phuong Tran Hung Dao", 3.2),
        ("DTG-RT-002", "Duong Quang Trung", "Main Road", "Phuong Nguyen Nghiem", 2.8),
        ("DTG-RT-003", "Duong Phan Dinh Phung", "Branch Road", "Phuong Le Hong Phong", 1.7),
        ("DTG-RT-004", "Duong Hai Ba Trung", "Main Road", "Phuong Tran Phu", 2.4),
        ("DTG-RT-005", "Duong Nguyen Hue", "Main Road", "Phuong Tran Hung Dao", 2.1),
        ("DTG-RT-006", "Duong Nguyen Nghiem", "Branch Road", "Phuong Nguyen Nghiem", 1.9),
        ("DTG-RT-007", "Hem 12 Le Loi", "Alley", "Phuong Tran Phu", 0.8),
        ("DTG-RT-008", "Dai phan cach Quang Trung", "Median Strip", "Phuong Nguyen Nghiem", 1.4),
    ]
    for code, name, route_type, ward, length in routes:
        _upsert("Route", "route_code", {
            "route_code": code,
            "route_name": name,
            "route_type": route_type,
            "ward_name": ward,
            "length_km": length,
            "description": "Du lieu mau GeoLights",
            "is_active": 1,
        })

    if _table_exists("Attachment Group"):
        for code, name in [
            ("DTG-ATT-INSPECTION", "Anh kiem tra den duong"),
            ("DTG-ATT-WORK", "Anh thi cong den duong"),
            ("DTG-ATT-MODEL", "Model 3D den duong"),
        ]:
            _upsert("Attachment Group", "attachment_group_code", {
                "attachment_group_code": code,
                "attachment_group_name": name,
                "description": "Seed data for GeoLights",
                "is_active": 1,
            })

    return {"Unit": len(units), "Streetlight Unit": len(units), "Area": len(areas), "Route": len(routes)}


def _seed_types() -> list[str]:
    types = [
        ("DTG-LT-LED-060", "Den LED duong pho 60W", "Road Lighting", "LED", 60, 8, 7800, 4000),
        ("DTG-LT-LED-090", "Den LED truc chinh 90W", "Road Lighting", "LED", 90, 9, 12000, 4000),
        ("DTG-LT-LED-120", "Den LED nut giao 120W", "Road Lighting", "LED", 120, 10, 16500, 5000),
        ("DTG-LT-SOLAR-050", "Den nang luong mat troi 50W", "Park Lighting", "LED", 50, 6, 6500, 3000),
        ("DTG-LT-HPS-150", "Den HPS hien huu 150W", "Road Lighting", "HPS", 150, 10, 15000, 2200),
    ]
    names = []
    for code, name, category, lamp_type, wattage, height, flux, color_temp in types:
        names.append(_upsert("Streetlight Type", "type_code", {
            "type_code": code,
            "type_name": name,
            "lighting_category": category,
            "lamp_type": lamp_type,
            "wattage": wattage,
            "pole_height": height,
            "luminous_flux": flux,
            "color_temperature": color_temp,
            "average_lifespan": 50000 if lamp_type == "LED" else 24000,
            "description": "Du lieu mau loai den GeoLights",
            "maintenance_notes": "Kiem tra dau noi, ve sinh mat den va driver.",
            "risk_notes": "Theo doi qua nhiet va suy giam quang thong.",
            "default_model_3d_url": "",
            "default_3d_properties": {"scale": 1, "bearing": 0},
            "default_2d": "",
            "is_active": 1,
        }))
    return [n for n in names if n]


def _seed_assets(type_names: list[str]) -> list[str]:
    areas = ["DTG-AREA-001", "DTG-AREA-002", "DTG-AREA-003", "DTG-AREA-004", "DTG-AREA-005", "DTG-AREA-006"]
    routes = ["DTG-RT-001", "DTG-RT-002", "DTG-RT-003", "DTG-RT-004", "DTG-RT-005", "DTG-RT-006", "DTG-RT-007", "DTG-RT-008"]
    statuses = ["Active"] * 30 + ["Faulty"] * 8 + ["Inactive"] * 5 + ["Under Maintenance"] * 3 + ["Active"] * 2
    safety_by_status = {
        "Active": "Good",
        "Faulty": "Faulty",
        "Inactive": "Needs Attention",
        "Under Maintenance": "Needs Attention",
        "Decommissioned": "Critical",
        "Replaced": "Good",
    }
    names = []
    for i in range(1, 49):
        status = statuses[i - 1]
        type_name = type_names[(i - 1) % len(type_names)]
        route = routes[(i - 1) % len(routes)]
        area = areas[(i - 1) % len(areas)]
        code = f"DTG-LIGHT-{i:03d}"
        wattage = [60, 90, 120, 50, 150][(i - 1) % 5]
        names.append(_upsert("Streetlight Asset", "light_code", {
            "light_code": code,
            "light_number": f"LD-{i:03d}",
            "light_name": f"Den duong DTG {i:03d}",
            "streetlight_type": type_name,
            "area": area,
            "route": route,
            "location_type": ["Roadside", "Median", "Park", "Intersection"][(i - 1) % 4],
            "location_description": f"Vi tri cot den {i:03d} tren {route}",
            "management_unit": "DTG-MGMT",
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
            "external_light_id": f"IOT-DTG-{i:04d}",
            "last_inspection_date": _today(-((i % 25) + 1)),
            "latest_safety_level": safety_by_status[status],
        }))
    return [n for n in names if n]


def _chunks(items: list[str], size: int) -> list[list[str]]:
    return [items[i:i + size] for i in range(0, len(items), size)]


def _seed_operations(asset_names: list[str]) -> dict[str, int]:
    inspections = [
        ("DTG-INSP-001", -32, "Routine", "Good", "Good", "Good", "Good", "None", asset_names[0:4]),
        ("DTG-INSP-002", -29, "Periodic", "Dim", "Good", "Good", "Needs Attention", "Clean", asset_names[4:8]),
        ("DTG-INSP-003", -24, "Routine", "Flickering", "Rust", "Worn", "Faulty", "Repair", asset_names[8:12]),
        ("DTG-INSP-004", -21, "Emergency", "Out", "Damaged", "Exposed", "Critical", "Urgent Replacement", asset_names[12:16]),
        ("DTG-INSP-005", -18, "Routine", "Good", "Good", "Good", "Good", "None", asset_names[16:20]),
        ("DTG-INSP-006", -15, "Periodic", "Damaged", "Leaning", "Damaged", "Faulty", "Replace", asset_names[20:24]),
        ("DTG-INSP-007", -12, "Routine", "Good", "Rust", "Good", "Needs Attention", "Repair", asset_names[24:28]),
        ("DTG-INSP-008", -10, "Emergency", "Out", "Broken", "Damaged", "Critical", "Urgent Replacement", asset_names[28:32]),
        ("DTG-INSP-009", -8, "Routine", "Good", "Good", "Good", "Good", "Clean", asset_names[32:36]),
        ("DTG-INSP-010", -6, "Periodic", "Flickering", "Good", "Worn", "Faulty", "Repair", asset_names[36:40]),
        ("DTG-INSP-011", -4, "Handover", "Good", "Good", "Good", "Good", "None", asset_names[40:44]),
        ("DTG-INSP-012", -2, "Routine", "Dim", "Leaning", "Exposed", "Needs Attention", "Repair", asset_names[44:48]),
    ]
    for code, offset, itype, electrical, pole, wiring, safety, action, lights in inspections:
        _upsert("Streetlight Inspection", "inspection_code", {
            "inspection_code": code,
            "inspection_date": _today(offset),
            "inspection_type": itype,
            "inspection_unit": "DTG-SUP",
            "inspector_name": "Ky thuat vien DTG",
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
            "inspection_images": [{
                "file_url": f"https://appgeo.dthub.cloud/demo/inspections/{code.lower()}.jpg",
                "attachment_name": f"Anh {code}",
                "image_label": "Hien trang",
            }],
        })

    incidents = [
        ("DTG-INC-001", -20, "Lamp Out", "Citizen", "High", "Reported", "DTG-AREA-002", asset_names[8:10]),
        ("DTG-INC-002", -18, "Flickering", "Sensor", "Medium", "Confirmed", "DTG-AREA-003", asset_names[10:12]),
        ("DTG-INC-003", -16, "Cable Exposed", "Patrol", "Critical", "Assigned", "DTG-AREA-004", asset_names[12:14]),
        ("DTG-INC-004", -14, "Pole Damaged", "Field", "High", "In Progress", "DTG-AREA-005", asset_names[20:22]),
        ("DTG-INC-005", -12, "Controller Fault", "Report", "Medium", "Resolved", "DTG-AREA-001", asset_names[24:26]),
        ("DTG-INC-006", -10, "Lamp Out", "Citizen", "Low", "Closed", "DTG-AREA-006", asset_names[28:30]),
        ("DTG-INC-007", -8, "Accident Impact", "Patrol", "Critical", "Assigned", "DTG-AREA-002", asset_names[30:32]),
        ("DTG-INC-008", -6, "Flickering", "Sensor", "Medium", "Reported", "DTG-AREA-003", asset_names[36:38]),
        ("DTG-INC-009", -5, "Lamp Out", "Field", "High", "Confirmed", "DTG-AREA-004", asset_names[38:40]),
        ("DTG-INC-010", -3, "Cable Exposed", "Citizen", "Critical", "In Progress", "DTG-AREA-005", asset_names[44:46]),
        ("DTG-INC-011", -2, "Controller Fault", "Sensor", "Medium", "Reported", "DTG-AREA-001", asset_names[46:48]),
        ("DTG-INC-012", -1, "Lamp Out", "Patrol", "High", "Reported", "DTG-AREA-006", asset_names[14:16]),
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
            "assigned_unit": "DTG-OPS-A" if area in ("DTG-AREA-001", "DTG-AREA-002", "DTG-AREA-003") else "DTG-OPS-B",
            "status": C.normalize_incident_status(status),
            "resolved_date": _today(offset + 2) if C.normalize_incident_status(status) in (C.INCIDENT_RESOLVED, C.INCIDENT_CLOSED) else None,
            "resolution": "Da xu ly va kiem tra lai" if C.normalize_incident_status(status) in (C.INCIDENT_RESOLVED, C.INCIDENT_CLOSED) else "",
        }, {
            "incident_lights": [{"streetlight_asset": n, "light_code": n} for n in lights],
        })

    plan_specs = [
        ("DTG-PLAN-001", "Bao tri den trung tam thang nay", "Routine Maintenance", "DTG-AREA-001", "In Progress", -20, 25, asset_names[0:8]),
        ("DTG-PLAN-002", "Sua chua den loi khu Hung Vuong", "Repair Campaign", "DTG-AREA-002", "Approved", -10, 20, asset_names[8:16]),
        ("DTG-PLAN-003", "Nang cap LED cong vien", "LED Upgrade", "DTG-AREA-003", "In Progress", -5, 45, asset_names[16:24]),
        ("DTG-PLAN-004", "Xu ly khan cap day dien ho", "Emergency Response", "DTG-AREA-004", "Completed", -25, -2, asset_names[24:32]),
        ("DTG-PLAN-005", "Ve sinh va can chinh cot den", "Routine Maintenance", "DTG-AREA-005", "Pending Approval", 2, 40, asset_names[32:40]),
        ("DTG-PLAN-006", "Thay the den khu cho dem", "Repair Campaign", "DTG-AREA-006", "Draft", 5, 55, asset_names[40:48]),
    ]
    plan_names = []
    for code, name, ptype, area, status, start, end, lights in plan_specs:
        plan_names.append(_upsert("Streetlight Plan", "plan_code", {
            "plan_code": code,
            "plan_name": name,
            "plan_type": ptype,
            "area": area,
            "management_unit": "DTG-MGMT",
            "start_date": _today(start),
            "end_date": _today(end),
            "total_budget": 45000000 + len(lights) * 3500000,
            "created_by_person": "Nguyen Van Minh",
            "approved_by_person": "Pham Anh Tuan" if C.normalize_plan_status(status) != C.PLAN_DRAFT else "",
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
        }))

    work_order_specs = []
    for i, group in enumerate(_chunks(asset_names[:40], 3), start=1):
        plan = plan_names[(i - 1) % len(plan_names)]
        work_order_specs.append((
            f"DTG-WO-{i:03d}",
            plan,
            ["Repair", "Replace", "Inspect", "Clean", "Upgrade"][i % 5],
            ["DTG-AREA-001", "DTG-AREA-002", "DTG-AREA-003", "DTG-AREA-004", "DTG-AREA-005", "DTG-AREA-006"][i % 6],
            "DTG-OPS-A" if i % 2 else "DTG-OPS-B",
            ["New", "Assigned", "In Progress", "Completed Pending Acceptance", "Accepted Completed", "Closed"][i % 6],
            -18 + i,
            -10 + i if i % 5 == 0 else 12 + i,
            group,
        ))

    wo_names = []
    for code, plan, wtype, area, unit, status, issue_offset, due_offset, lights in work_order_specs:
        normalized_status = C.normalize_work_order_status(status)
        completion = _today(due_offset - 1) if normalized_status == C.WO_ACCEPTED else None
        wo_names.append(_upsert("Streetlight Work Order", "work_order_code", {
            "work_order_code": code,
            "plan": plan,
            "plan_name": plan,
            "work_type": wtype,
            "area": area,
            "assigned_unit": unit,
            "assigned_person": "To thi cong DTG",
            "issued_by": "Trung tam Quan ly Chieu sang DTG",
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
        }))

    for i, wo in enumerate([n for n in wo_names if n], start=1):
        if i > 12:
            break
        _upsert("Streetlight Work Log", "work_log_code", {
            "work_log_code": f"DTG-WL-{i:03d}",
            "work_order": wo,
            "log_date": _today(-12 + i),
            "executor_name": "Doi thi cong DTG",
            "work_result": "Da thuc hien hang muc theo ke hoach",
            "progress_percent": min(100, 35 + i * 7),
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
            "acceptance_code": f"DTG-ACC-{i:03d}",
            "work_order": wo,
            "acceptance_date": _today(-6 + i),
            "accepted_by": "Can bo nghiem thu DTG",
            "acceptance_unit": "DTG-SUP",
            "acceptance_result": C.normalize_acceptance_result("Conditional Pass" if i % 4 == 0 else "Pass"),
            "acceptance_note": "Nghiem thu du lieu mau GeoLights",
            "rework_required": 1 if i % 4 == 0 else 0,
            "rework_note": "Can bo sung anh hien truong" if i % 4 == 0 else "",
        })

    for i, n in enumerate(asset_names[:24], start=1):
        _upsert("Streetlight Mapping", "tree_id", {
            "tree_id": f"DTG-MAP-{i:03d}",
            "project_id": "GEO-LIGHTS-DEMO",
            "area_code": ["DTG-AREA-001", "DTG-AREA-002", "DTG-AREA-003", "DTG-AREA-004", "DTG-AREA-005", "DTG-AREA-006"][(i - 1) % 6],
            "road_id": ["DTG-RT-001", "DTG-RT-002", "DTG-RT-003", "DTG-RT-004", "DTG-RT-005", "DTG-RT-006"][(i - 1) % 6],
            "name1": n,
            "model3d_id": f"MODEL-LIGHT-{i:03d}",
            "model3d_url": "",
            "model3d_properties": {"scale": 1, "bearing": (i * 15) % 360},
            "species_id": "DTG-LT-LED-090",
            "management_units_id": "DTG-MGMT",
            "execution_units_id": "DTG-OPS-A" if i % 2 else "DTG-OPS-B",
            "image_2d_url": "",
        })

    return {
        "Streetlight Inspection": len(inspections),
        "Streetlight Incident": len(incidents),
        "Streetlight Plan": len(plan_specs),
        "Streetlight Work Order": len(work_order_specs),
        "Streetlight Work Log": min(12, len(wo_names)),
        "Streetlight Acceptance": len(accepted_wos),
        "Streetlight Mapping": min(24, len(asset_names)),
    }


def _seed_attachments() -> int:
    if not _table_exists("Attachment"):
        return 0
    count = 0
    for i in range(1, 13):
        if _upsert("Attachment", "attachment_code", {
            "attachment_code": f"DTG-ATT-{i:03d}",
            "attachment_name": f"Tap tin demo den duong {i:03d}",
            "attachment_group": "DTG-ATT-INSPECTION" if i <= 6 else "DTG-ATT-WORK",
            "file_type_group": "image",
            "app_name": APP_NAME,
            "tags": "seed,geo-lights",
            "source_doctype": "Streetlight Asset",
            "source_name": f"DTG-LIGHT-{((i - 1) % 12) + 1:03d}",
            "file_name": f"geo-light-{i:03d}.jpg",
            "file_extension": "jpg",
            "mime_type": "image/jpeg",
            "file_size": 120000 + i * 1000,
            "s3_bucket": "demo",
            "s3_object_key": f"geo-lights/demo/{i:03d}.jpg",
            "file_url": f"https://appgeo.dthub.cloud/demo/geo-lights/{i:03d}.jpg",
            "thumbnail_url": f"https://appgeo.dthub.cloud/demo/geo-lights/thumb-{i:03d}.jpg",
            "preview_url": f"https://appgeo.dthub.cloud/demo/geo-lights/{i:03d}.jpg",
            "is_public": 1,
            "is_primary": 1 if i == 1 else 0,
            "sort_order": i,
            "description": "Attachment demo GeoLights",
            "uploaded_by": OWNER,
            "uploaded_unit_id": "DTG-SUP",
            "uploaded_at": frappe.utils.now(),
            "capture_datetime": frappe.utils.now(),
            "is_active": 1,
            "note": "Seed data",
        }):
            count += 1
    return count


def _counts() -> dict[str, int]:
    doctypes = [
        "Area", "Route", "Unit", "Attachment", "Attachment Group",
        "Streetlight Unit", "Streetlight Type", "Streetlight Asset",
        "Streetlight Inspection", "Streetlight Incident", "Streetlight Plan",
        "Streetlight Work Order", "Streetlight Work Log", "Streetlight Acceptance",
        "Streetlight Inspection Light", "Streetlight Incident Light", "Streetlight Plan Light",
        "Streetlight Work Order Light", "Streetlight Mapping",
        "Streetlight Incident Type", "Streetlight Incident Source", "Streetlight Inspection Type",
        "Streetlight Electrical Status", "Streetlight Pole Condition", "Streetlight Wiring Condition",
        "Streetlight Plan Type", "Streetlight Work Action Type",
    ]
    return {dt: frappe.db.count(dt) for dt in doctypes if _table_exists(dt)}


@frappe.whitelist()
def run() -> dict:
    before = _counts()
    touched = {
        "categories": _seed_categories(),
        "common": _seed_common(),
    }
    type_names = _seed_types()
    asset_names = _seed_assets(type_names)
    touched["Streetlight Type"] = len(type_names)
    touched["Streetlight Asset"] = len(asset_names)
    touched["operations"] = _seed_operations(asset_names)
    touched["Attachment"] = _seed_attachments()
    frappe.db.commit()
    after = _counts()
    return {"before": before, "touched": touched, "after": after}
