"""Seed riêng cho 4 lĩnh vực điều hành phường: Đảng ủy, HĐND, UBND, MTTQ.

Script này chỉ seed SECTORS + FACILITY TYPES cho 4 lĩnh vực mới.
KHÔNG wipe dữ liệu cơ sở vật lý (Facility/Sub-row) hiện có.

CÁCH CHẠY (standalone trong Docker):
    docker exec -w /home/frappe/frappe-bench/sites <container> \\
        /home/frappe/frappe-bench/env/bin/python \\
        /workspace/apps/appgeo/appgeo/dataplatform__manager/seed/seed_phuong_chinh_quyen.py \\
        --site bimspace.local

Tham số tuỳ chọn:
    --wipe-sectors-only   Xóa 4 sectors + facility types rồi seed lại
                          (chỉ xóa tabDP Sector + tabDP Facility Type liên quan,
                           KHÔNG đụng đến tabDP Facility hay tabDP Facility Sub Row)
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import uuid

try:
    import frappe
    HAS_FRAPPE = True
except ImportError:
    HAS_FRAPPE = False

try:
    from .seed_dataplatform import SECTOR_SPEC, FACILITY_TYPE_SPEC, _now
except ImportError:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from seed_dataplatform import SECTOR_SPEC, FACILITY_TYPE_SPEC, _now  # type: ignore


PHUONG_SECTORS = {"dang-uy", "hdnd-phuong", "ubnd-phuong", "mttq-phuong"}


def wipe_phuong_data():
    """Xóa facility types và sectors của 4 khối — KHÔNG xóa Facility/Sub-row."""
    print("[wipe] Xóa Facility Types của 4 khối phường...")
    for sk in PHUONG_SECTORS:
        frappe.db.sql('DELETE FROM "tabDP Facility Type" WHERE sector = %(s)s', {"s": sk})
    frappe.db.commit()

    print("[wipe] Xóa Sectors của 4 khối phường...")
    for sk in PHUONG_SECTORS:
        frappe.db.sql('DELETE FROM "tabDP Sector" WHERE sector_key = %(k)s', {"k": sk})
    frappe.db.commit()
    print("[wipe]   Done")


def seed_phuong_sectors():
    """UPSERT 4 sectors mới."""
    print("[seed] Sectors điều hành phường...")
    now = _now()
    phuong_spec = [(sk, sn, icon, color, oi) for sk, sn, icon, color, oi in SECTOR_SPEC
                   if sk in PHUONG_SECTORS]
    for sk, sn, icon, color, oi in phuong_spec:
        existing = frappe.db.sql('SELECT name FROM "tabDP Sector" WHERE sector_key=%(k)s',
                                  {"k": sk}, as_dict=True)
        if existing:
            frappe.db.sql(
                'UPDATE "tabDP Sector" SET sector_name=%(n)s, icon=%(i)s, color=%(c)s, '
                'order_idx=%(o)s, is_active=1, modified=%(now)s WHERE sector_key=%(k)s',
                {"k": sk, "n": sn, "i": icon, "c": color, "o": oi, "now": now},
            )
            print(f"[seed]   UPDATED: {sk} -> {sn}")
        else:
            frappe.db.sql(
                'INSERT INTO "tabDP Sector" '
                '(name, sector_key, sector_name, icon, color, order_idx, is_active, creation, modified) '
                'VALUES (%(k)s, %(k)s, %(n)s, %(i)s, %(c)s, %(o)s, 1, %(now)s, %(now)s)',
                {"k": sk, "n": sn, "i": icon, "c": color, "o": oi, "now": now},
            )
            print(f"[seed]   INSERTED: {sk} -> {sn}")
    frappe.db.commit()
    print(f"[seed]   {len(phuong_spec)} sectors OK")


def seed_phuong_facility_types() -> int:
    """Chèn 28 facility types mới (7 loại x 4 sectors)."""
    print("[seed] Facility Types điều hành phường...")
    now = _now()
    count = 0
    phuong_types = [(sk, tn, icon, color, extra, sub)
                    for sk, tn, icon, color, extra, sub in FACILITY_TYPE_SPEC
                    if sk in PHUONG_SECTORS]
    for sk, tn, icon, color, extra_schema, sub_schema in phuong_types:
        existing = frappe.db.sql(
            'SELECT name FROM "tabDP Facility Type" WHERE type_name=%(t)s AND sector=%(s)s',
            {"t": tn, "s": sk}, as_dict=True
        )
        if existing:
            print(f"[seed]   SKIP (exists): [{sk}] {tn}")
            continue
        ft_id = f"DP-FT-{uuid.uuid4().hex[:8].upper()}"
        frappe.db.sql(
            '''INSERT INTO "tabDP Facility Type"
               (name, creation, modified, modified_by, owner, docstatus, idx,
                type_name, description, icon, color, sector, extra_schema, sub_table_schema)
               VALUES (%(n)s, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0,
                       %(t)s, '', %(i)s, %(c)s, %(s)s, %(es)s, %(ss)s)''',
            {"n": ft_id, "now": now, "t": tn, "i": icon, "c": color, "s": sk,
             "es": json.dumps(extra_schema, ensure_ascii=False),
             "ss": json.dumps(sub_schema, ensure_ascii=False)},
        )
        print(f"[seed]   INSERTED: [{sk}] {tn}")
        count += 1
    frappe.db.commit()
    print(f"[seed]   {count} facility types inserted")
    return count


def run(wipe_sectors_only: bool = False) -> dict:
    if not HAS_FRAPPE:
        raise RuntimeError("Phai chay trong moi truong Frappe")
    print("=" * 60)
    print(" SEED: 4 Linh vuc dieu hanh phuong")
    print("  Dang uy | HDND phuong | UBND phuong | MTTQ phuong")
    print("=" * 60)
    if wipe_sectors_only:
        wipe_phuong_data()
    seed_phuong_sectors()
    count_ft = seed_phuong_facility_types()
    sector_count = frappe.db.sql(
        'SELECT COUNT(*) FROM "tabDP Sector" WHERE sector_key IN %(keys)s',
        {"keys": tuple(PHUONG_SECTORS)}, as_dict=False
    )[0][0]
    ft_count = frappe.db.sql(
        'SELECT COUNT(*) FROM "tabDP Facility Type" WHERE sector IN %(keys)s',
        {"keys": tuple(PHUONG_SECTORS)}, as_dict=False
    )[0][0]
    summary = {
        "sectors_seeded": sector_count,
        "facility_types_inserted": count_ft,
        "facility_types_total": ft_count,
        "sectors": sorted(PHUONG_SECTORS),
    }
    print()
    print("=" * 60)
    print(f" DONE - {sector_count} sectors, {ft_count} facility types")
    print("=" * 60)
    return summary


def _standalone_main():
    parser = argparse.ArgumentParser(
        description="Seed 4 linh vuc dieu hanh phuong vao Dataplatform Manager"
    )
    parser.add_argument("--site", default="bimspace.local")
    parser.add_argument("--wipe-sectors-only", action="store_true",
                        help="Xoa 4 sectors + facility types roi seed lai")
    args = parser.parse_args()
    global frappe, HAS_FRAPPE
    import frappe as _frappe
    frappe = _frappe
    HAS_FRAPPE = True
    frappe.init(site=args.site)
    frappe.connect()
    frappe.set_user("Administrator")
    try:
        result = run(wipe_sectors_only=args.wipe_sectors_only)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
