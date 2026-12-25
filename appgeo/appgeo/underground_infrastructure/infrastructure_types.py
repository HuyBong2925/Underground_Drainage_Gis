"""Đăng ký tập trung các loại hạ tầng ngầm (Infrastructure Type).

Đây là nguồn dữ liệu duy nhất (single source of truth) cho danh sách loại hạ
tầng ngầm ở phía Python — dùng bởi roles.py, permissions.py và các seed
patch. Thêm một loại hạ tầng mới chỉ cần thêm 1 entry vào
INFRASTRUCTURE_TYPES bên dưới.

Lưu ý: role_prefix/permission_prefix giữ nguyên tách biệt với code vì tên
role hiện tại ("Water Supply Manager") không thể suy ra tự động từ code
("WATER_SUPPLY") bằng biến đổi chuỗi — phải khai báo tường minh để không
làm thay đổi tên các Role đã tồn tại trên các site đang chạy.
"""

INFRASTRUCTURE_TYPES = [
    {
        "code": "DRAINAGE",
        "display_name_vi": "Thoát nước",
        "role_prefix": "Drainage",
        "permission_prefix": "drainage",
        "frontend_base_path": "/drainage-management",
    },
    {
        "code": "WATER_SUPPLY",
        "display_name_vi": "Cấp nước",
        "role_prefix": "Water Supply",
        "permission_prefix": "water_supply",
        "frontend_base_path": "/water-management",
    },
    {
        "code": "ELECTRIC_CABLE",
        "display_name_vi": "Cáp điện ngầm",
        "role_prefix": "Electric Cable",
        "permission_prefix": "electric_cable",
        "frontend_base_path": "/cable-management",
    },
    {
        "code": "TELECOM_CABLE",
        "display_name_vi": "Cáp viễn thông",
        "role_prefix": "Telecom Cable",
        "permission_prefix": "telecom_cable",
        "frontend_base_path": "/telecom-management",
    },
]


def get_infrastructure_type(code):
    for t in INFRASTRUCTURE_TYPES:
        if t["code"] == code:
            return t
    return None
