"""Tương thích migration giữa fieldtype JSON của Frappe và PostgreSQL JSONB.

Một số bản Frappe PostgreSQL cũ ánh xạ fieldtype ``JSON`` thành ``json`` và khi model sync
sẽ cố đổi mọi cột ``jsonb`` về ``json``. AppGeo chủ động dùng JSONB + GIN cho dữ liệu động;
PostgreSQL không thể rebuild GIN index trên kiểu ``json`` nên migrate dừng ở DP Facility.

Frappe mới đã coi JSONB là backing store tương thích của fieldtype JSON. Hook này backport đúng
hành vi đó trong phạm vi tiến trình migrate, không sửa package Frappe và không thay đổi dữ liệu.
"""

from __future__ import annotations

import frappe


def preserve_postgres_jsonb_columns():
    if getattr(frappe.db, "db_type", None) != "postgres":
        return

    from frappe.database.schema import DbColumn

    if getattr(DbColumn.build_for_alter_table, "_appgeo_jsonb_compatible", False):
        return

    original = DbColumn.build_for_alter_table

    def build_for_alter_table_jsonb_compatible(column, current_def):
        # PostgreSQL JSONB đọc/ghi tương thích hoàn toàn với fieldtype JSON của Frappe. Chỉ thay
        # kiểu nhìn thấy bởi bộ so sánh schema; mọi xử lý index/default/nullability vẫn do hàm
        # gốc thực hiện. Sao chép dict để không mutate cache current_columns dùng chung.
        if (
            current_def
            and column.fieldtype == "JSON"
            and str(current_def.get("type") or "").lower() == "jsonb"
        ):
            current_def = dict(current_def)
            current_def["type"] = "json"
        return original(column, current_def)

    build_for_alter_table_jsonb_compatible._appgeo_jsonb_compatible = True
    DbColumn.build_for_alter_table = build_for_alter_table_jsonb_compatible
