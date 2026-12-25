"""Permission helpers dùng chung cho các DocType hạ tầng ngầm
(Underground Asset/Asset Spec/Incident/Inspection/Work Order)."""
import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES
from appgeo.underground_infrastructure.roles import (
    DRAINAGE_ROLES,
    WATER_SUPPLY_ROLES,
    ROLE_PERMISSIONS,
    TYPE_ROLES,
)

_BYPASS_ROLES = {"System Manager", "Administrator", "App Super Admin"}
_INFRA_VIEWER_ROLES = _BYPASS_ROLES | {"Infrastructure Viewer"}

_DISPLAY_NAME_VI_BY_CODE = {t["code"]: t["display_name_vi"] for t in INFRASTRUCTURE_TYPES}


def require_permission(*permission_keys):
    """Chặn endpoint nếu user hiện tại không có ít nhất 1 trong các permission key
    (vd "incidents:view") theo ROLE_PERMISSIONS của role họ đang giữ.
    System Manager/Administrator/App Super Admin luôn được bypass.
    Dùng song song với check_infrastructure_access(), không thay thế.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Chưa đăng nhập", frappe.AuthenticationError)

    roles = set(frappe.get_roles(user))
    if roles & _BYPASS_ROLES:
        return True

    granted = set()
    for role in roles:
        granted.update(ROLE_PERMISSIONS.get(role, []))

    if not granted & set(permission_keys):
        frappe.throw("Bạn không có quyền truy cập chức năng này", frappe.PermissionError)
    return True


def check_infrastructure_access(infrastructure_type=None):
    """Enforce infrastructure-type level permissions.
    Throws PermissionError if the current user doesn't have access to the requested infrastructure type.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Chưa đăng nhập", frappe.AuthenticationError)

    roles = set(frappe.get_roles(user))
    if roles & _INFRA_VIEWER_ROLES:
        return True

    accessible = {code for code, type_roles in TYPE_ROLES.items() if roles & set(type_roles)}

    if not accessible:
        frappe.throw("Bạn không có quyền truy cập hệ thống hạ tầng ngầm", frappe.PermissionError)

    if infrastructure_type and infrastructure_type not in accessible:
        display_name_vi = _DISPLAY_NAME_VI_BY_CODE.get(infrastructure_type, infrastructure_type)
        frappe.throw(f"Bạn không có quyền truy cập dữ liệu {display_name_vi}", frappe.PermissionError)
    return True


def get_permission_query_conditions_asset(user=None):
    """Frappe hooks permission query conditions for Underground Asset."""
    if not user:
        user = frappe.session.user

    roles = set(frappe.get_roles(user))
    if roles & _INFRA_VIEWER_ROLES:
        return ""

    conditions = [
        f"infrastructure_type = '{code}'"
        for code, type_roles in TYPE_ROLES.items()
        if roles & set(type_roles)
    ]

    return " OR ".join(conditions) if conditions else "1=0"


def get_allowed_infrastructure_types():
    """Returns list of allowed infrastructure types for current user."""
    user = frappe.session.user
    roles = set(frappe.get_roles(user))
    if roles & _INFRA_VIEWER_ROLES:
        return [t["code"] for t in INFRASTRUCTURE_TYPES]
    return [code for code, type_roles in TYPE_ROLES.items() if roles & set(type_roles)]


def get_permission_query_conditions_incident_asset(user=None):
    cond = get_permission_query_conditions_asset(user)
    if not cond:
        return "1=0"
    return f"parent IN (SELECT name FROM `tabUnderground Incident` WHERE {cond})"


def get_permission_query_conditions_inspection_asset(user=None):
    cond = get_permission_query_conditions_asset(user)
    if not cond:
        return "1=0"
    return f"parent IN (SELECT name FROM `tabUnderground Inspection` WHERE {cond})"


def get_permission_query_conditions_work_order_asset(user=None):
    cond = get_permission_query_conditions_asset(user)
    if not cond:
        return "1=0"
    return f"parent IN (SELECT name FROM `tabUnderground Work Order` WHERE {cond})"


def get_permission_query_conditions_drainage_acceptance(user=None):
    """Drainage Acceptance không có field infrastructure_type riêng — chỉ liên kết gián
    tiếp qua work_order (Link -> Underground Work Order). Trước đây doctype này không có
    permission_query_conditions nên Manager/Acceptance Officer của 1 loại hạ tầng có thể
    thấy nghiệm thu của loại khác (doctype dùng chung cho cả DRAINAGE/WATER_SUPPLY)."""
    if not user:
        user = frappe.session.user

    roles = set(frappe.get_roles(user))
    if roles & _INFRA_VIEWER_ROLES:
        return ""

    accessible_types = [code for code, type_roles in TYPE_ROLES.items() if roles & set(type_roles)]
    if not accessible_types:
        return "1=0"

    infra_conditions = " OR ".join(f"infrastructure_type = '{code}'" for code in accessible_types)
    return f"work_order IN (SELECT name FROM `tabUnderground Work Order` WHERE {infra_conditions})"
