"""
Dynamic Facility API — raw SQL edition.

All sectors are dynamic; sector is identified by sector_key (e.g. 'y-te', 'giao-duc').
Frappe does not have field definitions for custom columns (tables created via psql),
so frappe.db.sql is used for all reads/writes.
"""
import frappe
import json
import re
import uuid
import unicodedata
from datetime import datetime

from frappe.utils import get_first_day, getdate, cint

from .permissions import (
    has_sector_perm, require_sector_perm, allowed_sector_keys,
    sector_level_sector_keys, require_ward_overview_access,
    sector_of_facility, sector_of_facility_type, is_dp_admin,
    pg_array_literal, require_facility_access, append_facility_scope_clause,
    is_facility_scoped, require_facility_main_edit, require_sub_table_edit,
)
from .system_log import diff_fields, log_system_action
from .notifications import push_notification
from .field_keys import validate_facility_type_keys, validate_field_key
from .field_validation import validate_dynamic_fields
from ..setup.ensure_schema import (
    ensure_facility_type_entity_kind_column,
    ensure_facility_type_allow_mapping_column,
)


DATA_FIELD_MAX_LENGTH = 140
TEXT_FIELD_MAX_LENGTH = 250
_PHONE_RE = re.compile(r"^(0|\+84)(\d){9,10}$")
_EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
_URL_RE = re.compile(r"^(https?://)?([\w-]+\.)+[\w-]+(/[^\s]*)?$", re.I)
_ISO_DATE_RE = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")
_SLASH_DATE_RE = re.compile(r"^(\d{1,2})/(\d{1,2})/(\d+)$")


def _is_blank_value(val):
    return val is None or (isinstance(val, str) and val.strip() in ("", "None"))


def _is_leap_year(year: int) -> bool:
    return (year % 4 == 0 and year % 100 != 0) or (year % 400 == 0)


def _days_in_month(month: int, year: int) -> int:
    if month == 2:
        return 29 if _is_leap_year(year) else 28
    return [31, 0, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]


def _is_valid_calendar_date(day: int, month: int, year: int) -> bool:
    if year < 1 or year > 9999 or month < 1 or month > 12 or day < 1:
        return False
    return day <= _days_in_month(month, year)


def _validate_date_value(value, field_label="Ngày tháng") -> str | None:
    """Trả về chuỗi yyyy-mm-dd nếu hợp lệ; throw nếu có giá trị nhưng sai."""
    if _is_blank_value(value):
        return None
    s = str(value).strip()
    iso = _ISO_DATE_RE.match(s)
    if iso:
        y, m, d = int(iso.group(1)), int(iso.group(2)), int(iso.group(3))
        if len(iso.group(1)) != 4:
            frappe.throw("Năm phải gồm 4 chữ số", frappe.ValidationError)
        if not _is_valid_calendar_date(d, m, y):
            frappe.throw(f"{field_label} không hợp lệ", frappe.ValidationError)
        return s
    slash = _SLASH_DATE_RE.match(s)
    if slash:
        year_part = slash.group(3)
        if len(year_part) > 4:
            frappe.throw("Năm phải gồm 4 chữ số", frappe.ValidationError)
        if len(year_part) < 4:
            frappe.throw(f"{field_label} không hợp lệ", frappe.ValidationError)
        d, m, y = int(slash.group(1)), int(slash.group(2)), int(year_part)
        if not _is_valid_calendar_date(d, m, y):
            frappe.throw(f"{field_label} không hợp lệ", frappe.ValidationError)
        return f"{y:04d}-{m:02d}-{d:02d}"
    frappe.throw(f"{field_label} không hợp lệ", frappe.ValidationError)


def _validate_extra_data_dates(extra_data, extra_schema):
    for f in extra_schema or []:
        if (f.get("field_type") or "") != "date":
            continue
        key = f.get("key") or ""
        label = f.get("label") or key or "?"
        val = (extra_data or {}).get(key)
        if _is_blank_value(val):
            continue
        normalized = _validate_date_value(val, label)
        if normalized:
            extra_data[key] = normalized


def _validate_facility_base_fields(data: dict) -> None:
    """Kiểm tra trường gốc cơ sở — chỉ Tên cơ sở là bắt buộc."""
    facility_name = (data.get("facility_name") or "").strip()
    if not facility_name:
        frappe.throw("Tên cơ sở không được trống", frappe.ValidationError)
    if len(facility_name) > DATA_FIELD_MAX_LENGTH:
        frappe.throw(
            f"Tên cơ sở không được vượt quá {DATA_FIELD_MAX_LENGTH} ký tự",
            frappe.ValidationError,
        )


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _entity_kind_of_facility_type(facility_type: str) -> str:
    rows = frappe.db.sql(
        '''
        SELECT COALESCE(NULLIF(entity_kind, ''), 'co_so') AS entity_kind
        FROM "tabDP Facility Type" WHERE name = %(ft)s
        ''',
        {"ft": facility_type},
        as_dict=True,
    )
    return (rows[0].get("entity_kind") if rows else None) or "co_so"


def _duplicate_facility_name_forbidden(facility_type: str) -> bool:
    """Cơ sở: không trùng tên + loại. Đối tượng: được phép trùng tên trong cùng loại."""
    return _entity_kind_of_facility_type(facility_type) != "doi_tuong"


def _facility_name_type_taken(
    facility_type: str, facility_name: str, exclude_name: str | None = None,
):
    """Kiểm tra trùng tên cơ sở + loại cơ sở (không phân biệt hoa thường)."""
    params = {
        "facility_type": facility_type,
        "name": facility_name.strip().lower(),
    }
    if exclude_name:
        return frappe.db.sql(
            '''
            SELECT name, facility_name FROM "tabDP Facility"
            WHERE facility_type = %(facility_type)s
              AND LOWER(TRIM(facility_name)) = %(name)s
              AND name != %(exclude)s
            LIMIT 1
            ''',
            {**params, "exclude": exclude_name},
            as_dict=True,
        )
    return frappe.db.sql(
        '''
        SELECT name, facility_name FROM "tabDP Facility"
        WHERE facility_type = %(facility_type)s
          AND LOWER(TRIM(facility_name)) = %(name)s
        LIMIT 1
        ''',
        params,
        as_dict=True,
    )


def _facility_type_name_taken(sector: str, type_name: str, exclude_name: str | None = None):
    """Kiểm tra tên loại cơ sở trùng trong cùng lĩnh vực (không phân biệt hoa thường)."""
    params = {"sector": sector, "name": type_name.strip().lower()}
    if exclude_name:
        return frappe.db.sql(
            '''
            SELECT name, type_name FROM "tabDP Facility Type"
            WHERE sector = %(sector)s AND LOWER(TRIM(type_name)) = %(name)s AND name != %(exclude)s
            LIMIT 1
            ''',
            {**params, "exclude": exclude_name},
            as_dict=True,
        )
    return frappe.db.sql(
        '''
        SELECT name, type_name FROM "tabDP Facility Type"
        WHERE sector = %(sector)s AND LOWER(TRIM(type_name)) = %(name)s
        LIMIT 1
        ''',
        params,
        as_dict=True,
    )


def _parse_json(val, default=None):
    if default is None:
        default = {}
    if not val:
        return default
    if isinstance(val, (dict, list)):
        return val
    try:
        return json.loads(val)
    except Exception:
        return default


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _normalize_text(value: str) -> str:
    return unicodedata.normalize("NFC", (value or "").strip())


def _new_name(prefix="DP"):
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def _is_schema_item_active(item):
    """Trường/cột/bảng con schema còn hoạt động (mặc định True)."""
    if not item:
        return True
    v = item.get("is_active")
    if v is None:
        return True
    if v is False:
        return False
    try:
        return int(v) != 0
    except (TypeError, ValueError):
        return bool(v)


def _validate_unique_keys_at_level(keys, level_label):
    """Key không được trùng ở cùng cấp."""
    seen = {}
    for k in keys:
        key = (k or "").strip()
        if not key:
            continue
        if key in seen:
            frappe.throw(
                f"Key '{key}' bị trùng ở {level_label}. "
                "Mỗi key chỉ được dùng một lần trong cùng cấp.",
            )
        seen[key] = True


def _find_root_sub_table(sub_table_schema, key):
    """Tìm bảng con gốc theo key."""
    for st in sub_table_schema or []:
        if (st.get("key") or "").strip() == key:
            return st
    return None


_ACADEMIC_YEAR_RE = re.compile(r"^(\d{4})\s*[-–—]\s*(\d{4})$")
_YEAR_MIN, _YEAR_MAX = 1900, 2100


def _validate_year_range_value(val, field_label):
    """Kiểm tra giá trị khoảng thời gian YYYY-YYYY."""
    if _is_blank_value(val):
        return
    s = str(val).strip()
    m = _ACADEMIC_YEAR_RE.match(s)
    if not m:
        frappe.throw(
            f"'{field_label}': Khoảng thời gian phải có dạng YYYY-YYYY (vd: 2024-2025)"
        )
    start, end = int(m.group(1)), int(m.group(2))
    if start < _YEAR_MIN or start > _YEAR_MAX or end < _YEAR_MIN or end > _YEAR_MAX:
        frappe.throw(
            f"'{field_label}': Năm phải trong khoảng {_YEAR_MIN}–{_YEAR_MAX}"
        )
    if end <= start:
        frappe.throw(f"'{field_label}': Mốc thời gian sau phải lớn hơn mốc thời gian trước")


def _is_year_range_field(field_type):
    return (field_type or "") in ("year_range", "academic_year")


def _validate_extra_data_year_ranges(extra_data, extra_schema):
    for f in extra_schema or []:
        if not _is_year_range_field(f.get("field_type")):
            continue
        key = f.get("key") or ""
        label = f.get("label") or key or "?"
        _validate_year_range_value((extra_data or {}).get(key), label)


def _extra_value_empty(val):
    if _is_blank_value(val):
        return True
    if isinstance(val, (list, dict)) and len(val) == 0:
        return True
    return False


def _validate_extra_data_required(extra_data, extra_schema):
    for f in extra_schema or []:
        if not _is_schema_item_active(f) or not f.get("required"):
            continue
        if f.get("field_type") in _AUTO_COUNT_FIELD_TYPES:
            continue
        key = f.get("key") or ""
        label = f.get("label") or key or "?"
        if _extra_value_empty((extra_data or {}).get(key)):
            frappe.throw(f"Trường bắt buộc «{label}» chưa được điền")


def _find_nested_sub_table(st_list, target_key):
    for st in st_list or []:
        if (st.get("key") or "").strip() == target_key:
            return st
        found = _find_nested_sub_table(st.get("sub_tables"), target_key)
        if found:
            return found
    return None


def _resolve_sub_table_def(sub_table_schema, sub_table_key):
    """Xác định schema bảng con theo sub_table_key (hỗ trợ lồng parent::row::leaf)."""
    parts = [p for p in (sub_table_key or "").split("::") if p]
    if not parts:
        return None
    root = _find_root_sub_table(sub_table_schema, parts[0])
    if not root:
        return None
    if len(parts) == 1:
        return root
    leaf_key = parts[-1]
    if leaf_key == parts[0]:
        return root
    return _find_nested_sub_table(root.get("sub_tables") or [], leaf_key) or root


def _validate_row_data_year_ranges(row_data, columns):
    for col in columns or []:
        if not _is_year_range_field(col.get("field_type")):
            continue
        key = col.get("key") or ""
        label = col.get("label") or key or "?"
        _validate_year_range_value((row_data or {}).get(key), label)


def _validate_row_data_dates(row_data, columns):
    for col in columns or []:
        if (col.get("field_type") or "") != "date":
            continue
        key = col.get("key") or ""
        label = col.get("label") or key or "?"
        val = (row_data or {}).get(key)
        if _is_blank_value(val):
            continue
        normalized = _validate_date_value(val, label)
        if normalized:
            row_data[key] = normalized


def _parse_status_options(raw):
    if not isinstance(raw, list):
        return []
    out = []
    for o in raw:
        if not isinstance(o, dict):
            continue
        k = (o.get("key") or "").strip()
        lbl = (o.get("label") or "").strip()
        if k and lbl:
            out.append({"key": k, "label": lbl, "color": o.get("color") or "#9E9E9E"})
    return out


def _parse_status_transitions(raw):
    if not isinstance(raw, list):
        return []
    out = []
    for t in raw:
        if not isinstance(t, dict):
            continue
        fr = (t.get("from") or "").strip()
        to = (t.get("to") or "").strip()
        roles = t.get("roles") if isinstance(t.get("roles"), list) else []
        if fr and to:
            out.append({"from": fr, "to": to, "roles": roles})
    return out


def _user_status_roles(user, facility=None, sector=None):
    roles = []
    if is_dp_admin():
        roles.append("system_admin")
    if sector:
        if has_sector_perm(sector, "admin"):
            roles.append("sector_admin")
        if has_sector_perm(sector, "edit") and not is_facility_scoped(user, sector):
            roles.append("sector_editor")
    if facility:
        row = frappe.db.sql(
            '''
            SELECT COALESCE(can_edit, 0) AS can_edit, COALESCE(is_leader, 0) AS is_leader
            FROM "tabDP Facility User" WHERE user = %(u)s AND facility = %(f)s LIMIT 1
            ''',
            {"u": user, "f": facility}, as_dict=True,
        )
        if row:
            if row[0].get("is_leader"):
                roles.append("facility_leader")
            if row[0].get("can_edit") or row[0].get("is_leader"):
                roles.append("facility_editor")
        elif sector and has_sector_perm(sector, "edit") and not is_facility_scoped(user, sector):
            roles.append("facility_editor")
    return roles


def _validate_status_value(val, field_def, label):
    if _is_blank_value(val):
        return
    opts = _parse_status_options(field_def.get("status_options"))
    keys = {o["key"] for o in opts}
    labels = {o["label"]: o["key"] for o in opts}
    s = str(val).strip()
    if s not in keys and s not in labels:
        frappe.throw(f"'{label}': trạng thái '{s}' không hợp lệ")


def _validate_status_transition(old_val, new_val, field_def, user_roles, label):
    if _is_blank_value(old_val) and _is_blank_value(new_val):
        return
    if str(old_val or "") == str(new_val or ""):
        return
    transitions = _parse_status_transitions(field_def.get("status_transitions"))
    if not transitions:
        return
    role_set = set(user_roles or [])
    old_s = str(old_val or "").strip()
    new_s = str(new_val or "").strip()
    ok = False
    for t in transitions:
        if t["to"] != new_s:
            continue
        if t["from"] not in (old_s, "*", ""):
            continue
        if any(r in role_set for r in t.get("roles") or []):
            ok = True
            break
    if not ok:
        frappe.throw(f"'{label}': bạn không có quyền chuyển trạng thái từ '{old_s or '(trống)'}' sang '{new_s}'")


