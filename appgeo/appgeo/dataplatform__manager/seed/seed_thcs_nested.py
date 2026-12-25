"""Seed dữ liệu ảo Trường THCS (Giáo dục) kèm bảng con lồng Lớp học → Học sinh.

Không wipe toàn bộ DB — chỉ thêm/ghi đè các cơ sở demo có tiền tố tên cố định.

Cách chạy (từ thư mục sites của bench):
  ../env/bin/python \\
    ../apps/appgeo/appgeo/dataplatform__manager/seed/seed_thcs_nested.py \\
    --site bimspace.local

  # hoặc:
  bench --site bimspace.local execute \\
    appgeo.dataplatform__manager.seed.seed_thcs_nested.run
"""
from __future__ import annotations

import argparse
import json
import uuid

try:
    import frappe
    HAS_FRAPPE = True
except ImportError:
    HAS_FRAPPE = False

try:
    from .seed_dataplatform import (
        DEFAULT_WARD,
        SCHOOL_COMMON_FIELDS,
        SCHOOL_SUB_TABLES,
        insert_facility,
        insert_sub_row,
        seed_sectors,
        _now,
    )
except ImportError:
    import os as _os
    import sys as _sys
    _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
    from seed_dataplatform import (  # type: ignore
        DEFAULT_WARD,
        SCHOOL_COMMON_FIELDS,
        SCHOOL_SUB_TABLES,
        insert_facility,
        insert_sub_row,
        seed_sectors,
        _now,
    )

SECTOR = "giao-duc"
TYPE_NAME = "Trường THCS"
DEMO_PREFIX = "[Demo] THCS "

