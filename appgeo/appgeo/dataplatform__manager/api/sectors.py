import frappe
import json
import unicodedata
from datetime import datetime

from .permissions import (
    has_sector_perm, require_sector_perm, allowed_sector_keys, is_dp_admin,
    pg_array_literal, accessible_facility_count,
)
from .system_log import diff_fields, log_system_action
from .field_keys import validate_sector_key


def _now():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S.%f')


def _normalize_text(value: str) -> str:
    return unicodedata.normalize("NFC", (value or "").strip())


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


DATA_FIELD_MAX_LENGTH = 140


def _validate_sector_field_lengths(sector_name: str, sector_key: str, icon: str, color: str) -> None:
    """Kiểm tra độ dài trước khi ghi DB — tránh lỗi PostgreSQL khó đọc."""
    checks = [
        (sector_name, "Tên lĩnh vực"),
        (sector_key, "Mã lĩnh vực"),
        (icon, "Icon"),
        (color, "Màu đại diện"),
    ]
    for value, label in checks:
        if value and len(value) > DATA_FIELD_MAX_LENGTH:
            frappe.throw(
                f"{label} không được vượt quá {DATA_FIELD_MAX_LENGTH} ký tự",
                frappe.ValidationError,
            )


def _normalize_hex_color(value: str | None) -> str:
    """Chuẩn hóa mã màu hex để so sánh (bỏ khoảng trắng, không phân biệt hoa thường)."""
    return (value or "").strip().lower()


def _sync_facility_type_colors(sector_key: str, old_color: str | None, new_color: str) -> None:
    """Đồng bộ màu tất cả loại cơ sở trong lĩnh vực khi admin đổi màu lĩnh vực.

    Sidebar và nhiều chỗ UI dùng `facility_type.color` — nếu chỉ cập nhật sector
    thì icon/menu con vẫn giữ màu cũ. Áp dụng màu mới cho mọi loại thuộc sector.
    """
    old_norm = _normalize_hex_color(old_color)
    new_color = (new_color or "").strip()
    if not new_color or old_norm == _normalize_hex_color(new_color):
        return
    now = _now()
    frappe.db.sql(
        '''
        UPDATE "tabDP Facility Type"
        SET color = %(new_color)s, modified = %(now)s, modified_by = %(user)s
        WHERE sector = %(sector_key)s
        ''',
        {
            "sector_key": sector_key,
            "new_color": new_color,
            "now": now,
            "user": frappe.session.user,
        },
    )


def _sector_name_taken(sector_name: str, exclude_key: str | None = None):
    """Kiểm tra tên lĩnh vực trùng (không phân biệt hoa thường)."""
    params = {"name": sector_name.strip().lower()}
    if exclude_key:
        return frappe.db.sql(
            '''
            SELECT sector_key, sector_name FROM "tabDP Sector"
            WHERE LOWER(TRIM(sector_name)) = %(name)s AND sector_key != %(exclude)s
            LIMIT 1
            ''',
            {**params, "exclude": exclude_key},
            as_dict=True,
        )
    return frappe.db.sql(
        '''
        SELECT sector_key, sector_name FROM "tabDP Sector"
        WHERE LOWER(TRIM(sector_name)) = %(name)s
        LIMIT 1
        ''',
        params,
        as_dict=True,
    )


