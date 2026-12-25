"""
Seed mock data for Drainage Management module.
Based on existing 380 Drainage Assets (170 Drain Pipe + 210 Catch Basin, area KHV1).

Usage:
    bench --site bimspace.localhost execute appgeo.underground_infrastructure.seed_mock_data.run
"""

import frappe
import random
from datetime import datetime, timedelta

ASSET_NAMES_PIPE = [
    "ifd7t0aqpd", "ifdbumdvrl", "ifdrkk64at", "ifd0kat94h", "ifeegls3ns",
    "iffsdan4gj", "iff0rkpulo", "ifgf4gt99f", "ifggsloeqr", "ifd9tgpn1u",
    "ifd53ek44a", "ifd6qpljnl", "ifdgt72mb5", "ifdk367jpq", "ifdr5103t7",
    "ifdi7k9sh9", "ifd87q8phe", "ifd7p9dd2d", "ifdeio5hpa", "ifdqbnq17r",
]

ASSET_NAMES_BASIN = [
    "j7qab3ano1", "j7ujfnv6e4", "j825jam0pn", "j86hv446e7", "j8d9mjo567",
    "j8n2g6hgi8", "j8uk5thp45", "j95m3ofg21", "j9g6ehhic5", "ja28kg4fka",
    "j7re5bgfj4", "j7rlt180tt", "j7sm69qect", "j7shehuhj0", "j7tg9ii2df",
    "j7t7kfd35u", "j7t7jcnbu8", "j7uiqtuje7",
]

ALL_ASSETS = ASSET_NAMES_PIPE + ASSET_NAMES_BASIN

CONDITION_LEVELS = [
    "Normal", "Needs Monitoring", "Needs Cleaning", "Partially Blocked",
    "Severely Blocked", "Structurally Damaged", "Emergency",
]

INCIDENT_TYPES = [
    "Drain Blockage", "Catch Basin Clog", "Cover Damaged", "Urban Flooding",
    "Structural Damage", "Inlet Blocked", "Channel Overflow", "Pipe Collapse",
    "Cover Missing", "Pump Failure",
]

MAINTENANCE_ACTIONS = [
    "Monitor", "Clean Inlet", "Dredge Basin", "Flush Pipe", "Vacuum Excavate",
    "Repair Pipe", "Replace Pipe Section", "Replace Cover", "Repair Joint",
    "Structural Repair",
]

PLAN_TYPES = [
    "Periodic Dredging", "Periodic Inspection", "Pre-Rain Season",
    "Post-Flood Repair", "Incident Response", "Structural Rehabilitation",
    "Capacity Upgrade",
]

STRUCTURAL_CONDITIONS = ["Good", "Minor Wear", "Moderate Damage", "Severe Damage", "Failed"]

UNITS = ["DV", "DV-QL", "MT1", "MT2", "MT3"]
AREAS = ["KHV1"]
INSPECTION_TYPES = ["Periodic Inspection", "Ad-hoc Inspection", "Post Complaint", "Post Construction"]
PRIORITY_LEVELS = ["Low", "Medium", "High", "Urgent"]
INCIDENT_SOURCES = ["Field Inspection", "Citizen Report", "Management Unit Report", "Camera Monitoring"]
INCIDENT_LEVELS = ["Normal", "High", "Emergency"]
ACCEPTANCE_RESULTS = ["Pass", "Conditional Pass", "Fail"]
BLOCKAGE_TYPES = ["Bùn cặn", "Rác thải", "Thực vật", "Vật cứng", "Hỗn hợp", "Không tắc"]
URGENCY_LEVELS = ["Không cấp bách", "Trong 3 tháng", "Trong 1 tháng", "Khẩn cấp"]
DEFECT_DESCRIPTIONS = ["Tắc nghẽn", "Hư hỏng kết cấu", "Mất nắp", "Tràn bờ", "Xói mòn", "Khác"]
TARGET_COMPONENTS = ["Thân cống", "Nắp hố ga", "Khung thu", "Thành kênh", "Mối nối", "Toàn bộ"]
COMPONENT_REPLACED = ["Nắp hố ga", "Khung thu", "Đoạn cống", "Van cửa xả", "Không thay thế"]
TRIGGER_TYPES = ["Tự động (mực nước)", "Điều phối (lệnh)", "Khẩn cấp", "Kiểm tra"]