def _validate_extra_data_status(extra_data, extra_schema, user, facility, sector, old_extra=None):
    old_extra = old_extra or {}
    roles = _user_status_roles(user, facility, sector)
    for f in extra_schema or []:
        if f.get("field_type") != "status":
            continue
        key = f.get("key") or ""
        label = f.get("label") or key or "?"
        new_val = (extra_data or {}).get(key)
        old_val = old_extra.get(key)
        _validate_status_value(new_val, f, label)
        _validate_status_transition(old_val, new_val, f, roles, label)


def _validate_row_data_status(row_data, columns, user, facility, sector, old_row_data=None):
    old_row_data = old_row_data or {}
    roles = _user_status_roles(user, facility, sector)
    for col in columns or []:
        if col.get("field_type") != "status":
            continue
        key = col.get("key") or ""
        label = col.get("label") or key or "?"
        new_val = (row_data or {}).get(key)
        old_val = old_row_data.get(key)
        _validate_status_value(new_val, col, label)
        _validate_status_transition(old_val, new_val, col, roles, label)


def _validate_one_link_sub_row(field, sub_table_schema, context_label, forbid_self_table_key=None):
    """Kiểm tra một trường/cột link_sub_row."""
    root_keys = {(st.get("key") or "").strip() for st in (sub_table_schema or []) if (st.get("key") or "").strip()}
    lt = (field.get("link_target") or "").strip()
    df = (field.get("link_display_field") or "").strip()
    field_label = field.get("label") or field.get("key") or "?"
    if not lt:
        frappe.throw(
            f"{context_label} '{field_label}' (link_sub_row) phải chọn bảng nguồn (link_target)."
        )
    if lt not in root_keys:
        frappe.throw(
            f"{context_label} '{field_label}' tham chiếu bảng nguồn '{lt}' không tồn tại "
            "trong loại cơ sở (chỉ liên kết tới bảng con gốc)."
        )
    if forbid_self_table_key and lt == forbid_self_table_key:
        frappe.throw(
            f"{context_label} '{field_label}' không thể liên kết tới chính bảng đó."
        )
    source_st = _find_root_sub_table(sub_table_schema, lt)
    if source_st and df:
        src_col_keys = {(c.get("key") or "").strip() for c in source_st.get("columns") or []}
        if df not in src_col_keys:
            frappe.throw(
                f"Cột hiển thị '{df}' không tồn tại trong bảng nguồn '{lt}' "
                f"({context_label} '{field_label}')."
            )


def _validate_link_sub_row_columns(sub_table_schema, st_list, parent_label=""):
    """Kiểm tra cấu hình link_sub_row trong cột bảng con."""
    for st in st_list or []:
        st_key = (st.get("key") or "").strip()
        table_label = st.get("label") or st_key or parent_label
        for col in st.get("columns") or []:
            if col.get("field_type") != "link_sub_row":
                continue
            _validate_one_link_sub_row(
                col,
                sub_table_schema,
                f"Cột trong bảng '{table_label}'",
                forbid_self_table_key=st_key or None,
            )
        nested = st.get("sub_tables") or []
        if nested:
            _validate_link_sub_row_columns(
                sub_table_schema,
                nested,
                parent_label=f"bảng con lồng '{table_label}'",
            )


def _validate_sub_tables_columns(st_list, parent_label=""):
    """Mỗi bảng con (kể cả lồng nhau) phải có key, label và ít nhất một cột hợp lệ."""
    for st in st_list or []:
        nested = st.get("sub_tables") or []
        if not _is_schema_item_active(st):
            if nested:
                _validate_sub_tables_columns(
                    nested,
                    parent_label=f"bảng con lồng (lưu trữ) của «{st.get('label') or st.get('key') or '?'}»",
                )
            continue
        table_label = (st.get("label") or st.get("key") or "").strip()
        if not (st.get("key") or "").strip() or not table_label:
            frappe.throw("Mỗi bảng con phải có key và label")
        columns = st.get("columns") or []
        active_columns = [col for col in columns if _is_schema_item_active(col)]
        if not active_columns:
            ctx = f" ({parent_label})" if parent_label else ""
            frappe.throw(
                f"Bảng con «{table_label}» phải có ít nhất một cột đang hoạt động{ctx}"
            )
        for col in active_columns:
            if not col.get("key") or not col.get("label") or not col.get("field_type"):
                frappe.throw(
                    f"Cột trong bảng «{table_label}» phải có key, label và kiểu dữ liệu"
                )
        col_keys = [
            (col.get("key") or "").strip()
            for col in active_columns
            if (col.get("key") or "").strip()
        ]
        _validate_unique_keys_at_level(
            col_keys,
            f"cột trong bảng con «{table_label}»",
        )
        _MAP_COL_TYPES = frozenset({"map", "map_point", "map_polygon"})
        map_col_count = sum(
            1 for col in active_columns if col.get("field_type") in _MAP_COL_TYPES
        )
        if map_col_count > 1:
            frappe.throw(
                f"Bảng con «{table_label}» chỉ được có một trường bản đồ.",
                frappe.ValidationError,
            )
        nested = st.get("sub_tables") or []
        if nested:
            _validate_sub_tables_columns(
                nested,
                parent_label=f"bảng con lồng của «{table_label}»",
            )


def _validate_one_auto_count_field(field_def, context_label="Trường mở rộng"):
    """Trường đếm tự động phải có nguồn đếm: count_sub_table → link_path; count_facility → link_target."""
    ft = (field_def.get("field_type") or "").strip()
    label = (field_def.get("label") or field_def.get("key") or "?").strip()
    if ft == "count_sub_table":
        path = [p for p in (field_def.get("link_path") or []) if (p or "").strip()]
        if not path:
            frappe.throw(
                f"{context_label} «{label}» (Đếm bảng con): chưa chọn bảng con cần đếm",
                frappe.ValidationError,
            )
    elif ft == "count_facility":
        target = (field_def.get("link_target") or "").strip()
        if not target:
            frappe.throw(
                f"{context_label} «{label}» (Đếm số lượng từ bảng khác): chưa chọn loại cơ sở nguồn",
                frappe.ValidationError,
            )


def _validate_facility_type_schema(extra_schema, sub_table_schema):
    """Trường mở rộng và bảng con gốc dùng chung namespace key; bảng lồng nhau riêng từng cấp."""
    _MAP_FIELD_TYPES = frozenset({"map", "map_point", "map_polygon"})
    map_field_count = sum(
        1
        for f in (extra_schema or [])
        if _is_schema_item_active(f) and f.get("field_type") in _MAP_FIELD_TYPES
    )
    if map_field_count > 0:
        frappe.throw(
            "Trường mở rộng không được dùng kiểu Bản đồ — mỗi cơ sở đã có bản đồ mặc định.",
            frappe.ValidationError,
        )

    for f in extra_schema or []:
        if not _is_schema_item_active(f):
            continue
        if f.get("field_type") == "link_sub_row":
            _validate_one_link_sub_row(
                f,
                sub_table_schema,
                "Trường mở rộng",
            )
        if f.get("field_type") in ("count_facility", "count_sub_table"):
            _validate_one_auto_count_field(f, "Trường mở rộng")

    root_keys = []
    for f in extra_schema:
        root_keys.append((f.get("key") or "").strip())
    for st in sub_table_schema:
        root_keys.append((st.get("key") or "").strip())
    _validate_unique_keys_at_level(root_keys, "cấp loại cơ sở")

    def _validate_sub_tables(st_list, parent_label, parent_key=None):
        sibling_keys = [(st.get("key") or "").strip() for st in st_list]
        _validate_unique_keys_at_level(sibling_keys, parent_label)
        parent_key_str = (parent_key or "").strip()
        for st in st_list:
            child_key = (st.get("key") or "").strip()
            if parent_key_str and child_key and child_key == parent_key_str:
                frappe.throw(
                    f"Key '{child_key}' của bảng con lồng không được trùng với key bảng cha "
                    f"'{parent_key_str}' ({parent_label})."
                )
            nested = st.get("sub_tables") or []
            if nested:
                label = f"bảng con lồng của '{st.get('label') or st.get('key')}'"
                _validate_sub_tables(nested, label, parent_key=child_key)

    _validate_sub_tables(sub_table_schema, "cấp bảng con gốc")
    _validate_link_sub_row_columns(sub_table_schema, sub_table_schema)


def _validate_checkbox_mappings(extra_schema, sector, self_name):
    """
    Trường tích chọn (checkbox) có thể ánh xạ (mirror) sang 1 loại cơ sở đích khác
    (loại đích phải bật allow_mapping). Kiểm tra:
    - Loại đích tồn tại, allow_mapping=1, cùng lĩnh vực, khác chính loại hiện tại.
    - Trong cùng loại cơ sở, mỗi loại đích chỉ được dùng cho tối đa 1 trường checkbox.
    - Mỗi cặp ánh xạ (source_key -> target_key) phải tồn tại ở đúng phía và cùng kiểu dữ liệu.
    """
    checkbox_fields = [
        f for f in (extra_schema or [])
        if _is_schema_item_active(f) and f.get("field_type") == "checkbox"
    ]
    source_field_map = {
        (f.get("key") or "").strip(): f
        for f in (extra_schema or []) if _is_schema_item_active(f) and f.get("key")
    }
    used_targets = set()
    for f in checkbox_fields:
        target = (f.get("mapping_target") or "").strip()
        if not target:
            f["mapping_fields"] = []
            continue
        label = f.get("label") or f.get("key") or "?"
        if self_name and target == self_name:
            frappe.throw(f"Trường «{label}»: không thể ánh xạ tới chính loại cơ sở hiện tại")
        if target in used_targets:
            frappe.throw(
                f"Trường «{label}»: loại cơ sở đích đã được dùng cho một trường tích chọn khác "
                "trong loại cơ sở này. Mỗi loại đích chỉ được dùng cho 1 trường tích chọn."
            )
        used_targets.add(target)

        target_rows = frappe.db.sql(
            '''
            SELECT name, type_name, sector, extra_schema, COALESCE(allow_mapping, 0) AS allow_mapping
            FROM "tabDP Facility Type" WHERE name = %(n)s
            ''',
            {"n": target}, as_dict=True,
        )
        if not target_rows:
            frappe.throw(f"Trường «{label}»: loại cơ sở đích không tồn tại")
        trow = target_rows[0]
        if not cint(trow.get("allow_mapping")):
            frappe.throw(
                f"Trường «{label}»: loại cơ sở đích «{trow.get('type_name')}» "
                "chưa được đánh dấu «Cho phép ánh xạ»"
            )
        if (trow.get("sector") or "") != (sector or ""):
            frappe.throw(f"Trường «{label}»: loại cơ sở đích phải cùng lĩnh vực với loại hiện tại")

        target_schema = _parse_json(trow.get("extra_schema"), [])
        target_field_map = {
            (tf.get("key") or "").strip(): tf
            for tf in target_schema if _is_schema_item_active(tf) and tf.get("key")
        }

        pairs = f.get("mapping_fields") or []
        if not isinstance(pairs, list):
            frappe.throw(f"Trường «{label}»: cấu hình ánh xạ không hợp lệ")
        seen_source_keys = set()
        clean_pairs = []
        for p in pairs:
            if not isinstance(p, dict):
                continue
            sk = (p.get("source_key") or "").strip()
            tk = (p.get("target_key") or "").strip()
            if not sk and not tk:
                continue
            if not sk or not tk:
                frappe.throw(f"Trường «{label}»: mỗi dòng ánh xạ phải chọn đủ cả 2 trường")
            if sk == (f.get("key") or "").strip():
                frappe.throw(f"Trường «{label}»: không thể tự ánh xạ chính trường tích chọn này")
            if sk not in source_field_map:
                frappe.throw(f"Trường «{label}»: trường nguồn «{sk}» không tồn tại")
            if tk not in target_field_map:
                frappe.throw(
                    f"Trường «{label}»: trường đích «{tk}» không tồn tại ở loại «{trow.get('type_name')}»"
                )
            if sk in seen_source_keys:
                frappe.throw(f"Trường «{label}»: trường nguồn «{sk}» bị ánh xạ trùng lặp")
            seen_source_keys.add(sk)
            if source_field_map[sk].get("field_type") != target_field_map[tk].get("field_type"):
                frappe.throw(
                    f"Trường «{label}»: kiểu dữ liệu của «{source_field_map[sk].get('label')}» và "
                    f"«{target_field_map[tk].get('label')}» phải giống nhau"
                )
            clean_pairs.append({"source_key": sk, "target_key": tk})
        f["mapping_fields"] = clean_pairs


# ─── FACILITY TYPE ─────────────────────────────────────────────────────────

def fetch_facility_types_core(sector=None, skip_perms=False):
    ensure_facility_type_entity_kind_column()
    ensure_facility_type_allow_mapping_column()
    if not skip_perms:
        if sector and not has_sector_perm(sector, "view"):
            return []
    if skip_perms or is_dp_admin():
        allowed = None
    else:
        allowed = allowed_sector_keys("view")
    where = "1=1"
    params = {}
    if sector:
        where = "sector = %(sector)s"
        params["sector"] = sector
    elif allowed is not None:
        if not allowed:
            return []
        where = "sector = ANY(%(allowed)s::text[])"
        params["allowed"] = pg_array_literal(allowed)
    rows = frappe.db.sql(
        f"""
        SELECT name, type_name, description, icon, color, extra_schema, sub_table_schema,
               sector, COALESCE(NULLIF(entity_kind, ''), 'co_so') AS entity_kind,
               COALESCE(allow_mapping, 0) AS allow_mapping
        FROM "tabDP Facility Type"
        WHERE {where}
        ORDER BY sector ASC, type_name ASC
        """,
        params,
        as_dict=True,
    )
    for r in rows:
        r["extra_schema"] = _parse_json(r.get("extra_schema"), [])
        r["sub_table_schema"] = _parse_json(r.get("sub_table_schema"), [])
    return rows


@frappe.whitelist()
def list_facility_types(sector=None):
    _require_auth()
    return fetch_facility_types_core(sector=sector, skip_perms=False)


