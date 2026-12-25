"""Upload / serve file cho Dataplatform Manager.

Files lưu vào MinIO tại:  dataplatform/<facility_type>/<facility_name>/<uuid>.<ext>
Endpoint MinIO lấy từ site_config (MINIO_ENDPOINT / MINIO_ROOT_USER / MINIO_ROOT_PASSWORD / MINIO_BUCKET)
hoặc fallback về biến môi trường của container Frappe.
"""
from __future__ import annotations

import io
import mimetypes
import os
import re
import uuid as _uuid

import frappe

from .permissions import (
    has_sector_perm,
    is_dp_admin,
    is_facility_scoped,
    require_facility_main_edit,
    require_sector_perm,
    require_sub_table_edit,
    sector_of_facility_type,
)

# ─── helpers ──────────────────────────────────────────────────────────────────

def _s3():
    """Trả về (boto3.client, bucket_name).

    Dùng chung cấu hình S3 từ DocType "DFP External Storage" — giống các app
    geo (geo-tree / geo-lights / geo-drainage) — để không phụ thuộc config
    minio_* riêng. Fallback về site_config nếu DFP chưa cấu hình.
    """
    try:
        from appgeo.tileset_3d_management.api.service.tileset_service import get_s3_client
        return get_s3_client()
    except Exception:
        pass

    # Fallback: cấu hình minio_* trong site_config (giữ tương thích cũ)
    import boto3
    cfg = frappe.local.conf

    endpoint  = cfg.get("minio_endpoint") or os.environ.get("MINIO_ENDPOINT")
    access    = cfg.get("minio_root_user") or os.environ.get("MINIO_ROOT_USER")
    secret    = cfg.get("minio_root_password") or os.environ.get("MINIO_ROOT_PASSWORD")
    bucket    = (cfg.get("minio_bucket")
                 or os.environ.get("MINIO_BUCKET", "bimspace"))

    # Không dùng credentials mặc định "minioadmin/minioadmin" — bắt buộc cấu hình rõ ràng
    # để tránh lộ khoá truy cập object storage khi triển khai production.
    if not endpoint or not access or not secret:
        frappe.throw(
            "Cấu hình lưu trữ file (MinIO/S3) chưa được thiết lập. "
            "Vui lòng cấu hình DFP External Storage hoặc site_config minio_*.",
            frappe.ValidationError,
        )

    client = boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=access,
        aws_secret_access_key=secret,
        region_name="auto",
    )
    # Tạo bucket nếu chưa có
    try:
        client.head_bucket(Bucket=bucket)
    except Exception:
        try:
            client.create_bucket(Bucket=bucket)
        except Exception:
            pass
    return client, bucket


def _public_url(endpoint: str, bucket: str, key: str) -> str:
    """URL truy cập file (dùng endpoint public nếu có, không thì dùng endpoint nội bộ)."""
    # Thay hostname nội bộ (minio) bằng hostname public từ NEXT_PUBLIC_BACKEND_URL nếu cần
    cfg = frappe.local.conf
    public_endpoint = cfg.get("minio_public_endpoint") or endpoint
    return f"{public_endpoint.rstrip('/')}/{bucket}/{key}"


_ALLOWED_EXTENSIONS = {
    # ảnh
    "jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "tiff",
    # tài liệu
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
    "odt", "ods", "odp", "csv", "txt", "rtf",
    # dữ liệu
    "json", "xml", "zip",
}

_IMAGE_EXTS = {"jpg", "jpeg", "png", "gif", "webp", "svg", "bmp"}

# Giới hạn kích thước upload để tránh DoS/memory exhaustion (mặc định 50MB, có thể override qua site_config).
_DEFAULT_MAX_UPLOAD_BYTES = 50 * 1024 * 1024


def _detect_group(ext: str) -> str:
    if ext in _IMAGE_EXTS:
        return "image"
    return "document"


_S3_KEY_RE = re.compile(r"^dataplatform/[a-zA-Z0-9_./-]+$")


def _sanitize_folder(folder: str) -> str:
    return "".join(c if (c.isalnum() or c in "-_") else "_" for c in str(folder))[:60] or "misc"


def _validate_s3_key(s3_key: str) -> str:
    key = (s3_key or "").strip()
    if not _S3_KEY_RE.match(key):
        frappe.throw("s3_key không hợp lệ", frappe.ValidationError)
    return key


def _find_s3_key_references(s3_key: str) -> list[dict]:
    """Tìm cơ sở / bảng con đang tham chiếu s3_key trong extra_data hoặc row_data."""
    pattern = f"%{s3_key}%"
    refs: list[dict] = []

    facilities = frappe.db.sql(
        """
        SELECT name
        FROM "tabDP Facility"
        WHERE extra_data::text LIKE %(pat)s
        """,
        {"pat": pattern},
        as_dict=True,
    )
    for row in facilities:
        refs.append({"kind": "facility_main", "facility": row["name"]})

    sub_rows = frappe.db.sql(
        """
        SELECT facility, sub_table_key
        FROM "tabDP Facility Sub Row"
        WHERE row_data::text LIKE %(pat)s
        """,
        {"pat": pattern},
        as_dict=True,
    )
    for row in sub_rows:
        refs.append(
            {
                "kind": "sub_row",
                "facility": row.get("facility"),
                "sub_table_key": (row.get("sub_table_key") or "").strip(),
            }
        )
    return refs


