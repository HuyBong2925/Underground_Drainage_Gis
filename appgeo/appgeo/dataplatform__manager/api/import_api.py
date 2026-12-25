"""API bulk import — 1 request cho file vừa/nhỏ, async queue cho file lớn."""
from __future__ import annotations

import json

import frappe

from .bulk_import import (
    ASYNC_THRESHOLD,
    enqueue_facilities_import,
    enqueue_sub_rows_import,
    get_job,
    process_facilities_import,
    process_sub_rows_import,
)
from .facilities import _require_auth


def _parse_payload(data):
    if isinstance(data, str):
        data = json.loads(data)
    return data if isinstance(data, dict) else {}


@frappe.whitelist(methods=["POST"])
def bulk_import_sub_rows(data):
    """Import hàng loạt dòng bảng con. <5000 dòng: đồng bộ; >=5000: async (HTTP 202)."""
    _require_auth()
    payload = _parse_payload(data)
    sub_table_key = (payload.get("sub_table_key") or "").strip()
    rows = payload.get("rows") or []

    if not sub_table_key:
        frappe.throw("sub_table_key không được trống", frappe.ValidationError)
    if not isinstance(rows, list) or len(rows) == 0:
        frappe.throw("Danh sách dòng import trống", frappe.ValidationError)
    if len(rows) > 50000:
        frappe.throw("File quá lớn (tối đa 50.000 dòng)", frappe.ValidationError)

    if len(rows) >= ASYNC_THRESHOLD:
        task_id = enqueue_sub_rows_import(rows, sub_table_key)
        frappe.local.response.http_status_code = 202
        return {
            "mode": "async",
            "task_id": task_id,
            "total": len(rows),
            "message": (
                f"Hệ thống đã nhận {len(rows)} dòng, đang xử lý ngầm. "
                "Bạn có thể theo dõi tiến trình bên dưới."
            ),
        }

    result = process_sub_rows_import(rows, sub_table_key)
    return {"mode": "sync", **result}


@frappe.whitelist(methods=["POST"])
def bulk_import_facilities(data):
    """Import hàng loạt cơ sở (+ bảng con tùy chọn).

    Metadata lô nhập (khai báo 1 lần cho cả file, không phải theo từng dòng):
    - provider_unit: mã Đơn vị cung cấp dữ liệu (DP Data Provider.unit_key)
    - report_period: Kỳ báo cáo, dạng "YYYY-Qn" (vd 2025-Q1)
    - share_scope: Phạm vi chia sẻ — system|cross_block|unit_internal|restricted (mặc định system)
    - import_mode: Chế độ nhập — add (chỉ thêm mới, báo lỗi nếu trùng) | overwrite (ghi đè bản ghi trùng)
    """
    _require_auth()
    payload = _parse_payload(data)
    facilities = payload.get("facilities") or []
    sub_rows = payload.get("sub_rows") or []
    provider_unit = payload.get("provider_unit")
    report_period = payload.get("report_period")
    share_scope = payload.get("share_scope")
    import_mode = payload.get("import_mode")

    if not isinstance(facilities, list) or len(facilities) == 0:
        frappe.throw("Danh sách cơ sở import trống", frappe.ValidationError)

    total = len(facilities) + len(sub_rows)
    if total > 50000:
        frappe.throw("File quá lớn (tối đa 50.000 dòng)", frappe.ValidationError)

    if total >= ASYNC_THRESHOLD:
        task_id = enqueue_facilities_import(
            facilities, sub_rows,
            provider_unit=provider_unit, report_period=report_period,
            share_scope=share_scope, import_mode=import_mode,
        )
        frappe.local.response.http_status_code = 202
        return {
            "mode": "async",
            "task_id": task_id,
            "total": total,
            "message": (
                f"Hệ thống đã nhận {total} dòng, đang xử lý ngầm. "
                "Bạn có thể theo dõi tiến trình bên dưới."
            ),
        }

    result = process_facilities_import(
        facilities, sub_rows,
        provider_unit=provider_unit, report_period=report_period,
        share_scope=share_scope, import_mode=import_mode,
    )
    return {"mode": "sync", **result}


@frappe.whitelist()
def get_import_job_status(task_id):
    """Poll tiến trình import async."""
    _require_auth()
    if not isinstance(task_id, str) or not task_id.strip():
        frappe.throw("Thiếu task_id", frappe.ValidationError)
    task_id = task_id.strip()
    job = get_job(task_id)
    if not job:
        frappe.throw("Không tìm thấy tác vụ import", frappe.ValidationError)
    if job.get("user") and job["user"] != frappe.session.user and frappe.session.user != "Administrator":
        frappe.throw("Không có quyền xem tác vụ này", frappe.PermissionError)
    return job
