"""Seed DỮ LIỆU MẪU tự chứa (self-contained) cho Dataplatform Manager.

Khác với `seed_dataplatform.py` (đọc file Excel thật trong --data-dir), file này
sinh dữ liệu mẫu HARD-CODED ngay trong script — KHÔNG cần file ngoài. Dùng để
dev / demo frontend_dataplatform có ngay sectors + loại cơ sở + cơ sở + bảng con
(kể cả bảng con lồng) + master item + dashboard chart để hiển thị.

Tái sử dụng SECTOR_SPEC, FACILITY_TYPE_SPEC và các helper INSERT của
seed_dataplatform.py để schema luôn đồng bộ.

CÁCH CHẠY (trong container Frappe):
  docker exec bimspace-frappe-1 /home/frappe/frappe-bench/env/bin/python \\
      /workspace/apps/appgeo/appgeo/dataplatform__manager/seed/seed_demo.py \\
      --site bimspace.local --wipe

  # hoặc qua bench execute:
  bench --site bimspace.local execute \\
      appgeo.dataplatform__manager.seed.seed_demo.run --kwargs '{"wipe": true}'
"""
from __future__ import annotations

import argparse
import json
import uuid
from typing import Optional

try:
    import frappe  # noqa: F401
    HAS_FRAPPE = True
except ImportError:
    HAS_FRAPPE = False

# Tái sử dụng spec schema + helper từ importer chính (schema luôn đồng bộ).
# Hỗ trợ cả import dạng package (bench execute) lẫn chạy file standalone.
try:
    from .seed_dataplatform import (  # noqa: E402
        SECTOR_SPEC, FACILITY_TYPE_SPEC, DEFAULT_WARD,
        seed_sectors, seed_facility_types, insert_facility,
        insert_sub_row, ensure_master_item, wipe_all_data, _now,
    )
except ImportError:  # chạy `python seed_demo.py` trực tiếp (không có parent package)
    import os as _os
    import sys as _sys
    _sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__)))
    from seed_dataplatform import (  # type: ignore  # noqa: E402
        SECTOR_SPEC, FACILITY_TYPE_SPEC, DEFAULT_WARD,
        seed_sectors, seed_facility_types, insert_facility,
        insert_sub_row, ensure_master_item, wipe_all_data, _now,
    )


# Tọa độ tham chiếu: trung tâm phường Sơn Trà, Đà Nẵng (~16.087, 108.243).
# Mỗi cơ sở lệch nhẹ để marker không chồng nhau trên bản đồ.
_BASE_LAT = 16.0870
_BASE_LNG = 108.2430

# Bảng màu cesium theo từng sector (đồng bộ SECTOR_SPEC).
_SECTOR_COLOR = {sk: color for sk, _sn, _icon, color, _oi in SECTOR_SPEC}


def _coord(i: int) -> tuple[float, float]:
    """Sinh tọa độ rải đều quanh tâm Sơn Trà (deterministic theo index)."""
    # lưới ~ 11x11 bước 0.0025 độ (~270m)
    row = i // 11
    col = i % 11
    lat = _BASE_LAT + (row - 5) * 0.0025
    lng = _BASE_LNG + (col - 5) * 0.0025
    return round(lat, 6), round(lng, 6)


