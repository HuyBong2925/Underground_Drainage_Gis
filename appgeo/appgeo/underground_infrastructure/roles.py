"""Vai trò theo phân hệ hạ tầng ngầm (sinh tự động từ infrastructure_types.py).

Dùng chung bởi underground_infrastructure (permission/codegen) và
underground_infrastructure.api.users (quản trị user/role qua UI).

Toàn bộ vai trò/quyền theo từng loại hạ tầng được SINH RA từ registry
INFRASTRUCTURE_TYPES — thêm một loại hạ tầng mới ở đó sẽ tự động có đủ 4 vai
trò (Manager/Operator/Acceptance Officer/Viewer) và các permission key
tương ứng, không cần sửa file này.
"""

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES

ROLE_SUFFIXES = ["Manager", "Operator", "Acceptance Officer", "Viewer"]

# Vai trò xuyên suốt cả hệ thống (không thuộc riêng phân hệ nào).
SYSTEM_ROLES = [
    "App Super Admin",
    "Infrastructure Viewer",
]

# {code: ["<Prefix> Manager", "<Prefix> Operator", ...]}
TYPE_ROLES = {
    t["code"]: [f"{t['role_prefix']} {suffix}" for suffix in ROLE_SUFFIXES]
    for t in INFRASTRUCTURE_TYPES
}

# Giữ tên cũ để tương thích ngược với các module import trực tiếp
# DRAINAGE_ROLES / WATER_SUPPLY_ROLES.
DRAINAGE_ROLES = TYPE_ROLES.get("DRAINAGE", [])
WATER_SUPPLY_ROLES = TYPE_ROLES.get("WATER_SUPPLY", [])

# Toàn bộ role có thể gán qua UI "Người dùng & Quyền"
# (Hệ thống + tất cả các loại hạ tầng đã đăng ký).
ASSIGNABLE_ROLES = SYSTEM_ROLES + [
    role for t in INFRASTRUCTURE_TYPES for role in TYPE_ROLES[t["code"]]
]


# ─── Granular permission keys ──────────────────────────────────────────────

# Các permission key dùng chung, không gắn với riêng loại hạ tầng nào.
_SHARED_PERMISSION_KEYS = [
    # Quản trị
    "admin:users",
    # Bản đồ
    "map:view",
    # Sự cố / Phản ánh
    "incidents:view",
    "incidents:report",
    "incidents:manage",
    "categories:incident",
    # Kiểm tra kỹ thuật
    "inspections:view",
    "inspections:create",
    "categories:inspection",
    # Thi công
    "work_orders:view",
    "work_orders:assign",
    "work_orders:execute",
    "categories:work",
    # Nghiệm thu
    "acceptances:view",
    "acceptances:create",
    "categories:acceptance",
    # Tổ chức / Địa lý
    "org:view",
    "org:edit",
    "projects:view",
    "projects:manage",
    # Tài nguyên
    "media:view",
    # Báo cáo
    "reports:view",
    # My tasks
    "tasks:my",
]

PERMISSION_KEYS = (
    ["admin:users"]
    + [
        f"{t['permission_prefix']}:{action}"
        for t in INFRASTRUCTURE_TYPES
        for action in ("view", "edit", "specs")
    ]
    + [key for key in _SHARED_PERMISSION_KEYS if key != "admin:users"]
)


def _role_permissions_for(permission_prefix, tier):
    """Trả về danh sách permission key cho 1 vai trò của 1 loại hạ tầng.

    tier: "Manager" | "Operator" | "Acceptance Officer" | "Viewer"
    Mirror chính xác logic đã hand-written trước đây cho Drainage/Water Supply.
    """
    if tier == "Manager":
        return [
            f"{permission_prefix}:view", f"{permission_prefix}:edit", f"{permission_prefix}:specs", "map:view",
            "incidents:view", "incidents:report", "incidents:manage", "categories:incident",
            "inspections:view", "inspections:create", "categories:inspection",
            "work_orders:view", "work_orders:assign", "work_orders:execute", "categories:work",
            "acceptances:view", "acceptances:create", "categories:acceptance",
            "org:view", "projects:view", "media:view", "reports:view",
            "tasks:my",
        ]
    if tier == "Operator":
        return [
            f"{permission_prefix}:view", "map:view",
            "incidents:view", "incidents:report",
            "inspections:view", "inspections:create", "categories:inspection",
            "work_orders:view", "work_orders:execute", "categories:work",
            "media:view", "tasks:my",
        ]
    if tier == "Acceptance Officer":
        return [
            f"{permission_prefix}:view", "map:view",
            "work_orders:view", "categories:work",
            "acceptances:view", "acceptances:create", "categories:acceptance",
            "media:view", "tasks:my",
        ]
    if tier == "Viewer":
        return [
            f"{permission_prefix}:view", f"{permission_prefix}:specs", "map:view",
            "incidents:view", "categories:incident",
            "inspections:view", "categories:inspection",
            "work_orders:view", "categories:work",
            "acceptances:view", "categories:acceptance",
            "org:view", "projects:view", "media:view", "reports:view",
            "tasks:my",
        ]
    raise ValueError(f"Unknown role tier: {tier}")


def _build_role_permissions():
    role_permissions = {
        "App Super Admin": list(PERMISSION_KEYS),
        "Infrastructure Viewer": (
            [f"{t['permission_prefix']}:view" for t in INFRASTRUCTURE_TYPES]
            + [
                "map:view",
                "incidents:view", "categories:incident",
                "inspections:view", "categories:inspection",
                    "work_orders:view", "categories:work",
                "acceptances:view", "categories:acceptance",
                "org:view", "projects:view", "media:view", "reports:view",
                "tasks:my",
            ]
        ),
    }
    for t in INFRASTRUCTURE_TYPES:
        for suffix in ROLE_SUFFIXES:
            role_name = f"{t['role_prefix']} {suffix}"
            role_permissions[role_name] = _role_permissions_for(t["permission_prefix"], suffix)
    return role_permissions


ROLE_PERMISSIONS = _build_role_permissions()