# 3 trường demo — đủ giao viên / lớp / học sinh lồng / thực đơn để test export & UI
THCS_DEMO: list[dict] = [
    {
        "name": f"{DEMO_PREFIX}Lý Tự Trọng",
        "address": "15 Ngô Quyền, Sơn Trà",
        "phone": "0236 3831 101",
        "manager_name": "Nguyễn Văn Khoa",
        "extra": {
            "mst": "0401987654",
            "website": "https://thcslytutrong.edu.vn",
            "email": "thcs.lytutrong@danang.edu.vn",
            "so_gv": 48,
            "so_hs": 920,
            "kiem_dinh": "Đạt",
            "dat_chuan_qg": 1,
            "loai_hinh": "Công lập",
            "do_tuoi": "11-15 tuổi",
            "chuong_trinh": "Chương trình GDPT 2018",
            "song_ngu": 0,
            "ngay_khai_giang": "2025-09-05",
            "hoc_phi": "Miễn học phí công lập",
        },
        "sub": {
            "giao_vien": [
                {"ho_ten": "Nguyễn Văn Khoa", "gioi_tinh": "Nam", "ngay_sinh": "1978-04-12",
                 "trinh_do": "Thạc sĩ", "mon_day": "Toán", "vai_tro": "Hiệu trưởng",
                 "sdt": "0905 111 001", "email": "khoa.nv@danang.edu.vn"},
                {"ho_ten": "Trần Thị Mai", "gioi_tinh": "Nữ", "ngay_sinh": "1985-08-20",
                 "trinh_do": "Đại học", "mon_day": "Ngữ văn", "vai_tro": "Hiệu phó",
                 "sdt": "0905 111 002", "email": "mai.tt@danang.edu.vn"},
                {"ho_ten": "Lê Hoàng Nam", "gioi_tinh": "Nam", "ngay_sinh": "1990-01-15",
                 "trinh_do": "Đại học", "mon_day": "Tiếng Anh", "vai_tro": "Chủ nhiệm",
                 "sdt": "0905 111 003", "email": "nam.lh@danang.edu.vn"},
                {"ho_ten": "Phạm Thu Hà", "gioi_tinh": "Nữ", "ngay_sinh": "1992-11-03",
                 "trinh_do": "Đại học", "mon_day": "Vật lý", "vai_tro": "Giáo viên",
                 "sdt": "0905 111 004", "email": "ha.pt@danang.edu.vn"},
            ],
            "lop_hoc": [
                {"ten_lop": "6A1", "khoi": "6", "nam_hoc": "2025-2026", "si_so": 38, "gvcn": "Lê Hoàng Nam"},
                {"ten_lop": "7B2", "khoi": "7", "nam_hoc": "2025-2026", "si_so": 36, "gvcn": "Phạm Thu Hà"},
                {"ten_lop": "8A", "khoi": "8", "nam_hoc": "2025-2026", "si_so": 40, "gvcn": "Trần Thị Mai"},
            ],
            "thuc_don": [
                {"ngay": "Thứ Hai", "do_tuoi": "11-15", "bua_sang": "Bánh mì trứng",
                 "bua_trua": "Cơm gà kho, canh rau", "bua_xe": "Sữa tươi"},
                {"ngay": "Thứ Ba", "do_tuoi": "11-15", "bua_sang": "Phở bò",
                 "bua_trua": "Cơm cá kho, rau xào", "bua_xe": "Trái cây"},
            ],
        },
        "nested": [
            ("lop_hoc", 0, "hoc_sinh", [
                {"ho_ten": "Nguyễn Minh An", "gioi_tinh": "Nam", "ngay_sinh": "2013-03-12",
                 "dia_chi": "12 Hà Bổng", "ho_ten_phu_huynh": "Nguyễn Văn Bình",
                 "sdt_phu_huynh": "0901 100 101"},
                {"ho_ten": "Trần Thu Trang", "gioi_tinh": "Nữ", "ngay_sinh": "2013-07-22",
                 "dia_chi": "45 Lê Hữu Trác", "ho_ten_phu_huynh": "Trần Văn Cường",
                 "sdt_phu_huynh": "0901 100 102"},
                {"ho_ten": "Lê Đức Huy", "gioi_tinh": "Nam", "ngay_sinh": "2013-01-08",
                 "dia_chi": "8 Hồ Nghinh", "ho_ten_phu_huynh": "Lê Thị Dung",
                 "sdt_phu_huynh": "0901 100 103"},
            ]),
            ("lop_hoc", 1, "hoc_sinh", [
                {"ho_ten": "Phạm Gia Bảo", "gioi_tinh": "Nam", "ngay_sinh": "2012-05-18",
                 "dia_chi": "33 Võ Nguyên Giáp", "ho_ten_phu_huynh": "Phạm Văn Em",
                 "sdt_phu_huynh": "0901 100 201"},
                {"ho_ten": "Hoàng Ngọc Anh", "gioi_tinh": "Nữ", "ngay_sinh": "2012-09-30",
                 "dia_chi": "19 Ngô Quyền", "ho_ten_phu_huynh": "Hoàng Thị Phương",
                 "sdt_phu_huynh": "0901 100 202"},
            ]),
            ("lop_hoc", 2, "hoc_sinh", [
                {"ho_ten": "Võ Thanh Sơn", "gioi_tinh": "Nam", "ngay_sinh": "2011-12-01",
                 "dia_chi": "77 Phạm Văn Đồng", "ho_ten_phu_huynh": "Võ Văn Giang",
                 "sdt_phu_huynh": "0901 100 301"},
                {"ho_ten": "Đặng Mỹ Linh", "gioi_tinh": "Nữ", "ngay_sinh": "2011-04-14",
                 "dia_chi": "5 Nguyễn Văn Thoại", "ho_ten_phu_huynh": "Đặng Văn Hùng",
                 "sdt_phu_huynh": "0901 100 302"},
                {"ho_ten": "Bùi Nhật Minh", "gioi_tinh": "Nam", "ngay_sinh": "2011-08-25",
                 "dia_chi": "102 Trần Hưng Đạo", "ho_ten_phu_huynh": "Bùi Thị Lan",
                 "sdt_phu_huynh": "0901 100 303"},
            ]),
        ],
    },
    {
        "name": f"{DEMO_PREFIX}Phan Châu Trinh",
        "address": "88 Lê Lợi, Hải Châu",
        "phone": "0236 3822 202",
        "manager_name": "Đỗ Quang Minh",
        "extra": {
            "mst": "0401876543",
            "email": "thcs.phanchautrinh@danang.edu.vn",
            "so_gv": 55,
            "so_hs": 1100,
            "dat_chuan_qg": 1,
            "loai_hinh": "Công lập",
            "do_tuoi": "11-15 tuổi",
            "chuong_trinh": "GDPT 2018 + tăng cường tiếng Anh",
            "song_ngu": 1,
            "ngay_khai_giang": "2025-09-05",
        },
        "sub": {
            "giao_vien": [
                {"ho_ten": "Đỗ Quang Minh", "gioi_tinh": "Nam", "trinh_do": "Thạc sĩ",
                 "mon_day": "Lịch sử", "vai_tro": "Hiệu trưởng", "sdt": "0905 222 001"},
                {"ho_ten": "Ngô Thị Hương", "gioi_tinh": "Nữ", "trinh_do": "Đại học",
                 "mon_day": "Sinh học", "vai_tro": "Chủ nhiệm", "sdt": "0905 222 002"},
            ],
            "lop_hoc": [
                {"ten_lop": "9A1", "khoi": "9", "nam_hoc": "2025-2026", "si_so": 42, "gvcn": "Ngô Thị Hương"},
                {"ten_lop": "6C", "khoi": "6", "nam_hoc": "2025-2026", "si_so": 37, "gvcn": "Đỗ Quang Minh"},
            ],
            "thuc_don": [
                {"ngay": "Thứ Tư", "do_tuoi": "11-15", "bua_sang": "Bún chả",
                 "bua_trua": "Cơm thịt kho tàu", "bua_xe": "Yaourt"},
            ],
        },
        "nested": [
            ("lop_hoc", 0, "hoc_sinh", [
                {"ho_ten": "Trịnh Văn Khoa", "gioi_tinh": "Nam", "ngay_sinh": "2010-02-11",
                 "dia_chi": "21 Ông Ích Khiêm", "ho_ten_phu_huynh": "Trịnh Văn Lâm",
                 "sdt_phu_huynh": "0902 200 101"},
                {"ho_ten": "Mai Thị Ngọc", "gioi_tinh": "Nữ", "ngay_sinh": "2010-06-19",
                 "dia_chi": "9 Phan Đình Phùng", "ho_ten_phu_huynh": "Mai Văn Nam",
                 "sdt_phu_huynh": "0902 200 102"},
            ]),
            ("lop_hoc", 1, "hoc_sinh", [
                {"ho_ten": "Châu Anh Tú", "gioi_tinh": "Nam", "ngay_sinh": "2013-10-07",
                 "dia_chi": "56 Đống Đa", "ho_ten_phu_huynh": "Châu Văn Phong",
                 "sdt_phu_huynh": "0902 200 201"},
            ]),
        ],
    },
    {
        "name": f"{DEMO_PREFIX}Nguyễn Duy Hiệu",
        "address": "120 Nguyễn Duy Hiệu, Sơn Trà",
        "phone": "0236 3911 303",
        "manager_name": "Huỳnh Thị Bích",
        "extra": {
            "mst": "0401765432",
            "so_gv": 36,
            "so_hs": 680,
            "dat_chuan_qg": 0,
            "loai_hinh": "Công lập",
            "do_tuoi": "11-15 tuổi",
            "ngay_khai_giang": "2025-09-05",
        },
        "sub": {
            "giao_vien": [
                {"ho_ten": "Huỳnh Thị Bích", "gioi_tinh": "Nữ", "trinh_do": "Đại học",
                 "mon_day": "Địa lý", "vai_tro": "Hiệu trưởng", "sdt": "0905 333 001"},
            ],
            "lop_hoc": [
                {"ten_lop": "7A", "khoi": "7", "nam_hoc": "2025-2026", "si_so": 34, "gvcn": "Huỳnh Thị Bích"},
            ],
        },
        "nested": [
            ("lop_hoc", 0, "hoc_sinh", [
                {"ho_ten": "Lý Bảo Châu", "gioi_tinh": "Nữ", "ngay_sinh": "2012-03-03",
                 "dia_chi": "14 Lý Tự Trọng", "ho_ten_phu_huynh": "Lý Văn Quân",
                 "sdt_phu_huynh": "0903 300 101"},
                {"ho_ten": "Tạ Minh Đức", "gioi_tinh": "Nam", "ngay_sinh": "2012-11-21",
                 "dia_chi": "66 An Thượng 29", "ho_ten_phu_huynh": "Tạ Thị Sen",
                 "sdt_phu_huynh": "0903 300 102"},
            ]),
        ],
    },
]