@frappe.whitelist()
def fetch_sectors_core(skip_perms=False):
    """Return sectors user được view, ordered by order_idx then sector_name (alphabet)."""
    if skip_perms or is_dp_admin():
        rows = frappe.db.sql(
            """
            SELECT s.name, s.sector_key, s.sector_name, s.icon, s.color, s.order_idx, s.is_active,
                   COUNT(f.name) AS facility_count
            FROM "tabDP Sector" s
            LEFT JOIN "tabDP Facility Type" ft ON ft.sector = s.sector_key
            LEFT JOIN "tabDP Facility" f ON f.facility_type = ft.name
            GROUP BY s.name, s.sector_key, s.sector_name, s.icon, s.color, s.order_idx, s.is_active
            ORDER BY s.order_idx ASC, s.sector_name ASC
            """,
            as_dict=True,
        )
    else:
        allowed = allowed_sector_keys("view")
        if not allowed:
            return {"data": []}
        rows = frappe.db.sql(
            """
            SELECT s.name, s.sector_key, s.sector_name, s.icon, s.color, s.order_idx, s.is_active,
                   COUNT(f.name) AS facility_count
            FROM "tabDP Sector" s
            LEFT JOIN "tabDP Facility Type" ft ON ft.sector = s.sector_key
            LEFT JOIN "tabDP Facility" f ON f.facility_type = ft.name
            WHERE s.sector_key = ANY(%(allowed)s::text[])
            GROUP BY s.name, s.sector_key, s.sector_name, s.icon, s.color, s.order_idx, s.is_active
            ORDER BY s.order_idx ASC, s.sector_name ASC
            """,
            {"allowed": pg_array_literal(allowed)},
            as_dict=True,
        )
        user = frappe.session.user
        for row in rows:
            sk = row.get("sector_key")
            if sk:
                row["facility_count"] = accessible_facility_count(user, sk)
    return {"data": rows}


@frappe.whitelist()
def list_sectors():
    _require_auth()
    return fetch_sectors_core(skip_perms=False)


def fetch_sector_core(sector_key: str, skip_perms=False):
    if not skip_perms:
        require_sector_perm(sector_key, "view")
    row = frappe.db.sql(
        """
        SELECT name, sector_key, sector_name, icon, color, order_idx, is_active
        FROM "tabDP Sector"
        WHERE sector_key = %(sector_key)s
        """,
        {"sector_key": sector_key},
        as_dict=True,
    )
    if not row:
        frappe.throw(f"Lĩnh vực '{sector_key}' không tồn tại", frappe.DoesNotExistError)
    return {"data": row[0]}


@frappe.whitelist()
def get_sector(sector_key: str):
    _require_auth()
    return fetch_sector_core(sector_key, skip_perms=False)


