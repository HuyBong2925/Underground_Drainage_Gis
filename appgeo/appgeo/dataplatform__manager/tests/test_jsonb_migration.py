"""Integration tests: JSON → JSONB migration + GIN cho Dataplatform dynamic columns."""

from __future__ import annotations

import json
import unittest

import frappe
from frappe.tests import IntegrationTestCase

from appgeo.patches.migrate_dataplatform_dynamic_json_to_jsonb import (
    _GIN_INDEXES,
    _TARGETS,
    _column_data_type,
    _index_def_is_valid_gin,
    execute as run_jsonb_patch,
)


@unittest.skipUnless(
    getattr(frappe.conf, "db_type", None) == "postgres",
    "JSONB migration chỉ áp dụng cho PostgreSQL",
)
class TestDataplatformJsonbMigration(IntegrationTestCase):
    def test_targets_are_jsonb_with_expected_gin(self):
        for table, column, with_gin in _TARGETS:
            if not frappe.db.sql(
                """
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = %s
                """,
                (table,),
            ):
                self.skipTest(f"Bảng {table} chưa tồn tại trên site test")
            dtype = _column_data_type(table, column)
            self.assertEqual(
                dtype,
                "jsonb",
                f"{table}.{column} phải là jsonb sau migrate (hiện: {dtype})",
            )
            if with_gin:
                index_name = _GIN_INDEXES[(table, column)]
                rows = frappe.db.sql(
                    """
                    SELECT indexdef FROM pg_indexes
                    WHERE schemaname = 'public' AND indexname = %s
                    """,
                    (index_name,),
                    as_dict=True,
                )
                self.assertTrue(rows, f"Thiếu GIN index {index_name}")
                self.assertTrue(
                    _index_def_is_valid_gin(rows[0]["indexdef"], table, column),
                    rows[0]["indexdef"],
                )

    def test_patch_is_idempotent(self):
        # Chạy lại patch không được lỗi / không đổi kiểu.
        before = {
            (t, c): _column_data_type(t, c)
            for t, c, _ in _TARGETS
            if frappe.db.sql(
                """
                SELECT 1 FROM information_schema.columns
                WHERE table_schema='public' AND table_name=%s AND column_name=%s
                """,
                (t, c),
            )
        }
        if not before:
            self.skipTest("Không có cột target trên site test")
        run_jsonb_patch()
        after = {(t, c): _column_data_type(t, c) for (t, c) in before}
        self.assertEqual(before, after)

    def test_semantic_roundtrip_extra_data_and_row_data(self):
        """Ghi/đọc object/array/scalar/NULL vẫn đúng sau jsonb."""
        if not frappe.db.exists("DocType", "DP Facility Type"):
            self.skipTest("DocType DP Facility Type chưa có")

        # Tìm 1 facility type bất kỳ (hoặc bỏ qua nếu DB trống)
        types = frappe.db.sql(
            'SELECT name FROM "tabDP Facility Type" LIMIT 1',
            as_dict=True,
        )
        if not types:
            self.skipTest("Chưa có DP Facility Type để round-trip")

        ft = types[0]["name"]
        fac_name = f"_Test-JSONB-F-{frappe.generate_hash(length=6)}"
        sr_name = f"_Test-JSONB-SR-{frappe.generate_hash(length=6)}"
        now = frappe.utils.now()
        user = frappe.session.user or "Administrator"

        payload = {
            "so_tang": 3,
            "tags": ["a", "b"],
            "flag": True,
            "note": "tiếng Việt",
        }
        try:
            frappe.db.sql(
                """
                INSERT INTO "tabDP Facility"
                  (name, creation, modified, modified_by, owner, docstatus, idx,
                   facility_name, facility_type, is_active,
                   latitude, longitude, altitude, extra_data, license_images)
                VALUES
                  (%(n)s, %(now)s, %(now)s, %(u)s, %(u)s, 0, 0,
                   %(fname)s, %(ft)s, 1,
                   0, 0, 0, %(extra)s::jsonb, '[]'::jsonb)
                """,
                {
                    "n": fac_name,
                    "now": now,
                    "u": user,
                    "fname": "_Test JSONB Facility",
                    "ft": ft,
                    "extra": json.dumps(payload, ensure_ascii=False),
                },
            )
            frappe.db.sql(
                """
                INSERT INTO "tabDP Facility Sub Row"
                  (name, creation, modified, modified_by, owner, docstatus, idx,
                   facility, sub_table_key, row_data)
                VALUES
                  (%(n)s, %(now)s, %(now)s, %(u)s, %(u)s, 0, 0,
                   %(f)s, 'quay_hang', %(row)s::jsonb)
                """,
                {
                    "n": sr_name,
                    "now": now,
                    "u": user,
                    "f": fac_name,
                    "row": json.dumps({"ten_quay": "A", "dien_tich": 12.5}, ensure_ascii=False),
                },
            )

            fac = frappe.db.sql(
                'SELECT extra_data FROM "tabDP Facility" WHERE name = %(n)s',
                {"n": fac_name},
                as_dict=True,
            )[0]
            extra = fac["extra_data"]
            if isinstance(extra, str):
                extra = json.loads(extra)
            self.assertEqual(extra["so_tang"], 3)
            self.assertEqual(extra["tags"], ["a", "b"])
            self.assertTrue(extra["flag"])
            self.assertEqual(extra["note"], "tiếng Việt")

            # Key existence / containment (toán tử jsonb / GIN)
            hit = frappe.db.sql(
                """
                SELECT name FROM "tabDP Facility"
                WHERE name = %(n)s
                  AND extra_data ? 'so_tang'
                  AND extra_data @> '{"so_tang": 3}'::jsonb
                """,
                {"n": fac_name},
            )
            self.assertTrue(hit)

            # NULL vẫn được chấp nhận
            frappe.db.sql(
                """
                UPDATE "tabDP Facility"
                SET extra_data = NULL
                WHERE name = %(n)s
                """,
                {"n": fac_name},
            )
            null_row = frappe.db.sql(
                'SELECT extra_data FROM "tabDP Facility" WHERE name = %(n)s',
                {"n": fac_name},
                as_dict=True,
            )[0]
            self.assertIsNone(null_row["extra_data"])
        finally:
            frappe.db.sql(
                'DELETE FROM "tabDP Facility Sub Row" WHERE name = %(n)s',
                {"n": sr_name},
            )
            frappe.db.sql(
                'DELETE FROM "tabDP Facility" WHERE name = %(n)s',
                {"n": fac_name},
            )

    def test_schema_sync_does_not_revert_jsonb(self):
        from frappe.database.schema import DbColumn

        class _FakeTable:
            def __init__(self):
                self.change_type = []

        col = DbColumn(
            table=_FakeTable(),
            fieldname="extra_data",
            fieldtype="JSON",
            length=None,
            default=None,
            set_index=0,
            options=None,
            unique=0,
            precision=None,
            not_nullable=0,
        )
        col.build_for_alter_table(
            {
                "type": "jsonb",
                "index": False,
                "unique": False,
                "default": None,
                "not_nullable": False,
            }
        )
        self.assertEqual(col.table.change_type, [])