@frappe.whitelist(methods=["POST"])
def save_facility_type(data):
    _require_auth()
    ensure_facility_type_entity_kind_column()
    ensure_facility_type_allow_mapping_column()
    if isinstance(data, str):
        data = json.loads(data)

    type_name = _normalize_text(data.get("type_name") or "")
    if not type_name:
        frappe.throw("Tên loại cơ sở không được trống")

    extra_schema = data.get("extra_schema", [])
    sub_table_schema = data.get("sub_table_schema", [])
    if not isinstance(extra_schema, list):
        extra_schema = []
    if not isinstance(sub_table_schema, list):
        sub_table_schema = []

    for f in extra_schema:
        if not _is_schema_item_active(f):
            continue
        if not f.get("key") or not f.get("label") or not f.get("field_type"):
            frappe.throw("Mỗi trường mở rộng phải có key, label và kiểu dữ liệu")

    validate_facility_type_keys(extra_schema, sub_table_schema)

    if sub_table_schema:
        _validate_sub_tables_columns(sub_table_schema)

    _validate_facility_type_schema(extra_schema, sub_table_schema)

    now = _now()
    extra_json = json.dumps(extra_schema, ensure_ascii=False)
    sub_json = json.dumps(sub_table_schema, ensure_ascii=False)
    color = data.get("color") or "#F44336"
    icon = data.get("icon") or ""
    description = data.get("description") or ""
    entity_kind = (data.get("entity_kind") or "co_so").strip()
    if entity_kind not in ("co_so", "doi_tuong"):
        entity_kind = "co_so"
    allow_mapping = 1 if cint(data.get("allow_mapping")) else 0

    sector = (data.get("sector") or "").strip()
    if not sector:
        frappe.throw("sector (lĩnh vực) không được trống")
    require_sector_perm(sector, "edit")

    name = data.get("name")
    exists = name and frappe.db.sql(
        'SELECT name FROM "tabDP Facility Type" WHERE name = %(name)s',
        {"name": name}, as_dict=True
    )

    _validate_checkbox_mappings(extra_schema, sector, name if exists else None)

    name_dup = _facility_type_name_taken(
        sector, type_name, exclude_name=name if exists else None,
    )
    if name_dup:
        frappe.throw(
            f"Tên loại cơ sở '{type_name}' đã tồn tại trong lĩnh vực này. Vui lòng chọn tên khác.",
            frappe.DuplicateEntryError,
        )

    if exists:
        old_row = frappe.db.sql(
            '''
            SELECT type_name, description, icon, color, sector, entity_kind
            FROM "tabDP Facility Type" WHERE name = %(name)s
            ''',
            {"name": name},
            as_dict=True,
        )
        frappe.db.sql(
            """
            UPDATE "tabDP Facility Type"
            SET type_name=%(type_name)s, description=%(description)s, icon=%(icon)s,
                color=%(color)s, extra_schema=%(extra_schema)s, sub_table_schema=%(sub_table_schema)s,
                sector=%(sector)s, entity_kind=%(entity_kind)s, allow_mapping=%(allow_mapping)s,
                modified=%(now)s, modified_by=%(user)s
            WHERE name=%(name)s
            """,
            {"name": name, "type_name": type_name, "description": description,
             "icon": icon, "color": color, "extra_schema": extra_json,
             "sub_table_schema": sub_json, "sector": sector, "entity_kind": entity_kind,
             "allow_mapping": allow_mapping,
             "now": now, "user": frappe.session.user},
        )
        frappe.db.commit()
        changes = diff_fields(
            old_row[0] if old_row else {},
            {"type_name": type_name, "description": description, "icon": icon,
             "color": color, "sector": sector, "entity_kind": entity_kind},
            [("type_name", "Tên loại"), ("description", "Mô tả"), ("icon", "Icon"),
             ("color", "Màu"), ("sector", "Lĩnh vực"), ("entity_kind", "Phân loại thực thể")],
        )
        log_system_action(
            action="Update",
            entity_type="facility_type",
            entity_id=name,
            entity_label=type_name,
            sector_key=sector,
            description=f"Cập nhật loại cơ sở «{type_name}»",
            changes=changes,
        )
        _refresh_count_fields_for_facility_type(name)
        return {"name": name, "action": "updated"}
    else:
        new_name = _new_name("DP-FT")
        frappe.db.sql(
            """
            INSERT INTO "tabDP Facility Type"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               type_name, description, icon, color, extra_schema, sub_table_schema, sector, entity_kind,
               allow_mapping)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
               %(type_name)s, %(description)s, %(icon)s, %(color)s, %(extra_schema)s, %(sub_table_schema)s,
               %(sector)s, %(entity_kind)s, %(allow_mapping)s)
            """,
            {"name": new_name, "now": now, "user": frappe.session.user,
             "type_name": type_name, "description": description, "icon": icon,
             "color": color, "extra_schema": extra_json, "sub_table_schema": sub_json,
             "sector": sector, "entity_kind": entity_kind, "allow_mapping": allow_mapping},
        )
        frappe.db.commit()
        log_system_action(
            action="Create",
            entity_type="facility_type",
            entity_id=new_name,
            entity_label=type_name,
            sector_key=sector,
            description=f"Tạo loại cơ sở «{type_name}»",
        )
        return {"name": new_name, "action": "created"}


@frappe.whitelist()
def check_schema_item_usage(
    facility_type,
    item_kind,
    field_key=None,
    sub_table_key=None,
    column_key=None,
):
    """Kiểm tra trường/bảng/cột schema đã có dữ liệu thực tế chưa (để quyết định xóa hẳn hay lưu trữ)."""
    _require_auth()
    ft = (facility_type or "").strip()
    kind = (item_kind or "").strip()
    if not ft or not kind:
        frappe.throw("Thiếu facility_type hoặc item_kind")

    ft_rows = frappe.db.sql(
        'SELECT name, sector FROM "tabDP Facility Type" WHERE name = %(name)s',
        {"name": ft},
        as_dict=True,
    )
    if not ft_rows:
        frappe.throw("Không tìm thấy loại cơ sở")
    require_sector_perm(ft_rows[0].get("sector") or "", "view")

    if kind == "extra_field":
        fk = (field_key or "").strip()
        if not fk:
            return {"has_data": False, "count": 0}
        row = frappe.db.sql(
            """
            SELECT COUNT(*) AS cnt
            FROM "tabDP Facility"
            WHERE facility_type = %(ft)s
              AND extra_data->>%(fk)s IS NOT NULL
              AND TRIM(extra_data->>%(fk)s) <> ''
              AND extra_data->>%(fk)s NOT IN ('null', '[]', '{}')
            """,
            {"ft": ft, "fk": fk},
            as_dict=True,
        )
        cnt = int(row[0]["cnt"]) if row else 0
        return {"has_data": cnt > 0, "count": cnt}

    if kind == "sub_table":
        stk = (sub_table_key or "").strip()
        if not stk:
            return {"has_data": False, "count": 0}
        row = frappe.db.sql(
            """
            SELECT COUNT(*) AS cnt
            FROM "tabDP Facility Sub Row" sr
            INNER JOIN "tabDP Facility" f ON f.name = sr.facility
            WHERE f.facility_type = %(ft)s
              AND (
                sr.sub_table_key = %(stk)s
                OR sr.sub_table_key LIKE %(stk)s || '::%%'
                OR sr.sub_table_key LIKE '%%::' || %(stk)s
                OR sr.sub_table_key LIKE '%%::' || %(stk)s || '::%%'
              )
            """,
            {"ft": ft, "stk": stk},
            as_dict=True,
        )
        cnt = int(row[0]["cnt"]) if row else 0
        return {"has_data": cnt > 0, "count": cnt}

    if kind == "sub_table_column":
        stk = (sub_table_key or "").strip()
        ck = (column_key or "").strip()
        if not stk or not ck:
            return {"has_data": False, "count": 0}
        row = frappe.db.sql(
            """
            SELECT COUNT(*) AS cnt
            FROM "tabDP Facility Sub Row" sr
            INNER JOIN "tabDP Facility" f ON f.name = sr.facility
            WHERE f.facility_type = %(ft)s
              AND (
                sr.sub_table_key = %(stk)s
                OR sr.sub_table_key LIKE %(stk)s || '::%%'
                OR sr.sub_table_key LIKE '%%::' || %(stk)s
                OR sr.sub_table_key LIKE '%%::' || %(stk)s || '::%%'
              )
              AND sr.row_data->>%(ck)s IS NOT NULL
              AND TRIM(sr.row_data->>%(ck)s) <> ''
              AND sr.row_data->>%(ck)s NOT IN ('null', '[]', '{}')
            """,
            {"ft": ft, "stk": stk, "ck": ck},
            as_dict=True,
        )
        cnt = int(row[0]["cnt"]) if row else 0
        return {"has_data": cnt > 0, "count": cnt}

    frappe.throw("item_kind không hợp lệ — dùng extra_field, sub_table hoặc sub_table_column")


@frappe.whitelist(methods=["POST"])
def delete_facility_type(name):
    _require_auth()
    exists = frappe.db.sql(
        'SELECT name, sector, type_name FROM "tabDP Facility Type" WHERE name = %(name)s',
        {"name": name}, as_dict=True
    )
    if not exists:
        frappe.throw("Không tìm thấy loại cơ sở")
    ft_row = exists[0]
    require_sector_perm(ft_row.get("sector") or "", "edit")
    count = frappe.db.sql(
        'SELECT COUNT(*) AS cnt FROM "tabDP Facility" WHERE facility_type = %(name)s',
        {"name": name}, as_dict=True
    )[0]["cnt"]
    if count:
        frappe.throw(f"Không thể xóa — có {count} cơ sở đang dùng loại này")
    frappe.db.sql('DELETE FROM "tabDP Facility Type" WHERE name = %(name)s', {"name": name})
    frappe.db.commit()
    log_system_action(
        action="Delete",
        entity_type="facility_type",
        entity_id=name,
        entity_label=ft_row.get("type_name") or name,
        sector_key=ft_row.get("sector") or "",
        description=f"Xóa loại cơ sở «{ft_row.get('type_name') or name}»",
    )
    return {"ok": True}


# ─── FACILITY ──────────────────────────────────────────────────────────────

_FACILITY_FIELDS = [
    "name", "facility_name", "facility_type", "address", "ward", "phone",
    "email", "website", "manager_name", "license_ref", "license_date",
    "issued_by", "license_images", "is_active", "latitude", "longitude",
    "altitude", "cesium_color", "cesium_label", "cesium_model_url",
    "model_3d_properties", "polygon_geojson", "extra_data",
    "creation", "modified",
]
_FACILITY_SELECT = ", ".join(f'"{f}"' for f in _FACILITY_FIELDS)


# Các cột gốc (top-level) trên tabDP Facility được phép lọc trực tiếp.
# Field không nằm ở đây sẽ được lọc qua extra_data (JSON).
_FILTERABLE_CORE_COLUMNS = {
    "facility_type", "ward", "is_active", "manager_name", "phone",
    "address", "license_ref",
}


def fetch_distinct_field_values_core(field, facility_type=None, sector=None, limit=200,
                                     sub_table_key=None, skip_perms=False):
    if not isinstance(field, str) or not field.replace("_", "").isalnum():
        return []
    limit = max(1, min(int(limit), 500))

    # ── Distinct từ bảng con (row_data JSON) ──────────────────────────────────
    if sub_table_key:
        where = ["sr.sub_table_key = %(stk)s"]
        params: dict = {"stk": sub_table_key, "limit": limit, "field_key": field}
        if facility_type:
            where.append('f.facility_type = %(facility_type)s')
            params["facility_type"] = facility_type
        elif not skip_perms and not is_dp_admin():
            allowed = allowed_sector_keys("view")
            if not allowed:
                return []
            where.append('ft.sector = ANY(%(allowed)s::text[])')
            params["allowed"] = pg_array_literal(allowed)
        sec = sector or (sector_of_facility_type(facility_type) if facility_type else None)
        if not skip_perms:
            append_facility_scope_clause(where, params, column="f.name", sector_key=sec)
        where_clause = " AND ".join(where)
        join = (
            'JOIN "tabDP Facility" f ON f.name = sr.facility'
            + (' JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type'
               if not facility_type and (skip_perms or not is_dp_admin()) else '')
        )
        rows = frappe.db.sql(
            f"""
            SELECT DISTINCT sr.row_data->>%(field_key)s AS val
            FROM "tabDP Facility Sub Row" sr {join}
            WHERE {where_clause}
              AND sr.row_data->>%(field_key)s IS NOT NULL
              AND sr.row_data->>%(field_key)s <> ''
            ORDER BY val ASC
            LIMIT %(limit)s
            """,
            params, as_dict=True,
        )
        return [r["val"] for r in rows if r.get("val") not in (None, "")]

    where = ["1=1"]
    params = {"limit": limit}

    if not skip_perms:
        if sector and not has_sector_perm(sector, "view"):
            return []
    if sector:
        where.append(
            'facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)'
        )
        params["sector"] = sector
    elif not skip_perms and not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return []
        where.append(
            'facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = ANY(%(allowed)s::text[]))'
        )
        params["allowed"] = pg_array_literal(allowed)
    if facility_type:
        where.append("facility_type = %(facility_type)s")
        params["facility_type"] = facility_type

    if field in _FILTERABLE_CORE_COLUMNS:
        value_expr = f'"{field}"::text'
    else:
        value_expr = "extra_data->>%(field_key)s"
        params["field_key"] = field

    where_clause = " AND ".join(where)
    rows = frappe.db.sql(
        f"""
        SELECT DISTINCT {value_expr} AS val
        FROM "tabDP Facility"
        WHERE {where_clause} AND {value_expr} IS NOT NULL AND {value_expr} <> ''
        ORDER BY val ASC
        LIMIT %(limit)s
        """,
        params, as_dict=True,
    )
    return [r["val"] for r in rows if r.get("val") not in (None, "")]


@frappe.whitelist()
def list_distinct_field_values(field, facility_type=None, sector=None, limit=200,
                               sub_table_key=None):
    """Trả về danh sách GIÁ TRỊ DUY NHẤT của 1 trường (để đổ vào dropdown bộ lọc)."""
    _require_auth()
    return fetch_distinct_field_values_core(field, facility_type, sector, limit, sub_table_key, skip_perms=False)