CATCHMENT_ZONE = "cieikrm1ol"

INSPECTORS = ["cayxanh@gmail.com", "Administrator"]
REPORTERS = ["Nguyễn Văn A", "Trần Thị B", "Lê Văn C", "Phạm Thị D", "Hoàng Văn E"]
PHONES = ["0901234567", "0912345678", "0923456789", "0934567890", "0945678901"]


def random_datetime(start_days_ago=180, end_days_ago=0):
    start = datetime.now() - timedelta(days=start_days_ago)
    end = datetime.now() - timedelta(days=end_days_ago)
    delta = end - start
    random_seconds = random.randint(0, int(delta.total_seconds()))
    return start + timedelta(seconds=random_seconds)


def seed_common_master_data():
    print("Ensuring Common Master Data (Area, Unit)...")
    if not frappe.db.exists("Area", "KHV1"):
        print("  Creating Area KHV1...")
        frappe.get_doc({
            "doctype": "Area",
            "area_code": "KHV1",
            "area_name": "Khu vực KHV1",
            "area_type": "Other Public Area",
            "is_active": 1
        }).insert(ignore_permissions=True)

    units_to_create = [
        {"code": "DV", "name": "Đơn vị Quản lý Thường trực", "type": "Government Management Office"},
        {"code": "DV-QL", "name": "Đơn vị Quản lý Dự án", "type": "Management Unit"},
        {"code": "MT1", "name": "Đơn vị Môi trường đô thị 1", "type": "Execution Unit"},
        {"code": "MT2", "name": "Đơn vị Môi trường đô thị 2", "type": "Execution Unit"},
        {"code": "MT3", "name": "Đơn vị Môi trường đô thị 3", "type": "Execution Unit"},
    ]

    for u in units_to_create:
        if not frappe.db.exists("Unit", u["code"]):
            print(f"  Creating Unit {u['code']}...")
            frappe.get_doc({
                "doctype": "Unit",
                "unit_code": u["code"],
                "unit_name": u["name"],
                "unit_type": u["type"],
                "is_active": 1
            }).insert(ignore_permissions=True)


def import_baseline_sql():
    import os
    import re
    sql_path = frappe.get_app_path("appgeo", "underground_infrastructure", "database", "drainage_assets_export.sql")
    if not os.path.exists(sql_path):
        print(f"  SQL file not found at {sql_path}")
        return

    print(f"  Importing baseline SQL from {sql_path}...")
    with open(sql_path, "r", encoding="utf-8") as f:
        sql_content = f.read()

    # PostgreSQL requires double quotes inside JSON literals (replace single-quoted python dict string)
    sql_content = re.sub(
        r"'(\{''scale'':.*?\})'",
        lambda m: "'" + m.group(1).replace("''", '"') + "'",
        sql_content
    )

    try:
        frappe.db.sql(sql_content)
        frappe.db.commit()
        print("  Baseline SQL imported successfully!")
    except Exception as e:
        print(f"  Error importing baseline SQL: {e}")
        frappe.db.rollback()
        raise e


def run():
    frappe.flags.ignore_permissions = True

    # Ensure custom fields (display_name_vi) are created before seeding/importing SQL
    from appgeo.underground_infrastructure.add_display_name_vi import run as run_add_display_name_vi
    try:
        run_add_display_name_vi()
    except Exception as e:
        print(f"  Warning: Failed to add custom field display_name_vi: {e}")

    # 1. Ensure basic master data (Unit, Area) exists
    seed_common_master_data()

    # 2. Import baseline SQL dump (Drainage Asset, Catchment Zone, etc.) if Catchment Zone is missing
    if not frappe.db.exists("Catchment Zone", CATCHMENT_ZONE):
        import_baseline_sql()

    # 3. Seed transactional mock data
    seed_drainage_subzones()
    seed_underground_inspections()
    seed_underground_incidents()
    seed_underground_work_orders()
    seed_drainage_work_logs()
    seed_drainage_acceptances()
    seed_flood_events()
    seed_drainage_pump_operation_logs()

    frappe.db.commit()
    print("Mock data seeded successfully!")