# ─── DỮ LIỆU MẪU theo (sector, type_name) ────────────────────────────────────
#
# Mỗi entry: (sector, type_name) -> list các cơ sở.
# Mỗi cơ sở: {
#   "name": tên cơ sở,
#   "address"/"ward"/"phone"/"manager_name"/...: cột gốc DP Facility (optional),
#   "extra": {key: value}  -> đổ vào extra_data (theo extra_schema của type),
#   "sub": {sub_table_key: [ {row_data}, ... ]}  -> bảng con phẳng,
#   "nested": [ (parent_sub_key, parent_index, child_key, [ {row_data} ]) ]
#             -> bảng con LỒNG, gắn vào dòng cha thứ `parent_index` của
#                sub[parent_sub_key].
# }
DEMO: dict[tuple[str, str], list[dict]] = {
    # ═══════════════ GIÁO DỤC ═══════════════
    ("giao-duc", "Trường Tiểu học"): [
        {
            "name": "Trường Tiểu học Ngô Gia Tự",
            "address": "12 Ngô Quyền", "phone": "0236 3831 555",
            "manager_name": "Nguyễn Thị Lan",
            "extra": {
                "mo_hinh": "Bán trú", "loai_hinh": "Công lập",
                "so_gv": 42, "so_hs": 980, "dat_chuan_qg": 1,
                "email": "th.ngogiatu@danang.edu.vn",
            },
            "sub": {
                "giao_vien": [
                    {"ho_ten": "Nguyễn Thị Lan", "vai_tro": "Hiệu trưởng",
                     "gioi_tinh": "Nữ", "trinh_do": "Thạc sĩ", "sdt": "0905 111 222"},
                    {"ho_ten": "Trần Văn Hùng", "vai_tro": "Giáo viên",
                     "gioi_tinh": "Nam", "trinh_do": "Đại học", "mon_day": "Toán"},
                ],
                "lop_hoc": [
                    {"ten_lop": "1A", "khoi": "1", "nam_hoc": "2025-2026", "si_so": 35},
                    {"ten_lop": "2B", "khoi": "2", "nam_hoc": "2025-2026", "si_so": 33},
                ],
            },
            "nested": [
                ("lop_hoc", 0, "hoc_sinh", [
                    {"ho_ten": "Lê Minh An", "gioi_tinh": "Nam", "ngay_sinh": "2019-03-12",
                     "ho_ten_phu_huynh": "Lê Văn Bình", "sdt_phu_huynh": "0901 234 567"},
                    {"ho_ten": "Phạm Thu Hà", "gioi_tinh": "Nữ", "ngay_sinh": "2019-07-05",
                     "ho_ten_phu_huynh": "Phạm Văn Cường", "sdt_phu_huynh": "0902 345 678"},
                ]),
            ],
        },
        {
            "name": "Trường Tiểu học Trần Cao Vân",
            "address": "45 Trần Cao Vân", "phone": "0236 3759 888",
            "manager_name": "Đỗ Quang Vinh",
            "extra": {"mo_hinh": "Không bán trú", "loai_hinh": "Công lập",
                      "so_gv": 30, "so_hs": 620},
            "sub": {
                "giao_vien": [
                    {"ho_ten": "Đỗ Quang Vinh", "vai_tro": "Hiệu trưởng",
                     "gioi_tinh": "Nam", "trinh_do": "Đại học"},
                ],
            },
        },
    ],
    ("giao-duc", "Trường THCS"): [
        {
            "name": "[Demo] THCS Lý Tự Trọng",
            "address": "15 Ngô Quyền, Sơn Trà", "phone": "0236 3831 101",
            "manager_name": "Nguyễn Văn Khoa",
            "extra": {
                "loai_hinh": "Công lập", "so_gv": 48, "so_hs": 920, "dat_chuan_qg": 1,
                "do_tuoi": "11-15 tuổi", "email": "thcs.lytutrong@danang.edu.vn",
            },
            "sub": {
                "giao_vien": [
                    {"ho_ten": "Nguyễn Văn Khoa", "vai_tro": "Hiệu trưởng",
                     "gioi_tinh": "Nam", "trinh_do": "Thạc sĩ", "mon_day": "Toán"},
                    {"ho_ten": "Lê Hoàng Nam", "vai_tro": "Chủ nhiệm",
                     "gioi_tinh": "Nam", "trinh_do": "Đại học", "mon_day": "Tiếng Anh"},
                ],
                "lop_hoc": [
                    {"ten_lop": "6A1", "khoi": "6", "nam_hoc": "2025-2026", "si_so": 38},
                    {"ten_lop": "7B2", "khoi": "7", "nam_hoc": "2025-2026", "si_so": 36},
                ],
            },
            "nested": [
                ("lop_hoc", 0, "hoc_sinh", [
                    {"ho_ten": "Nguyễn Minh An", "gioi_tinh": "Nam", "ngay_sinh": "2013-03-12",
                     "ho_ten_phu_huynh": "Nguyễn Văn Bình", "sdt_phu_huynh": "0901 100 101"},
                    {"ho_ten": "Trần Thu Trang", "gioi_tinh": "Nữ", "ngay_sinh": "2013-07-22",
                     "ho_ten_phu_huynh": "Trần Văn Cường", "sdt_phu_huynh": "0901 100 102"},
                ]),
                ("lop_hoc", 1, "hoc_sinh", [
                    {"ho_ten": "Phạm Gia Bảo", "gioi_tinh": "Nam", "ngay_sinh": "2012-05-18",
                     "ho_ten_phu_huynh": "Phạm Văn Em", "sdt_phu_huynh": "0901 100 201"},
                ]),
            ],
        },
    ],
    ("giao-duc", "Trường mầm non"): [
        {
            "name": "Trường Mầm non Hoa Mai",
            "address": "88 Lê Văn Hưu", "phone": "0236 3826 444",
            "manager_name": "Võ Thị Thu",
            "extra": {"loai_hinh": "Công lập", "so_gv": 18, "so_hs": 240,
                      "do_tuoi": "3-5 tuổi", "song_ngu": 0},
            "sub": {
                "thuc_don": [
                    {"ngay": "Thứ Hai", "do_tuoi": "3-5 tuổi",
                     "bua_sang": "Cháo thịt bằm", "bua_trua": "Cơm cá kho, canh rau",
                     "bua_xe": "Sữa chua"},
                    {"ngay": "Thứ Ba", "do_tuoi": "3-5 tuổi",
                     "bua_sang": "Bún gà", "bua_trua": "Cơm thịt heo, canh bí",
                     "bua_xe": "Bánh flan"},
                ],
            },
        },
    ],

    # ═══════════════ Y TẾ ═══════════════
    ("y-te", "Nhà thuốc"): [
        {
            "name": "Nhà thuốc Phước An",
            "address": "23 Ngô Quyền", "phone": "0905 678 901",
            "extra": {"chu_co_so": "Hoàng Văn Phước", "van_bang_cchn": "Dược sĩ ĐH",
                      "so_giay_phep": "GPP-2024-0123", "ngay_cap": "2024-02-15",
                      "dat_chuan": "GPP"},
        },
        {
            "name": "Nhà thuốc Long Châu - CN Sơn Trà",
            "address": "150 Ngô Quyền", "phone": "1800 6928",
            "extra": {"chu_co_so": "Công ty CP Dược phẩm FPT Long Châu",
                      "so_giay_phep": "GPP-2023-0456", "dat_chuan": "GPP",
                      "website": "https://nhathuoclongchau.com.vn"},
        },
    ],
    ("y-te", "Cơ sở ATTP"): [
        {
            "name": "Bếp ăn tập thể Cơm Niêu Sơn Trà",
            "address": "5 Hà Bổng", "phone": "0236 3941 222",
            "extra": {"chu_co_so": "Nguyễn Văn Tài",
                      "loai_hinh": "Dịch vụ ăn uống",
                      "so_chung_nhan_attp": "ATTP-2025-0078",
                      "ngay_cap": "2025-01-20", "ngay_het_han": "2028-01-20"},
        },
    ],

    # ═══════════════ VĂN HÓA - DU LỊCH ═══════════════
    ("van-hoa-du-lich", "Cơ sở lưu trú du lịch"): [
        {
            "name": "Khách sạn Mường Thanh Sơn Trà",
            "address": "270 Võ Nguyên Giáp", "phone": "0236 3979 888",
            "extra": {"hang_sao": "4 sao", "loai_luu_tru": "Khách sạn",
                      "so_phong": 180, "website": "https://luxurysontra.muongthanh.com"},
        },
        {
            "name": "Homestay Biển Xanh",
            "address": "12 Hồ Nghinh", "phone": "0905 333 444",
            "extra": {"hang_sao": "Không xếp hạng", "loai_luu_tru": "Homestay",
                      "so_phong": 8},
        },
    ],
    ("van-hoa-du-lich", "Karaoke"): [
        {
            "name": "Karaoke Idol",
            "address": "78 Phạm Văn Đồng", "manager_name": "Trần Thị Bích",
            "extra": {"chu_co_so": "Trần Thị Bích", "so_phong": 12,
                      "so_giay_phep": "KRK-2024-0011", "ngay_cap": "2024-05-10"},
        },
    ],

    # ═══════════════ KINH TẾ ═══════════════
    ("kinh-te", "Doanh nghiệp"): [
        {"name": "Công ty TNHH Hải Sản Sơn Trà", "address": "33 Vân Đồn",
         "ward": DEFAULT_WARD, "extra": {"mst": "0401234567", "tinh_trang": "Đang hoạt động"}},
        {"name": "Công ty CP Du lịch Biển Đông", "address": "9 Hồ Nghinh",
         "ward": DEFAULT_WARD, "extra": {"mst": "0407654321", "tinh_trang": "Đang hoạt động"}},
        {"name": "DNTN Cơ khí Tiến Phát", "address": "120 Ngô Quyền",
         "ward": DEFAULT_WARD, "extra": {"mst": "0401112223", "tinh_trang": "Tạm ngừng"}},
    ],
    ("kinh-te", "Hộ kinh doanh"): [
        {
            "name": "Quán Phở Bắc Hải",
            "address": "56 Hà Bổng", "phone": "0905 222 333",
            "extra": {"mst": "8401234567", "ten_nganh_chinh": "Dịch vụ ăn uống",
                      "von": "50.000.000", "lao_dong": 5, "tinh_trang": "Đang hoạt động"},
            "sub": {
                "chu_ho": [
                    {"ho_ten": "Đặng Văn Hải", "gioi_tinh": "Nam",
                     "ngay_sinh": "1985-06-20", "quoc_tich": "Việt Nam",
                     "cccd": "048085001234", "dia_chi_tt": "56 Hà Bổng, Sơn Trà"},
                ],
            },
        },
    ],
    ("kinh-te", "Chợ"): [
        {
            "name": "Chợ Mân Thái",
            "ward": DEFAULT_WARD,
            "extra": {"phan_hang": "Hạng 2", "dien_tich_chung": 4200,
                      "don_vi_quan_ly": "Trung tâm Cung ứng DVSN công phường Sơn Trà"},
            "sub": {
                "merchants": [
                    {"ma_kh": "KH001", "ten_kh": "Nguyễn Thị Mai", "so_lo": "A-12",
                     "loai_kh": "Khách hàng cá nhân", "nganh_hang": "Hải sản",
                     "khu_vuc": "Khu A", "dien_tich": 6},
                    {"ma_kh": "KH002", "ten_kh": "Lê Văn Tâm", "so_lo": "B-05",
                     "loai_kh": "Khách hàng cá nhân", "nganh_hang": "Rau củ quả",
                     "khu_vuc": "Khu B", "dien_tich": 4},
                ],
            },
            "nested": [
                # Thu phí cố định gắn vào tiểu thương đầu tiên (KH001)
                ("merchants", 0, "fees", [
                    {"ky_bao_cao": "THÁNG 5 NĂM 2026", "khu_vuc": "Khu A",
                     "nganh_hang": "Hải sản", "phai_thu_tong": 350000,
                     "thuc_thu_tong": 350000, "no_cuoi_ky": 0, "da_nop_den": "Tháng 5/2026"},
                    {"ky_bao_cao": "THÁNG 6 NĂM 2026", "khu_vuc": "Khu A",
                     "nganh_hang": "Hải sản", "phai_thu_tong": 350000,
                     "thuc_thu_tong": 200000, "no_cuoi_ky": 150000, "da_nop_den": "Tháng 6/2026"},
                ]),
            ],
        },
    ],

    # ═══════════════ XÃ HỘI ═══════════════
    ("xa-hoi", "Cơ sở tín ngưỡng"): [
        {
            "name": "Đình làng Mân Thái",
            "address": "Khu vực Mân Thái", "manager_name": "Cụ Trần Văn Cầu",
            "extra": {"loai_hinh": "Đình", "nguoi_dai_dien": "Trần Văn Cầu",
                      "di_tich": 1, "da_dang_ky": 1, "nam_xay_dung": "1920",
                      "so_chuc_sac": 3, "so_tin_do": 0,
                      "le_trong_nam": "Lễ Cầu Ngư (tháng 2 ÂL)"},
            "sub": {
                "nhan_su": [
                    {"ho_ten": "Trần Văn Cầu", "nam_sinh": "1948",
                     "chuc_vu": "Trưởng ban quản lý", "que_quan": "Sơn Trà, Đà Nẵng"},
                ],
            },
        },
    ],
    ("xa-hoi", "Nhà sinh hoạt cộng đồng"): [
        {"name": "Nhà SHCĐ Tổ 5 Mân Thái", "address": "Tổ 5, Mân Thái",
         "extra": {"suc_chua": 120, "dien_tich": 200}},
    ],

    # ═══════════════ XÂY DỰNG ═══════════════
    ("xay-dung", "Giấy phép xây dựng"): [
        {
            "name": "GPXD - Nhà ở ông Nguyễn Văn A",
            "address": "78 Lê Văn Hưu",
            "extra": {"chu_dau_tu": "Nguyễn Văn A", "so_gp": "GPXD-2026-0157",
                      "ngay_cap": "2026-03-01", "loai_cong_trinh": "Nhà ở riêng lẻ",
                      "dien_tich": "120 m²", "quy_mo": "3 tầng"},
        },
    ],

    # ═══════════════ CNTT ═══════════════
    ("cntt", "Quán Internet"): [
        {
            "name": "Net Phương Đông",
            "address": "210 Ngô Quyền", "phone": "0905 444 555",
            "extra": {"mst": "8409998887", "so_giay_cn": "GCN-NET-2024-009",
                      "ngay_cap": "2024-08-12", "dien_tich_phong_may": "60 m²",
                      "loai_diem": "Đại lý Internet", "ho_ten_dai_dien": "Hồ Văn Đông"},
        },
    ],

    # ═══════════════ TÀI NGUYÊN - MÔI TRƯỜNG ═══════════════
    ("moi-truong", "Điểm thu gom rác"): [
        {"name": "Điểm tập kết rác Hồ Nghinh", "address": "Cuối đường Hồ Nghinh",
         "extra": {"loai_diem": "Điểm tập kết", "tan_suat": "2 lần/ngày"}},
        {"name": "Điểm trung chuyển Phạm Văn Đồng", "address": "Bãi Phạm Văn Đồng",
         "extra": {"loai_diem": "Điểm trung chuyển", "tan_suat": "1 lần/ngày"}},
    ],
}