def _facility_list_filters(
    facility_type=None,
    ward=None,
    is_active=None,
    search=None,
    sector=None,
    filters=None,
    skip_perms=False,
):
    """Xây WHERE + params cho list_facilities / list_facilities_for_export.

    Trả ``None`` nếu không có quyền (caller trả rỗng).
    """
    if not skip_perms:
        if sector and not has_sector_perm(sector, "view"):
            return None
    where = ["1=1"]
    params = {}
    if sector:
        where.append(
            'facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = %(sector)s)'
        )
        params["sector"] = sector
    elif not skip_perms and not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return None
        where.append(
            'facility_type IN (SELECT name FROM "tabDP Facility Type" WHERE sector = ANY(%(allowed)s::text[]))'
        )
        params["allowed"] = pg_array_literal(allowed)
    if facility_type:
        where.append("facility_type = %(facility_type)s")
        params["facility_type"] = facility_type
    if ward:
        where.append("ward = %(ward)s")
        params["ward"] = ward
    if is_active is not None:
        where.append("is_active = %(is_active)s")
        params["is_active"] = int(is_active)
    if search:
        where.append("facility_name ILIKE %(search)s")
        params["search"] = f"%{search}%"

    dyn = _parse_json(filters, {}) if filters else {}
    if isinstance(dyn, dict):
        for i, (key, val) in enumerate(dyn.items()):
            if val in (None, "", []):
                continue
            if not isinstance(key, str) or not key.replace("_", "").isalnum():
                continue
            pkey = f"dyn_{i}"
            if key in _FILTERABLE_CORE_COLUMNS:
                where.append(f'"{key}"::text ILIKE %({pkey})s')
                params[pkey] = f"%{val}%"
            else:
                where.append(f"extra_data->>%({pkey}_k)s ILIKE %({pkey})s")
                params[f"{pkey}_k"] = key
                params[pkey] = f"%{val}%"

    if not skip_perms:
        append_facility_scope_clause(where, params, column="name", sector_key=sector)
    return " AND ".join(where), params


_FACILITY_LIST_SELECT = """
        name, facility_name, facility_type, address, ward,
               phone, manager_name, is_active, latitude, longitude,
               license_ref, extra_data,
               COALESCE((
                 SELECT MAX(COALESCE(fu.is_leader, 0))
                 FROM "tabDP Facility User" fu
                 WHERE fu.facility = "tabDP Facility".name
               ), 0) AS has_leader
"""