def seed_drainage_subzones():
    if frappe.db.count("Drainage Subzone") > 0:
        print("Drainage Subzone already has data, skipping...")
        return

    print("Seeding Drainage Subzones...")
    subzones = [
        {
            "subzone_code": "SZ-KHV1-01",
            "subzone_name": "Tiểu vùng thoát nước Nguyễn Huệ",
            "catchment_zone": CATCHMENT_ZONE,
            "area_code": "KHV1",
            "total_assets": 65,
            "design_flow_m3s": 2.5,
            "boundary_geojson": '{"type":"Polygon","coordinates":[[[106.68,10.77],[106.69,10.77],[106.69,10.78],[106.68,10.78],[106.68,10.77]]]}',
            "geometry_type": "Polygon",
            "map_color": "#2196F3",
            "map_opacity": 0.3,
            "risk_level": "Medium",
            "description": "Tiểu vùng thoát nước khu vực đường Nguyễn Huệ",
        },
        {
            "subzone_code": "SZ-KHV1-02",
            "subzone_name": "Tiểu vùng thoát nước Lê Lợi",
            "catchment_zone": CATCHMENT_ZONE,
            "area_code": "KHV1",
            "total_assets": 80,
            "design_flow_m3s": 3.2,
            "boundary_geojson": '{"type":"Polygon","coordinates":[[[106.69,10.77],[106.70,10.77],[106.70,10.78],[106.69,10.78],[106.69,10.77]]]}',
            "geometry_type": "Polygon",
            "map_color": "#4CAF50",
            "map_opacity": 0.3,
            "risk_level": "High",
            "description": "Tiểu vùng thoát nước khu vực đường Lê Lợi",
        },
        {
            "subzone_code": "SZ-KHV1-03",
            "subzone_name": "Tiểu vùng thoát nước Trần Hưng Đạo",
            "catchment_zone": CATCHMENT_ZONE,
            "area_code": "KHV1",
            "total_assets": 95,
            "design_flow_m3s": 4.0,
            "boundary_geojson": '{"type":"Polygon","coordinates":[[[106.68,10.76],[106.69,10.76],[106.69,10.77],[106.68,10.77],[106.68,10.76]]]}',
            "geometry_type": "Polygon",
            "map_color": "#FF9800",
            "map_opacity": 0.3,
            "risk_level": "High",
            "description": "Tiểu vùng thoát nước khu vực đường Trần Hưng Đạo",
        },
        {
            "subzone_code": "SZ-KHV1-04",
            "subzone_name": "Tiểu vùng thoát nước Hai Bà Trưng",
            "catchment_zone": CATCHMENT_ZONE,
            "area_code": "KHV1",
            "total_assets": 70,
            "design_flow_m3s": 2.8,
            "boundary_geojson": '{"type":"Polygon","coordinates":[[[106.69,10.76],[106.70,10.76],[106.70,10.77],[106.69,10.77],[106.69,10.76]]]}',
            "geometry_type": "Polygon",
            "map_color": "#9C27B0",
            "map_opacity": 0.3,
            "risk_level": "Low",
            "description": "Tiểu vùng thoát nước khu vực đường Hai Bà Trưng",
        },
        {
            "subzone_code": "SZ-KHV1-05",
            "subzone_name": "Tiểu vùng thoát nước Võ Văn Kiệt",
            "catchment_zone": CATCHMENT_ZONE,
            "area_code": "KHV1",
            "total_assets": 70,
            "design_flow_m3s": 5.0,
            "boundary_geojson": '{"type":"Polygon","coordinates":[[[106.67,10.76],[106.68,10.76],[106.68,10.77],[106.67,10.77],[106.67,10.76]]]}',
            "geometry_type": "Polygon",
            "map_color": "#F44336",
            "map_opacity": 0.3,
            "risk_level": "Critical",
            "description": "Tiểu vùng thoát nước khu vực đại lộ Võ Văn Kiệt - thường xuyên ngập",
        },
    ]

    for sz in subzones:
        doc = frappe.get_doc({"doctype": "Drainage Subzone", **sz})
        doc.insert()

    print(f"  Created {len(subzones)} subzones")