def _ensure_thcs_type() -> str:
    """Tìm hoặc tạo loại Trường THCS; luôn cập nhật schema (có bảng con lồng)."""
    rows = frappe.db.sql(
        '''SELECT name FROM "tabDP Facility Type"
           WHERE sector=%(s)s AND type_name=%(t)s
           ORDER BY modified DESC LIMIT 1''',
        {"s": SECTOR, "t": TYPE_NAME},
        as_dict=True,
    )
    now = _now()
    extra = json.dumps(SCHOOL_COMMON_FIELDS, ensure_ascii=False)
    sub = json.dumps(SCHOOL_SUB_TABLES, ensure_ascii=False)
    if rows:
        ft_id = rows[0]["name"]
        frappe.db.sql(
            '''UPDATE "tabDP Facility Type"
               SET extra_schema=%(es)s, sub_table_schema=%(ss)s,
                   icon='ri-school-line', color='#4CAF50', modified=%(now)s
               WHERE name=%(n)s''',
            {"n": ft_id, "es": extra, "ss": sub, "now": now},
        )
        print(f"[thcs] Cập nhật schema loại {TYPE_NAME} ({ft_id})")
        return ft_id

    ft_id = f"DP-FT-{uuid.uuid4().hex[:8].upper()}"
    frappe.db.sql(
        '''INSERT INTO "tabDP Facility Type"
           (name, creation, modified, modified_by, owner, docstatus, idx,
            type_name, description, icon, color, sector, extra_schema, sub_table_schema)
           VALUES (%(n)s, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0,
                   %(t)s, 'Seed demo THCS có bảng con lồng', 'ri-school-line', '#4CAF50',
                   %(s)s, %(es)s, %(ss)s)''',
        {"n": ft_id, "now": now, "t": TYPE_NAME, "s": SECTOR, "es": extra, "ss": sub},
    )
    print(f"[thcs] Tạo mới loại {TYPE_NAME} ({ft_id})")
    return ft_id


