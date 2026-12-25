"""Bulk import cơ sở / bảng con — batch INSERT + hàng đợi async cho file lớn."""
from __future__ import annotations

import json
import re
import uuid
from typing import Any, Callable

import frappe

from . import facilities as fac
from ..setup.ensure_schema import (
    ensure_data_provider_schema,
    ensure_facility_provider_columns,
    ensure_import_batch_schema,
)

_VI_CHARS = re.compile(r"[\u00C0-\u1EF9]")

_EN_IMPORT_ERROR_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(r"cannot access local variable", re.I),
        "Lỗi xử lý dữ liệu trên máy chủ. Vui lòng thử lại hoặc liên hệ quản trị viên.",
    ),
    (re.compile(r"^Unauthorized$", re.I), "Vui lòng đăng nhập lại."),
    (re.compile(r"AuthenticationError", re.I), "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."),
    (re.compile(r"PermissionError", re.I), "Bạn không có quyền thực hiện thao tác này."),
    (re.compile(r"DuplicateEntryError", re.I), "Dữ liệu đã tồn tại. Vui lòng kiểm tra lại."),
    (re.compile(r"ValidationError", re.I), "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại."),
    (re.compile(r"value too long for type character varying\((\d+)\)", re.I),
     "Nội dung nhập quá dài. Vui lòng rút ngắn."),
    (re.compile(r"StringDataRightTruncation", re.I), "Nội dung nhập quá dài. Vui lòng rút ngắn."),
    (re.compile(r"null value in column", re.I), "Vui lòng điền đầy đủ các trường bắt buộc."),
    (re.compile(r"duplicate key", re.I), "Dữ liệu đã tồn tại. Vui lòng kiểm tra lại."),
    (re.compile(r"Traceback|File \"/", re.I),
     "Lỗi không xác định khi xử lý dòng import. Vui lòng thử lại hoặc liên hệ quản trị viên."),
]


def _strip_import_msg(text: str) -> str:
    return re.sub(r"<[^>]*>", "", text or "").strip()


def _localize_import_error(exc: BaseException) -> str:
    """Chuẩn hóa thông báo lỗi import — luôn trả tiếng Việt cho UI."""
    msg = _strip_import_msg(str(exc))
    if not msg:
        return "Lỗi không xác định"

    if _VI_CHARS.search(msg):
        return msg

    for pattern, vi in _EN_IMPORT_ERROR_PATTERNS:
        if pattern.search(msg):
            return vi

    if isinstance(exc, frappe.PermissionError):
        return "Bạn không có quyền thực hiện thao tác này."
    if isinstance(exc, frappe.AuthenticationError):
        return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."
    if isinstance(exc, frappe.ValidationError):
        return "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại."
    if isinstance(exc, frappe.DuplicateEntryError):
        return "Dữ liệu đã tồn tại. Vui lòng kiểm tra lại."

    if re.search(r"[a-zA-Z]", msg):
        return "Lỗi không xác định khi xử lý dòng import. Vui lòng thử lại hoặc liên hệ quản trị viên."

    return msg

ASYNC_THRESHOLD = 5000
BATCH_SIZE = 500
# Chunk cho bulk lookup trùng tên / context (tránh SQL param quá lớn)
LOOKUP_CHUNK = 2000

# ─── Metadata lô nhập (Đơn vị cung cấp / Kỳ báo cáo / Phạm vi chia sẻ / Chế độ nhập) ──

SHARE_SCOPE_DEFAULT = "system"
VALID_SHARE_SCOPES = {"system", "cross_block", "unit_internal", "restricted"}
SHARE_SCOPE_LABELS = {
    "system": "Toàn hệ thống",
    "cross_block": "Chia sẻ liên khối",
    "unit_internal": "Nội bộ đơn vị",
    "restricted": "Hạn chế",
}

IMPORT_MODE_DEFAULT = "overwrite"
VALID_IMPORT_MODES = {"add", "overwrite"}
IMPORT_MODE_LABELS = {
    "add": "Thêm mới",
    "overwrite": "Ghi đè toàn bộ",
}

REPORT_PERIOD_RE = re.compile(r"^\d{4}-Q[1-4]$")


def normalize_share_scope(value: str | None) -> str:
    v = (value or "").strip().lower()
    return v if v in VALID_SHARE_SCOPES else SHARE_SCOPE_DEFAULT


def normalize_import_mode(value: str | None) -> str:
    v = (value or "").strip().lower()
    return v if v in VALID_IMPORT_MODES else IMPORT_MODE_DEFAULT


def normalize_report_period(value: str | None) -> str:
    v = (value or "").strip().upper().replace(" ", "")
    return v if REPORT_PERIOD_RE.match(v) else ""


def _resolve_provider_unit(unit_key: str | None) -> tuple[str, str]:
    """Trả (unit_key hợp lệ, unit_name snapshot) — rỗng nếu không tồn tại/không truyền."""
    unit_key = (unit_key or "").strip()
    if not unit_key:
        return "", ""
    rows = frappe.db.sql(
        'SELECT unit_key, unit_name FROM "tabDP Data Provider" WHERE unit_key = %(k)s',
        {"k": unit_key}, as_dict=True,
    )
    if not rows:
        return "", ""
    return rows[0]["unit_key"], rows[0]["unit_name"]