def seed_underground_inspections():
    if frappe.db.count("Underground Inspection") > 1:
        print("Underground Inspection already has mock data, skipping...")
        return

    print("Seeding Underground Inspections...")
    subzones = [d.name for d in frappe.get_all("Drainage Subzone", limit=5)]

    for i in range(25):
        dt = random_datetime(120, 1)
        num_assets = random.randint(1, 5)
        selected_assets = random.sample(ALL_ASSETS, num_assets)

        blockage_pct = random.choice([0, 5, 10, 15, 20, 30, 40, 50, 60, 70, 80])
        if blockage_pct == 0:
            condition = "Normal"
            blockage_type = "Không tắc"
            action = "Monitor"
            urgency = "Không cấp bách"
        elif blockage_pct <= 20:
            condition = random.choice(["Normal", "Needs Monitoring"])
            blockage_type = random.choice(["Bùn cặn", "Không tắc"])
            action = random.choice(["Monitor", "Clean Inlet"])
            urgency = "Không cấp bách"
        elif blockage_pct <= 50:
            condition = random.choice(["Needs Cleaning", "Partially Blocked"])
            blockage_type = random.choice(["Bùn cặn", "Rác thải", "Thực vật"])
            action = random.choice(["Dredge Basin", "Flush Pipe", "Vacuum Excavate"])
            urgency = random.choice(["Trong 3 tháng", "Trong 1 tháng"])
        else:
            condition = random.choice(["Severely Blocked", "Emergency"])
            blockage_type = random.choice(["Hỗn hợp", "Vật cứng", "Rác thải"])
            action = random.choice(["Vacuum Excavate", "Structural Repair"])
            urgency = random.choice(["Trong 1 tháng", "Khẩn cấp"])

        doc = frappe.get_doc({
            "doctype": "Underground Inspection",
            "inspection_date": dt,
            "inspection_type": random.choice(INSPECTION_TYPES),
            "inspection_unit": random.choice(UNITS),
            "inspector_name": random.choice(INSPECTORS),
            "subzone": random.choice(subzones) if subzones else None,
            "catchment_zone": CATCHMENT_ZONE,
            "flow_velocity_ms": round(random.uniform(0.3, 3.0), 2),
            "measured_flow_m3s": round(random.uniform(0.1, 5.0), 2),
            "water_level_m": round(random.uniform(0.1, 2.5), 2),
            "rainfall_prior_24h_mm": round(random.uniform(0, 80), 1),
            "sediment_depth_cm": round(random.uniform(0, 30), 1),
            "sediment_fill_percent": round(random.uniform(0, 80), 1),
            "blockage_percent": blockage_pct,
            "blockage_type": blockage_type,
            "pipe_condition": random.choice(STRUCTURAL_CONDITIONS),
            "joint_condition": random.choice(STRUCTURAL_CONDITIONS),
            "cover_condition": random.choice(STRUCTURAL_CONDITIONS),
            "inlet_condition": random.choice(STRUCTURAL_CONDITIONS),
            "erosion_condition": random.choice(STRUCTURAL_CONDITIONS),
            "condition_level": condition,
            "recommended_action": action,
            "urgency_level": urgency,
            "description": f"Kiểm tra định kỳ khu vực KHV1, đợt {i+1}",
            "generate_incident": 1 if blockage_pct >= 60 else 0,
            "generate_plan_recommendation": 1 if blockage_pct >= 40 else 0,
            "next_inspection_date": (dt + timedelta(days=random.choice([30, 60, 90]))).strftime("%Y-%m-%d"),
            "asset_list": [
                {"drainage_asset": a, "inspection_note": f"Kiểm tra tài sản #{idx+1}"}
                for idx, a in enumerate(selected_assets)
            ],
        })
        doc.insert()

    print("  Created 25 inspections")