def _require_delete_permission_for_refs(refs: list[dict]):
    """Mỗi tham chiếu DB phải có quyền sửa tương ứng."""
    for ref in refs:
        facility = (ref.get("facility") or "").strip()
        if not facility:
            frappe.local.response.http_status_code = 403
            frappe.throw("Không xác định được quyền sở hữu file", frappe.PermissionError)
        if ref.get("kind") == "facility_main":
            require_facility_main_edit(facility)
        else:
            require_sub_table_edit(facility, ref.get("sub_table_key") or "")


def _authorize_media_write(
    folder: str,
    facility: str | None = None,
    sub_table_key: str | None = None,
    scope: str | None = None,
    facility_type: str | None = None,
):
    """Kiểm tra quyền upload/xóa file chưa hoặc chưa lưu vào DB."""
    if is_dp_admin():
        return

    user = frappe.session.user
    fac = (facility or "").strip()
    stk = (sub_table_key or "").strip()
    scope_norm = (scope or "").strip().lower()
    ft = (facility_type or "").strip()

    if fac:
        if stk or scope_norm == "sub_table":
            if not stk:
                frappe.local.response.http_status_code = 403
                frappe.throw("Thiếu mã bảng con", frappe.PermissionError)
            require_sub_table_edit(fac, stk)
        else:
            require_facility_main_edit(fac)
        return

    if ft:
        sector = sector_of_facility_type(ft) or ""
        if not sector:
            frappe.local.response.http_status_code = 403
            frappe.throw("Loại cơ sở không hợp lệ", frappe.PermissionError)
        if is_facility_scoped(user, sector):
            frappe.local.response.http_status_code = 403
            frappe.throw("Bạn không có quyền thao tác file này", frappe.PermissionError)
        require_sector_perm(sector, "edit")
        return

    safe_folder = _sanitize_folder(folder)
    if safe_folder != "misc":
        rows = frappe.db.sql(
            """
            SELECT sector
            FROM "tabDP Facility Type"
            WHERE LOWER(REPLACE(type_name, ' ', '_')) = %(slug)s
               OR name = %(slug)s
            LIMIT 1
            """,
            {"slug": safe_folder.lower()},
            as_dict=True,
        )
        if rows and rows[0].get("sector"):
            sector = rows[0]["sector"]
            if has_sector_perm(sector, "edit") and not is_facility_scoped(user, sector):
                return

    frappe.local.response.http_status_code = 403
    frappe.throw("Bạn không có quyền thao tác file này", frappe.PermissionError)


# ─── API ──────────────────────────────────────────────────────────────────────

@frappe.whitelist(methods=["POST"])
def upload_file(
    folder: str = "misc",
    facility: str | None = None,
    sub_table_key: str | None = None,
    scope: str | None = None,
    facility_type: str | None = None,
):
    """Upload file lên MinIO tại dataplatform/<folder>/<uuid>.<ext>.

    folder: chuỗi định danh an toàn (vd: facility_type hoặc 'misc').
    facility / sub_table_key / scope / facility_type: ngữ cảnh phân quyền (bắt buộc nếu không phải admin).
    Trả về: { url, name, ext, size, mime, is_image }
    """
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    safe_folder = _sanitize_folder(folder)
    _authorize_media_write(safe_folder, facility, sub_table_key, scope, facility_type)

    f = frappe.request.files.get("file")
    if not f:
        frappe.throw("Không có file nào được gửi lên")

    original_name: str = f.filename or "upload"
    parts = original_name.rsplit(".", 1)
    ext = parts[1].lower() if len(parts) == 2 else ""

    if ext not in _ALLOWED_EXTENSIONS:
        frappe.throw(f"Định dạng '{ext}' không được hỗ trợ")

    max_bytes = int(frappe.local.conf.get("dp_max_upload_bytes") or _DEFAULT_MAX_UPLOAD_BYTES)
    file_bytes = f.read(max_bytes + 1)
    if len(file_bytes) > max_bytes:
        frappe.throw(f"File vượt quá dung lượng cho phép ({max_bytes // (1024 * 1024)}MB)")
    file_size  = len(file_bytes)
    uid        = _uuid.uuid4().hex
    s3_key     = f"dataplatform/{safe_folder}/{uid}.{ext}"
    mime       = mimetypes.guess_type(original_name)[0] or "application/octet-stream"

    client, bucket = _s3()
    client.upload_fileobj(
        io.BytesIO(file_bytes),
        bucket,
        s3_key,
        ExtraArgs={"ContentType": mime},
    )

    endpoint = client.meta.endpoint_url
    url = _public_url(endpoint, bucket, s3_key)

    return {
        "url":      url,
        "s3_key":   s3_key,
        "name":     original_name,
        "ext":      ext,
        "size":     file_size,
        "mime":     mime,
        "is_image": ext in _IMAGE_EXTS,
    }


@frappe.whitelist(methods=["POST"])
def delete_file(
    s3_key: str,
    facility: str | None = None,
    sub_table_key: str | None = None,
    scope: str | None = None,
    facility_type: str | None = None,
):
    """Xóa file trên MinIO theo s3_key.

    Nếu file đã gắn vào cơ sở/bảng con trong DB → kiểm tra quyền theo bản ghi thực tế.
    Nếu chưa lưu DB (upload tạm) → dùng facility / sub_table_key / facility_type từ client.
    """
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)
    key = _validate_s3_key(s3_key)

    refs = _find_s3_key_references(key)
    if refs:
        _require_delete_permission_for_refs(refs)
    else:
        _authorize_media_write("misc", facility, sub_table_key, scope, facility_type)

    client, bucket = _s3()
    client.delete_object(Bucket=bucket, Key=key)
    return {"ok": True}
