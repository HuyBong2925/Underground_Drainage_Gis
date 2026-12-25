"""API Đơn vị cung cấp dữ liệu (DP Data Provider).

Danh mục đơn vị/phòng ban chịu trách nhiệm cung cấp dữ liệu khi import — nhập động
từ admin (không hardcode), dùng cho dropdown "Đơn vị cung cấp" ở màn hình nhập liệu.
"""
import json
import unicodedata
from datetime import datetime

import frappe

from .permissions import is_dp_admin
from .field_keys import validate_sector_key
from .system_log import diff_fields, log_system_action
from ..setup.ensure_schema import ensure_data_provider_schema, ensure_facility_provider_columns

DATA_FIELD_MAX_LENGTH = 140


def _now():
    return datetime.now().strftime('%Y-%m-%d %H:%M:%S.%f')


def _normalize_text(value: str) -> str:
    return unicodedata.normalize("NFC", (value or "").strip())


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _validate_field_lengths(unit_name: str, unit_key: str) -> None:
    for value, label in ((unit_name, "Tên đơn vị"), (unit_key, "Mã đơn vị")):
        if value and len(value) > DATA_FIELD_MAX_LENGTH:
            frappe.throw(
                f"{label} không được vượt quá {DATA_FIELD_MAX_LENGTH} ký tự",
                frappe.ValidationError,
            )


def _unit_name_taken(unit_name: str, exclude_key: str | None = None):
    params = {"name": unit_name.strip().lower()}
    sql = '''
        SELECT unit_key, unit_name FROM "tabDP Data Provider"
        WHERE LOWER(TRIM(unit_name)) = %(name)s
    '''
    if exclude_key:
        sql += " AND unit_key != %(exclude)s"
        params["exclude"] = exclude_key
    return frappe.db.sql(sql + " LIMIT 1", params, as_dict=True)


@frappe.whitelist()
def list_data_providers(include_inactive: int | str = 0):
    """Danh sách đơn vị cung cấp dữ liệu — mọi user đăng nhập đều xem được (dùng cho dropdown import).

    include_inactive: chỉ Admin mới được xem đơn vị đã tắt (phục vụ trang quản trị).
    """
    _require_auth()
    ensure_data_provider_schema()
    want_inactive = bool(int(include_inactive or 0)) and is_dp_admin()
    where = "" if want_inactive else 'WHERE COALESCE(is_active, 1) = 1'
    rows = frappe.db.sql(
        f'''
        SELECT name, unit_key, unit_name, description, order_idx, is_active
        FROM "tabDP Data Provider"
        {where}
        ORDER BY order_idx ASC, unit_name ASC
        ''',
        as_dict=True,
    )
    return {"data": rows}


@frappe.whitelist()
def get_data_provider(unit_key: str):
    _require_auth()
    ensure_data_provider_schema()
    row = frappe.db.sql(
        '''
        SELECT name, unit_key, unit_name, description, order_idx, is_active
        FROM "tabDP Data Provider" WHERE unit_key = %(k)s
        ''',
        {"k": unit_key}, as_dict=True,
    )
    if not row:
        frappe.throw(f"Đơn vị cung cấp '{unit_key}' không tồn tại", frappe.DoesNotExistError)
    return {"data": row[0]}


