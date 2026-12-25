import frappe

# Bổ sung "Lớp bản đồ" (Underground GIS Layer) cho 2 asset_subtype chưa có layer nào:
# "Water Treatment Plant" (Nhà máy xử lý nước thải) và "Wastewater Treatment Station"
# (Trạm xử lý nước thải). Trước patch này, 2 subtype này chỉ tồn tại như nhãn phân loại
# trong "Asset Spec" — chưa thể thêm tài sản thật trên bản đồ vì không có layer/schema.
TREATMENT_PROPS = [
    ("Title", "Tựa đề", "string", 16),
    ("Description", "Nội dung", "text", 17),
    ("Name", "Tên", "string", 18),
    ("MACONGTRINH", "Mã công trình", "string", 20),
    ("CONGSUATXULYM3NGAY", "Công suất xử lý (m³/ngày)", "float", 21),
    ("CONGNGHEXULY", "Công nghệ xử lý", "string", 22),
    ("TIEUCHUANXATHAI", "Tiêu chuẩn xả thải", "string", 23),
    ("DIENTICHMATBANGM2", "Diện tích mặt bằng (m²)", "float", 24),
    ("NGUONTIEPNHAN", "Nguồn tiếp nhận", "string", 25),
    ("PHUONGPHAPXULYBUNTHAI", "Phương pháp xử lý bùn thải", "string", 26),
    ("TIEUTHUDIENKWHM3", "Tiêu thụ điện (kWh/m³)", "float", 27),
    ("HOACHATSUDUNG", "Hóa chất sử dụng", "string", 28),
    ("MUCTUDONGHOA", "Mức tự động hóa", "string", 29),
    ("TICHHOPSCADA", "Tích hợp SCADA", "bool", 30),
    ("NAMXAYDUNG", "Năm xây dựng", "string", 31),
    ("IDAREA", "Khu vực", "string", 32),
    ("IDPROJECT", "Dự án", "string", 33),
    ("MANAGEMENTUNITSID", "Đơn vị quản lý", "string", 34),
    ("EXECUTIONUNITSID", "Đơn vị vận hành", "string", 35),
    ("IDSPEC", "Thông số kỹ thuật", "string", 36),
]

TREATMENT_LAYERS = [
    {
        "asset_subtype": "Water Treatment Plant",
        "gis_directory_id": "drainage-water-treatment-plant",
        "display_name_vi": "Nhà máy xử lý nước thải",
    },
    {
        "asset_subtype": "Wastewater Treatment Station",
        "gis_directory_id": "drainage-wastewater-treatment-station",
        "display_name_vi": "Trạm xử lý nước thải",
    },
]


def execute():
    for layer in TREATMENT_LAYERS:
        if frappe.db.exists("Underground GIS Layer", {"gis_directory_id": layer["gis_directory_id"]}):
            continue

        doc = frappe.new_doc("Underground GIS Layer")
        doc.infrastructure_type = "DRAINAGE"
        doc.asset_subtype = layer["asset_subtype"]
        doc.gis_directory_id = layer["gis_directory_id"]
        doc.display_name_vi = layer["display_name_vi"]
        doc.is_active = 1
        for code, name, typ, order in TREATMENT_PROPS:
            doc.append("layer_properties", {
                "code_properties": code,
                "name_properties": name,
                "type_properties": typ,
                "order_properties": order,
                "is_show": 1,
            })
        doc.insert(ignore_permissions=True)

    frappe.db.commit()