def seed_underground_incidents():
    if frappe.db.count("Underground Incident") > 1:
        print("Underground Incident already has mock data, skipping...")
        return

    print("Seeding Underground Incidents...")
    subzones = [d.name for d in frappe.get_all("Drainage Subzone", limit=5)]
    statuses = ["New", "Assigned", "In Progress", "Resolved", "Closed"]

    for i in range(20):
        dt = random_datetime(90, 1)
        status = random.choice(statuses)
        incident_type = random.choice(INCIDENT_TYPES)
        num_assets = random.randint(1, 4)
        selected_assets = random.sample(ALL_ASSETS, num_assets)

        is_flooding = incident_type in ("Urban Flooding", "Channel Overflow")
        reporter_idx = random.randint(0, len(REPORTERS) - 1)

        resolved_dt = None
        resolution_note = None
        if status in ("Resolved", "Closed"):
            resolved_dt = dt + timedelta(hours=random.randint(2, 72))
            resolution_note = random.choice([
                "Đã khắc phục tắc nghẽn, thông thoát nước bình thường",
                "Đã thay nắp hố ga mới, bảo đảm an toàn giao thông",
                "Đã nạo vét bùn cặn, lưu lượng hồi phục",
                "Đã sửa chữa kết cấu cống hư hỏng",
                "Đã triển khai bơm khẩn cấp, mực nước giảm",
            ])

        actions = []
        if status != "New":
            action_statuses = ["Received", "Coordinated"]
            if status in ("In Progress", "Resolved", "Closed"):
                action_statuses.append("In Progress")
            if status in ("Resolved", "Closed"):
                action_statuses.append("Completed")
            if status == "Closed":
                action_statuses.append("Closed")
            for j, a_status in enumerate(action_statuses):
                actions.append({
                    "action_datetime": (dt + timedelta(hours=j * random.randint(1, 8))).strftime("%Y-%m-%d %H:%M:%S"),
                    "action_by": random.choice(REPORTERS),
                    "action_note": f"Xử lý sự cố bước {j+1}",
                    "action_status": a_status,
                })

        doc = frappe.get_doc({
            "doctype": "Underground Incident",
            "incident_datetime": dt,
            "incident_source": random.choice(INCIDENT_SOURCES),
            "reporter_name": REPORTERS[reporter_idx],
            "reporter_phone": PHONES[reporter_idx],
            "incident_type": incident_type,
            "incident_level": random.choice(INCIDENT_LEVELS),
            "affected_subzone": random.choice(subzones) if subzones else None,
            "affected_catchment": CATCHMENT_ZONE,
            "flooding_confirmed": 1 if is_flooding else 0,
            "flooding_depth_cm": round(random.uniform(10, 50), 1) if is_flooding else 0,
            "flooding_area_m2": round(random.uniform(50, 500), 1) if is_flooding else 0,
            "description": f"Sự cố {incident_type} tại khu vực KHV1",
            "location_description": random.choice([
                "Giao lộ Nguyễn Huệ - Lê Lợi",
                "Đầu đường Trần Hưng Đạo",
                "Khu dân cư Hai Bà Trưng",
                "Đại lộ Võ Văn Kiệt, đoạn gần cầu",
                "Ngã tư Lê Lợi - Pasteur",
            ]),
            "assigned_unit": random.choice(UNITS) if status != "New" else None,
            "status": status,
            "resolved_datetime": resolved_dt,
            "resolution_note": resolution_note,
            "incident_actions": actions,
            "asset_list": [
                {
                    "drainage_asset": a,
                    "defect_description": random.choice(DEFECT_DESCRIPTIONS),
                }
                for a in selected_assets
            ],
        })
        doc.insert()

    print("  Created 20 incidents")


