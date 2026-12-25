"""Chuyển cột JSON động của Dataplatform sang JSONB + GIN (an toàn / idempotent).

Phạm vi:
  - tabDP Facility.extra_data          → jsonb + GIN
  - tabDP Facility Type.extra_schema   → jsonb
  - tabDP Facility Type.sub_table_schema → jsonb
  - tabDP Facility Sub Row.row_data    → jsonb + GIN

Giữ nguyên giá trị ngữ nghĩa (so sánh qua md5(column::jsonb::text)).
Không gọi frappe.db.commit() — để Patch Handler quản lý transaction.
"""

from __future__ import annotations

import frappe


# (table, column, create_gin_index)
_TARGETS: list[tuple[str, str, bool]] = [
    ("tabDP Facility", "extra_data", True),
    ("tabDP Facility Type", "extra_schema", False),
    ("tabDP Facility Type", "sub_table_schema", False),
    ("tabDP Facility Sub Row", "row_data", True),
]

_GIN_INDEXES: dict[tuple[str, str], str] = {
    ("tabDP Facility", "extra_data"): "idx_dp_facility_extra_data_gin",
    ("tabDP Facility Sub Row", "row_data"): "idx_dp_facility_sub_row_row_data_gin",
}


def execute():
    if getattr(frappe.db, "db_type", None) != "postgres":
        frappe.logger("appgeo").info(
            "migrate_dataplatform_dynamic_json_to_jsonb: bỏ qua (không phải PostgreSQL)"
        )
        return

    for table, column, with_gin in _TARGETS:
        if not _table_exists(table):
            frappe.logger("appgeo").warning(
                f"migrate_dataplatform_dynamic_json_to_jsonb: bảng {table} chưa tồn tại — bỏ qua"
            )
            continue
        if not _column_exists(table, column):
            frappe.throw(
                f"Cột {table}.{column} không tồn tại — không thể migrate sang jsonb"
            )

        dtype = _column_data_type(table, column)
        if dtype == "jsonb":
            if with_gin:
                _ensure_gin_index(table, column)
            continue
        if dtype != "json":
            frappe.throw(
                f"Cột {table}.{column} có kiểu bất thường '{dtype}' "
                f"(kỳ vọng json hoặc jsonb) — dừng migrate để tránh mất dữ liệu"
            )

        before = _snapshot(table, column)
        _alter_to_jsonb(table, column)
        after = _snapshot(table, column)
        _assert_snapshot_equal(table, column, before, after)

        if with_gin:
            _ensure_gin_index(table, column)


def _table_exists(table: str) -> bool:
    return bool(
        frappe.db.sql(
            """
            SELECT 1
            FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = %(t)s
            LIMIT 1
            """,
            {"t": table},
        )
    )


def _column_exists(table: str, column: str) -> bool:
    return bool(
        frappe.db.sql(
            """
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = %(t)s
              AND column_name = %(c)s
            LIMIT 1
            """,
            {"t": table, "c": column},
        )
    )


def _column_data_type(table: str, column: str) -> str:
    rows = frappe.db.sql(
        """
        SELECT data_type
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = %(t)s
          AND column_name = %(c)s
        """,
        {"t": table, "c": column},
        as_dict=True,
    )
    if not rows:
        frappe.throw(f"Không đọc được kiểu cột {table}.{column}")
    return (rows[0].get("data_type") or "").lower()


def _snapshot(table: str, column: str) -> dict:
    """Snapshot ngữ nghĩa: số dòng, số NULL, tổng hash md5 của jsonb::text."""
    rows = frappe.db.sql(
        f"""
        SELECT
            COUNT(*)::bigint AS row_count,
            COUNT(*) FILTER (WHERE "{column}" IS NULL)::bigint AS null_count,
            COALESCE(
                md5(string_agg(
                    name || ':' || COALESCE(md5(("{column}")::jsonb::text), 'NULL'),
                    '|' ORDER BY name
                )),
                md5('')
            ) AS checksum
        FROM "{table}"
        """,
        as_dict=True,
    )
    row = rows[0]
    return {
        "row_count": int(row["row_count"] or 0),
        "null_count": int(row["null_count"] or 0),
        "checksum": row["checksum"],
    }


def _assert_snapshot_equal(table: str, column: str, before: dict, after: dict) -> None:
    if before != after:
        frappe.throw(
            f"Checksum ngữ nghĩa lệch sau khi convert {table}.{column}: "
            f"before={before}, after={after}. Transaction sẽ rollback."
        )


def _alter_to_jsonb(table: str, column: str) -> None:
    frappe.db.sql(
        f"""
        ALTER TABLE "{table}"
        ALTER COLUMN "{column}" TYPE jsonb
        USING "{column}"::jsonb
        """
    )
    dtype = _column_data_type(table, column)
    if dtype != "jsonb":
        frappe.throw(f"ALTER {table}.{column} thất bại — kiểu hiện tại: {dtype}")


def _index_def_is_valid_gin(indexdef: str, table: str, column: str) -> bool:
    """pg_indexes.indexdef có thể quote/không quote tên cột; chỉ yêu cầu GIN trên đúng cột."""
    import re

    text = (indexdef or "").lower()
    table_l = table.lower()
    column_l = column.lower()
    table_ok = f'"{table_l}"' in text or f" {table_l} " in f" {text} "
    # Postgres thường trả: USING gin (extra_data) hoặc USING gin ("extra_data" jsonb_ops)
    column_ok = bool(
        re.search(rf'(?:using gin\s*\(\s*"?{re.escape(column_l)}"?\b)', text)
    )
    return "using gin" in text and table_ok and column_ok


def _ensure_gin_index(table: str, column: str) -> None:
    index_name = _GIN_INDEXES[(table, column)]
    existing = frappe.db.sql(
        """
        SELECT indexname, indexdef
        FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = %(n)s
        """,
        {"n": index_name},
        as_dict=True,
    )
    if existing:
        if not _index_def_is_valid_gin(existing[0].get("indexdef"), table, column):
            frappe.throw(
                f"Index {index_name} đã tồn tại nhưng định nghĩa không phải GIN "
                f"trên {table}.{column}: {existing[0].get('indexdef')}"
            )
        return

    frappe.db.sql(
        f"""
        CREATE INDEX "{index_name}"
        ON "{table}"
        USING GIN ("{column}" jsonb_ops)
        """
    )

    verify = frappe.db.sql(
        """
        SELECT indexdef
        FROM pg_indexes
        WHERE schemaname = 'public' AND indexname = %(n)s
        """,
        {"n": index_name},
        as_dict=True,
    )
    if not verify:
        frappe.throw(f"Không tạo được index {index_name}")
    if not _index_def_is_valid_gin(verify[0].get("indexdef"), table, column):
        frappe.throw(
            f"Index {index_name} tạo xong nhưng định nghĩa không hợp lệ: "
            f"{verify[0].get('indexdef')}"
        )