def fetch_facilities_core(facility_type=None, ward=None, is_active=None,
                          search=None, sector=None, filters=None, limit=20, offset=0, skip_perms=False):
    built = _facility_list_filters(
        facility_type=facility_type, ward=ward, is_active=is_active,
        search=search, sector=sector, filters=filters, skip_perms=skip_perms
    )
    if built is None:
        return {"data": [], "total": 0}
    where_clause, params = built
    params["limit"] = min(max(int(limit or 20), 1), 500)
    params["offset"] = max(int(offset or 0), 0)

    rows = frappe.db.sql(
        f"""
        SELECT {_FACILITY_LIST_SELECT}
        FROM "tabDP Facility"
        WHERE {where_clause}
        ORDER BY facility_name ASC
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        params, as_dict=True,
    )
    total_row = frappe.db.sql(
        f'SELECT COUNT(*) AS cnt FROM "tabDP Facility" WHERE {where_clause}',
        params, as_dict=True,
    )
    total = total_row[0]["cnt"] if total_row else 0

    for r in rows:
        r["extra_data"] = _parse_json(r.get("extra_data"), {})
    return {"data": rows, "total": total}


@frappe.whitelist()
def list_facilities(facility_type=None, ward=None, is_active=None,
                    search=None, sector=None, filters=None, limit=20, offset=0):
    _require_auth()
    return fetch_facilities_core(
        facility_type=facility_type, ward=ward, is_active=is_active,
        search=search, sector=sector, filters=filters, limit=limit, offset=offset, skip_perms=False
    )


@frappe.whitelist()
def list_facilities_for_export(facility_type=None, ward=None, is_active=None,
                               search=None, sector=None, filters=None):
    """Trả về TOÀN BỘ cơ sở khớp bộ lọc — dùng cho xuất/import (không cắt 200/5000)."""
    _require_auth()
    built = _facility_list_filters(
        facility_type=facility_type, ward=ward, is_active=is_active,
        search=search, sector=sector, filters=filters,
    )
    if built is None:
        return {"data": [], "total": 0}
    where_clause, base_params = built

    chunk_size = 2000
    offset = 0
    all_rows: list[dict] = []
    while True:
        params = dict(base_params)
        params["limit"] = chunk_size
        params["offset"] = offset
        rows = frappe.db.sql(
            f"""
            SELECT {_FACILITY_LIST_SELECT}
            FROM "tabDP Facility"
            WHERE {where_clause}
            ORDER BY facility_name ASC
            LIMIT %(limit)s OFFSET %(offset)s
            """,
            params, as_dict=True,
        )
        for r in rows:
            r["extra_data"] = _parse_json(r.get("extra_data"), {})
        all_rows.extend(rows)
        if len(rows) < chunk_size:
            break
        offset += len(rows)

    return {"data": all_rows, "total": len(all_rows)}


def fetch_facility_core(name, skip_perms=False):
    rows = frappe.db.sql(
        f'SELECT {_FACILITY_SELECT} FROM "tabDP Facility" WHERE name = %(name)s',
        {"name": name}, as_dict=True,
    )
    if not rows:
        frappe.throw("Không tìm thấy cơ sở")
    if not skip_perms:
        require_facility_access(name, "view")
    result = rows[0]
    result["extra_data"] = _parse_json(result.get("extra_data"), {})
    result["license_images"] = _parse_json(result.get("license_images"), [])
    # jsonb driver có thể trả dict sẵn; _parse_json giữ shape ổn định cho API.
    result["model_3d_properties"] = _parse_json(result.get("model_3d_properties"), {})

    # Load facility type schema
    ft_rows = frappe.db.sql(
        """
        SELECT extra_schema, sub_table_schema, type_name, icon, color
        FROM "tabDP Facility Type"
        WHERE name = %(ft)s
        """,
        {"ft": result.get("facility_type")}, as_dict=True,
    ) if result.get("facility_type") else []

    if ft_rows:
        ft = ft_rows[0]
        result["_type_extra_schema"] = _parse_json(ft.get("extra_schema"), [])
        result["_type_sub_table_schema"] = _parse_json(ft.get("sub_table_schema"), [])
        result["_type_name"] = ft.get("type_name")
        result["_type_icon"] = ft.get("icon")
        result["_type_color"] = ft.get("color")
    else:
        result["_type_extra_schema"] = []
        result["_type_sub_table_schema"] = []

    return result


@frappe.whitelist()
def get_facility(name):
    _require_auth()
    return fetch_facility_core(name, skip_perms=False)


def _count_sub_rows_on_facility(facility, path):
    """Đếm số dòng bảng con trên một cơ sở — cấp cuối link_path là bảng cần đếm."""
    path = [p for p in (path or []) if p]
    if not facility or not path:
        return 0
    leaf_key = path[-1]
    if len(path) == 1:
        row = frappe.db.sql(
            """
            SELECT COUNT(*) AS cnt FROM "tabDP Facility Sub Row"
            WHERE facility = %(f)s
              AND (
                sub_table_key = %(k)s
                OR sub_table_key LIKE %(nested)s
              )
            """,
            {"f": facility, "k": leaf_key, "nested": f"%::{leaf_key}"},
            as_dict=True,
        )
    else:
        row = frappe.db.sql(
            """
            SELECT COUNT(*) AS cnt FROM "tabDP Facility Sub Row"
            WHERE facility = %(f)s AND sub_table_key LIKE %(suffix)s
            """,
            {"f": facility, "suffix": f"%::{leaf_key}"},
            as_dict=True,
        )
    return int(row[0]["cnt"]) if row else 0


def _resolve_facility_type_key(link_target, sector_key=None):
    """Chuẩn hoá link_target → name DP Facility Type (hỗ trợ cả type_name cũ).

    Ưu tiên tra theo name (toàn cục). Với type_name: thử sector_key trước (phân biệt trùng tên),
    sau đó fallback không sector để hỗ trợ đếm/liên kết xuyên lĩnh vực.
    """
    key = (link_target or "").strip()
    if not key:
        return None
    if frappe.db.exists("DP Facility Type", key):
        return key

    def _lookup_by_type_name(tn, sector=None):
        params = {"tn": tn}
        sector_clause = ""
        if sector:
            sector_clause = " AND sector = %(sector)s"
            params["sector"] = sector
        row = frappe.db.sql(
            f'''
            SELECT name FROM "tabDP Facility Type"
            WHERE type_name = %(tn)s{sector_clause}
            ORDER BY modified DESC
            LIMIT 1
            ''',
            params,
            as_dict=True,
        )
        return row[0]["name"] if row else None

    if sector_key:
        resolved = _lookup_by_type_name(key, sector_key)
        if resolved:
            return resolved
    return _lookup_by_type_name(key, None)


def _list_active_facilities_by_type(resolved_target: str) -> list[str]:
    """Danh sách cơ sở đang hoạt động thuộc loại facility_type (name)."""
    if not resolved_target:
        return []
    rows = frappe.db.sql(
        """
        SELECT f.name FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE f.facility_type = %(ft)s AND COALESCE(f.is_active, 1) = 1
        """,
        {"ft": resolved_target},
        as_dict=True,
    )
    return [r["name"] for r in rows]


def _facilities_for_count_aggregate(
    facility,
    link_target=None,
    *,
    sector_wide=False,
    context_sector_key=None,
):
    """Danh sách cơ sở nguồn để gộp đếm count_facility.

    - link_path rỗng (sector_wide=True) → đếm tổng số cơ sở loại link_target (mọi lĩnh vực của loại đó).
    - link_path có bảng con → cộng dồn dòng bảng con trên từng cơ sở nguồn.
    - sector_wide=False: nếu cơ sở hiện tại có link_facility trỏ tới link_target → chỉ đếm cơ sở được liên kết.
    - facility rỗng (form tạo mới) → gộp toàn bộ cơ sở loại link_target.
    """
    facility_sector = (
        sector_of_facility(facility) if facility else context_sector_key
    )
    resolved_target = (
        _resolve_facility_type_key(link_target, facility_sector)
        or (link_target or "").strip()
    )
    if facility:
        cur_rows = frappe.db.sql(
            'SELECT facility_type FROM "tabDP Facility" WHERE name = %(n)s',
            {"n": facility},
            as_dict=True,
        )
        current_type = cur_rows[0]["facility_type"] if cur_rows else None
        if not resolved_target:
            resolved_target = current_type
        if not resolved_target:
            return [facility]
    elif not resolved_target:
        return []

    if not facility:
        return _list_active_facilities_by_type(resolved_target)

    if not sector_wide:
        row = frappe.db.sql(
            """
            SELECT f.extra_data, ft.extra_schema
            FROM "tabDP Facility" f
            JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
            WHERE f.name = %(facility)s
            """,
            {"facility": facility},
            as_dict=True,
        )
        if row:
            extra_data = _parse_json(row[0].get("extra_data"), {})
            extra_schema = _parse_json(row[0].get("extra_schema"), [])
            linked = []
            for field in extra_schema or []:
                if not _is_schema_item_active(field) or field.get("field_type") != "link_facility":
                    continue
                field_target = (
                    _resolve_facility_type_key(field.get("link_target"), facility_sector)
                    or (field.get("link_target") or "").strip()
                )
                if field_target != resolved_target:
                    continue
                val = (extra_data.get(field.get("key") or "") or "").strip()
                if not val:
                    continue
                if frappe.db.exists("DP Facility", val):
                    linked.append(val)
                    continue
                sr = frappe.db.sql(
                    'SELECT facility FROM "tabDP Facility Sub Row" WHERE name = %(n)s',
                    {"n": val},
                    as_dict=True,
                )
                if sr:
                    linked.append(sr[0]["facility"])
            if linked:
                return list(dict.fromkeys(linked))

    return _list_active_facilities_by_type(resolved_target)


def _count_for_count_facility(facility, link_target, path, *, context_sector_key=None):
    """Tính count_facility: path rỗng = đếm cơ sở; path có key = đếm dòng bảng con."""
    path = [p for p in (path or []) if p]
    sector_wide = not path
    sources = _facilities_for_count_aggregate(
        facility,
        link_target,
        sector_wide=sector_wide,
        context_sector_key=context_sector_key,
    )
    if not sources:
        return 0
    if not path:
        return len(sources)
    return sum(_count_sub_rows_on_facility(src, path) for src in sources)


_AUTO_COUNT_FIELD_TYPES = frozenset({"count_facility", "count_sub_table"})


def _count_for_count_sub_table(facility, path):
    """Tính count_sub_table: đếm dòng bảng con trên chính cơ sở hiện tại."""
    return _count_sub_rows_on_facility(facility, path)


def _auto_count_fields_from_schema(facility, extra_schema):
    """Tính {field_key: count} cho count_facility và count_sub_table."""
    result = {}
    for f in extra_schema or []:
        ft = f.get("field_type")
        if not _is_schema_item_active(f) or ft not in _AUTO_COUNT_FIELD_TYPES:
            continue
        fk = (f.get("key") or "").strip()
        if not fk:
            continue
        if ft == "count_sub_table":
            result[fk] = _count_for_count_sub_table(
                facility, f.get("link_path") or []
            )
        else:
            result[fk] = _count_for_count_facility(
                facility,
                f.get("link_target"),
                f.get("link_path") or [],
                context_sector_key=sector_of_facility(facility) if facility else None,
            )
    return result


def _count_facility_fields_from_schema(facility, extra_schema):
    """Tính {field_key: count} cho mọi trường count_facility trong schema."""
    return {
        k: v
        for k, v in _auto_count_fields_from_schema(facility, extra_schema).items()
        if any(
            _is_schema_item_active(f)
            and f.get("field_type") == "count_facility"
            and (f.get("key") or "").strip() == k
            for f in extra_schema or []
        )
    }


def _apply_count_facility_to_extra_data(extra_data, extra_schema, facility):
    """Ghi đè giá trị count_facility / count_sub_table — luôn tính tự động."""
    if not isinstance(extra_data, dict):
        extra_data = {}
    if not facility:
        for f in extra_schema or []:
            if _is_schema_item_active(f) and f.get("field_type") in _AUTO_COUNT_FIELD_TYPES:
                fk = (f.get("key") or "").strip()
                if fk:
                    extra_data[fk] = 0
        return extra_data
    counts = _auto_count_fields_from_schema(facility, extra_schema)
    for fk, cnt in counts.items():
        extra_data[fk] = cnt
    return extra_data


def _refresh_count_facility_extra_data(facility):
    """Cập nhật extra_data.count_facility trên DB sau khi bảng con thay đổi."""
    if not facility:
        return
    row = frappe.db.sql(
        '''
        SELECT f.extra_data, ft.extra_schema
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE f.name = %(facility)s
        ''',
        {"facility": facility},
        as_dict=True,
    )
    if not row:
        return
    extra_data = _parse_json(row[0].get("extra_data"), {})
    extra_schema = _parse_json(row[0].get("extra_schema"), [])
    if not _auto_count_fields_from_schema(facility, extra_schema):
        return
    extra_data = _apply_count_facility_to_extra_data(extra_data, extra_schema, facility)
    frappe.db.sql(
        '''
        UPDATE "tabDP Facility"
        SET extra_data = %(extra_data)s, modified = %(now)s, modified_by = %(user)s
        WHERE name = %(facility)s
        ''',
        {
            "extra_data": json.dumps(extra_data, ensure_ascii=False),
            "facility": facility,
            "now": _now(),
            "user": frappe.session.user,
        },
    )


def _refresh_dependent_count_facility_extra_data(source_facility):
    """Sau khi bảng con thay đổi: cập nhật count_facility trên cơ sở nguồn và cơ sở phụ thuộc."""
    if not source_facility:
        return
    try:
        to_refresh = {source_facility}
        src_rows = frappe.db.sql(
            'SELECT facility_type FROM "tabDP Facility" WHERE name = %(n)s',
            {"n": source_facility},
            as_dict=True,
        )
        source_type = src_rows[0]["facility_type"] if src_rows else None
        source_sector = sector_of_facility_type(source_type) if source_type else None
        if source_type:
            ft_rows = frappe.db.sql(
                '''
                SELECT name, extra_schema FROM "tabDP Facility Type"
                WHERE extra_schema IS NOT NULL
                  AND extra_schema::text LIKE %(pat)s
                ''',
                {"pat": "%count_%"},
                as_dict=True,
            )
            for ft in ft_rows:
                schema = _parse_json(ft.get("extra_schema"), [])
                depends = any(
                    _is_schema_item_active(f)
                    and f.get("field_type") == "count_facility"
                    and (
                        _resolve_facility_type_key(f.get("link_target"), source_sector)
                        or (f.get("link_target") or "").strip()
                    ) == source_type
                    for f in schema
                )
                if not depends:
                    continue
                facs = frappe.db.sql(
                    'SELECT name FROM "tabDP Facility" WHERE facility_type = %(ft)s',
                    {"ft": ft["name"]},
                    as_dict=True,
                )
                for fac in facs:
                    to_refresh.add(fac["name"])
        for fac in to_refresh:
            _refresh_count_facility_extra_data(fac)
    except Exception as e:
        frappe.log_error(
            f"_refresh_dependent_count_facility_extra_data({source_facility}): {e}",
            "DP CountFacility",
        )


def _refresh_count_fields_for_facility_type(facility_type_name):
    """Sau khi đổi schema loại cơ sở — tính lại mọi trường count_* trên các cơ sở thuộc loại đó."""
    if not facility_type_name:
        return
    try:
        facs = frappe.db.sql(
            'SELECT name FROM "tabDP Facility" WHERE facility_type = %(ft)s',
            {"ft": facility_type_name},
            as_dict=True,
        )
        for fac in facs:
            _refresh_count_facility_extra_data(fac["name"])
    except Exception as e:
        frappe.log_error(
            f"_refresh_count_fields_for_facility_type({facility_type_name}): {e}",
            "DP CountFacility",
        )


def _delete_nested_sub_rows(facility, sub_table_key, row_name):
    """Xóa mọi dòng bảng con lồng thuộc một dòng cha (parent::row::child::...)."""
    if not (facility and sub_table_key and row_name):
        return
    nested_prefix = f"{sub_table_key}::{row_name}::"
    frappe.db.sql(
        '''
        DELETE FROM "tabDP Facility Sub Row"
        WHERE facility = %(facility)s AND sub_table_key LIKE %(prefix)s
        ''',
        {"facility": facility, "prefix": nested_prefix + "%"},
    )


def _parse_field_configs(field_configs):
    """Chuẩn hoá field_configs từ GET query string hoặc POST JSON."""
    if field_configs is None:
        return []
    if isinstance(field_configs, str):
        try:
            field_configs = json.loads(field_configs)
        except (TypeError, ValueError):
            return []
    if isinstance(field_configs, dict):
        return [field_configs]
    if not isinstance(field_configs, list):
        return []
    return field_configs


def _normalize_count_path(path):
    if path is None:
        return []
    if isinstance(path, str):
        try:
            path = json.loads(path)
        except (TypeError, ValueError):
            return []
    if not isinstance(path, list):
        return []
    return [p for p in path if p]


@frappe.whitelist()
def get_facility_field_counts(facility=None, field_configs=None, sector_key=None):
    """Tính COUNT cho các trường count_facility / count_sub_table của 1 cơ sở.

    field_configs: JSON array, mỗi phần tử:
      { "field_key": str, "field_type": "count_facility"|"count_sub_table",
        "link_target": str, "link_path": [sub_table_key,...] }
      - count_sub_table: đếm dòng bảng con trên chính cơ sở (link_path bắt buộc).
      - count_facility: link_path [] = đếm số cơ sở loại link_target;
        có path = cộng dồn bảng con trên mọi cơ sở loại đó.

    Khi tạo cơ sở mới (chưa có facility): truyền sector_key — count_facility vẫn tính được;
    count_sub_table trả 0.

    Trả về: { field_key: count }
    """
    _require_auth()
    facility = (facility or "").strip() or None
    sector_key = (sector_key or "").strip() or None

    if facility:
        require_facility_access(facility, "view")
        context_sector = sector_of_facility(facility) or sector_key
    elif sector_key:
        require_sector_perm(sector_key, "view")
        context_sector = sector_key
    else:
        frappe.throw(
            "Thiếu mã cơ sở hoặc lĩnh vực để tính trường đếm",
            frappe.ValidationError,
        )

    configs = _parse_field_configs(field_configs)
    if not configs:
        frappe.log_error(
            f"get_facility_field_counts({facility}): field_configs rỗng/không hợp lệ — "
            f"raw={field_configs!r}",
            "DP CountFacility",
        )
        return {}

    result = {}
    for cfg in configs:
        if not isinstance(cfg, dict):
            continue
        fk = (cfg.get("field_key") or "").strip()
        path = _normalize_count_path(cfg.get("link_path"))
        if not fk:
            continue
        ft = (cfg.get("field_type") or "count_facility").strip()
        if ft == "count_sub_table":
            result[fk] = (
                _count_for_count_sub_table(facility, path) if facility else 0
            )
        else:
            result[fk] = _count_for_count_facility(
                facility,
                cfg.get("link_target"),
                path,
                context_sector_key=context_sector,
            )

    return result


# ─── Checkbox mapping (mirror sang loại cơ sở khác) ───────────────────────

_MIRROR_SOURCE_KEY = "_mirror_source_facility"
_MIRROR_FIELD_KEY = "_mirror_source_field"


def _checkbox_mapping_fields(extra_schema):
    return [
        f for f in (extra_schema or [])
        if _is_schema_item_active(f)
        and f.get("field_type") == "checkbox"
        and (f.get("mapping_target") or "").strip()
    ]


def _find_mirror_facility(target_type, source_facility):
    rows = frappe.db.sql(
        '''
        SELECT name, is_active FROM "tabDP Facility"
        WHERE facility_type = %(ft)s AND extra_data->>%(k)s = %(src)s
        LIMIT 1
        ''',
        {"ft": target_type, "k": _MIRROR_SOURCE_KEY, "src": source_facility},
        as_dict=True,
    )
    return rows[0] if rows else None


def _upsert_mirror_facility(
    target_type, source_facility, source_facility_name, field_key, field_pairs, source_extra_data,
):
    """Tạo/cập nhật cơ sở mirror ở loại đích khi checkbox nguồn = true."""
    mirror_extra = {}
    for pair in field_pairs or []:
        sk = (pair.get("source_key") or "").strip()
        tk = (pair.get("target_key") or "").strip()
        if not sk or not tk:
            continue
        if sk in (source_extra_data or {}):
            mirror_extra[tk] = source_extra_data.get(sk)
    mirror_extra[_MIRROR_SOURCE_KEY] = source_facility
    mirror_extra[_MIRROR_FIELD_KEY] = field_key

    now = _now()
    user = frappe.session.user
    existing = _find_mirror_facility(target_type, source_facility)
    if existing:
        frappe.db.sql(
            '''
            UPDATE "tabDP Facility"
            SET facility_name=%(fname)s, is_active=1, extra_data=%(extra)s,
                modified=%(now)s, modified_by=%(user)s
            WHERE name=%(name)s
            ''',
            {
                "fname": source_facility_name,
                "extra": json.dumps(mirror_extra, ensure_ascii=False),
                "now": now, "user": user, "name": existing["name"],
            },
        )
        return existing["name"]

    new_name = _new_name("DP-F")
    frappe.db.sql(
        '''
        INSERT INTO "tabDP Facility"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           facility_name, facility_type, is_active, latitude, longitude, altitude,
           cesium_color, extra_data, license_images)
        VALUES
          (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
           %(fname)s, %(ft)s, 1, 0, 0, 0, %(color)s, %(extra)s, %(license_images)s)
        ''',
        {
            "name": new_name, "now": now, "user": user,
            "fname": source_facility_name, "ft": target_type, "color": "#F44336",
            "extra": json.dumps(mirror_extra, ensure_ascii=False),
            "license_images": json.dumps([], ensure_ascii=False),
        },
    )
    return new_name


def _deactivate_mirror_facility(target_type, source_facility):
    """Bỏ tích checkbox nguồn → ngừng hoạt động mirror (giữ lại dữ liệu)."""
    existing = _find_mirror_facility(target_type, source_facility)
    if not existing or not cint(existing.get("is_active")):
        return
    frappe.db.sql(
        '''
        UPDATE "tabDP Facility"
        SET is_active=0, modified=%(now)s, modified_by=%(user)s
        WHERE name=%(name)s
        ''',
        {"now": _now(), "user": frappe.session.user, "name": existing["name"]},
    )


def _apply_checkbox_mappings(source_facility, extra_schema, extra_data, facility_name):
    """Sau khi lưu 1 cơ sở: đồng bộ mirror ở (các) loại đích theo trường checkbox có mapping_target."""
    mapping_fields = _checkbox_mapping_fields(extra_schema)
    if not mapping_fields:
        return
    for f in mapping_fields:
        key = f.get("key")
        target_type = (f.get("mapping_target") or "").strip()
        if not key or not target_type:
            continue
        target_rows = frappe.db.sql(
            '''
            SELECT name, COALESCE(allow_mapping, 0) AS allow_mapping
            FROM "tabDP Facility Type" WHERE name = %(n)s
            ''',
            {"n": target_type}, as_dict=True,
        )
        if not target_rows or not cint(target_rows[0].get("allow_mapping")):
            continue
        checked = bool((extra_data or {}).get(key))
        try:
            if checked:
                _upsert_mirror_facility(
                    target_type, source_facility, facility_name, key,
                    f.get("mapping_fields") or [], extra_data,
                )
            else:
                _deactivate_mirror_facility(target_type, source_facility)
        except Exception as e:
            frappe.log_error(f"_apply_checkbox_mappings: {e}", "DP CheckboxMapping")
    frappe.db.commit()


def _deactivate_all_mirrors_of(source_facility):
    """Cơ sở nguồn bị xóa → ngừng hoạt động mọi mirror đã tạo từ cơ sở đó (ở mọi loại đích)."""
    try:
        rows = frappe.db.sql(
            '''
            SELECT name FROM "tabDP Facility"
            WHERE extra_data->>%(k)s = %(src)s AND is_active = 1
            ''',
            {"k": _MIRROR_SOURCE_KEY, "src": source_facility},
            as_dict=True,
        )
        if not rows:
            return
        now = _now()
        user = frappe.session.user
        for r in rows:
            frappe.db.sql(
                '''
                UPDATE "tabDP Facility" SET is_active=0, modified=%(now)s, modified_by=%(user)s
                WHERE name=%(name)s
                ''',
                {"now": now, "user": user, "name": r["name"]},
            )
        frappe.db.commit()
    except Exception as e:
        frappe.log_error(f"_deactivate_all_mirrors_of: {e}", "DP CheckboxMapping")


@frappe.whitelist(methods=["POST"])
def save_facility(data):
    _require_auth()
    if isinstance(data, str):
        data = json.loads(data)

    facility_name = (data.get("facility_name") or "").strip()
    facility_type = (data.get("facility_type") or "").strip()
    _validate_facility_base_fields(data)

    ft_rows = frappe.db.sql(
        'SELECT name, sector, type_name, COALESCE(NULLIF(entity_kind, \'\'), \'co_so\') AS entity_kind FROM "tabDP Facility Type" WHERE name = %(ft)s',
        {"ft": facility_type}, as_dict=True
    )
    if not facility_type or not ft_rows:
        frappe.throw("Loại cơ sở không hợp lệ")
    facility_sector = ft_rows[0].get("sector") or ""
    facility_type_label = ft_rows[0].get("type_name") or facility_type
    entity_kind = ft_rows[0].get("entity_kind") or "co_so"
    entity_label = "Đối tượng" if entity_kind == "doi_tuong" else "Cơ sở"

    name = data.get("name")
    exists = name and frappe.db.sql(
        'SELECT name FROM "tabDP Facility" WHERE name = %(name)s',
        {"name": name}, as_dict=True
    )
    if exists:
        require_facility_main_edit(name)
    elif is_facility_scoped(frappe.session.user, facility_sector):
        frappe.local.response.http_status_code = 403
        frappe.throw("Bạn không có quyền tạo cơ sở mới", frappe.PermissionError)
    else:
        require_sector_perm(facility_sector, "edit")

    if _duplicate_facility_name_forbidden(facility_type):
        name_dup = _facility_name_type_taken(
            facility_type, facility_name, exclude_name=name if exists else None,
        )
        if name_dup:
            type_kind_label = "loại đối tượng" if entity_kind == "doi_tuong" else "loại cơ sở"
            frappe.throw(
                f"{entity_label} «{facility_name}» ({type_kind_label} «{facility_type_label}») đã tồn tại. "
                "Vui lòng chọn tên khác hoặc chọn loại khác.",
                frappe.DuplicateEntryError,
            )

    extra_data = data.get("extra_data", {})
    if not isinstance(extra_data, dict):
        extra_data = {}

    extra_schema = []
    ft_schema_rows = frappe.db.sql(
        'SELECT extra_schema FROM "tabDP Facility Type" WHERE name = %(ft)s',
        {"ft": facility_type}, as_dict=True,
    )
    if ft_schema_rows:
        extra_schema = _parse_json(ft_schema_rows[0].get("extra_schema"), [])
        validate_dynamic_fields(extra_data, extra_schema, is_active=_is_schema_item_active)
        _validate_extra_data_year_ranges(extra_data, extra_schema)
        _validate_extra_data_dates(extra_data, extra_schema)
        old_extra = {}
        if exists:
            old_row = frappe.db.sql(
                'SELECT extra_data FROM "tabDP Facility" WHERE name = %(name)s',
                {"name": name}, as_dict=True,
            )
            if old_row:
                old_extra = _parse_json(old_row[0].get("extra_data"), {})
        _validate_extra_data_status(
            extra_data, extra_schema, frappe.session.user, name if exists else None, facility_sector, old_extra,
        )
        extra_data = _apply_count_facility_to_extra_data(
            extra_data, extra_schema, name if exists else None,
        )

    license_images = data.get("license_images", [])
    if not isinstance(license_images, list):
        license_images = []

    now = _now()
    user = frappe.session.user

    def _float_or_none(v):
        try:
            return None if _is_blank_value(v) else float(v)
        except (ValueError, TypeError):
            return None

    def _float_or_zero(v):
        # latitude/longitude/altitude: NOT NULL DEFAULT 0 trong DB — không gửi NULL.
        n = _float_or_none(v)
        return 0.0 if n is None else n

    def _json_or_none(v):
        # Cột kiểu json không nhận chuỗi rỗng; chuẩn hoá về NULL khi rỗng.
        if _is_blank_value(v):
            return None
        if isinstance(v, (dict, list)):
            return json.dumps(v, ensure_ascii=False)
        return v

    def _text_or_none(v):
        return None if _is_blank_value(v) else v

    params = {
        "facility_name": facility_name,
        "facility_type": facility_type,
        "address": data.get("address") or "",
        "ward": data.get("ward") or "",
        "phone": data.get("phone") or "",
        "email": data.get("email") or "",
        "website": data.get("website") or "",
        "manager_name": data.get("manager_name") or "",
        "license_ref": data.get("license_ref") or "",
        "license_date": data.get("license_date") or None,
        "issued_by": data.get("issued_by") or "",
        "is_active": int(data.get("is_active", 1)),
        "latitude": _float_or_zero(data.get("latitude")),
        "longitude": _float_or_zero(data.get("longitude")),
        "altitude": _float_or_zero(data.get("altitude")),
        "cesium_color": data.get("cesium_color") or "#F44336",
        "cesium_label": data.get("cesium_label") or "",
        "cesium_model_url": data.get("cesium_model_url") or "",
        # Cột json: rỗng → NULL (Postgres không nhận '' cho kiểu json)
        "model_3d_properties": _json_or_none(data.get("model_3d_properties")),
        # Vùng bao GeoJSON (cột text): rỗng → NULL
        "polygon_geojson": _text_or_none(_json_or_none(data.get("polygon_geojson"))),
        "extra_data": json.dumps(extra_data, ensure_ascii=False),
        "license_images": json.dumps(license_images, ensure_ascii=False),
        "now": now,
        "user": user,
    }

    if exists:
        old_row = frappe.db.sql(
            '''
            SELECT facility_name, facility_type, address, ward, phone, email,
                   manager_name, is_active
            FROM "tabDP Facility" WHERE name = %(name)s
            ''',
            {"name": name},
            as_dict=True,
        )
        frappe.db.sql(
            """
            UPDATE "tabDP Facility"
            SET facility_name=%(facility_name)s, facility_type=%(facility_type)s,
                address=%(address)s, ward=%(ward)s, phone=%(phone)s, email=%(email)s,
                website=%(website)s, manager_name=%(manager_name)s,
                license_ref=%(license_ref)s, license_date=%(license_date)s,
                issued_by=%(issued_by)s, is_active=%(is_active)s,
                latitude=%(latitude)s, longitude=%(longitude)s, altitude=%(altitude)s,
                cesium_color=%(cesium_color)s, cesium_label=%(cesium_label)s,
                cesium_model_url=%(cesium_model_url)s,
                model_3d_properties=%(model_3d_properties)s,
                polygon_geojson=%(polygon_geojson)s,
                extra_data=%(extra_data)s, license_images=%(license_images)s,
                modified=%(now)s, modified_by=%(user)s
            WHERE name=%(name)s
            """,
            {**params, "name": name},
        )
        frappe.db.commit()
        changes = diff_fields(
            old_row[0] if old_row else {},
            {
                "facility_name": facility_name,
                "facility_type": facility_type,
                "address": params["address"],
                "ward": params["ward"],
                "phone": params["phone"],
                "email": params["email"],
                "manager_name": params["manager_name"],
                "is_active": params["is_active"],
            },
            [
                ("facility_name", "Tên cơ sở"),
                ("facility_type", "Loại cơ sở"),
                ("address", "Địa chỉ"),
                ("ward", "Phường/Xã"),
                ("phone", "Điện thoại"),
                ("email", "Email"),
                ("manager_name", "Người quản lý"),
                ("is_active", "Trạng thái"),
            ],
        )
        log_system_action(
            action="Update",
            entity_type="facility",
            entity_id=name,
            entity_label=facility_name,
            sector_key=facility_sector,
            description=f"Cập nhật cơ sở «{facility_name}»",
            changes=changes,
        )
        _apply_checkbox_mappings(name, extra_schema, extra_data, facility_name)
        return {"name": name, "action": "updated"}
    else:
        new_name = _new_name("DP-F")
        frappe.db.sql(
            """
            INSERT INTO "tabDP Facility"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               facility_name, facility_type, address, ward, phone, email, website,
               manager_name, license_ref, license_date, issued_by, is_active,
               latitude, longitude, altitude, cesium_color, cesium_label,
               cesium_model_url, model_3d_properties, polygon_geojson,
               extra_data, license_images)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
               %(facility_name)s, %(facility_type)s, %(address)s, %(ward)s,
               %(phone)s, %(email)s, %(website)s, %(manager_name)s,
               %(license_ref)s, %(license_date)s, %(issued_by)s, %(is_active)s,
               %(latitude)s, %(longitude)s, %(altitude)s, %(cesium_color)s, %(cesium_label)s,
               %(cesium_model_url)s, %(model_3d_properties)s, %(polygon_geojson)s,
               %(extra_data)s, %(license_images)s)
            """,
            {**params, "name": new_name},
        )
        _refresh_count_facility_extra_data(new_name)
        _refresh_dependent_count_facility_extra_data(new_name)
        frappe.db.commit()
        log_system_action(
            action="Create",
            entity_type="facility",
            entity_id=new_name,
            entity_label=facility_name,
            sector_key=facility_sector,
            description=f"Tạo cơ sở «{facility_name}»",
        )
        _apply_checkbox_mappings(new_name, extra_schema, extra_data, facility_name)
        return {"name": new_name, "action": "created"}


@frappe.whitelist(methods=["POST"])
def delete_facility(name):
    _require_auth()
    exists = frappe.db.sql(
        'SELECT name, facility_name FROM "tabDP Facility" WHERE name = %(name)s',
        {"name": name}, as_dict=True
    )
    if not exists:
        frappe.throw("Không tìm thấy cơ sở")
    fac_row = exists[0]
    sector = sector_of_facility(name) or ""
    if is_facility_scoped(frappe.session.user, sector):
        frappe.local.response.http_status_code = 403
        frappe.throw("Bạn không có quyền xóa cơ sở", frappe.PermissionError)
    require_facility_main_edit(name)
    _refresh_dependent_count_facility_extra_data(name)
    _deactivate_all_mirrors_of(name)
    frappe.db.sql('DELETE FROM "tabDP Facility User" WHERE facility = %(name)s', {"name": name})
    frappe.db.sql('DELETE FROM "tabDP Facility Sub Row" WHERE facility = %(name)s', {"name": name})
    frappe.db.sql('DELETE FROM "tabDP Facility" WHERE name = %(name)s', {"name": name})
    frappe.db.commit()
    log_system_action(
        action="Delete",
        entity_type="facility",
        entity_id=name,
        entity_label=fac_row.get("facility_name") or name,
        sector_key=sector,
        description=f"Xóa cơ sở «{fac_row.get('facility_name') or name}»",
    )
    return {"ok": True}


# ─── FACILITY SUB ROWS ─────────────────────────────────────────────────────

def fetch_sub_rows_core(facility, sub_table_key, limit=100, offset=0, skip_perms=False):
    exists = frappe.db.sql(
        'SELECT name FROM "tabDP Facility" WHERE name = %(name)s',
        {"name": facility}, as_dict=True
    )
    if not exists:
        frappe.throw("Không tìm thấy cơ sở")
    if not skip_perms:
        require_facility_access(facility, "view")
    capped_limit = min(max(int(limit or 100), 1), 5000)
    capped_offset = max(int(offset or 0), 0)
    rows = frappe.db.sql(
        """
        SELECT name, facility, sub_table_key, row_data, creation, modified
        FROM "tabDP Facility Sub Row"
        WHERE facility = %(facility)s AND sub_table_key = %(key)s
        ORDER BY creation ASC
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        {"facility": facility, "key": sub_table_key,
         "limit": capped_limit, "offset": capped_offset},
        as_dict=True,
    )
    total_row = frappe.db.sql(
        """
        SELECT COUNT(*) AS cnt FROM "tabDP Facility Sub Row"
        WHERE facility = %(facility)s AND sub_table_key = %(key)s
        """,
        {"facility": facility, "key": sub_table_key}, as_dict=True,
    )
    total = total_row[0]["cnt"] if total_row else 0
    for r in rows:
        r["row_data"] = _parse_json(r.get("row_data"), {})
    return {"data": rows, "total": total}


