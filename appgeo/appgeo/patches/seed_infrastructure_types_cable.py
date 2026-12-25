import frappe

from appgeo.underground_infrastructure.infrastructure_types import INFRASTRUCTURE_TYPES

_NEW_CODES = {"ELECTRIC_CABLE", "TELECOM_CABLE"}


def execute():
    """seed_infrastructure_types đã chạy trên các site cũ (Patch Log không
    re-run patch đã thực thi dù nội dung file bị sửa) — patch này bổ sung
    riêng 2 dòng Infrastructure Type mới (ELECTRIC_CABLE, TELECOM_CABLE) cho
    những site đó. Trên site mới hoàn toàn thì seed_infrastructure_types đã
    tạo đủ cả 4 dòng, patch này idempotent nên chạy lại vô hại (skip vì đã
    tồn tại)."""
    for t in INFRASTRUCTURE_TYPES:
        if t["code"] not in _NEW_CODES:
            continue
        if frappe.db.exists("Infrastructure Type", t["code"]):
            continue
        doc = frappe.new_doc("Infrastructure Type")
        doc.code = t["code"]
        doc.display_name_vi = t["display_name_vi"]
        doc.is_active = 1
        doc.insert(ignore_permissions=True)

    frappe.db.commit()
