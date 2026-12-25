import frappe

# Chưa có dữ liệu thật trên gismap cho các subtype cáp điện ngầm/viễn thông ->
# tự sinh ID slug ổn định + schema mặc định (giống cách WATER_SUPPLY_LAYERS
# trong seed_gis_layers.py đã làm cho các subtype chưa có gis_directory_id thật).
_CONTEXT_PROPS = [
    ("Title", "Tựa đề", "string", 16),
    ("Description", "Nội dung", "text", 17),
    ("Name", "Tên", "string", 18),
    ("NAMXAYDUNG", "Năm xây dựng", "string", 27),
    ("IDAREA", "Khu vực", "string", 28),
    ("IDPROJECT", "Dự án", "string", 29),
    ("MANAGEMENTUNITSID", "Đơn vị quản lý", "string", 30),
    ("IDSPEC", "Thông số kỹ thuật", "string", 31),
]

# Field kỹ thuật riêng theo từng loại tài sản (order 20-26, đặt trước các field
# context ở trên, giống bố cục Drain Pipe/Water Pipe trong seed_gis_layers.py /
# seed_water_supply_technical_fields.py).
_TECHNICAL_PROPS_BY_SUBTYPE = {
    "Electric Cable Line": [
        ("MACAP", "Mã tuyến cáp", "string", 20),
        ("CAPDIENAP", "Cấp điện áp (kV)", "float", 21),
        ("TIETDIENDAYCAP", "Tiết diện dây cáp (mm²)", "float", 22),
        ("CHATLIEUCAP", "Chất liệu cáp", "string", 23),
        ("CHIEUDAIDOAN", "Chiều dài đoạn (m)", "float", 24),
        ("DOSAUCHON", "Độ sâu chôn (m)", "float", 25),
    ],
    "Cable Duct": [
        ("MAHAOCAP", "Mã hào/hố cáp", "string", 20),
        ("LOAIHAOCAP", "Loại hào/hố cáp", "string", 21),
        ("SOLUONGONG", "Số lượng ống luồn", "int", 22),
        ("CHATLIEU", "Chất liệu", "string", 23),
    ],
    "Distribution Box": [
        ("MATUDIEN", "Mã tủ điện", "string", 20),
        ("LOAITUDIEN", "Loại tủ điện", "string", 21),
        ("CAPDIENAP", "Cấp điện áp (V)", "float", 22),
        ("SOLOXUATTUYEN", "Số lộ xuất tuyến", "int", 23),
    ],
    "Transformer Station": [
        ("MATRAMBIENAP", "Mã trạm biến áp", "string", 20),
        ("CONGSUATDINHMUC", "Công suất định mức (kVA)", "float", 21),
        ("TYSOBIENAP", "Tỷ số biến áp (kV/kV)", "string", 22),
        ("LOAITRAM", "Loại trạm", "string", 23),
    ],
    "Junction Box": [
        ("MAHOPNOI", "Mã hộp nối", "string", 20),
        ("LOAIHOPNOI", "Loại hộp nối", "string", 21),
    ],
    "Telecom Cable Line": [
        ("MACAP", "Mã tuyến cáp", "string", 20),
        ("LOAICAP", "Loại cáp (quang/đồng)", "string", 21),
        ("SOLUONGSOI", "Số lượng sợi/lõi", "int", 22),
        ("CHIEUDAIDOAN", "Chiều dài đoạn (m)", "float", 23),
        ("DOSAUCHON", "Độ sâu chôn (m)", "float", 24),
    ],
    "Manhole": [
        ("MAHOGA", "Mã hố ga", "string", 20),
        ("LOAIHOGA", "Loại hố ga", "string", 21),
        ("CHIEUSAU", "Chiều sâu (m)", "float", 22),
    ],
    "Distribution Cabinet": [
        ("MATUPHANPHOI", "Mã tủ phân phối", "string", 20),
        ("LOAITUPHANPHOI", "Loại tủ (DSLAM/ODF...)", "string", 21),
        ("SOCONGSUATDUNG", "Số cổng sử dụng", "int", 22),
        ("SOCONGTOIDA", "Số cổng tối đa", "int", 23),
    ],
    "Splice Closure": [
        ("MAMANGXONG", "Mã măng xông", "string", 20),
        ("SOLUONGMOINOI", "Số lượng mối nối", "int", 21),
    ],
}


def _properties_for(asset_subtype):
    return _TECHNICAL_PROPS_BY_SUBTYPE.get(asset_subtype, []) + _CONTEXT_PROPS


ELECTRIC_CABLE_LAYERS = [
    {"asset_subtype": "Electric Cable Line", "gis_directory_id": "electric-cable-line",
     "display_name_vi": "Tuyến cáp điện ngầm", "properties": _properties_for("Electric Cable Line")},
    {"asset_subtype": "Cable Duct", "gis_directory_id": "electric-cable-duct",
     "display_name_vi": "Hào/hố cáp điện", "properties": _properties_for("Cable Duct")},
    {"asset_subtype": "Distribution Box", "gis_directory_id": "electric-distribution-box",
     "display_name_vi": "Tủ phân phối điện", "properties": _properties_for("Distribution Box")},
    {"asset_subtype": "Transformer Station", "gis_directory_id": "electric-transformer-station",
     "display_name_vi": "Trạm biến áp", "properties": _properties_for("Transformer Station")},
    {"asset_subtype": "Junction Box", "gis_directory_id": "electric-junction-box",
     "display_name_vi": "Hộp nối cáp", "properties": _properties_for("Junction Box")},
]

TELECOM_CABLE_LAYERS = [
    {"asset_subtype": "Telecom Cable Line", "gis_directory_id": "telecom-cable-line",
     "display_name_vi": "Tuyến cáp viễn thông", "properties": _properties_for("Telecom Cable Line")},
    {"asset_subtype": "Manhole", "gis_directory_id": "telecom-manhole",
     "display_name_vi": "Hố ga/hầm cáp viễn thông", "properties": _properties_for("Manhole")},
    {"asset_subtype": "Distribution Cabinet", "gis_directory_id": "telecom-distribution-cabinet",
     "display_name_vi": "Tủ phân phối viễn thông", "properties": _properties_for("Distribution Cabinet")},
    {"asset_subtype": "Splice Closure", "gis_directory_id": "telecom-splice-closure",
     "display_name_vi": "Hộp măng xông nối cáp quang", "properties": _properties_for("Splice Closure")},
]


def _create_layer(infrastructure_type, layer):
    if frappe.db.exists("Underground GIS Layer", {"gis_directory_id": layer["gis_directory_id"]}):
        return

    doc = frappe.new_doc("Underground GIS Layer")
    doc.infrastructure_type = infrastructure_type
    doc.asset_subtype = layer["asset_subtype"]
    doc.gis_directory_id = layer["gis_directory_id"]
    doc.display_name_vi = layer["display_name_vi"]
    doc.is_active = 1
    for code, name, typ, order in layer["properties"]:
        doc.append("layer_properties", {
            "code_properties": code,
            "name_properties": name,
            "type_properties": typ,
            "order_properties": order,
            "is_show": 1,
        })
    doc.insert(ignore_permissions=True)


def execute():
    for layer in ELECTRIC_CABLE_LAYERS:
        _create_layer("ELECTRIC_CABLE", layer)
    for layer in TELECOM_CABLE_LAYERS:
        _create_layer("TELECOM_CABLE", layer)

    frappe.db.commit()