@frappe.whitelist()
def list_sub_rows(facility, sub_table_key, limit=100, offset=0):
    _require_auth()
    return fetch_sub_rows_core(facility, sub_table_key, limit, offset, skip_perms=False)


@frappe.whitelist()
def list_sub_rows_for_type(facility_type, sub_table_key, limit=5000, offset=0, facility=None):
    """Lấy toàn bộ dòng bảng con (cấp 1) của mọi cơ sở thuộc loại — 1 truy vấn, dùng cho export."""
    _require_auth()

    if not isinstance(facility_type, str):
        frappe.throw("facility_type không hợp lệ", frappe.ValidationError)
    facility_type = facility_type.strip()
    if not facility_type:
        frappe.throw("facility_type không được trống", frappe.ValidationError)

    if not isinstance(sub_table_key, str):
        frappe.throw("sub_table_key không hợp lệ", frappe.ValidationError)
    sub_table_key = sub_table_key.strip()
    if "::" in sub_table_key:
        frappe.throw(
            "API này chỉ dùng cho bảng con cấp 1 — bảng lồng dùng list_nested_sub_rows",
            frappe.ValidationError,
        )
    validate_field_key(sub_table_key, "sub_table_key")

    limit = max(1, min(cint(limit) or 5000, 10000))
    offset = max(0, cint(offset) or 0)

    if not frappe.db.exists("DP Facility Type", facility_type):
        return {"data": [], "total": 0}

    sec = sector_of_facility_type(facility_type)
    if sec and not has_sector_perm(sec, "view"):
        return {"data": [], "total": 0}

    where = [
        "f.facility_type = %(ft)s",
        "sr.sub_table_key = %(key)s",
    ]
    params = {
        "ft": facility_type,
        "key": sub_table_key,
        "limit": limit,
        "offset": offset,
    }
    if facility:
        if not frappe.db.exists("DP Facility", facility):
            return {"data": [], "total": 0}
        require_facility_access(facility, "view")
        where.append("sr.facility = %(facility)s")
        params["facility"] = facility
    append_facility_scope_clause(where, params, column="f.name", sector_key=sec)
    where_clause = " AND ".join(where)

    rows = frappe.db.sql(
        f"""
        SELECT sr.name, sr.facility, sr.sub_table_key, sr.row_data, sr.creation, sr.modified
        FROM "tabDP Facility Sub Row" sr
        JOIN "tabDP Facility" f ON f.name = sr.facility
        WHERE {where_clause}
        ORDER BY f.facility_name, sr.creation ASC
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        params,
        as_dict=True,
    )
    total_row = frappe.db.sql(
        f"""
        SELECT COUNT(*) AS cnt
        FROM "tabDP Facility Sub Row" sr
        JOIN "tabDP Facility" f ON f.name = sr.facility
        WHERE {where_clause}
        """,
        params,
        as_dict=True,
    )
    total = total_row[0]["cnt"] if total_row else 0
    for r in rows:
        r["row_data"] = _parse_json(r.get("row_data"), {})
    return {"data": rows, "total": total}

@frappe.whitelist()
def list_nested_sub_rows(facility_type, child_key, sector=None, search=None,
                         limit=50, offset=0):
    """
    Liệt kê TỔNG HỢP các dòng bảng con lồng (vd 'thu_phi_co_dinh') của MỌI cơ sở
    thuộc 1 loại — bằng 1 truy vấn SQL duy nhất (thay vì duyệt từng cơ sở/dòng cha).

    Khoá lồng có dạng: <parentSubKey>::<parentRowName>::<child_key>
    → lọc theo hậu tố '::child_key', JOIN lấy nhãn dòng cha + tên cơ sở.
    """
    _require_auth()
    return fetch_nested_sub_rows_core(facility_type, child_key, sector, search, limit, offset, skip_perms=False)


def fetch_nested_sub_rows_core(facility_type, child_key, sector=None, search=None, limit=50, offset=0, skip_perms=False):
    limit = max(1, min(int(limit), 5000))
    offset = max(0, int(offset))

    where = ['sr.sub_table_key LIKE %(suffix)s']
    params = {"suffix": f"%::{child_key}", "limit": limit, "offset": offset}

    # Giới hạn theo các cơ sở thuộc facility_type (và quyền sector)
    where.append('f.facility_type = %(ft)s')
    params["ft"] = facility_type
    sec = sector or sector_of_facility_type(facility_type)
    if not skip_perms:
        if sec and not has_sector_perm(sec, "view"):
            return {"data": [], "total": 0}

    if search:
        where.append('sr.row_data::text ILIKE %(search)s')
        params["search"] = f"%{search}%"

    if not skip_perms:
        append_facility_scope_clause(where, params, column="f.name", sector_key=sec)

    where_clause = " AND ".join(where)
    rows = frappe.db.sql(
        f"""
        SELECT sr.name, sr.facility, sr.sub_table_key, sr.row_data,
               f.facility_name AS facility_label,
               parent.row_data AS parent_row_data
        FROM "tabDP Facility Sub Row" sr
        JOIN "tabDP Facility" f ON f.name = sr.facility
        LEFT JOIN "tabDP Facility Sub Row" parent
               ON parent.name = split_part(sr.sub_table_key, '::', 2)
        WHERE {where_clause}
        ORDER BY f.facility_name, sr.creation
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        params, as_dict=True,
    )
    total = frappe.db.sql(
        f"""
        SELECT COUNT(*) AS cnt
        FROM "tabDP Facility Sub Row" sr
        JOIN "tabDP Facility" f ON f.name = sr.facility
        WHERE {where_clause}
        """,
        params, as_dict=True,
    )[0]["cnt"]

    for r in rows:
        r["row_data"] = _parse_json(r.get("row_data"), {})
        pd = _parse_json(r.get("parent_row_data"), {})
        # nhãn dòng cha = giá trị đầu tiên không rỗng
        label = ""
        if isinstance(pd, dict):
            for v in pd.values():
                if v not in (None, ""):
                    label = str(v); break
        r["parent_label"] = label
        r.pop("parent_row_data", None)
    return {"data": rows, "total": total}


