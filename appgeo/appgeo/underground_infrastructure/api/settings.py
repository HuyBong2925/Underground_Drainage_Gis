# -*- coding: utf-8 -*-
"""Cấu hình chung cho web Quản lý hạ tầng thoát nước (logo, tên hệ thống, vị trí bản đồ mặc định...)."""
import frappe


@frappe.whitelist(allow_guest=True)
def get_settings():
    """Trả về cấu hình công khai (branding + bản đồ) — không yêu cầu đăng nhập
    vì cần hiển thị logo/tên hệ thống ngay ở trang đăng nhập."""
    doc = frappe.get_single("Drainage Web Settings")
    return {
        "system_name": doc.system_name,
        "site_subtitle": doc.site_subtitle,
        "site_title": doc.site_title,
        "logo": doc.logo,
        "ward_name": doc.ward_name,
        "main_tagline": doc.main_tagline,
        "system_description": doc.system_description,
        "default_map_lat": doc.default_map_lat,
        "default_map_lng": doc.default_map_lng,
        "default_map_zoom": doc.default_map_zoom,
    }