# ─── DASHBOARD CHARTS mẫu ─────────────────────────────────────────────────────
# (sector, title, chart_type, source, facility_type, sub_table_key, group_by,
#  metric, metric_field, color, order_idx)
DEMO_CHARTS = [
    ("giao-duc", "Số trường theo loại", "bar", "facility", None, None,
     "facility_type", "count", None, "#4CAF50", 1),
    ("kinh-te", "Doanh nghiệp theo tình trạng", "donut", "facility", None, None,
     "tinh_trang", "count", None, "#FF9800", 1),
    ("y-te", "Cơ sở y tế theo loại", "pie", "facility", None, None,
     "facility_type", "count", None, "#F44336", 1),
    ("van-hoa-du-lich", "Cơ sở lưu trú theo hạng sao", "bar", "facility", None, None,
     "hang_sao", "count", None, "#9C27B0", 1),
]


def _insert_chart(spec, ft_map):
    (sector, title, chart_type, source, ft_name, sub_key, group_by,
     metric, metric_field, color, order_idx) = spec
    facility_type = ft_map.get((sector, ft_name)) if ft_name else None
    name = f"DP-CH-{uuid.uuid4().hex[:8].upper()}"
    now = _now()
    frappe.db.sql(
        '''INSERT INTO "tabDP Dashboard Chart"
           (name, creation, modified, modified_by, owner, docstatus, idx,
            sector, title, chart_type, source, facility_type, sub_table_key,
            group_by, metric, metric_field, filters, color, order_idx, extra_config)
           VALUES (%(n)s, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0,
                   %(sector)s, %(title)s, %(ct)s, %(src)s, %(ft)s, %(sk)s,
                   %(gb)s, %(m)s, %(mf)s, NULL, %(color)s, %(oi)s, NULL)''',
        {"n": name, "now": now, "sector": sector, "title": title, "ct": chart_type,
         "src": source, "ft": facility_type, "sk": sub_key, "gb": group_by,
         "m": metric, "mf": metric_field, "color": color, "oi": order_idx},
    )
    return name