def seed_underground_work_orders():
    if frappe.db.count("Underground Work Order") > 0:
        print("Underground Work Order already has data, skipping...")
        return

    print("Seeding Underground Work Orders...")
    subzones = [d.name for d in frappe.get_all("Drainage Subzone", limit=5)]
    incidents = [d.name for d in frappe.get_all("Underground Incident", limit=10)]

    wo_statuses = ["New", "Assigned", "Accepted", "In Progress", "On Hold",
                   "Completed Pending Acceptance", "Accepted Completed", "Closed"]

    for i in range(15):
        dt = random_datetime(60, 1)
        status = random.choice(wo_statuses)
        num_assets = random.randint(1, 5)
        selected_assets = random.sample(ALL_ASSETS, num_assets)

        doc = frappe.get_doc({
            "doctype": "Underground Work Order",
            "source_incident": random.choice(incidents) if incidents and random.random() > 0.3 else None,
            "work_type": random.choice(MAINTENANCE_ACTIONS),
            "area": "KHV1",
            "drainage_subzone": random.choice(subzones) if subzones else None,
            "catchment_zone": CATCHMENT_ZONE,
            "assigned_unit": random.choice(UNITS),
            "assigned_person": random.choice(REPORTERS),
            "issued_by": random.choice(REPORTERS),
            "issue_date": dt,
            "expected_start_date": dt + timedelta(days=random.randint(1, 3)),
            "expected_end_date": dt + timedelta(days=random.randint(5, 14)),
            "priority_level": random.choice(PRIORITY_LEVELS),
            "status": status,
            "description": random.choice([
                "Nạo vét bùn cặn tại các hố ga đoạn Nguyễn Huệ",
                "Thông tắc cống thoát nước khu vực Lê Lợi",
                "Thay thế nắp hố ga bị hư hỏng",
                "Sửa chữa mối nối cống bị rò rỉ",
                "Kiểm tra và vệ sinh hệ thống trước mùa mưa",
                "Bơm hút bùn và rác thải tại hố ga",
                "Sửa chữa thành kênh bị xói mòn",
                "Thay đoạn cống bị sụp đổ kết cấu",
            ]),
            "asset_list": [
                {
                    "drainage_asset": a,
                    "planned_action": random.choice(MAINTENANCE_ACTIONS),
                    "target_component": random.choice(TARGET_COMPONENTS),
                    "note": f"Thi công tài sản #{idx+1}",
                }
                for idx, a in enumerate(selected_assets)
            ],
        })
        doc.insert()

    print("  Created 15 work orders")


def seed_drainage_work_logs():
    if frappe.db.count("Drainage Work Log") > 0:
        print("Drainage Work Log already has data, skipping...")
        return

    print("Seeding Drainage Work Logs...")
    work_orders = [d.name for d in frappe.get_all("Underground Work Order", limit=15)]

    for i in range(20):
        dt = random_datetime(45, 1)
        doc = frappe.get_doc({
            "doctype": "Drainage Work Log",
            "work_order": random.choice(work_orders) if work_orders else None,
            "log_datetime": dt,
            "executor_name": random.choice(REPORTERS),
            "execution_team": random.choice(["Tổ 1 - MT1", "Tổ 2 - MT2", "Tổ 3 - MT3", "Tổ cơ động"]),
            "action_type": random.choice(MAINTENANCE_ACTIONS),
            "component_replaced": random.choice(COMPONENT_REPLACED),
            "sediment_volume_m3": round(random.uniform(0.1, 5.0), 2),
            "material_used": random.choice([
                "Xi măng, cát, ống nhựa PVC D400",
                "Nắp hố ga gang 600x600",
                "Bê tông M200, thép phi 10",
                "Vữa chống thấm Sika",
                "Không sử dụng vật tư",
            ]),
            "work_result": random.choice([
                "Hoàn thành tốt, lưu lượng hồi phục",
                "Đã thông tắc, cần theo dõi thêm",
                "Thay thế thành công, nghiệm thu đạt",
                "Hoàn thành 80%, cần tiếp tục ngày mai",
                "Phát hiện hư hỏng mới, cần bổ sung phương án",
            ]),
            "progress_percent": random.choice([25, 50, 75, 100]),
            "issue_found": random.choice([
                None, None, None,
                "Phát hiện đoạn cống lân cận cũng bị tắc",
                "Mực nước ngầm cao, gây khó khăn thi công",
                "Rác thải công nghiệp cần xử lý đặc biệt",
            ]),
        })
        doc.insert()

    print("  Created 20 work logs")


