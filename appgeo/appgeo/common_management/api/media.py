"""
Media Management API — appgeo.common_management.api.media
Quản lý file media dùng chung toàn app (ảnh, tài liệu, model 3D, icon).
Upload lên S3, lưu metadata vào DocType Attachment.
"""
import io
import os
import uuid
import json
import mimetypes

import frappe
from frappe.utils import now_datetime
from appgeo.tileset_3d_management.api.service.tileset_service import get_s3_client

# Bảng MIME type tường minh — mimetypes.guess_type() thiếu nhiều loại trên Linux
EXPLICIT_MIME_TYPES: dict[str, str] = {
    ".jpg":  "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png":  "image/png",
    ".webp": "image/webp",
    ".gif":  "image/gif",
    ".svg":  "image/svg+xml",
    ".pdf":  "application/pdf",
    ".doc":  "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xls":  "application/vnd.ms-excel",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".glb":  "model/gltf-binary",
    ".gltf": "model/gltf+json",
}

# Extension hợp lệ theo từng nhóm
ALLOWED_EXTENSIONS = {
    "image":    {".jpg", ".jpeg", ".png", ".webp", ".svg"},
    "document": {".pdf", ".docx", ".doc", ".xlsx"},
    "model_3d": {".glb", ".gltf"},
    "icon":     {".svg", ".png"},
}


@frappe.whitelist()
def get_media_list(
    app_name=None,
    file_type_group=None,
    search=None,
    source_doctype=None,
    page=1,
    page_size=24,
):
    """
    Lấy danh sách file media có phân trang, filter, search.
    Chỉ lấy file is_active=1.

    Params:
      app_name      (str, optional) — lọc theo app sở hữu file (vd: appgeo, nhadan)

    URL: GET /api/method/appgeo.common_management.api.media.get_media_list
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    page = int(page)
    page_size = int(page_size)
    offset = (page - 1) * page_size

    conditions = ["is_active = 1"]
    values = {}

    if file_type_group:
        conditions.append("file_type_group = %(file_type_group)s")
        values["file_type_group"] = file_type_group

    if search:
        conditions.append(
            "(attachment_name LIKE %(search)s OR file_name LIKE %(search)s OR IFNULL(tags,'') LIKE %(search)s)"
        )
        values["search"] = f"%{search}%"

    if source_doctype:
        conditions.append("source_doctype = %(source_doctype)s")
        values["source_doctype"] = source_doctype

    if app_name:
        conditions.append("app_name = %(app_name)s")
        values["app_name"] = app_name

    where = "WHERE " + " AND ".join(conditions)

    total = frappe.db.sql(
        f"SELECT COUNT(*) FROM `tabAttachment` {where}", values
    )[0][0]

    rows = frappe.db.sql(
        f"""
        SELECT name, attachment_name, file_name, file_extension,
               file_type_group, file_size, file_url, thumbnail_url,
               source_doctype, source_name, uploaded_at, uploaded_by, tags
        FROM `tabAttachment`
        {where}
        ORDER BY uploaded_at DESC
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        {**values, "limit": page_size, "offset": offset},
        as_dict=True,
    )

    return {
        "items": rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": -(-total // page_size),
    }


@frappe.whitelist()
def upload_media(
    file_type_group,
    app_name=None,
    attachment_name=None,
    tags=None,
    source_doctype=None,
    source_name=None,
    is_public=1,
):
    """
    Nhận file từ multipart/form-data, upload lên S3, tạo Attachment record.
    file_type_group: 'image' | 'document' | 'model_3d' | 'icon'
    app_name: tên app sở hữu file (vd: appgeo, nhadan)

    URL: POST /api/method/appgeo.common_management.api.media.upload_media
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    if "file" not in frappe.request.files:
        frappe.throw("Không tìm thấy file trong request")

    uploaded_file = frappe.request.files["file"]
    original_filename = uploaded_file.filename or "upload"
    ext = os.path.splitext(original_filename)[1].lower()
    mime = (
        EXPLICIT_MIME_TYPES.get(ext)
        or mimetypes.guess_type(original_filename)[0]
        or "application/octet-stream"
    )
    file_bytes = uploaded_file.read()
    file_size = len(file_bytes)

    # Validate extension
    allowed = ALLOWED_EXTENSIONS.get(file_type_group, set())
    if ext not in allowed:
        frappe.throw(
            f"Extension '{ext}' không hợp lệ cho nhóm '{file_type_group}'. "
            f"Được phép: {', '.join(sorted(allowed))}"
        )

    # Upload lên S3
    s3_key = f"media/{file_type_group}/{uuid.uuid4().hex}{ext}"
    s3_client, bucket_name = get_s3_client()
    s3_client.upload_fileobj(
        io.BytesIO(file_bytes),
        bucket_name,
        s3_key,
        ExtraArgs={"ContentType": mime},
    )
    endpoint_url = s3_client.meta.endpoint_url
    file_url = f"{endpoint_url}/{bucket_name}/{s3_key}"

    # Tạo Attachment record
    code = f"MEDIA-{uuid.uuid4().hex[:8].upper()}"
    doc = frappe.get_doc({
        "doctype": "Attachment",
        "attachment_code": code,
        "attachment_name": attachment_name or original_filename,
        "attachment_group": file_type_group,
        "file_type_group": file_type_group,
        "app_name": app_name or None,
        "source_doctype": source_doctype or None,
        "source_name": source_name or None,
        "file_name": original_filename,
        "file_extension": ext.lstrip("."),
        "mime_type": mime,
        "file_size": file_size,
        "s3_bucket": bucket_name,
        "s3_object_key": s3_key,
        "file_url": file_url,
        "thumbnail_url": file_url if file_type_group == "image" else None,
        "is_public": int(is_public),
        "is_active": 1,
        "tags": tags or None,
        "uploaded_by": frappe.session.user,
        "uploaded_at": now_datetime(),
    })
    doc.insert(ignore_permissions=True)
    frappe.db.commit()

    return doc.as_dict()


@frappe.whitelist()
def link_media(attachment_name, source_doctype, source_name):
    """
    Gắn file đã có trong media library vào 1 bản ghi cụ thể.
    Chỉ update source_doctype + source_name, không tạo bản ghi mới.

    URL: POST /api/method/appgeo.common_management.api.media.link_media
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    doc = frappe.get_doc("Attachment", attachment_name)
    doc.source_doctype = source_doctype
    doc.source_name = source_name
    doc.save(ignore_permissions=True)
    frappe.db.commit()
    return {"success": True, "file_url": doc.file_url}