def _create_import_batch_log(
    *,
    sector: str = "",
    facility_type: str = "",
    provider_unit: str = "",
    provider_unit_label: str = "",
    report_period: str = "",
    share_scope: str = SHARE_SCOPE_DEFAULT,
    import_mode: str = IMPORT_MODE_DEFAULT,
    total_rows: int = 0,
    created_count: int = 0,
    updated_count: int = 0,
    error_count: int = 0,
    status: str = "completed",
) -> None:
    """Ghi 1 dòng nhật ký lô nhập — không throw nếu ghi thất bại (không chặn import)."""
    try:
        now = fac._now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDP Import Batch"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               sector, facility_type, provider_unit, provider_unit_label, report_period,
               share_scope, import_mode, total_rows, created_count, updated_count,
               error_count, status, imported_by)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(user)s, %(user)s, 0, 0,
               %(sector)s, %(facility_type)s, %(provider_unit)s, %(provider_unit_label)s,
               %(report_period)s, %(share_scope)s, %(import_mode)s, %(total_rows)s,
               %(created_count)s, %(updated_count)s, %(error_count)s, %(status)s, %(user)s)
            ''',
            {
                "name": fac._new_name("DP-IB"),
                "now": now,
                "user": frappe.session.user,
                "sector": sector or "",
                "facility_type": facility_type or "",
                "provider_unit": provider_unit or None,
                "provider_unit_label": provider_unit_label or "",
                "report_period": report_period or "",
                "share_scope": share_scope or SHARE_SCOPE_DEFAULT,
                "import_mode": import_mode or IMPORT_MODE_DEFAULT,
                "total_rows": total_rows,
                "created_count": created_count,
                "updated_count": updated_count,
                "error_count": error_count,
                "status": status,
            },
        )
    except Exception:  # noqa: BLE001 — nhật ký lô nhập không được chặn luồng import chính
        frappe.log_error(frappe.get_traceback(), "DP Import Batch Log")
CACHE_PREFIX = "dp_bulk_import:"
CACHE_TTL = 86400


def _cache_key(task_id: str) -> str:
    return f"{CACHE_PREFIX}{task_id}"


def _chunked(items: list, size: int = LOOKUP_CHUNK):
    for i in range(0, len(items), size):
        yield items[i: i + size]


class ImportValidationCache:
    """Pre-fetch loại cơ sở + bản ghi trùng + context — tra cứu O(1) khi validate từng dòng."""

    __slots__ = (
        "facility_types",
        "existing_by_key",
        "facility_contexts",
        "_sector_edit_err",
        "_facility_scoped",
        "_update_perm_err",
    )

    def __init__(self):
        self.facility_types: dict[str, dict] = {}
        # (facility_type, lower_name) → {name, facility_name, extra_data}
        self.existing_by_key: dict[tuple[str, str], dict] = {}
        self.facility_contexts: dict[str, dict | None] = {}
        self._sector_edit_err: dict[str, str | None] = {}
        self._facility_scoped: dict[str, bool] = {}
        self._update_perm_err: dict[str, str | None] = {}

    def get_facility_type(self, facility_type: str) -> dict | None:
        return self.facility_types.get(facility_type)

    def get_existing(self, facility_type: str, facility_name: str) -> dict | None:
        key = (facility_type, (facility_name or "").strip().lower())
        return self.existing_by_key.get(key)

    def get_facility_context(self, facility_name: str) -> dict | None:
        if facility_name in self.facility_contexts:
            return self.facility_contexts[facility_name]
        return None

    def is_facility_scoped(self, sector: str) -> bool:
        if sector not in self._facility_scoped:
            self._facility_scoped[sector] = fac.is_facility_scoped(
                frappe.session.user, sector,
            )
        return self._facility_scoped[sector]

    def sector_edit_error(self, sector: str) -> str | None:
        if sector not in self._sector_edit_err:
            def _perm():
                fac.require_sector_perm(sector, "edit")

            _, err = _run_validated(_perm)
            self._sector_edit_err[sector] = err
        return self._sector_edit_err[sector]

    def update_perm_error(self, facility_name: str) -> str | None:
        if facility_name not in self._update_perm_err:
            def _update_perm():
                fac.require_facility_main_edit(facility_name)

            _, err = _run_validated(_update_perm)
            self._update_perm_err[facility_name] = err
        return self._update_perm_err[facility_name]


def _prefetch_facility_types(cache: ImportValidationCache, type_names: set[str]) -> None:
    missing = [t for t in type_names if t and t not in cache.facility_types]
    if not missing:
        return
    from .permissions import pg_array_literal

    for chunk in _chunked(missing):
        rows = frappe.db.sql(
            '''
            SELECT name, sector, type_name, extra_schema, sub_table_schema,
                   COALESCE(NULLIF(entity_kind, ''), 'co_so') AS entity_kind
            FROM "tabDP Facility Type"
            WHERE name = ANY(%(names)s::text[])
            ''',
            {"names": pg_array_literal(chunk)},
            as_dict=True,
        )
        for row in rows:
            row["extra_schema_parsed"] = fac._parse_json(row.get("extra_schema"), [])
            row["sub_table_schema_parsed"] = fac._parse_json(row.get("sub_table_schema"), [])
            cache.facility_types[row["name"]] = row


def _prefetch_existing_facilities(
    cache: ImportValidationCache,
    pairs: list[tuple[str, str]],
) -> None:
    """Bulk fetch cơ sở đã tồn tại theo (facility_type, lower(facility_name)).

    pairs: [(facility_type, facility_name_raw), ...]
    """
    from .permissions import pg_array_literal

    by_type: dict[str, set[str]] = {}
    for ft, fname in pairs:
        ft = (ft or "").strip()
        fname = (fname or "").strip()
        if not ft or not fname:
            continue
        ft_meta = cache.get_facility_type(ft)
        # Đối tượng được phép trùng tên — bỏ qua lookup DB
        if ft_meta and (ft_meta.get("entity_kind") or "co_so") == "doi_tuong":
            continue
        by_type.setdefault(ft, set()).add(fname.lower())

    for facility_type, names in by_type.items():
        name_list = sorted(names)
        for chunk in _chunked(name_list):
            rows = frappe.db.sql(
                '''
                SELECT name, facility_name, facility_type, extra_data
                FROM "tabDP Facility"
                WHERE facility_type = %(ft)s
                  AND LOWER(TRIM(facility_name)) = ANY(%(names)s::text[])
                ''',
                {"ft": facility_type, "names": pg_array_literal(chunk)},
                as_dict=True,
            )
            for row in rows:
                key = (
                    facility_type,
                    (row.get("facility_name") or "").strip().lower(),
                )
                cache.existing_by_key[key] = {
                    "name": row["name"],
                    "facility_name": row.get("facility_name") or "",
                    "extra_data": fac._parse_json(row.get("extra_data"), {}),
                }


def _prefetch_facility_contexts(
    cache: ImportValidationCache,
    facility_names: set[str],
) -> None:
    from .permissions import pg_array_literal

    missing = [n for n in facility_names if n and n not in cache.facility_contexts]
    if not missing:
        return
    for chunk in _chunked(missing):
        rows = frappe.db.sql(
            '''
            SELECT f.name, f.facility_type, ft.sub_table_schema, ft.sector, ft.extra_schema
            FROM "tabDP Facility" f
            JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
            WHERE f.name = ANY(%(names)s::text[])
            ''',
            {"names": pg_array_literal(chunk)},
            as_dict=True,
        )
        found = {r["name"] for r in rows}
        for row in rows:
            cache.facility_contexts[row["name"]] = row
        for name in chunk:
            if name not in found:
                cache.facility_contexts[name] = None


def _build_facilities_validation_cache(facilities: list[dict]) -> ImportValidationCache:
    cache = ImportValidationCache()
    type_names: set[str] = set()
    pairs: list[tuple[str, str]] = []
    for data in facilities:
        clean = {k: v for k, v in data.items() if not str(k).startswith("_")}
        ft = (clean.get("facility_type") or "").strip()
        fname = (clean.get("facility_name") or "").strip()
        if ft:
            type_names.add(ft)
        if ft and fname:
            pairs.append((ft, fname))
    _prefetch_facility_types(cache, type_names)
    _prefetch_existing_facilities(cache, pairs)
    return cache


def _build_sub_rows_validation_cache(rows: list[dict]) -> ImportValidationCache:
    cache = ImportValidationCache()
    facility_names = {
        (item.get("facility") or "").strip()
        for item in rows
        if (item.get("facility") or "").strip()
    }
    _prefetch_facility_contexts(cache, facility_names)
    # Nạp schema loại cơ sở từ context đã fetch
    type_names = {
        (ctx.get("facility_type") or "").strip()
        for ctx in cache.facility_contexts.values()
        if ctx and (ctx.get("facility_type") or "").strip()
    }
    _prefetch_facility_types(cache, type_names)
    return cache


def _set_job(task_id: str, data: dict) -> None:
    frappe.cache().set_value(_cache_key(task_id), data, expires_in_sec=CACHE_TTL)


def get_job(task_id: str) -> dict | None:
    return frappe.cache().get_value(_cache_key(task_id))


def _create_job(*, total: int, user: str, kind: str) -> str:
    task_id = str(uuid.uuid4())
    _set_job(
        task_id,
        {
            "task_id": task_id,
            "kind": kind,
            "status": "queued",
            "progress": 0,
            "total": total,
            "processed": 0,
            "created": 0,
            "errors": [],
            "message": "Đang chờ xử lý...",
            "user": user,
        },
    )
    return task_id


def _update_job(task_id: str | None, **kwargs) -> None:
    if not task_id:
        return
    current = get_job(task_id) or {}
    current.update(kwargs)
    if "processed" in kwargs and current.get("total"):
        total = max(1, int(current["total"]))
        current["progress"] = min(100, int(current.get("processed", 0) * 100 / total))
    _set_job(task_id, current)


def _run_validated(fn: Callable[[], Any]) -> tuple[Any | None, str | None]:
    try:
        return fn(), None
    except frappe.DuplicateEntryError as exc:
        return None, _localize_import_error(exc)
    except frappe.ValidationError as exc:
        return None, _localize_import_error(exc)
    except frappe.PermissionError as exc:
        return None, _localize_import_error(exc)
    except Exception as exc:  # noqa: BLE001 — gom lỗi theo dòng import
        frappe.log_error(frappe.get_traceback(), "DP Bulk Import")
        return None, _localize_import_error(exc)


def _load_facility_context(
    facility_name: str,
    cache: ImportValidationCache | None = None,
) -> dict | None:
    if cache is not None:
        if facility_name in cache.facility_contexts:
            return cache.facility_contexts[facility_name]
        # Lazy fill nếu thiếu (fallback an toàn)
        _prefetch_facility_contexts(cache, {facility_name})
        return cache.facility_contexts.get(facility_name)

    rows = frappe.db.sql(
        '''
        SELECT f.name, f.facility_type, ft.sub_table_schema, ft.sector, ft.extra_schema
        FROM "tabDP Facility" f
        JOIN "tabDP Facility Type" ft ON ft.name = f.facility_type
        WHERE f.name = %(name)s
        ''',
        {"name": facility_name},
        as_dict=True,
    )
    return rows[0] if rows else None


def _validate_sub_row_item(
    *,
    facility: str,
    sub_table_key: str,
    row_data: dict,
    row_num: int | None = None,
    cache: ImportValidationCache | None = None,
) -> tuple[dict | None, dict | None]:
    """Validate 1 dòng bảng con — trả (prepared_record, error_dict)."""
    facility = (facility or "").strip()
    sub_table_key = (sub_table_key or "").strip()
    if not facility:
        return None, _row_error(row_num, "facility", "Thiếu mã cơ sở")
    if not sub_table_key:
        return None, _row_error(row_num, "sub_table_key", "Mã bảng con không được trống")

    ctx = _load_facility_context(facility, cache=cache)
    if not ctx:
        return None, _row_error(row_num, "facility", "Cơ sở không hợp lệ")

    def _perm_check():
        fac.require_facility_access(facility, "view")
        fac.require_sub_table_edit(facility, sub_table_key)

    _, perm_err = _run_validated(_perm_check)
    if perm_err:
        return None, _row_error(row_num, "facility", perm_err)

    if not isinstance(row_data, dict):
        row_data = {}
    row_data = dict(row_data)

    sector = ctx.get("sector") or fac.sector_of_facility(facility) or ""
    ft_meta = None
    if cache is not None and ctx.get("facility_type"):
        ft_meta = cache.get_facility_type(ctx["facility_type"])
    if ft_meta and "sub_table_schema_parsed" in ft_meta:
        sub_table_schema = ft_meta["sub_table_schema_parsed"]
    else:
        sub_table_schema = fac._parse_json(ctx.get("sub_table_schema"), [])
    st_def = fac._resolve_sub_table_def(sub_table_schema, sub_table_key)
    cols = (st_def or {}).get("columns") or []

    def _validate_fields():
        from .field_validation import validate_dynamic_fields

        validate_dynamic_fields(row_data, cols, is_active=fac._is_schema_item_active)
        fac._validate_row_data_year_ranges(row_data, cols)
        fac._validate_row_data_dates(row_data, cols)
        fac._validate_row_data_status(
            row_data, cols, frappe.session.user, facility, sector, {},
        )

    _, val_err = _run_validated(_validate_fields)
    if val_err:
        return None, _row_error(row_num, "", val_err)

    now = fac._now()
    user = frappe.session.user
    new_name = fac._new_name("DP-SR")
    prepared = {
        "name": new_name,
        "facility": facility,
        "sub_table_key": sub_table_key,
        "row_data": json.dumps(row_data, ensure_ascii=False),
        "row_data_obj": row_data,
        "sector": sector,
        "sub_table_schema": sub_table_schema,
        "now": now,
        "user": user,
    }
    return prepared, None


def _validate_facility_item(
    data: dict,
    *,
    row_num: int | None = None,
    seen_keys: set[str] | None = None,
    geocode_cache: Any | None = None,
    cache: ImportValidationCache | None = None,
    import_mode: str = IMPORT_MODE_DEFAULT,
    provider_unit: str = "",
    report_period: str = "",
    share_scope: str = SHARE_SCOPE_DEFAULT,
) -> tuple[dict | None, dict | None]:
    """Validate 1 cơ sở mới — trả (prepared_record, error_dict)."""
    if not isinstance(data, dict):
        return None, _row_error(row_num, "", "Dữ liệu không hợp lệ")

    facility_name = (data.get("facility_name") or "").strip()
    facility_type = (data.get("facility_type") or "").strip()

    def _base_validate():
        fac._validate_facility_base_fields(data)

    _, base_err = _run_validated(_base_validate)
    if base_err:
        return None, _row_error(row_num, "facility_name", base_err)

    ft_row = None
    if cache is not None:
        ft_row = cache.get_facility_type(facility_type)
    else:
        ft_rows = frappe.db.sql(
            '''
            SELECT name, sector, type_name, extra_schema,
                   COALESCE(NULLIF(entity_kind, ''), 'co_so') AS entity_kind
            FROM "tabDP Facility Type" WHERE name = %(ft)s
            ''',
            {"ft": facility_type},
            as_dict=True,
        )
        if ft_rows:
            ft_row = ft_rows[0]
            ft_row["extra_schema_parsed"] = fac._parse_json(ft_row.get("extra_schema"), [])

    if not facility_type or not ft_row:
        return None, _row_error(row_num, "facility_type", "Loại cơ sở không hợp lệ")

    facility_sector = ft_row.get("sector") or ""
    entity_kind = ft_row.get("entity_kind") or "co_so"
    entity_label = "Đối tượng" if entity_kind == "doi_tuong" else "Cơ sở"

    if cache is not None:
        if cache.is_facility_scoped(facility_sector):
            return None, _row_error(row_num, "", "Bạn không có quyền tạo cơ sở mới")
        perm_err = cache.sector_edit_error(facility_sector)
        if perm_err:
            return None, _row_error(row_num, "", perm_err)
    else:
        if fac.is_facility_scoped(frappe.session.user, facility_sector):
            return None, _row_error(row_num, "", "Bạn không có quyền tạo cơ sở mới")

        def _perm():
            fac.require_sector_perm(facility_sector, "edit")

        _, perm_err = _run_validated(_perm)
        if perm_err:
            return None, _row_error(row_num, "", perm_err)

    if entity_kind != "doi_tuong":
        dup_key = f"{facility_type}::{facility_name.lower()}"
        if seen_keys is not None:
            if dup_key in seen_keys:
                return None, _row_error(
                    row_num, "facility_name",
                    f"Trùng tên {entity_label.lower()} «{facility_name}» trong cùng file import",
                )
            seen_keys.add(dup_key)

        if cache is not None:
            existing = cache.get_existing(facility_type, facility_name)
            existing_rows = [existing] if existing else []
        else:
            existing_rows = fac._facility_name_type_taken(facility_type, facility_name)

        if existing_rows:
            existing_name = existing_rows[0]["name"]

            if cache is not None:
                update_perm_err = cache.update_perm_error(existing_name)
            else:
                def _update_perm():
                    fac.require_facility_main_edit(existing_name)

                _, update_perm_err = _run_validated(_update_perm)

            if update_perm_err:
                return None, _row_error(row_num, "", update_perm_err)

            if import_mode == "add":
                return None, _row_error(
                    row_num, "facility_name",
                    f"«{facility_name}» đã tồn tại — chế độ 'Thêm mới' không cho phép ghi đè. "
                    "Hãy chọn chế độ 'Ghi đè toàn bộ' nếu muốn cập nhật.",
                )

            new_name = existing_name
            is_update = True
        else:
            new_name = fac._new_name("DP-F")
            is_update = False
    else:
        new_name = fac._new_name("DP-F")
        is_update = False

    extra_data = data.get("extra_data", {})
    if not isinstance(extra_data, dict):
        extra_data = {}
    extra_data = dict(extra_data)
    data["extra_data"] = extra_data
    extra_schema = ft_row.get("extra_schema_parsed")
    if extra_schema is None:
        extra_schema = fac._parse_json(ft_row.get("extra_schema"), [])
    existing_facility_name = new_name if is_update else None

    if geocode_cache is not None:
        from .geocoding import apply_import_geocoding

        apply_import_geocoding(data, extra_schema, geocode_cache)
        extra_data = data.get("extra_data", {})
        if not isinstance(extra_data, dict):
            extra_data = {}
        extra_data = dict(extra_data)

    def _extra_validate():
        from .field_validation import validate_dynamic_fields

        validate_dynamic_fields(extra_data, extra_schema, is_active=fac._is_schema_item_active)
        fac._validate_extra_data_year_ranges(extra_data, extra_schema)
        fac._validate_extra_data_dates(extra_data, extra_schema)
        old_extra = {}
        if existing_facility_name:
            if cache is not None:
                existing = cache.get_existing(facility_type, facility_name)
                if existing:
                    old_extra = existing.get("extra_data") or {}
            else:
                old_row = frappe.db.sql(
                    'SELECT extra_data FROM "tabDP Facility" WHERE name = %(name)s',
                    {"name": existing_facility_name},
                    as_dict=True,
                )
                if old_row:
                    old_extra = fac._parse_json(old_row[0].get("extra_data"), {})
        fac._validate_extra_data_status(
            extra_data,
            extra_schema,
            frappe.session.user,
            existing_facility_name,
            facility_sector,
            old_extra,
        )

    _, extra_err = _run_validated(_extra_validate)
    if extra_err:
        return None, _row_error(row_num, "", extra_err)

    extra_data = fac._apply_count_facility_to_extra_data(
        extra_data, extra_schema, existing_facility_name,
    )

    def _float_or_none(v):
        try:
            return None if fac._is_blank_value(v) else float(v)
        except (ValueError, TypeError):
            return None

    def _float_or_zero(v):
        n = _float_or_none(v)
        return 0.0 if n is None else n

    def _json_or_none(v):
        if fac._is_blank_value(v):
            return None
        if isinstance(v, (dict, list)):
            return json.dumps(v, ensure_ascii=False)
        return v

    def _text_or_none(v):
        return None if fac._is_blank_value(v) else v

    license_images = data.get("license_images", [])
    if not isinstance(license_images, list):
        license_images = []

    now = fac._now()
    user = frappe.session.user
    prepared = {
        "name": new_name,
        "is_update": is_update,
        "facility_name": facility_name,
        "facility_type": facility_type,
        "sector": facility_sector,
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
        "model_3d_properties": _json_or_none(data.get("model_3d_properties")),
        "polygon_geojson": _text_or_none(_json_or_none(data.get("polygon_geojson"))),
        "extra_data": json.dumps(extra_data, ensure_ascii=False),
        "license_images": json.dumps(license_images, ensure_ascii=False),
        "provider_unit": provider_unit or None,
        "report_period": report_period or "",
        "share_scope": share_scope or SHARE_SCOPE_DEFAULT,
        "now": now,
        "user": user,
    }
    return prepared, None


def _row_error(row_num: int | None, field: str, message: str) -> dict:
    return {"row": row_num or 0, "field": field or "", "message": message}


def _bulk_insert_sub_rows(records: list[dict]) -> None:
    if not records:
        return
    values_sql = []
    params: dict[str, Any] = {}
    for i, rec in enumerate(records):
        values_sql.append(
            f"(%(name_{i})s, %(now_{i})s, %(now_{i})s, %(user_{i})s, %(user_{i})s, 0, 0,"
            f" %(facility_{i})s, %(key_{i})s, %(row_data_{i})s)"
        )
        params[f"name_{i}"] = rec["name"]
        params[f"now_{i}"] = rec["now"]
        params[f"user_{i}"] = rec["user"]
        params[f"facility_{i}"] = rec["facility"]
        params[f"key_{i}"] = rec["sub_table_key"]
        params[f"row_data_{i}"] = rec["row_data"]
    frappe.db.sql(
        f'''
        INSERT INTO "tabDP Facility Sub Row"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           facility, sub_table_key, row_data)
        VALUES {", ".join(values_sql)}
        ''',
        params,
    )


def _bulk_update_facilities(records: list[dict]) -> None:
    if not records:
        return
    for rec in records:
        frappe.db.sql(
            '''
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
                provider_unit=%(provider_unit)s, report_period=%(report_period)s,
                share_scope=%(share_scope)s,
                modified=%(now)s, modified_by=%(user)s
            WHERE name=%(name)s
            ''',
            rec,
        )


def _bulk_delete_facility_sub_rows(facility_names: list[str]) -> None:
    """Xóa toàn bộ dòng bảng con (cấp 1 + lồng) của các cơ sở khi ghi đè import.

    Nested rows cũng có ``facility`` = mã cơ sở cha, nên 1 DELETE theo facility
    đủ xóa hết trước khi insert dữ liệu mới từ file.
    """
    if not facility_names:
        return
    from .permissions import pg_array_literal

    unique_names = sorted({n for n in facility_names if n})
    for chunk in _chunked(unique_names):
        frappe.db.sql(
            '''
            DELETE FROM "tabDP Facility Sub Row"
            WHERE facility = ANY(%(names)s::text[])
            ''',
            {"names": pg_array_literal(chunk)},
        )


def _bulk_insert_facilities(records: list[dict]) -> None:
    if not records:
        return
    values_sql = []
    params: dict[str, Any] = {}
    for i, rec in enumerate(records):
        values_sql.append(
            f"(%(name_{i})s, %(now_{i})s, %(now_{i})s, %(user_{i})s, %(user_{i})s, 0, 0,"
            f" %(facility_name_{i})s, %(facility_type_{i})s, %(address_{i})s, %(ward_{i})s,"
            f" %(phone_{i})s, %(email_{i})s, %(website_{i})s, %(manager_name_{i})s,"
            f" %(license_ref_{i})s, %(license_date_{i})s, %(issued_by_{i})s, %(is_active_{i})s,"
            f" %(latitude_{i})s, %(longitude_{i})s, %(altitude_{i})s,"
            f" %(cesium_color_{i})s, %(cesium_label_{i})s, %(cesium_model_url_{i})s,"
            f" %(model_3d_properties_{i})s, %(polygon_geojson_{i})s,"
            f" %(extra_data_{i})s, %(license_images_{i})s,"
            f" %(provider_unit_{i})s, %(report_period_{i})s, %(share_scope_{i})s)"
        )
        for key in (
            "name", "now", "user", "facility_name", "facility_type", "address", "ward",
            "phone", "email", "website", "manager_name", "license_ref", "license_date",
            "issued_by", "is_active", "latitude", "longitude", "altitude",
            "cesium_color", "cesium_label", "cesium_model_url",
            "model_3d_properties", "polygon_geojson", "extra_data", "license_images",
            "provider_unit", "report_period", "share_scope",
        ):
            params[f"{key}_{i}"] = rec[key]
    frappe.db.sql(
        f'''
        INSERT INTO "tabDP Facility"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           facility_name, facility_type, address, ward, phone, email, website,
           manager_name, license_ref, license_date, issued_by, is_active,
           latitude, longitude, altitude, cesium_color, cesium_label,
           cesium_model_url, model_3d_properties, polygon_geojson,
           extra_data, license_images, provider_unit, report_period, share_scope)
        VALUES {", ".join(values_sql)}
        ''',
        params,
    )


def _post_process_sub_row(rec: dict) -> None:
    user = rec["user"]
    fac._trigger_workflow_notifications(
        row_name=rec["name"],
        row_data=rec["row_data_obj"],
        old_row_data={},
        facility=rec["facility"],
        sub_table_key=rec["sub_table_key"],
        sector=rec.get("sector") or "",
        actor=user,
        is_new=True,
    )
    fac._apply_sync_select(
        rec["row_data_obj"],
        {},
        rec.get("sub_table_schema") or [],
        rec["facility"],
        rec["name"],
    )


def _parent_row_label(row_data: dict | None) -> str:
    """Nhãn dòng cha khi xuất — giá trị đầu tiên không rỗng trong row_data."""
    if not isinstance(row_data, dict):
        return ""
    for v in row_data.values():
        if v not in (None, ""):
            return str(v)
    return ""


def _row_matches_parent_label(row_data: dict | None, parent_label: str) -> bool:
    want = (parent_label or "").strip().lower()
    if not want:
        return False
    first = _parent_row_label(row_data).strip().lower()
    if first and first == want:
        return True
    if not isinstance(row_data, dict):
        return False
    for v in row_data.values():
        if v not in (None, "") and str(v).strip().lower() == want:
            return True
    return False


def _normalize_import_row_data(raw) -> dict:
    if isinstance(raw, str):
        raw = fac._parse_json(raw, {})
    if not isinstance(raw, dict):
        return {}
    data = dict(raw)
    data.pop("facility_name", None)
    data.pop("parent_label", None)
    return data


def _extract_parent_label(sr: dict, row_data: dict) -> str:
    label = (sr.get("parent_label") or sr.get("parentLabel") or "").strip()
    if label:
        return label
    nested = row_data.get("parent_label") if isinstance(row_data, dict) else None
    if nested not in (None, ""):
        return str(nested).strip()
    return ""


def process_sub_rows_import(
    rows: list[dict],
    sub_table_key: str,
    *,
    task_id: str | None = None,
    commit: bool = True,
) -> dict:
    """Validate + bulk insert dòng bảng con. Trả summary.

    commit=False: dùng khi hàm này được gọi như 1 bước con của process_facilities_import()
    — lúc đó facilities + sub_rows phải nằm CHUNG 1 transaction, caller sẽ tự commit()/
    rollback() ở cuối thay vì commit() giữa chừng ở đây.
    """
    total = len(rows)
    errors: list[dict] = []
    prepared: list[dict] = []

    _update_job(task_id, message="Đang nạp dữ liệu kiểm tra...")
    vcache = _build_sub_rows_validation_cache(rows)

    for idx, item in enumerate(rows):
        row_num = item.get("row") or (idx + 2)
        facility = item.get("facility") or ""
        row_data = item.get("row_data") or {}
        if isinstance(row_data, str):
            row_data = fac._parse_json(row_data, {})
        rec, err = _validate_sub_row_item(
            facility=facility,
            sub_table_key=sub_table_key,
            row_data=row_data,
            row_num=row_num,
            cache=vcache,
        )
        if err:
            errors.append(err)
        else:
            prepared.append(rec)

    if errors:
        _update_job(
            task_id,
            status="failed",
            progress=100,
            processed=total,
            created=0,
            errors=errors,
            message=f"Có {len(errors)} dòng lỗi — không import",
        )
        return {"created": 0, "errors": errors, "names": []}

    created_names: list[str] = []
    processed = 0

    for batch_start in range(0, len(prepared), BATCH_SIZE):
        batch = prepared[batch_start: batch_start + BATCH_SIZE]
        _bulk_insert_sub_rows(batch)
        if commit:
            frappe.db.commit()

        for rec in batch:
            _post_process_sub_row(rec)
            created_names.append(rec["name"])
            try:
                fac.log_system_action(
                    action="Create",
                    entity_type="sub_row",
                    entity_id=rec["name"],
                    entity_label=rec["sub_table_key"],
                    sector_key=rec.get("sector") or "",
                    description=(
                        f"Import: thêm dòng bảng con «{rec['sub_table_key']}» "
                        f"tại cơ sở {rec['facility']}"
                    ),
                )
            except Exception:  # noqa: BLE001
                pass

        processed += len(batch)
        batch_facilities = {rec["facility"] for rec in batch}
        for fac_name in batch_facilities:
            fac._refresh_dependent_count_facility_extra_data(fac_name)
        if commit:
            frappe.db.commit()

        _update_job(
            task_id,
            status="processing",
            processed=processed,
            created=len(created_names),
            message=f"Đã xử lý {processed}/{total} dòng...",
        )

    result = {
        "created": len(created_names),
        "errors": [],
        "names": created_names,
    }
    _update_job(
        task_id,
        status="completed",
        progress=100,
        processed=total,
        created=len(created_names),
        errors=[],
        message=f"Import thành công {len(created_names)} dòng",
    )
    return result


def process_facilities_import(
    facilities: list[dict],
    sub_rows: list[dict] | None = None,
    *,
    task_id: str | None = None,
    provider_unit: str | None = None,
    report_period: str | None = None,
    share_scope: str | None = None,
    import_mode: str | None = None,
) -> dict:
    """Validate + bulk insert cơ sở (+ bảng con tùy chọn).

    provider_unit/report_period/share_scope/import_mode: metadata áp dụng cho CẢ lô
    (Đơn vị cung cấp, Kỳ báo cáo, Phạm vi chia sẻ, Chế độ nhập) — khai báo 1 lần trên
    UI import, được stamp vào từng cơ sở và ghi 1 dòng nhật ký "DP Import Batch".
    """
    ensure_data_provider_schema()
    ensure_facility_provider_columns()
    ensure_import_batch_schema()

    sub_rows = sub_rows or []
    total = len(facilities) + len(sub_rows)
    errors: list[dict] = []
    prepared_fac: list[dict] = []
    seen_keys: set[str] = set()

    import_mode = normalize_import_mode(import_mode)
    share_scope = normalize_share_scope(share_scope)
    report_period = normalize_report_period(report_period)
    provider_key, provider_label = _resolve_provider_unit(provider_unit)

    from .geocoding import (
        ImportGeocodeCache,
        build_import_geocode_query,
        needs_import_geocoding,
    )

    geocode_cache = ImportGeocodeCache()
    prefetch_queries: set[str] = set()

    _update_job(task_id, message="Đang nạp danh mục & kiểm tra trùng...")
    vcache = _build_facilities_validation_cache(facilities)

    for data in facilities:
        clean = {k: v for k, v in data.items() if not str(k).startswith("_")}
        facility_type = (clean.get("facility_type") or "").strip()
        if not facility_type:
            continue
        ft_meta = vcache.get_facility_type(facility_type)
        extra_schema = (ft_meta or {}).get("extra_schema_parsed") or []
        if needs_import_geocoding(clean, extra_schema):
            query = build_import_geocode_query(clean.get("address"), clean.get("ward"))
            if query:
                prefetch_queries.add(query)

    if prefetch_queries:
        _update_job(
            task_id,
            message=f"Đang định vị {len(prefetch_queries)} địa chỉ duy nhất...",
        )

        def _geocode_progress(done: int, total_q: int) -> None:
            _update_job(
                task_id,
                message=f"Đang định vị địa chỉ ({done}/{total_q})...",
            )

        geocode_cache.prefetch(prefetch_queries, on_progress=_geocode_progress)

    for idx, data in enumerate(facilities):
        row_num = data.get("_importRowNum") or data.get("row") or (idx + 2)
        clean = {k: v for k, v in data.items() if not str(k).startswith("_")}
        rec, err = _validate_facility_item(
            clean,
            row_num=row_num,
            seen_keys=seen_keys,
            geocode_cache=geocode_cache,
            cache=vcache,
            import_mode=import_mode,
            provider_unit=provider_key,
            report_period=report_period,
            share_scope=share_scope,
        )
        if err:
            errors.append(err)
        else:
            prepared_fac.append(rec)

    if errors:
        _update_job(
            task_id,
            status="failed",
            progress=100,
            processed=total,
            created=0,
            errors=errors,
            message=f"Có {len(errors)} dòng lỗi — không import",
        )
        return {"created": 0, "facility_names": [], "errors": errors}

    created_fac_names: list[str] = []
    updated_fac_names: list[str] = []
    processed = 0

    insert_batch: list[dict] = []
    update_batch: list[dict] = []
    for rec in prepared_fac:
        if rec.get("is_update"):
            update_batch.append(rec)
        else:
            insert_batch.append(rec)

    for batch_start in range(0, len(insert_batch), BATCH_SIZE):
        batch = insert_batch[batch_start: batch_start + BATCH_SIZE]
        _bulk_insert_facilities(batch)
        for rec in batch:
            fac._refresh_count_facility_extra_data(rec["name"])
            try:
                fac.log_system_action(
                    action="Create",
                    entity_type="facility",
                    entity_id=rec["name"],
                    entity_label=rec["facility_name"],
                    sector_key=rec.get("sector") or "",
                    description=f"Import: tạo cơ sở «{rec['facility_name']}»",
                )
            except Exception:  # noqa: BLE001
                pass
            created_fac_names.append(rec["name"])
        # Không commit() ở đây — cơ sở (facilities) và bảng con (sub_rows) phải nằm CHUNG
        # 1 transaction; commit() sớm sẽ khiến cơ sở bị lưu vĩnh viễn ngay cả khi phần
        # sub_rows phía sau thất bại → dữ liệu mồ côi (facility không có sub_rows tương ứng).
        # Tiến độ vẫn hiển thị real-time cho user vì _update_job() ghi vào cache, độc lập
        # với transaction DB.
        processed += len(batch)
        _update_job(
            task_id,
            status="processing",
            processed=processed,
            created=len(created_fac_names) + len(updated_fac_names),
            message=f"Đã lưu {processed}/{len(facilities)} cơ sở...",
        )

    for batch_start in range(0, len(update_batch), BATCH_SIZE):
        batch = update_batch[batch_start: batch_start + BATCH_SIZE]
        _bulk_update_facilities(batch)
        for rec in batch:
            fac._refresh_count_facility_extra_data(rec["name"])
            try:
                fac.log_system_action(
                    action="Update",
                    entity_type="facility",
                    entity_id=rec["name"],
                    entity_label=rec["facility_name"],
                    sector_key=rec.get("sector") or "",
                    description=f"Import: ghi đè cơ sở «{rec['facility_name']}»",
                )
            except Exception:  # noqa: BLE001
                pass
            updated_fac_names.append(rec["name"])
        # Xem giải thích ở batch insert phía trên — không commit() sớm.
        processed += len(batch)
        _update_job(
            task_id,
            status="processing",
            processed=processed,
            created=len(created_fac_names) + len(updated_fac_names),
            message=f"Đã lưu {processed}/{len(facilities)} cơ sở...",
        )

    # Ghi đè: xóa bảng con cũ (kể cả lồng) rồi mới insert dòng mới từ file.
    # Nếu không xóa trước, import sẽ chồng dòng cũ + dòng mới.
    if updated_fac_names:
        _update_job(
            task_id,
            status="processing",
            message=f"Đang xóa bảng con cũ của {len(updated_fac_names)} cơ sở ghi đè...",
        )
        _bulk_delete_facility_sub_rows(updated_fac_names)

    saved_fac_names = [rec["name"] for rec in prepared_fac]

    # Phân loại: cấp 1 / đã resolve (::) / lồng cần parent_label (export path a/b)
    level1_by_key: dict[str, list[dict]] = {}
    resolved_by_key: dict[str, list[dict]] = {}
    nested_pending: list[dict] = []

    for sr in sub_rows:
        fac_idx = sr.get("facility_index")
        if fac_idx is None:
            fac_idx = sr.get("facilityIndex")
        table_key = (sr.get("sub_table_key") or sr.get("tableKey") or "").strip()
        if fac_idx is None or int(fac_idx) >= len(saved_fac_names):
            errors.append(_row_error(sr.get("row"), "facility", "Chỉ mục cơ sở không hợp lệ"))
            continue
        if not table_key:
            errors.append(_row_error(sr.get("row"), "sub_table_key", "Thiếu mã bảng con"))
            continue

        raw_row_data = sr.get("row_data") or sr.get("rowData") or {}
        if isinstance(raw_row_data, str):
            raw_row_data = fac._parse_json(raw_row_data, {})
        parent_label = _extract_parent_label(sr, raw_row_data if isinstance(raw_row_data, dict) else {})
        row_data = _normalize_import_row_data(raw_row_data)
        facility_name = saved_fac_names[int(fac_idx)]
        item = {
            "row": sr.get("row"),
            "facility": facility_name,
            "row_data": row_data,
        }

        if "/" in table_key:
            path = tuple(p for p in table_key.split("/") if p)
            if len(path) < 2:
                errors.append(_row_error(sr.get("row"), "sub_table_key", f"Đường dẫn bảng con không hợp lệ: {table_key}"))
                continue
            nested_pending.append({
                **item,
                "path": path,
                "parent_label": parent_label,
            })
        elif "::" in table_key:
            resolved_by_key.setdefault(table_key, []).append(item)
        else:
            level1_by_key.setdefault(table_key, []).append(item)

    sub_rows_created = 0
    # (facility, path_tuple) → [{name, row_data, full_key}]
    inserted_by_path: dict[tuple[str, tuple[str, ...]], list[dict]] = {}

    def _run_sub_batch(table_key: str, payload: list[dict], path: tuple[str, ...] | None = None) -> bool:
        nonlocal sub_rows_created, errors
        if not payload:
            return True
        # commit=False: sub_rows chung transaction với facilities
        sub_result = process_sub_rows_import(payload, table_key, task_id=task_id, commit=False)
        sub_rows_created += sub_result.get("created", 0)
        batch_errors = sub_result.get("errors") or []
        if batch_errors:
            errors.extend(batch_errors)
            return False
        if path is not None:
            names = sub_result.get("names") or []
            for i, pitem in enumerate(payload):
                if i >= len(names):
                    break
                inserted_by_path.setdefault((pitem["facility"], path), []).append({
                    "name": names[i],
                    "row_data": pitem.get("row_data") or {},
                    "full_key": table_key,
                })
        return True

    if not errors and (level1_by_key or nested_pending or resolved_by_key):
        for table_key, payload in level1_by_key.items():
            if not _run_sub_batch(table_key, payload, path=(table_key,)):
                break

        if not errors and nested_pending:
            nested_pending.sort(key=lambda x: len(x["path"]))
            by_depth: dict[int, list[dict]] = {}
            for item in nested_pending:
                by_depth.setdefault(len(item["path"]), []).append(item)

            for depth in sorted(by_depth.keys()):
                if errors:
                    break
                resolved_groups: dict[str, list[dict]] = {}
                path_by_resolved: dict[str, tuple[str, ...]] = {}
                for item in by_depth[depth]:
                    path: tuple[str, ...] = item["path"]
                    parent_path = path[:-1]
                    child_key = path[-1]
                    parent_label = (item.get("parent_label") or "").strip()
                    if not parent_label:
                        errors.append(_row_error(
                            item.get("row"),
                            "parent_label",
                            "Thiếu «Dòng cha (tham chiếu)» cho bảng con lồng nhau",
                        ))
                        continue
                    parents = inserted_by_path.get((item["facility"], parent_path), [])
                    matched = [
                        p for p in parents
                        if _row_matches_parent_label(p.get("row_data"), parent_label)
                    ]
                    if not matched:
                        errors.append(_row_error(
                            item.get("row"),
                            "parent_label",
                            f"Không tìm thấy dòng cha «{parent_label}» trong bảng «{'/'.join(parent_path)}»",
                        ))
                        continue
                    parent = matched[0]
                    parent_full_key = parent.get("full_key") or parent_path[0]
                    resolved_key = f"{parent_full_key}::{parent['name']}::{child_key}"
                    resolved_groups.setdefault(resolved_key, []).append({
                        "row": item.get("row"),
                        "facility": item["facility"],
                        "row_data": item.get("row_data") or {},
                    })
                    path_by_resolved[resolved_key] = path

                if errors:
                    break
                for resolved_key, payload in resolved_groups.items():
                    if not _run_sub_batch(resolved_key, payload, path=path_by_resolved[resolved_key]):
                        break

        if not errors and resolved_by_key:
            for table_key, payload in resolved_by_key.items():
                if not _run_sub_batch(table_key, payload):
                    break

    if errors:
        # Sub_rows lỗi → rollback TOÀN BỘ (facilities + sub_rows) vì chưa có commit() nào
        # xảy ra kể từ đầu hàm — đảm bảo không để lại facility mồ côi không có bảng con.
        frappe.db.rollback()
        _update_job(
            task_id,
            status="failed",
            progress=100,
            processed=total,
            created=0,
            updated=0,
            errors=errors,
            message=f"Import thất bại — có {len(errors)} lỗi ở bảng con, đã hoàn tác toàn bộ (kể cả cơ sở vừa tạo)",
        )
        _create_import_batch_log(
            sector=(prepared_fac[0].get("sector") if prepared_fac else "") or "",
            facility_type=(facilities[0].get("facility_type") if facilities else "") or "",
            provider_unit=provider_key,
            provider_unit_label=provider_label,
            report_period=report_period,
            share_scope=share_scope,
            import_mode=import_mode,
            total_rows=total,
            created_count=0,
            updated_count=0,
            error_count=len(errors),
            status="failed",
        )
        frappe.db.commit()
        return {
            "created": 0,
            "updated": 0,
            "facility_names": [],
            "sub_rows_created": 0,
            "errors": errors,
        }

    total_saved = len(created_fac_names) + len(updated_fac_names)
    geocode_note = ""
    if geocode_cache.geocoded_facilities > 0:
        geocode_note = f" · tự động định vị {geocode_cache.geocoded_facilities} dòng từ địa chỉ"
    _create_import_batch_log(
        sector=(prepared_fac[0].get("sector") if prepared_fac else "") or "",
        facility_type=(facilities[0].get("facility_type") if facilities else "") or "",
        provider_unit=provider_key,
        provider_unit_label=provider_label,
        report_period=report_period,
        share_scope=share_scope,
        import_mode=import_mode,
        total_rows=total,
        created_count=len(created_fac_names),
        updated_count=len(updated_fac_names),
        error_count=0,
        status="completed",
    )
    # Commit 1 lần duy nhất ở cuối — facilities + sub_rows được ghi nhận như MỘT transaction.
    frappe.db.commit()
    _update_job(
        task_id,
        status="completed",
        progress=100,
        processed=total,
        created=total_saved + sub_rows_created,
        errors=[],
        message=(
            f"Import thành công {len(created_fac_names)} cơ sở mới"
            + (f", ghi đè {len(updated_fac_names)} cơ sở" if updated_fac_names else "")
            + (f" và {sub_rows_created} dòng bảng con" if sub_rows else "")
            + geocode_note
        ),
    )
    return {
        "created": len(created_fac_names),
        "updated": len(updated_fac_names),
        "facility_names": saved_fac_names,
        "sub_rows_created": sub_rows_created,
        "geocoded": geocode_cache.geocoded_facilities,
        "errors": [],
    }


def enqueue_sub_rows_import(rows: list[dict], sub_table_key: str) -> str:
    task_id = _create_job(
        total=len(rows),
        user=frappe.session.user,
        kind="sub_rows",
    )
    frappe.enqueue(
        "appgeo.dataplatform__manager.api.bulk_import.run_sub_rows_import_job",
        queue="long",
        timeout=3600,
        task_id=task_id,
        rows=rows,
        sub_table_key=sub_table_key,
        user=frappe.session.user,
    )
    return task_id


def enqueue_facilities_import(
    facilities: list[dict],
    sub_rows: list[dict] | None = None,
    *,
    provider_unit: str | None = None,
    report_period: str | None = None,
    share_scope: str | None = None,
    import_mode: str | None = None,
) -> str:
    sub_rows = sub_rows or []
    task_id = _create_job(
        total=len(facilities) + len(sub_rows),
        user=frappe.session.user,
        kind="facilities",
    )
    frappe.enqueue(
        "appgeo.dataplatform__manager.api.bulk_import.run_facilities_import_job",
        queue="long",
        timeout=3600,
        task_id=task_id,
        facilities=facilities,
        sub_rows=sub_rows,
        user=frappe.session.user,
        provider_unit=provider_unit,
        report_period=report_period,
        share_scope=share_scope,
        import_mode=import_mode,
    )
    return task_id


def run_sub_rows_import_job(task_id: str, rows: list, sub_table_key: str, user: str) -> None:
    frappe.set_user(user)
    try:
        _update_job(task_id, status="processing", message="Đang xử lý import...")
        process_sub_rows_import(rows, sub_table_key, task_id=task_id)
    except Exception as exc:  # noqa: BLE001
        frappe.log_error(frappe.get_traceback(), "DP Bulk Import Job")
        # Rollback batch dở dang (chưa commit) khi exception xảy ra giữa chừng — tránh
        # background job wrapper tự commit() dữ liệu không hoàn chỉnh khi hàm này return bình thường.
        frappe.db.rollback()
        _update_job(
            task_id,
            status="failed",
            progress=100,
            message=str(exc) or "Lỗi xử lý import",
        )


def run_facilities_import_job(
    task_id: str,
    facilities: list,
    sub_rows: list | None,
    user: str,
    provider_unit: str | None = None,
    report_period: str | None = None,
    share_scope: str | None = None,
    import_mode: str | None = None,
) -> None:
    frappe.set_user(user)
    try:
        _update_job(task_id, status="processing", message="Đang xử lý import...")
        process_facilities_import(
            facilities, sub_rows or [], task_id=task_id,
            provider_unit=provider_unit, report_period=report_period,
            share_scope=share_scope, import_mode=import_mode,
        )
    except Exception as exc:  # noqa: BLE001
        frappe.log_error(frappe.get_traceback(), "DP Bulk Import Job")
        # Rollback toàn bộ facilities/sub_rows chưa commit của lần chạy này — tránh
        # background job wrapper tự commit() dữ liệu dở dang khi hàm này return bình thường.
        frappe.db.rollback()
        _update_job(
            task_id,
            status="failed",
            progress=100,
            message=str(exc) or "Lỗi xử lý import",
        )