def _delete_previous_demo(ft_id: str) -> int:
    """Xóa các cơ sở demo cũ (theo tiền tố tên) và sub rows liên quan."""
    facs = frappe.db.sql(
        '''SELECT name FROM "tabDP Facility"
           WHERE facility_type=%(ft)s AND facility_name LIKE %(p)s''',
        {"ft": ft_id, "p": f"{DEMO_PREFIX}%"},
        as_dict=True,
    )
    if not facs:
        return 0
    for fac in facs:
        frappe.db.sql(
            'DELETE FROM "tabDP Facility Sub Row" WHERE facility=%(f)s',
            {"f": fac["name"]},
        )
        frappe.db.sql(
            'DELETE FROM "tabDP Facility" WHERE name=%(f)s',
            {"f": fac["name"]},
        )
    print(f"[thcs] Đã xóa {len(facs)} cơ sở demo cũ")
    return len(facs)


def run() -> dict:
    if not HAS_FRAPPE:
        raise RuntimeError("Phải chạy trong môi trường Frappe")

    seed_sectors()
    ft_id = _ensure_thcs_type()
    _delete_previous_demo(ft_id)

    total_fac = total_sub = total_nested = 0
    coords = [
        (16.0875, 108.2440),
        (16.0712, 108.2205),
        (16.0820, 108.2510),
    ]

    for i, f in enumerate(THCS_DEMO):
        lat, lng = coords[i % len(coords)]
        fac_id = insert_facility(
            ft_id,
            f["name"],
            {
                "address": f.get("address", ""),
                "ward": f.get("ward", DEFAULT_WARD),
                "phone": f.get("phone", ""),
                "manager_name": f.get("manager_name", ""),
                "email": f.get("extra", {}).get("email", ""),
                "website": f.get("extra", {}).get("website", ""),
                "latitude": lat,
                "longitude": lng,
                "cesium_color": "#4CAF50",
                "cesium_label": f["name"],
            },
            f.get("extra", {}),
        )
        total_fac += 1

        sub_rows_created: dict[str, list[str]] = {}
        for sub_key, rows in (f.get("sub") or {}).items():
            names = []
            for rd in rows:
                sr_name = insert_sub_row(fac_id, sub_key, rd)
                names.append(sr_name)
                total_sub += 1
            sub_rows_created[sub_key] = names

        for parent_sub_key, parent_idx, child_key, rows in (f.get("nested") or []):
            parents = sub_rows_created.get(parent_sub_key, [])
            if parent_idx >= len(parents):
                continue
            parent_name = parents[parent_idx]
            nested_key = f"{parent_sub_key}::{parent_name}::{child_key}"
            for rd in rows:
                insert_sub_row(fac_id, nested_key, rd)
                total_nested += 1

    frappe.db.commit()
    summary = {
        "facility_type": ft_id,
        "facilities": total_fac,
        "sub_rows": total_sub,
        "nested_rows": total_nested,
    }
    print(
        f"[thcs] DONE — {total_fac} trường, {total_sub} dòng bảng con, "
        f"{total_nested} dòng lồng (Lớp học → Học sinh)"
    )
    return summary


def _standalone_main():
    parser = argparse.ArgumentParser(description="Seed demo Trường THCS + bảng con lồng")
    parser.add_argument("--site", default="bimspace.local")
    args = parser.parse_args()

    global frappe, HAS_FRAPPE
    import frappe as _frappe
    frappe = _frappe
    HAS_FRAPPE = True

    frappe.init(site=args.site)
    frappe.connect()
    try:
        run()
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