def seed_drainage_acceptances():
    if frappe.db.count("Drainage Acceptance") > 0:
        print("Drainage Acceptance already has data, skipping...")
        return

    print("Seeding Drainage Acceptances...")
    completed_wos = frappe.get_all(
        "Underground Work Order",
        filters={"status": ["in", ["Completed Pending Acceptance", "Accepted Completed", "Closed"]]},
        limit=10,
    )

    if not completed_wos:
        completed_wos = frappe.get_all("Underground Work Order", limit=5)

    for wo in completed_wos:
        dt = random_datetime(30, 1)
        result = random.choice(ACCEPTANCE_RESULTS)
        doc = frappe.get_doc({
            "doctype": "Drainage Acceptance",
            "work_order": wo.name,
            "acceptance_date": dt,
            "accepted_by": random.choice(REPORTERS),
            "acceptance_unit": random.choice(UNITS),
            "blockage_percent_after": round(random.uniform(0, 15), 1),
            "sediment_depth_after_cm": round(random.uniform(0, 5), 1),
            "flow_test_passed": 1 if result != "Fail" else 0,
            "acceptance_result": result,
            "acceptance_note": random.choice([
                "Công trình đạt yêu cầu kỹ thuật",
                "Cần bổ sung vệ sinh thêm khu vực lân cận",
                "Chưa đạt, yêu cầu thi công lại",
                "Đạt yêu cầu, nghiệm thu hoàn thành",
                "Đạt có điều kiện - cần theo dõi trong 2 tuần",
            ]),
            "rework_required": 1 if result == "Fail" else 0,
            "rework_note": "Yêu cầu thông rửa lại và kiểm tra mối nối" if result == "Fail" else None,
            "close_work_order": 1 if result == "Pass" else 0,
        })
        doc.insert()

    print(f"  Created {len(completed_wos)} acceptances")