def _table_exists(table: str) -> bool:
    res = frappe.db.sql(
        "SELECT to_regclass(%(t)s) AS reg", {"t": f'"{table}"'}, as_dict=True
    )
    return bool(res and res[0].get("reg"))


def seed_demo_facilities(ft_map: dict) -> dict:
    """Đổ cơ sở + bảng con + bảng con lồng + master item từ DEMO (hard-coded)."""
    print("[demo] Facilities / sub rows / masters...")

    # Master items dùng chung cho bảng con
    for v in ["Khách hàng cá nhân", "Khách hàng doanh nghiệp"]:
        ensure_master_item("loai_kh", v)
    for v in ["Hải sản", "Rau củ quả", "Thịt", "Tạp hóa", "Quần áo"]:
        ensure_master_item("nganh_hang", v)
    for v in ["Cố định", "Tạm thời", "Lưu động"]:
        ensure_master_item("loai_mat_bang", v)
    for v in ["Khu A", "Khu B", "Khu C"]:
        ensure_master_item("khu_vuc", v)

    total_fac = total_sub = total_nested = 0
    idx = 0
    for (sector, type_name), facilities in DEMO.items():
        ft_id = ft_map.get((sector, type_name))
        if not ft_id:
            print(f"[demo]   ! Bỏ qua — không tìm thấy loại '{type_name}' ({sector})")
            continue
        color = _SECTOR_COLOR.get(sector, "#2196F3")
        for f in facilities:
            lat, lng = _coord(idx)
            idx += 1
            payload = {
                "address": f.get("address", ""),
                "ward": f.get("ward", DEFAULT_WARD),
                "phone": f.get("phone", ""),
                "email": f.get("email", ""),
                "website": f.get("website", ""),
                "manager_name": f.get("manager_name", ""),
                "latitude": lat, "longitude": lng,
                "cesium_color": color,
                "cesium_label": f["name"],
            }
            fac_id = insert_facility(ft_id, f["name"], payload, f.get("extra", {}))
            total_fac += 1

            # Bảng con phẳng — giữ tham chiếu dòng cha để gắn bảng con lồng
            sub_rows_created: dict[str, list[str]] = {}
            for sub_key, rows in (f.get("sub") or {}).items():
                names = []
                for rd in rows:
                    sr_name = insert_sub_row(fac_id, sub_key, rd)
                    names.append(sr_name)
                    total_sub += 1
                sub_rows_created[sub_key] = names

            # Bảng con LỒNG: key = "<parentSubKey>::<parentRowName>::<childKey>"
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
    print(f"[demo]   {total_fac} facilities, {total_sub} sub rows, "
          f"{total_nested} nested rows")
    return {"facilities": total_fac, "sub_rows": total_sub, "nested_rows": total_nested}