@frappe.whitelist(methods=["POST"])
def save_data_provider(data: str):
    """Tạo/sửa đơn vị cung cấp dữ liệu. Chỉ Admin."""
    _require_auth()
    ensure_data_provider_schema()
    if not is_dp_admin():
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ quản trị hệ thống được tạo/sửa đơn vị cung cấp dữ liệu", frappe.PermissionError)
    d = json.loads(data) if isinstance(data, str) else data

    unit_key = (d.get("unit_key") or "").strip()
    unit_name = _normalize_text(d.get("unit_name") or "")
    if not unit_key:
        frappe.throw("unit_key là bắt buộc")
    validate_sector_key(unit_key, "Mã đơn vị")
    if not unit_name:
        frappe.throw("unit_name là bắt buộc")

    description = d.get("description") or ""
    order_idx = int(d.get("order_idx") or 0)
    is_active = int(d.get("is_active") if d.get("is_active") is not None else 1)
    is_update = bool(d.get("is_update"))

    _validate_field_lengths(unit_name, unit_key)

    exclude_key = unit_key if is_update else None
    name_dup = _unit_name_taken(unit_name, exclude_key=exclude_key)
    if name_dup:
        frappe.throw(
            f"Tên đơn vị '{unit_name}' đã tồn tại. Vui lòng chọn tên khác.",
            frappe.DuplicateEntryError,
        )

    existing = frappe.db.sql(
        'SELECT name FROM "tabDP Data Provider" WHERE unit_key = %(k)s',
        {"k": unit_key}, as_dict=True,
    )

    now = _now()
    if existing and not is_update:
        frappe.throw(
            f"Mã đơn vị '{unit_key}' đã tồn tại. Vui lòng chọn mã khác.",
            frappe.DuplicateEntryError,
        )
    if not existing and is_update:
        frappe.throw(f"Đơn vị '{unit_key}' không tồn tại", frappe.DoesNotExistError)

    if existing:
        old_row = frappe.db.sql(
            '''
            SELECT unit_name, description, order_idx, is_active
            FROM "tabDP Data Provider" WHERE unit_key = %(k)s
            ''',
            {"k": unit_key}, as_dict=True,
        )
        frappe.db.sql(
            '''
            UPDATE "tabDP Data Provider"
            SET unit_name=%(unit_name)s, description=%(description)s,
                order_idx=%(order_idx)s, is_active=%(is_active)s, modified=%(now)s
            WHERE unit_key=%(unit_key)s
            ''',
            {
                "unit_name": unit_name, "description": description,
                "order_idx": order_idx, "is_active": is_active,
                "now": now, "unit_key": unit_key,
            },
        )
        frappe.db.commit()
        changes = diff_fields(
            old_row[0] if old_row else {},
            {
                "unit_name": unit_name, "description": description,
                "order_idx": order_idx, "is_active": is_active,
            },
            [
                ("unit_name", "Tên đơn vị"),
                ("description", "Mô tả"),
                ("order_idx", "Thứ tự"),
                ("is_active", "Trạng thái"),
            ],
        )
        log_system_action(
            action="Update",
            entity_type="data_provider",
            entity_id=unit_key,
            entity_label=unit_name,
            sector_key="",
            description=f"Cập nhật đơn vị cung cấp dữ liệu «{unit_name}»",
            changes=changes,
        )
        return {"name": unit_key, "message": "Đã cập nhật đơn vị cung cấp dữ liệu"}
    else:
        frappe.db.sql(
            '''
            INSERT INTO "tabDP Data Provider"
              (name, unit_key, unit_name, description, order_idx, is_active, creation, modified)
            VALUES
              (%(name)s, %(unit_key)s, %(unit_name)s, %(description)s, %(order_idx)s,
               %(is_active)s, %(now)s, %(now)s)
            ''',
            {
                "name": unit_key, "unit_key": unit_key, "unit_name": unit_name,
                "description": description, "order_idx": order_idx,
                "is_active": is_active, "now": now,
            },
        )
        frappe.db.commit()
        log_system_action(
            action="Create",
            entity_type="data_provider",
            entity_id=unit_key,
            entity_label=unit_name,
            sector_key="",
            description=f"Tạo đơn vị cung cấp dữ liệu «{unit_name}»",
        )
        return {"name": unit_key, "message": "Đã tạo đơn vị cung cấp dữ liệu mới"}


@frappe.whitelist(methods=["POST"])
def delete_data_provider(unit_key: str):
    """Xóa đơn vị cung cấp dữ liệu. Chỉ Admin. Chặn nếu đang được dùng bởi cơ sở nào."""
    _require_auth()
    ensure_data_provider_schema()
    ensure_facility_provider_columns()
    if not is_dp_admin():
        frappe.local.response.http_status_code = 403
        frappe.throw("Chỉ quản trị hệ thống được xóa đơn vị cung cấp dữ liệu", frappe.PermissionError)

    used_count = frappe.db.sql(
        'SELECT COUNT(*) as cnt FROM "tabDP Facility" WHERE provider_unit = %(k)s',
        {"k": unit_key}, as_dict=True,
    )[0]["cnt"]
    if used_count > 0:
        frappe.throw(
            f"Không thể xóa vì còn {used_count} cơ sở đang gắn đơn vị cung cấp này.",
        )

    row = frappe.db.sql(
        'SELECT unit_name FROM "tabDP Data Provider" WHERE unit_key = %(k)s',
        {"k": unit_key}, as_dict=True,
    )
    unit_name = row[0]["unit_name"] if row else unit_key

    frappe.db.sql('DELETE FROM "tabDP Data Provider" WHERE unit_key = %(k)s', {"k": unit_key})
    frappe.db.commit()
    log_system_action(
        action="Delete",
        entity_type="data_provider",
        entity_id=unit_key,
        entity_label=unit_name,
        sector_key="",
        description=f"Xóa đơn vị cung cấp dữ liệu «{unit_name}»",
    )
    return {"message": f"Đã xóa đơn vị cung cấp dữ liệu '{unit_key}'"}