@frappe.whitelist(methods=["POST"])
def save_sector(data: str):
    """Create or update a sector. data is JSON string. Chỉ admin."""
    _require_auth()
    if not is_dp_admin():
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ quản trị hệ thống được tạo/sửa lĩnh vực", frappe.PermissionError)
    d = json.loads(data) if isinstance(data, str) else data

    sector_key = (d.get("sector_key") or "").strip()
    sector_name = _normalize_text(d.get("sector_name") or "")
    if not sector_key:
        frappe.throw("sector_key là bắt buộc")
    validate_sector_key(sector_key, "Mã lĩnh vực")
    if not sector_name:
        frappe.throw("sector_name là bắt buộc")

    icon = d.get("icon") or ""
    color = d.get("color") or "#2196F3"
    order_idx = int(d.get("order_idx") or 0)
    is_active = int(d.get("is_active") if d.get("is_active") is not None else 1)
    is_update = bool(d.get("is_update"))

    _validate_sector_field_lengths(sector_name, sector_key, icon, color)

    exclude_key = sector_key if is_update else None
    name_dup = _sector_name_taken(sector_name, exclude_key=exclude_key)
    if name_dup:
        frappe.throw(
            f"Tên lĩnh vực '{sector_name}' đã tồn tại. Vui lòng chọn tên khác.",
            frappe.DuplicateEntryError,
        )

    # name = sector_key (slug)
    existing = frappe.db.sql(
        'SELECT name FROM "tabDP Sector" WHERE sector_key = %(k)s',
        {"k": sector_key},
        as_dict=True,
    )

    now = _now()
    if existing and not is_update:
        frappe.throw(
            f"Mã lĩnh vực '{sector_key}' đã tồn tại. Vui lòng chọn mã khác.",
            frappe.DuplicateEntryError,
        )
    if not existing and is_update:
        frappe.throw(
            f"Lĩnh vực '{sector_key}' không tồn tại",
            frappe.DoesNotExistError,
        )
    if existing:
        old_row = frappe.db.sql(
            '''
            SELECT sector_name, icon, color, order_idx, is_active
            FROM "tabDP Sector" WHERE sector_key = %(k)s
            ''',
            {"k": sector_key},
            as_dict=True,
        )
        old_color = (old_row[0].get("color") if old_row else None) or ""
        frappe.db.sql(
            """
            UPDATE "tabDP Sector"
            SET sector_name=%(sector_name)s, icon=%(icon)s, color=%(color)s,
                order_idx=%(order_idx)s, is_active=%(is_active)s, modified=%(now)s
            WHERE sector_key=%(sector_key)s
            """,
            {
                "sector_name": sector_name, "icon": icon, "color": color,
                "order_idx": order_idx, "is_active": is_active,
                "now": now, "sector_key": sector_key,
            },
        )
        _sync_facility_type_colors(sector_key, old_color, color)
        frappe.db.commit()
        changes = diff_fields(
            old_row[0] if old_row else {},
            {
                "sector_name": sector_name,
                "icon": icon,
                "color": color,
                "order_idx": order_idx,
                "is_active": is_active,
            },
            [
                ("sector_name", "Tên lĩnh vực"),
                ("icon", "Icon"),
                ("color", "Màu"),
                ("order_idx", "Thứ tự"),
                ("is_active", "Trạng thái"),
            ],
        )
        log_system_action(
            action="Update",
            entity_type="sector",
            entity_id=sector_key,
            entity_label=sector_name,
            sector_key=sector_key,
            description=f"Cập nhật lĩnh vực «{sector_name}»",
            changes=changes,
        )
        return {"name": sector_key, "message": "Đã cập nhật lĩnh vực"}
    else:
        frappe.db.sql(
            """
            INSERT INTO "tabDP Sector"
              (name, sector_key, sector_name, icon, color, order_idx, is_active, creation, modified)
            VALUES
              (%(name)s, %(sector_key)s, %(sector_name)s, %(icon)s, %(color)s,
               %(order_idx)s, %(is_active)s, %(now)s, %(now)s)
            """,
            {
                "name": sector_key, "sector_key": sector_key, "sector_name": sector_name,
                "icon": icon, "color": color, "order_idx": order_idx,
                "is_active": is_active, "now": now,
            },
        )
        frappe.db.commit()
        log_system_action(
            action="Create",
            entity_type="sector",
            entity_id=sector_key,
            entity_label=sector_name,
            sector_key=sector_key,
            description=f"Tạo lĩnh vực «{sector_name}»",
        )
        return {"name": sector_key, "message": "Đã tạo lĩnh vực mới"}


@frappe.whitelist(methods=["POST"])
def delete_sector(sector_key: str):
    """Delete a sector. Chỉ admin. Will fail if it has facility types."""
    _require_auth()
    if not is_dp_admin():
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ quản trị hệ thống được xóa lĩnh vực", frappe.PermissionError)
    ft_count = frappe.db.sql(
        'SELECT COUNT(*) as cnt FROM "tabDP Facility Type" WHERE sector = %(k)s',
        {"k": sector_key},
        as_dict=True,
    )[0]["cnt"]

    if ft_count > 0:
        frappe.throw(
            f"Không thể xóa lĩnh vực '{sector_key}' vì còn {ft_count} loại cơ sở. "
            "Hãy xóa hết loại cơ sở trước."
        )

    sector_row = frappe.db.sql(
        'SELECT sector_name FROM "tabDP Sector" WHERE sector_key = %(k)s',
        {"k": sector_key},
        as_dict=True,
    )
    sector_name = sector_row[0]["sector_name"] if sector_row else sector_key

    frappe.db.sql(
        'DELETE FROM "tabDP Sector" WHERE sector_key = %(k)s',
        {"k": sector_key},
    )
    frappe.db.commit()
    log_system_action(
        action="Delete",
        entity_type="sector",
        entity_id=sector_key,
        entity_label=sector_name,
        sector_key=sector_key,
        description=f"Xóa lĩnh vực «{sector_name}»",
    )
    return {"message": f"Đã xóa lĩnh vực '{sector_key}'"}