def seed_flood_events():
    if frappe.db.count("Flood Event") > 0:
        print("Flood Event already has data, skipping...")
        return

    print("Seeding Flood Events...")
    flood_events = [
        {
            "event_name": "Ngập do mưa lớn ngày 09/04/2026",
            "start_datetime": "2026-04-09 14:30:00",
            "end_datetime": "2026-04-09 22:00:00",
            "triggering_rainfall_mm": 85.0,
            "rainfall_duration_h": 3.0,
            "max_flooding_depth_cm": 45.0,
            "flooding_area_ha": 2.5,
            "flood_description": "Mưa lớn kéo dài gây ngập diện rộng khu vực Võ Văn Kiệt và Trần Hưng Đạo",
            "pump_deployed": 1,
            "pump_stations_activated": "Trạm bơm 1, Trạm bơm 2",
            "status": "Resolved",
            "damage_assessment": "Hư hỏng nhẹ hệ thống cống, bùn cặn tích tụ nhiều",
            "response_notes": "Đã triển khai 2 trạm bơm, huy động 3 tổ thi công",
        },
        {
            "event_name": "Ngập cục bộ triều cường 15/03/2026",
            "start_datetime": "2026-03-15 17:00:00",
            "end_datetime": "2026-03-15 21:00:00",
            "triggering_rainfall_mm": 40.0,
            "rainfall_duration_h": 1.5,
            "max_flooding_depth_cm": 25.0,
            "flooding_area_ha": 0.8,
            "flood_description": "Triều cường kết hợp mưa gây ngập cục bộ tại khu vực Nguyễn Huệ",
            "pump_deployed": 0,
            "status": "Closed",
            "damage_assessment": "Không có hư hỏng đáng kể",
            "response_notes": "Nước rút tự nhiên sau khi triều xuống",
        },
        {
            "event_name": "Ngập do mưa bất thường 28/04/2026",
            "start_datetime": "2026-04-28 16:00:00",
            "end_datetime": "2026-04-28 20:30:00",
            "triggering_rainfall_mm": 120.0,
            "rainfall_duration_h": 2.0,
            "max_flooding_depth_cm": 60.0,
            "flooding_area_ha": 4.0,
            "flood_description": "Mưa cực lớn vượt tần suất thiết kế, ngập nghiêm trọng toàn khu vực",
            "pump_deployed": 1,
            "pump_stations_activated": "Trạm bơm 1, Trạm bơm 2, Trạm bơm cơ động",
            "status": "Resolved",
            "damage_assessment": "Nhiều hố ga bị tràn, 3 đoạn cống bị sạt lở, 2 nắp hố ga bị cuốn trôi",
            "response_notes": "Huy động toàn lực, phối hợp PCCC và quân đội hỗ trợ",
        },
    ]

    for fe_data in flood_events:
        num_assets = random.randint(3, 8)
        selected_assets = random.sample(ALL_ASSETS, num_assets)
        flood_statuses = [
            "Hoạt động bình thường", "Quá tải", "Ngưng hoạt động", "Hư hỏng"
        ]

        doc = frappe.get_doc({
            "doctype": "Flood Event",
            "catchment_zone": CATCHMENT_ZONE,
            "affected_assets": [
                {
                    "drainage_asset": a,
                    "asset_status_during_flood": random.choice(flood_statuses),
                    "notes": random.choice([
                        "Quá tải do lượng nước vượt công suất",
                        "Hoạt động bình thường",
                        "Bị tắc do rác cuốn trôi",
                        "Hư hỏng nắp hố ga",
                        None,
                    ]),
                }
                for a in selected_assets
            ],
            **fe_data,
        })
        doc.insert()

    print(f"  Created {len(flood_events)} flood events")


def seed_drainage_pump_operation_logs():
    if frappe.db.count("Drainage Pump Operation Log") > 1:
        print("Drainage Pump Operation Log already has mock data, skipping...")
        return

    print("Seeding Drainage Pump Operation Logs...")
    pipe_assets = ASSET_NAMES_PIPE[:5]
    flood_events = [d.name for d in frappe.get_all("Flood Event", limit=3)]

    for i in range(10):
        dt = random_datetime(60, 1)
        duration_h = round(random.uniform(1, 12), 1)
        end_dt = dt + timedelta(hours=duration_h)

        doc = frappe.get_doc({
            "doctype": "Drainage Pump Operation Log",
            "pumping_station": random.choice(pipe_assets),
            "operation_start": dt,
            "operation_end": end_dt,
            "trigger_type": random.choice(TRIGGER_TYPES),
            "trigger_water_level_m": round(random.uniform(0.5, 2.5), 2),
            "pumps_activated": random.randint(1, 4),
            "total_flow_m3": round(random.uniform(100, 5000), 1),
            "related_flood_event": random.choice(flood_events) if flood_events and random.random() > 0.4 else None,
            "operator_name": random.choice(REPORTERS),
            "operation_notes": random.choice([
                "Vận hành bình thường, không có sự cố",
                "Bơm hoạt động ổn định, mực nước giảm nhanh",
                "Có rung nhẹ ở bơm số 2, cần kiểm tra bảo trì",
                "Vận hành khẩn cấp do mưa lớn",
                "Kiểm tra định kỳ, tất cả bơm hoạt động tốt",
            ]),
            "issues_during_operation": random.choice([
                None, None, None, None,
                "Rác cuốn vào cửa hút, phải dừng 15 phút vệ sinh",
                "Bơm số 3 bị quá nhiệt, tạm ngưng",
            ]),
        })
        doc.insert()

    print("  Created 10 pump operation logs")