@frappe.whitelist()
def unlink_media(attachment_name):
    """
    Gỡ file khỏi bản ghi (xóa source), giữ file trong media library.

    URL: POST /api/method/appgeo.common_management.api.media.unlink_media
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    frappe.db.set_value("Attachment", attachment_name, {
        "source_doctype": None,
        "source_name": None,
    })
    frappe.db.commit()
    return {"success": True}


@frappe.whitelist()
def delete_media(attachment_name):
    """
    Soft delete: set is_active=0. Không xóa file trên S3.

    URL: POST /api/method/appgeo.common_management.api.media.delete_media
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    frappe.db.set_value("Attachment", attachment_name, "is_active", 0)
    frappe.db.commit()
    return {"success": True}


@frappe.whitelist()
def get_media_by_source(source_doctype, source_name, app_name=None, file_type_group=None):
    """
    Lấy tất cả file đang gắn vào 1 bản ghi cụ thể.

    Params:
      app_name (str, optional) — lọc thêm theo app sở hữu file

    URL: GET /api/method/appgeo.common_management.api.media.get_media_by_source
         ?source_doctype=Green Tree Inspection&source_name=INS-001
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    filters = {
        "source_doctype": source_doctype,
        "source_name": source_name,
        "is_active": 1,
    }
    if app_name:
        filters["app_name"] = app_name
    if file_type_group:
        filters["file_type_group"] = file_type_group

    return frappe.db.get_all(
        "Attachment",
        filters=filters,
        fields=[
            "name", "attachment_name", "file_name", "file_extension",
            "file_type_group", "file_url", "thumbnail_url",
            "is_primary", "uploaded_at", "file_size", "tags",
        ],
        order_by="is_primary desc, uploaded_at asc",
        ignore_permissions=True,
    )


# ─── Frappe native file listing (dùng khi upload qua upload_file thay vì S3) ─

EXTENSION_TO_GROUP = {
    "glb": "model_3d", "gltf": "model_3d",
    "jpg": "image", "jpeg": "image", "png": "image",
    "webp": "image", "gif": "image", "svg": "image",
    "pdf": "document", "doc": "document", "docx": "document",
    "xls": "document", "xlsx": "document",
}

@frappe.whitelist()
def list_frappe_files(file_type_group=None, search=None, page=1, page_size=24):
    """List files từ tabFile (Frappe native — không cần S3/tabAttachment)."""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    page = int(page or 1)
    page_size = int(page_size or 24)
    offset = (page - 1) * page_size

    # Các extension tương ứng với file_type_group
    ext_filters = []
    if file_type_group and file_type_group in ("model_3d",):
        ext_filters = [".glb", ".gltf"]
    elif file_type_group == "image":
        ext_filters = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"]
    elif file_type_group == "document":
        ext_filters = [".pdf", ".doc", ".docx", ".xls", ".xlsx"]

    conditions = ["is_private = 0", "file_url != ''", "file_url IS NOT NULL"]
    values = {}

    if ext_filters:
        placeholders = ", ".join(f"%(ext{i})s" for i, _ in enumerate(ext_filters))
        # Match by suffix using LIKE
        like_clauses = " OR ".join(f"file_url LIKE %(like{i})s" for i, _ in enumerate(ext_filters))
        conditions.append(f"({like_clauses})")
        for i, ext in enumerate(ext_filters):
            values[f"like{i}"] = f"%{ext}"

    if search:
        conditions.append("file_name LIKE %(search)s")
        values["search"] = f"%{search}%"

    where = "WHERE " + " AND ".join(conditions) if conditions else ""

    total_row = frappe.db.sql(
        f'SELECT COUNT(*) FROM "tabFile" {where}', values
    )
    total = total_row[0][0] if total_row else 0

    values["limit"] = page_size
    values["offset"] = offset

    rows = frappe.db.sql(
        f'''SELECT name, file_name, file_url, file_size, file_type, creation
        FROM "tabFile"
        {where}
        ORDER BY creation DESC
        LIMIT %(limit)s OFFSET %(offset)s''',
        values, as_dict=True,
    )

    items = []
    for r in rows:
        file_url = r.get("file_url") or ""
        ext = file_url.rsplit(".", 1)[-1].lower() if "." in file_url else ""
        items.append({
            "name": r.get("name"),
            "attachment_name": r.get("file_name") or file_url.split("/")[-1],
            "file_name": r.get("file_name") or "",
            "file_extension": ext,
            "file_type_group": EXTENSION_TO_GROUP.get(ext, "document"),
            "file_size": r.get("file_size") or 0,
            "file_url": file_url,
            "thumbnail_url": file_url if ext in ("jpg","jpeg","png","webp","gif","svg") else None,
            "uploaded_at": str(r.get("creation") or ""),
            "uploaded_by": "",
            "tags": "",
            "is_primary": False,
        })

    return {
        "items": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }
