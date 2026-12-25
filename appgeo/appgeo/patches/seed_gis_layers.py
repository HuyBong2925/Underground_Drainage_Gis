import frappe

# Schema thật lấy từ gismap.dthub.cloud (PropertiesDirectory/get-directoryById-app) cho 3 layer
# đã có dữ liệu thật trong Drainage Asset. ID giữ nguyên để không phải migrate field id_directory.
DRAINAGE_LAYERS = [
    {
        "asset_subtype": "Drain Pipe",
        "gis_directory_id": "967fa9db-7647-c54a-7c40-3a2109be989e",
        "display_name_vi": "Thoát nước mưa",
        "properties": [
            ("Title", "Tựa đề", "string", 16),
            ("Description", "Nội dung", "text", 17),
            ("Name", "Tên", "string", 18),
            ("MACONG", "Mã cống", "string", 20),
            ("HINHTHUCCONG", "Hình thức cống", "string", 21),
            ("DUONGKINHCONG", "Đường kính cống", "float", 22),
            ("CHIEUDAIDOAN", "Chiều dài đoạn", "float", 23),
            ("DODOC", "Độ dốc (%)", "float", 24),
            ("CHATLIEU", "Chất liệu", "string", 25),
            ("LUULUONGTHIETKE", "Lưu lượng thiết kế", "float", 26),
            ("NAMXAYDUNG", "Năm xây dựng", "string", 27),
            ("IDAREA", "Khu vực", "string", 28),
            ("MANAGEMENTUNITSID", "Đơn vị quản lý", "string", 29),
            ("IDPROJECT", "Dự án", "string", 30),
            ("IDROAD", "Tuyến đường", "string", 31),
            ("IDSPEC", "Thông số kỹ thuật", "string", 32),
            ("EXECUTIONUNITSID", "Đơn vị vận hành", "string", 33),
        ],
    },
    {
        "asset_subtype": "Catch Basin",
        "gis_directory_id": "36d7affd-0e63-a3c2-d766-3a2109bebf33",
        "display_name_vi": "Hố ga thu nước",
        "properties": [
            ("Title", "Tựa đề", "string", 16),
            ("Description", "Nội dung", "text", 17),
            ("Name", "Tên", "string", 18),
            ("IDROAD", "Tuyến đường", "string", 20),
            ("MAHOGA", "Mã hố ga", "string", 21),
            ("LOAIHOGA", "Loại hố ga", "string", 22),
            ("CHATLIEUNAP", "Chất liệu nắp", "string", 23),
            ("CHIEUSAU", "Chiều sâu", "float", 24),
            ("CAODONAP", "Cao độ nắp", "float", 25),
            ("CAODODAY", "Cao độ đáy", "float", 26),
            ("NAMXAYDUNG", "Năm xây dựng", "string", 27),
            ("IDAREA", "Khu vực", "string", 28),
            ("IDPROJECT", "Dự án", "string", 29),
            ("MANAGEMENTUNITSID", "Đơn vị quản lý", "string", 30),
            ("IDSPEC", "Thông số kỹ thuật", "string", 31),
        ],
    },
    {
        "asset_subtype": "Pumping Station",
        "gis_directory_id": "fdb76762-1633-a14a-5634-3a2109bf93fd",
        "display_name_vi": "Trạm bơm",
        "properties": [
            ("Title", "Tựa đề", "string", 16),
            ("Description", "Nội dung", "text", 17),
            ("Name", "Tên", "string", 18),
            ("MATRAMBOM", "Mã trạm bơm", "string", 20),
            ("TENTRAMBOM", "Tên trạm bơm", "string", 21),
            ("LOAITRAMBOM", "Loại trạm bơm", "string", 22),
            ("TONGLUULUONGM3H", "Tổng lưu lượng (m³/h)", "float", 23),
            ("SOMAYBOM", "Số máy bơm", "int", 24),
            ("MODELMAYBOM", "Model máy bơm", "string", 25),
            ("CONGSUATMAYBOM", "Công suất máy bơm", "string", 26),
            ("LOAIDIEUKHIEN", "Loại điều khiển", "string", 27),
            ("NGUONDIEN", "Nguồn điện", "string", 28),
            ("COTUDONGVANHANH", "Có tự động vận hành", "bool", 29),
            ("COGIAMSATSCADAIOT", "Có giám sát SCADA/IoT", "bool", 30),
            ("MUCNUOCKHOIDONGBOM", "Mực nước khởi động bơm (m)", "float", 31),
            ("MUCNUOCDUNGBOM", "Mực nước dừng bơm (m)", "float", 32),
            ("NAMXAYDUNG", "Năm xây dựng", "string", 33),
            ("IDAREA", "Khu vực", "string", 34),
            ("IDPROJECT", "Dự án", "string", 35),
            ("MANAGEMENTUNITSID", "Đơn vị quản lý", "string", 36),
            ("IDROAD", "Tuyến đường", "string", 37),
        ],
    },
]

# Chưa có dữ liệu thật trên gismap cho 4 subtype này -> tự sinh ID slug ổn định + schema mặc định hợp lý.
_DEFAULT_PROPS = [
    ("Title", "Tựa đề", "string", 16),
    ("Description", "Nội dung", "text", 17),
    ("Name", "Tên", "string", 18),
    ("NAMXAYDUNG", "Năm xây dựng", "string", 20),
    ("IDAREA", "Khu vực", "string", 21),
    ("IDPROJECT", "Dự án", "string", 22),
    ("MANAGEMENTUNITSID", "Đơn vị quản lý", "string", 23),
    ("IDSPEC", "Thông số kỹ thuật", "string", 24),
]
DRAINAGE_LAYERS += [
    {"asset_subtype": "Drain Inlet", "gis_directory_id": "drainage-drain-inlet",
     "display_name_vi": "Miệng thu nước", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "Drainage Channel", "gis_directory_id": "drainage-channel",
     "display_name_vi": "Mương/kênh", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "Drainage Outfall", "gis_directory_id": "drainage-outfall",
     "display_name_vi": "Cửa xả", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "Retention Pond", "gis_directory_id": "drainage-retention-pond",
     "display_name_vi": "Hồ điều hòa", "properties": _DEFAULT_PROPS},
]

WATER_SUPPLY_LAYERS = [
    {"asset_subtype": "Water Pipe", "gis_directory_id": "water-pipe",
     "display_name_vi": "Tuyến ống cấp nước", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "Water Valve", "gis_directory_id": "water-valve",
     "display_name_vi": "Van nước", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "Water Hydrant", "gis_directory_id": "water-hydrant",
     "display_name_vi": "Trụ cứu hỏa", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "Air Valve", "gis_directory_id": "water-air-valve",
     "display_name_vi": "Van xả khí", "properties": _DEFAULT_PROPS},
    {"asset_subtype": "PRV Valve", "gis_directory_id": "water-prv-valve",
     "display_name_vi": "Van giảm áp (PRV)", "properties": _DEFAULT_PROPS},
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
    for layer in DRAINAGE_LAYERS:
        _create_layer("DRAINAGE", layer)
    for layer in WATER_SUPPLY_LAYERS:
        _create_layer("WATER_SUPPLY", layer)

    frappe.db.commit()
