"""Validation helpers — thông báo lỗi thân thiện, không lộ chi tiết kỹ thuật."""
import frappe

# Frappe Data field mặc định (VARCHAR 140)
DATA_FIELD_MAX_LENGTH = 140


def validate_text_length(value: str, field_label: str, max_length: int = DATA_FIELD_MAX_LENGTH) -> None:
    text = (value or "").strip()
    if len(text) > max_length:
        frappe.throw(
            f"{field_label} không được vượt quá {max_length} ký tự",
            frappe.ValidationError,
        )