@frappe.whitelist(methods=["POST"])
def save_sub_row(data):
    _require_auth()
    if isinstance(data, str):
        data = json.loads(data)

    facility = data.get("facility")
    sub_table_key = data.get("sub_table_key")
    row_data = data.get("row_data", {})

    if not facility or not frappe.db.sql(
        'SELECT name FROM "tabDP Facility" WHERE name = %(name)s',
        {"name": facility}, as_dict=True
    ):
        frappe.throw("Cơ sở không hợp lệ")
    require_facility_access(facility, "view")
    if not sub_table_key:
        frappe.throw("sub_table_key không được trống")
    require_sub_table_edit(facility, sub_table_key)
    # row_data may arrive as JSON string from frontend
    if isinstance(row_data, str):
        row_data = _parse_json(row_data, {})
    if not isinstance(row_data, dict):
        row_data = {}

    ft_rows = frappe.db.sql(
        '''
        SELECT ft.sub_table_schema, ft.sector
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE f.name = %(facility)s
        ''',
        {"facility": facility}, as_dict=True,
    )
    sector = (ft_rows[0].get("sector") if ft_rows else None) or sector_of_facility(facility) or ""

    name = data.get("name")
    exists = name and frappe.db.sql(
        'SELECT name FROM "tabDP Facility Sub Row" WHERE name = %(name)s',
        {"name": name}, as_dict=True
    )
    old_row_data = {}
    if exists:
        old_row = frappe.db.sql(
            'SELECT row_data FROM "tabDP Facility Sub Row" WHERE name = %(name)s',
            {"name": name}, as_dict=True,
        )
        if old_row:
            old_row_data = _parse_json(old_row[0].get("row_data"), {})

    if ft_rows:
        sub_table_schema = _parse_json(ft_rows[0].get("sub_table_schema"), [])
        st_def = _resolve_sub_table_def(sub_table_schema, sub_table_key)
        if st_def:
            cols = st_def.get("columns")
            validate_dynamic_fields(row_data, cols, is_active=_is_schema_item_active)
            _validate_row_data_year_ranges(row_data, cols)
            _validate_row_data_dates(row_data, cols)
            _validate_row_data_status(
                row_data, cols, frappe.session.user, facility, sector, old_row_data,
            )

    now = _now()
    user = frappe.session.user
    row_json = json.dumps(row_data, ensure_ascii=False)

    sector = sector or sector_of_facility(facility) or ""

    if exists:
        old_row = frappe.db.sql(
            'SELECT row_data FROM "tabDP Facility Sub Row" WHERE name = %(name)s',
            {"name": name}, as_dict=True,
        )
        frappe.db.sql(
            """
            UPDATE "tabDP Facility Sub Row"
            SET facility=%(facility)s, sub_table_key=%(key)s, row_data=%(row_data)s,
                modified=%(now)s, modified_by=%(user)s
            WHERE name=%(name)s
            """,
            {"name": name, "facility": facility, "key": sub_table_key,
             "row_data": row_json, "now": now, "user": user},
        )
        frappe.db.commit()
        changes = diff_fields(
            {"row_data": old_row[0].get("row_data") if old_row else None},
            {"row_data": row_json},
            [("row_data", "Dữ liệu")],
        )
        log_system_action(
            action="Update",
            entity_type="sub_row",
            entity_id=name,
            entity_label=sub_table_key,
            sector_key=sector,
            description=f"Cập nhật dòng bảng con «{sub_table_key}» tại cơ sở {facility}",
            changes=changes,
        )
        # Trigger notifications + sync_select khi update
        _trigger_workflow_notifications(
            row_name=name, row_data=row_data, old_row_data=old_row_data,
            facility=facility, sub_table_key=sub_table_key, sector=sector,
            actor=user, is_new=False,
        )
        if ft_rows:
            _apply_sync_select(
                row_data, old_row_data,
                _parse_json(ft_rows[0].get("sub_table_schema"), []),
                facility, name,
            )
        _refresh_dependent_count_facility_extra_data(facility)
        frappe.db.commit()
        return {"name": name, "action": "updated"}
    else:
        new_name = _new_name("DP-SR")
        frappe.db.sql(
            """
            INSERT INTO "tabDP Facility Sub Row"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               facility, sub_table_key, row_data)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
               %(facility)s, %(key)s, %(row_data)s)
            """,
            {"name": new_name, "now": now, "user": user,
             "facility": facility, "key": sub_table_key, "row_data": row_json},
        )
        frappe.db.commit()
        log_system_action(
            action="Create",
            entity_type="sub_row",
            entity_id=new_name,
            entity_label=sub_table_key,
            sector_key=sector,
            description=f"Thêm dòng bảng con «{sub_table_key}» tại cơ sở {facility}",
        )
        # Trigger notifications + sync_select khi tạo mới
        _trigger_workflow_notifications(
            row_name=new_name, row_data=row_data, old_row_data={},
            facility=facility, sub_table_key=sub_table_key, sector=sector,
            actor=user, is_new=True,
        )
        if ft_rows:
            _apply_sync_select(
                row_data, {},
                _parse_json(ft_rows[0].get("sub_table_schema"), []),
                facility, new_name,
            )
        _refresh_dependent_count_facility_extra_data(facility)
        frappe.db.commit()
        return {"name": new_name, "action": "created"}


@frappe.whitelist(methods=["POST"])
def delete_sub_row(name):
    _require_auth()
    if not (isinstance(name, str) and name.strip()):
        frappe.throw("Thiếu mã dòng cần xóa")
    name = name.strip()
    exists = frappe.db.sql(
        'SELECT name, facility, sub_table_key FROM "tabDP Facility Sub Row" WHERE name = %(name)s',
        {"name": name}, as_dict=True
    )
    if not exists:
        return {"ok": True, "already_deleted": True}
    row = exists[0]
    sub_table_key = (row.get("sub_table_key") or "").strip()
    facility_name = row.get("facility")
    require_sub_table_edit(facility_name, sub_table_key)
    sector = sector_of_facility(facility_name) or ""
    _delete_nested_sub_rows(facility_name, sub_table_key, name)
    frappe.db.sql('DELETE FROM "tabDP Facility Sub Row" WHERE name = %(name)s', {"name": name})
    _refresh_dependent_count_facility_extra_data(facility_name)
    frappe.db.commit()
    try:
        log_system_action(
            action="Delete",
            entity_type="sub_row",
            entity_id=name,
            entity_label=sub_table_key or name,
            sector_key=sector,
            description=f"Xóa dòng bảng con «{sub_table_key}» tại cơ sở {facility_name}",
        )
        frappe.db.commit()
    except Exception:
        pass
    return {"ok": True}


# ─── STATS (read-only, dùng cho dashboard) ────────────────────────────────


def _query_facility_stats(sector=None, created_before=None, skip_perms=False):
    """Thống kê cơ sở theo loại — dùng chung cho get_facility_stats và get_overview_dashboard."""
    where = "1=1"
    params = {}
    if sector:
        where = "ft.sector = %(sector)s"
        params["sector"] = sector
    elif not skip_perms and not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return []
        where = "ft.sector = ANY(%(allowed)s::text[])"
        params["allowed"] = pg_array_literal(allowed)
    scope_where: list[str] = []
    if not skip_perms:
        append_facility_scope_clause(
            scope_where, params, column="f.name", sector_key=sector,
        )
    if scope_where:
        where = f"({where}) AND {' AND '.join(scope_where)}"

    created_join = ""
    if created_before is not None:
        params["created_before"] = created_before
        created_join = " AND f.creation < %(created_before)s"

    ensure_facility_type_entity_kind_column()
    return frappe.db.sql(
        f"""
        SELECT ft.sector AS sector_key, ft.name AS facility_type, ft.type_name, ft.icon, ft.color,
               COALESCE(NULLIF(ft.entity_kind, ''), 'co_so') AS entity_kind,
               COUNT(f.name) AS count
        FROM "tabDP Facility Type" ft
        LEFT JOIN "tabDP Facility" f
          ON f.facility_type = ft.name AND f.is_active = 1{created_join}
        WHERE {where}
        GROUP BY ft.sector, ft.name, ft.type_name, ft.icon, ft.color,
                 COALESCE(NULLIF(ft.entity_kind, ''), 'co_so')
        ORDER BY ft.sector, ft.type_name
        """,
        params,
        as_dict=True,
    )


def _facility_has_map_location_sql(alias: str = "f") -> str:
    """Cơ sở đã gắn vị trí thật: điểm khác (0,0) hoặc có polygon_geojson hợp lệ."""
    a = alias
    return f"""(
        ({a}.latitude IS NOT NULL AND {a}.longitude IS NOT NULL
         AND NOT ({a}.latitude = 0 AND {a}.longitude = 0))
        OR (
            {a}.polygon_geojson IS NOT NULL
            AND BTRIM({a}.polygon_geojson) NOT IN ('', '{{}}', 'null')
        )
    )"""


def _query_mapped_facility_count(sector=None, created_before=None):
    """Đếm cơ sở có tọa độ GIS."""
    where = ["f.is_active = 1", _facility_has_map_location_sql("f")]
    params = {}
    if sector:
        where.append("ft.sector = %(sector)s")
        params["sector"] = sector
    elif not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return 0
        where.append("ft.sector = ANY(%(allowed)s::text[])")
        params["allowed"] = pg_array_literal(allowed)
    if created_before is not None:
        where.append("f.creation < %(created_before)s")
        params["created_before"] = created_before
    scope_where: list[str] = []
    append_facility_scope_clause(
        scope_where, params, column="f.name", sector_key=sector,
    )
    if scope_where:
        where.extend(scope_where)

    row = frappe.db.sql(
        f"""
        SELECT COUNT(f.name) AS cnt
        FROM "tabDP Facility" f
        INNER JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE {' AND '.join(where)}
        """,
        params,
        as_dict=True,
    )
    return int(row[0]["cnt"]) if row else 0


def _current_month_start():
    """Mốc 00:00 ngày đầu tháng — baseline so sánh MoM trên KPI."""
    day = get_first_day(getdate())
    return datetime.combine(day, datetime.min.time())


def _build_overview_payload(sector_rows, created_before=None, skip_perms=False):
    """Gom KPI + thống kê theo lĩnh vực; created_before = snapshot đầu tháng."""
    from .facility_insights import enrich_types_with_card_metrics

    stats_by_sector: dict[str, list] = {}
    for s in sector_rows:
        sk = s["sector_key"]
        if not skip_perms and not has_sector_perm(sk, "view"):
            continue
        types = [
            {
                "type_name": r["type_name"],
                "icon": r.get("icon"),
                "color": r.get("color"),
                "entity_kind": r.get("entity_kind") or "co_so",
                "count": int(r.get("count") or 0),
            }
            for r in _query_facility_stats(sk, created_before=created_before, skip_perms=skip_perms)
        ]
        stats_by_sector[sk] = types

    sectors_out = []
    total_facilities = 0
    total_co_so = 0
    total_doi_tuong = 0
    facility_type_count = 0
    mapped_facilities = 0

    for s in sector_rows:
        sk = s["sector_key"]
        if not skip_perms and not has_sector_perm(sk, "view"):
            continue
        types = enrich_types_with_card_metrics(stats_by_sector.get(sk, []), sk)
        active_types = [t for t in types if t["count"] > 0]
        sector_total = sum(t["count"] for t in types)
        total_facilities += sector_total
        for t in types:
            if (t.get("entity_kind") or "co_so") == "doi_tuong":
                total_doi_tuong += t["count"]
            else:
                total_co_so += t["count"]
        facility_type_count += len(active_types)
        sectors_out.append(
            {
                "sector_key": sk,
                "sector_name": s["sector_name"],
                "icon": s.get("icon"),
                "color": s.get("color"),
                "total": sector_total,
                "types": types,
            }
        )

    for s in sector_rows:
        sk = s["sector_key"]
        if has_sector_perm(sk, "view"):
            mapped_facilities += _query_mapped_facility_count(
                sk, created_before=created_before,
            )

    return {
        "summary": {
            "total_facilities": total_facilities,
            "total_co_so": total_co_so,
            "total_doi_tuong": total_doi_tuong,
            "sector_count": len(sectors_out),
            "mapped_facilities": mapped_facilities,
            "facility_type_count": facility_type_count,
        },
        "sectors": sectors_out,
    }


def _query_dashboard_chart_count(created_before=None):
    """Số biểu đồ dashboard — dùng cho KPI MoM."""
    params = {}
    where = "1=1"
    if created_before is not None:
        where = "creation < %(created_before)s"
        params["created_before"] = created_before
    row = frappe.db.sql(
        f'SELECT COUNT(*) AS cnt FROM "tabDP Dashboard Chart" WHERE {where}',
        params,
        as_dict=True,
    )
    return int(row[0]["cnt"]) if row else 0


@frappe.whitelist()
def fetch_facility_stats_core(sector=None, skip_perms=False):
    if not skip_perms:
        if sector and not has_sector_perm(sector, "view"):
            return []

    def _row(r):
        return {
            "sector_key": r.get("sector_key"),
            "facility_type": r.get("facility_type"),
            "type_name": r["type_name"],
            "icon": r.get("icon"),
            "color": r.get("color"),
            "count": int(r.get("count") or 0),
        }

    rows = _query_facility_stats(sector, skip_perms=skip_perms)
    return [_row(r) for r in rows]


@frappe.whitelist()
def get_facility_stats(sector=None):
    _require_auth()
    return fetch_facility_stats_core(sector, skip_perms=False)