def seed_demo_charts(ft_map: dict) -> dict:
    if not _table_exists("tabDP Dashboard Chart"):
        print("[demo]   ! Bảng 'tabDP Dashboard Chart' chưa tồn tại — bỏ qua charts")
        return {"charts": 0, "skipped": "no_table"}
    print("[demo] Dashboard charts...")
    n = 0
    for spec in DEMO_CHARTS:
        _insert_chart(spec, ft_map)
        n += 1
    frappe.db.commit()
    print(f"[demo]   {n} charts")
    return {"charts": n}


def _wipe_demo():
    """Xóa toàn bộ dữ liệu (gồm cả charts) trước khi seed lại."""
    wipe_all_data()  # facilities, sub rows, facility types, master items
    if _table_exists("tabDP Dashboard Chart"):
        frappe.db.sql('DELETE FROM "tabDP Dashboard Chart"')
        frappe.db.commit()


def run(wipe: bool = False) -> dict:
    if not HAS_FRAPPE:
        raise RuntimeError("Phải chạy trong môi trường Frappe")

    print(f"[demo] wipe = {wipe}")
    if wipe:
        _wipe_demo()

    seed_sectors()
    ft_map = seed_facility_types()

    summary = {"wipe": wipe}
    summary.update(seed_demo_facilities(ft_map))
    summary.update(seed_demo_charts(ft_map))

    total_fac = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility"')[0][0]
    total_sub = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility Sub Row"')[0][0]
    total_mi = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Master Item"')[0][0]
    total_ft = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility Type"')[0][0]
    summary["totals"] = {
        "sectors": len(SECTOR_SPEC), "facility_types": total_ft,
        "facilities": total_fac, "sub_rows": total_sub, "master_items": total_mi,
    }
    print(f"[demo] DONE — {total_ft} types, {total_fac} facilities, "
          f"{total_sub} sub rows, {total_mi} master items")
    return summary


def _standalone_main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--site", default="bimspace.local")
    parser.add_argument("--wipe", action="store_true")
    args = parser.parse_args()

    global frappe, HAS_FRAPPE
    import frappe as _frappe
    frappe = _frappe
    HAS_FRAPPE = True
    frappe.init(site=args.site)
    frappe.connect()
    frappe.set_user("Administrator")
    try:
        run(wipe=args.wipe)
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
