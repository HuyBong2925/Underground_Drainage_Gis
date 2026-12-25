"""Quy tắc key: chữ thường + số + _, bắt đầu bằng chữ cái.

Mã lĩnh vực (sector_key) dùng kebab-case: chữ thường + số + dấu gạch ngang (-).
"""
import re

import frappe

FIELD_KEY_RE = re.compile(r"^[a-z][a-z0-9_]*$")
SECTOR_KEY_RE = re.compile(r"^[a-z][a-z0-9-]*$")


def validate_sector_key(key: str, context: str) -> None:
    k = (key or "").strip()
    if not SECTOR_KEY_RE.match(k):
        frappe.throw(
            f"{context}: Key '{k}' không hợp lệ. "
            "Chỉ dùng chữ thường, số và dấu gạch ngang (-), và phải bắt đầu bằng chữ cái.",
            frappe.ValidationError,
        )


def validate_field_key(key: str, context: str) -> None:
    k = (key or "").strip()
    if not FIELD_KEY_RE.match(k):
        frappe.throw(
            f"{context}: Key '{k}' không hợp lệ. "
            "Chỉ dùng chữ thường, số và dấu gạch dưới (_), và phải bắt đầu bằng chữ cái.",
            frappe.ValidationError,
        )


def validate_facility_type_keys(extra_schema, sub_table_schema) -> None:
    for f in extra_schema or []:
        if not (f.get("key") or "").strip():
            continue
        label = f.get("label") or f.get("key") or "?"
        validate_field_key(f.get("key"), f"Trường mở rộng «{label}»")

    def walk_sub_tables(st_list):
        for st in st_list or []:
            table_label = st.get("label") or st.get("key") or "?"
            if (st.get("key") or "").strip():
                validate_field_key(st.get("key"), f"Bảng con «{table_label}»")
            for col in st.get("columns") or []:
                if not (col.get("key") or "").strip():
                    continue
                col_label = col.get("label") or col.get("key") or "?"
                validate_field_key(
                    col.get("key"),
                    f"Cột «{col_label}» trong bảng «{table_label}»",
                )
            walk_sub_tables(st.get("sub_tables"))

    walk_sub_tables(sub_table_schema)
