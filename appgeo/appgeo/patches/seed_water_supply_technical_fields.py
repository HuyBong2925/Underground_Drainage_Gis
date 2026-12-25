import frappe

# Bổ sung field kỹ thuật riêng cho 5 loại tài sản Cấp nước (Water Pipe, Water Valve, Water Hydrant,
# Air Valve, PRV Valve) — trước patch này cả 5 layer chỉ dùng chung bộ field generic _DEFAULT_PROPS
# (Tên, Năm xây dựng, Khu vực, Dự án, Đơn vị quản lý, Thông số kỹ thuật), không có field kỹ thuật
# riêng nào (đường kính ống, chất liệu, áp lực...) như bên Thoát nước (Drain Pipe, Catch Basin,
# Pumping Station). Patch này UPDATE các layer đã tồn tại (không tạo mới), chèn thêm field kỹ thuật
# và dồn các field context (NAMXAYDUNG/IDAREA/IDPROJECT/MANAGEMENTUNITSID/IDSPEC) xuống sau, giống
# bố cục đang dùng cho Drain Pipe trong seed_gis_layers.py.

# code -> order mới cho các field context có sẵn (đặt sau field kỹ thuật riêng của từng layer)
CONTEXT_FIELD_ORDER = {
    "NAMXAYDUNG": 27,
    "IDAREA": 28,
    "IDPROJECT": 29,
    "MANAGEMENTUNITSID": 30,
    "IDSPEC": 31,
}

TECHNICAL_FIELDS_BY_DIRECTORY = {
    "water-pipe": [
        ("MAONG", "Mã ống", "string", 20),
        ("DUONGKINHONG", "Đường kính ống (mm)", "float", 21),
        ("CHATLIEUONG", "Chất liệu ống", "string", 22),
        ("CHIEUDAIDOAN", "Chiều dài đoạn (m)", "float", 23),
        ("APLUCLAMVIEC", "Áp lực làm việc (bar)", "float", 24),
    ],
    "water-valve": [
        ("MAVAN", "Mã van", "string", 20),
        ("LOAIVAN", "Loại van", "string", 21),
        ("DUONGKINHVAN", "Đường kính van (mm)", "float", 22),
        ("TRANGTHAIVAN", "Trạng thái đóng/mở", "string", 23),
    ],
    "water-hydrant": [
        ("MATRU", "Mã trụ", "string", 20),
        ("LOAITRU", "Loại trụ", "string", 21),
        ("LUULUONGTRU", "Lưu lượng (l/s)", "float", 22),
        ("APLUCTRU", "Áp lực tại trụ (bar)", "float", 23),
    ],
    "water-air-valve": [
        ("MAVANKHI", "Mã van xả khí", "string", 20),
        ("LOAIVANKHI", "Loại van xả khí", "string", 21),
        ("DUONGKINHVANKHI", "Đường kính (mm)", "float", 22),
    ],
    "water-prv-valve": [
        ("MAVANPRV", "Mã van giảm áp", "string", 20),
        ("DUONGKINHPRV", "Đường kính (mm)", "float", 21),
        ("APLUCDAUVAO", "Áp lực đầu vào (bar)", "float", 22),
        ("APLUCDAURA", "Áp lực đầu ra (bar)", "float", 23),
    ],
}


def execute():
    for directory_id, new_fields in TECHNICAL_FIELDS_BY_DIRECTORY.items():
        layer_name = frappe.db.get_value("Underground GIS Layer", {"gis_directory_id": directory_id}, "name")
        if not layer_name:
            continue

        doc = frappe.get_doc("Underground GIS Layer", layer_name)
        existing_codes = {p.code_properties for p in doc.layer_properties}

        for row in doc.layer_properties:
            if row.code_properties in CONTEXT_FIELD_ORDER:
                row.order_properties = CONTEXT_FIELD_ORDER[row.code_properties]

        for code, name, typ, order in new_fields:
            if code in existing_codes:
                continue
            doc.append("layer_properties", {
                "code_properties": code,
                "name_properties": name,
                "type_properties": typ,
                "order_properties": order,
                "is_show": 1,
            })

        doc.save(ignore_permissions=True)

    frappe.db.commit()