def fetch_overview_dashboard_core(skip_perms=False):
    if not skip_perms:
        require_ward_overview_access()

    if skip_perms or is_dp_admin():
        sector_rows = frappe.db.sql(
            """
            SELECT s.sector_key, s.sector_name, s.icon, s.color, s.order_idx
            FROM "tabDP Sector" s
            WHERE COALESCE(s.is_active, 1) = 1
            ORDER BY s.order_idx ASC, s.sector_name ASC
            """,
            as_dict=True,
        )
    else:
        allowed = sector_level_sector_keys()
        if not allowed:
            return {
                "summary": {
                    "total_facilities": 0,
                    "total_co_so": 0,
                    "total_doi_tuong": 0,
                    "sector_count": 0,
                    "mapped_facilities": 0,
                    "facility_type_count": 0,
                },
                "sectors": [],
                "monthly_trend": [],
            }
        sector_rows = frappe.db.sql(
            """
            SELECT s.sector_key, s.sector_name, s.icon, s.color, s.order_idx
            FROM "tabDP Sector" s
            WHERE s.sector_key = ANY(%(allowed)s::text[])
              AND COALESCE(s.is_active, 1) = 1
            ORDER BY s.order_idx ASC, s.sector_name ASC
            """,
            {"allowed": pg_array_literal(allowed)},
            as_dict=True,
        )

    month_start = _current_month_start()
    current = _build_overview_payload(sector_rows, skip_perms=skip_perms)
    baseline = _build_overview_payload(sector_rows, created_before=month_start, skip_perms=skip_perms)
    chart_count = _query_dashboard_chart_count()
    chart_count_baseline = _query_dashboard_chart_count(created_before=month_start)

    return {
        **current,
        "chart_count": chart_count,
        "monthly_trend": _query_facility_monthly_trend(12, skip_perms=skip_perms),
        "mom": {
            "compare_label": "so với đầu tháng",
            "baseline_at": month_start.isoformat(),
            "summary": baseline["summary"],
            "sectors": baseline["sectors"],
            "chart_count": chart_count_baseline,
        },
    }


@frappe.whitelist()
def get_overview_dashboard():
    """Dashboard tổng quan cho lãnh đạo — gom KPI + thống kê theo lĩnh vực trong một lần gọi."""
    _require_auth()
    return fetch_overview_dashboard_core(skip_perms=False)


def _shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    """Dời tháng theo delta (âm/dương), trả (year, month)."""
    idx = year * 12 + (month - 1) + delta
    return idx // 12, idx % 12 + 1


def _query_facility_monthly_trend(months=12, entity_kind=None, skip_perms=False):
    """Tổng lũy kế cơ sở / đã định vị theo từng tháng — dữ liệu thật từ creation.

    Mỗi điểm = số cơ sở đang active đã được tạo đến hết tháng đó (không nội suy).
    """
    months = max(1, min(cint(months) or 12, 36))
    where = ["f.is_active = 1"]
    params: dict = {}

    if not skip_perms and not is_dp_admin():
        allowed = allowed_sector_keys("view")
        if not allowed:
            return []
        where.append("ft.sector = ANY(%(allowed)s::text[])")
        params["allowed"] = pg_array_literal(allowed)

    if entity_kind in ("co_so", "doi_tuong"):
        ensure_facility_type_entity_kind_column()
        where.append("COALESCE(NULLIF(ft.entity_kind, ''), 'co_so') = %(entity_kind)s")
        params["entity_kind"] = entity_kind

    scope_where: list[str] = []
    if not skip_perms:
        append_facility_scope_clause(scope_where, params, column="f.name")
    if scope_where:
        where.extend(scope_where)

    map_sql = _facility_has_map_location_sql("f")
    rows = frappe.db.sql(
        f"""
        SELECT to_char(date_trunc('month', f.creation), 'YYYY-MM') AS ym,
               COUNT(*)::int AS created,
               COUNT(*) FILTER (WHERE {map_sql})::int AS created_mapped
        FROM "tabDP Facility" f
        INNER JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE {' AND '.join(where)}
        GROUP BY 1
        ORDER BY 1
        """,
        params,
        as_dict=True,
    )
    by_ym = {str(r["ym"]): r for r in rows if r.get("ym")}

    today = getdate()
    month_keys: list[str] = []
    for i in range(months - 1, -1, -1):
        y, m = _shift_month(today.year, today.month, -i)
        month_keys.append(f"{y:04d}-{m:02d}")

    start = month_keys[0]
    total = 0
    mapped = 0
    for ym, r in by_ym.items():
        if ym < start:
            total += int(r.get("created") or 0)
            mapped += int(r.get("created_mapped") or 0)

    series = []
    for ym in month_keys:
        r = by_ym.get(ym)
        if r:
            total += int(r.get("created") or 0)
            mapped += int(r.get("created_mapped") or 0)
        y_str, m_str = ym.split("-")
        series.append(
            {
                "month": f"{m_str}/{y_str}",
                "year_month": ym,
                "facilities": total,
                "mapped": mapped,
            }
        )
    return series


def fetch_facility_monthly_trend_core(months=12, entity_kind=None, skip_perms=False):
    if not skip_perms:
        require_ward_overview_access()
    return _query_facility_monthly_trend(months=months, entity_kind=entity_kind, skip_perms=skip_perms)


@frappe.whitelist()
def get_facility_monthly_trend(months=12, entity_kind=None):
    """API xu hướng 12 tháng — dùng cho biểu đồ báo cáo / dashboard."""
    _require_auth()
    return fetch_facility_monthly_trend_core(months=months, entity_kind=entity_kind, skip_perms=False)


def fetch_spatial_facilities_core(sectors=None, limit=10000, offset=0, skip_perms=False):
    """Return facilities with coordinates for map display."""
    if not skip_perms:
        require_ward_overview_access()
    # Chỉ trả cơ sở CÓ toạ độ thật. Loại NULL và (0,0) — (0,0) là "chưa định vị" (cột mặc
    # định 0.0), nếu trả về sẽ bị vẽ ở Null Island (vịnh Guinea) thay vì Sơn Trà.
    where = [
        "f.is_active = 1",
        _facility_has_map_location_sql("f"),
    ]
    params = {"limit": min(max(int(limit or 10000), 1), 20000), "offset": max(int(offset or 0), 0)}

    # Sectors requested bởi UI (lọc thêm) ∩ sectors user được view
    requested_sectors = None
    if sectors:
        import json as _json
        sector_list = _json.loads(sectors) if isinstance(sectors, str) else sectors
        if isinstance(sector_list, list) and sector_list:
            requested_sectors = sector_list

    if skip_perms or is_dp_admin():
        effective = requested_sectors
    else:
        allowed = set(sector_level_sector_keys())
        if not allowed:
            return []
        effective = list(allowed) if requested_sectors is None else [s for s in requested_sectors if s in allowed]
        if not effective:
            return []

    if effective:
        where.append('ft.sector = ANY(%(sectors)s::text[])')
        params["sectors"] = pg_array_literal(effective)

    where_clause = " AND ".join(where)
    rows = frappe.db.sql(
        f"""
        SELECT
            f.name AS id,
            f.facility_name AS display_name,
            f.address,
            f.latitude,
            f.longitude,
            f.altitude,
            f.cesium_color AS color,
            f.cesium_label,
            f.cesium_model_url,
            f.model_3d_properties,
            f.polygon_geojson,
            f.extra_data,
            ft.sector,
            ft.type_name AS doctype,
            ft.icon,
            ft.color AS type_color
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE {where_clause}
        ORDER BY f.facility_name
        LIMIT %(limit)s OFFSET %(offset)s
        """,
        params,
        as_dict=True,
    )
    # Enrich with sector name + chuẩn hoá JSON (json/jsonb → dict ổn định cho frontend)
    sector_names = {}
    for r in rows:
        if r.get("sector") and r["sector"] not in sector_names:
            sn = frappe.db.sql(
                'SELECT sector_name FROM "tabDP Sector" WHERE sector_key = %(k)s',
                {"k": r["sector"]}, as_dict=True
            )
            sector_names[r["sector"]] = sn[0]["sector_name"] if sn else r["sector"]
        r["sector_name"] = sector_names.get(r.get("sector"), "")
        r["color"] = r.get("color") or r.get("type_color") or "#2196F3"
        r["extra_data"] = _parse_json(r.get("extra_data"), {})
        r["model_3d_properties"] = _parse_json(r.get("model_3d_properties"), {})
    return rows


@frappe.whitelist()
def get_spatial_facilities(sectors=None, limit=10000, offset=0):
    """Return facilities with coordinates for map display."""
    _require_auth()
    return fetch_spatial_facilities_core(sectors=sectors, limit=limit, offset=offset, skip_perms=False)


# ─── Workflow notification trigger ────────────────────────────────────────────

def _trigger_workflow_notifications(
    row_name: str,
    row_data: dict,
    old_row_data: dict,
    facility: str,
    sub_table_key: str,
    sector: str,
    actor: str,
    is_new: bool,
):
    """
    Sau khi save_sub_row commit: kiểm tra các field workflow và gửi thông báo.
    - assign: field thay đổi hoặc được gán mới → thông báo cho người được gán
    - status: thay đổi sang trạng thái đặc biệt → thông báo cho leader
    - acceptance: đợt mới kết quả 'Không đạt' → thông báo cho người được gán
    """
    try:
        # Lấy tên cơ sở để hiển thị
        fac_row = frappe.db.sql(
            'SELECT facility_name FROM "tabDP Facility" WHERE name = %(f)s',
            {"f": facility}, as_dict=True,
        )
        fac_label = fac_row[0]["facility_name"] if fac_row else facility

        # ── 1. assign field ────────────────────────────────────────────────────
        for key, val in row_data.items():
            old_val = old_row_data.get(key)
            if val and val != old_val:
                # Kiểm tra xem key này có phải assign field không
                # (đơn giản: nếu val là email/username hợp lệ trong hệ thống)
                if _is_system_user(str(val)):
                    push_notification(
                        recipient=str(val),
                        title="Bạn có công việc mới được giao",
                        message=f"{actor} đã giao việc cho bạn tại «{fac_label}» — bảng {sub_table_key}",
                        notif_type="assign",
                        ref_name=row_name,
                        ref_label=fac_label,
                        sector_key=sector,
                        facility=facility,
                        sub_table_key=sub_table_key,
                        row_name=row_name,
                        sender=actor,
                        source_app=sector,
                    )

        # ── 2. acceptance field ────────────────────────────────────────────────
        for key, val in row_data.items():
            if not val:
                continue
            try:
                batches = val if isinstance(val, list) else (
                    __import__('json').loads(val) if isinstance(val, str) and val.startswith('[') else None
                )
                if not isinstance(batches, list):
                    continue
                old_batches = old_row_data.get(key, [])
                if isinstance(old_batches, str):
                    try:
                        old_batches = __import__('json').loads(old_batches)
                    except Exception:
                        old_batches = []
                if not isinstance(old_batches, list):
                    old_batches = []

                # Đợt mới thêm vào
                new_count = len(batches) - len(old_batches)
                if new_count > 0:
                    latest = batches[-1]
                    ket_qua = latest.get("ket_qua", "")
                    if ket_qua == "Không đạt":
                        # Thông báo cho người được giao (tìm field assign)
                        assignee = _find_assignee(row_data)
                        if assignee and assignee != actor:
                            push_notification(
                                recipient=assignee,
                                title="Đợt nghiệm thu không đạt",
                                message=f"Đợt {latest.get('dot', '?')} nghiệm thu «{sub_table_key}» tại {fac_label} có kết quả Không đạt",
                                notif_type="acceptance",
                                ref_name=row_name,
                                ref_label=fac_label,
                                sector_key=sector,
                                facility=facility,
                                sub_table_key=sub_table_key,
                                row_name=row_name,
                                sender=actor,
                                source_app=sector,
                            )
            except Exception:
                continue

    except Exception as e:
        frappe.log_error(f"_trigger_workflow_notifications: {e}", "DP Workflow")


def _is_system_user(val: str) -> bool:
    """Kiểm tra nhanh xem val có phải email user trong hệ thống không."""
    if not val or "@" not in val:
        return False
    try:
        row = frappe.db.sql(
            "SELECT name FROM \"tabUser\" WHERE name = %(u)s AND enabled = 1 LIMIT 1",
            {"u": val}, as_dict=True,
        )
        return bool(row)
    except Exception:
        return False


def _find_assignee(row_data: dict) -> str | None:
    """Tìm giá trị assign trong row_data (email user được giao)."""
    for key, val in row_data.items():
        if val and isinstance(val, str) and "@" in val and _is_system_user(val):
            return val
    return None


# ─── sync_select: ghi ngược giá trị vào cột của bảng con khác ─────────────────

def _apply_sync_select(row_data: dict, old_row_data: dict, sub_table_schema: list, facility: str, row_name: str):
    """
    Sau khi lưu row có field sync_select:
    - Tìm tất cả cột kiểu sync_select trong schema bảng con.
    - Với mỗi cột đó: đọc giá trị mới từ row_data, so với old, nếu thay đổi
      thì cập nhật cột link_display_field tại tất cả row của bảng con link_target
      thuộc cùng facility.
    - Không throw error — silent fail để không ảnh hưởng save chính.
    """
    try:
        for st in (sub_table_schema or []):
            cols = st.get("columns") or []
            for col in cols:
                if col.get("field_type") != "sync_select":
                    continue
                col_key = col.get("key", "")
                target_table = col.get("link_target", "")
                target_field = col.get("link_display_field", "")  # cột cần cập nhật ở bảng B
                if not (col_key and target_table and target_field):
                    continue
                new_val = row_data.get(col_key)
                old_val = old_row_data.get(col_key)
                if new_val == old_val or new_val is None:
                    continue
                # Tìm tất cả row của bảng con target thuộc cùng facility
                target_rows = frappe.db.sql(
                    '''
                    SELECT name, row_data FROM "tabDP Facility Sub Row"
                    WHERE facility = %(facility)s AND sub_table_key = %(key)s
                    ''',
                    {"facility": facility, "key": target_table}, as_dict=True,
                )
                now = _now()
                user = frappe.session.user
                for tr in target_rows:
                    td = _parse_json(tr.get("row_data"), {})
                    td[target_field] = new_val
                    frappe.db.sql(
                        '''
                        UPDATE "tabDP Facility Sub Row"
                        SET row_data = %(rd)s, modified = %(now)s, modified_by = %(user)s
                        WHERE name = %(name)s
                        ''',
                        {"rd": json.dumps(td, ensure_ascii=False), "now": now, "user": user, "name": tr["name"]},
                    )
        frappe.db.commit()
    except Exception as e:
        frappe.log_error(f"_apply_sync_select: {e}", "DP SyncSelect")
