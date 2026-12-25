"""Seed ĐẦY ĐỦ cho Dataplatform Manager — từ Excel thật + mẫu cho loại thiếu.

Mục tiêu (theo yêu cầu người dùng):
  • CHỢ (kinh-te) có cấu trúc đúng:
      Chợ (facility, có tọa độ THẬT + polygon vùng bao trên map)
        ├─ "Khách hàng" (tiểu thương)        ← sub_table_key = "khach_hang"
        │     └─ "Thu phí cố định" (lồng)     ← chỉ giữ cột SỐ LIỆU theo kỳ,
        │                                        bỏ các cột trùng (tên/khu vực/ngành...)
        └─ "Khu vực trong chợ"               ← sub_table_key = "khu_vuc"
              (trích từ giá trị cột Khu vực duy nhất của tiểu thương chợ đó)
      → bảng con KHÔNG cần tọa độ (nằm trong chợ).
      → 4 chợ: Mân Thái, Nại Hiên Đông (có file tiểu thương), Chiều, Mai
        (chỉ có file thu phí → tạo tiểu thương TỪ file thu phí).

  • Các loại cơ sở khác: seed từ Excel nếu có (DN, HKD, BTXH, Internet, Karaoke,
    tín ngưỡng...). Loại KHÔNG có Excel → sinh 10 mẫu/loại.

Tái dùng SECTOR_SPEC + FACILITY_TYPE_SPEC (schema sectors/types) và helper INSERT
của seed_dataplatform.py. RIÊNG loại "Chợ" được GHI ĐÈ schema bằng MARKET_SUBTABLES
ở dưới để khớp cấu trúc người dùng yêu cầu.

CÁCH CHẠY (data_docs phải nằm trong container — script tự kiểm tra nhiều path):
  docker exec -w /home/frappe/frappe-bench/sites bimspace-frappe-1 \\
      /home/frappe/frappe-bench/env/bin/python \\
      /workspace/apps/appgeo/appgeo/dataplatform__manager/seed/seed_full.py \\
      --site bimspace.local --data-dir /tmp/data_docs --wipe
"""
from __future__ import annotations

import argparse
import json
import os
import re
import unicodedata
import uuid
from typing import Any, Optional

try:
    import frappe  # noqa: F401
    HAS_FRAPPE = True
except ImportError:
    HAS_FRAPPE = False

# Hỗ trợ cả import package (bench execute) lẫn chạy file standalone.
try:
    from .seed_dataplatform import (  # noqa: E402
        SECTOR_SPEC, FACILITY_TYPE_SPEC, DEFAULT_WARD,
        seed_sectors, insert_facility, insert_sub_row,
        ensure_master_item, _now, _gen_name, read_xlsx_rows, read_xls_rows,
        _find_file, _norm,
    )
except ImportError:
    import sys as _sys
    _sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from seed_dataplatform import (  # type: ignore  # noqa: E402
        SECTOR_SPEC, FACILITY_TYPE_SPEC, DEFAULT_WARD,
        seed_sectors, insert_facility, insert_sub_row,
        ensure_master_item, _now, _gen_name, read_xlsx_rows, read_xls_rows,
        _find_file, _norm,
    )


# ─── TỌA ĐỘ THẬT 4 CHỢ (tra theo địa chỉ thực tế ở Đà Nẵng) ──────────────────
MARKET_COORDS = {
    "Chợ Mân Thái":      (16.0975, 108.2486),  # ngã ba Lê Tấn Trung – Hồ Học Lãm
    "Chợ Nại Hiên Đông": (16.1090, 108.2275),  # đường Bùi Dương Lịch
    "Chợ Chiều":         (16.0930, 108.2440),  # Ngô Quyền, P. Mân Thái
    "Chợ Mai":           (16.0680, 108.2360),  # khu Phước Mỹ
}


def _square_polygon(lat: float, lng: float, half_m: float = 45.0) -> str:
    """Sinh polygon vuông (GeoJSON) bao quanh điểm, cạnh ~2*half_m mét."""
    # 1 độ vĩ ≈ 111_320 m; kinh độ co theo cos(lat).
    import math
    dlat = half_m / 111_320.0
    dlng = half_m / (111_320.0 * max(0.1, math.cos(math.radians(lat))))
    ring = [
        [round(lng - dlng, 7), round(lat - dlat, 7)],
        [round(lng + dlng, 7), round(lat - dlat, 7)],
        [round(lng + dlng, 7), round(lat + dlat, 7)],
        [round(lng - dlng, 7), round(lat + dlat, 7)],
        [round(lng - dlng, 7), round(lat - dlat, 7)],
    ]
    return json.dumps({"type": "Polygon", "coordinates": [ring]}, ensure_ascii=False)


# ─── LOẠI PHI-CƠ-SỞ — KHÔNG tạo loại cơ sở, KHÔNG lên map ────────────────────
# Đây là dữ liệu thống kê / thông báo / sự kiện / vụ việc / đối tượng — KHÔNG phải
# cơ sở vật lý. Bỏ hẳn khỏi danh sách loại cơ sở (theo quyết định người dùng).
EXCLUDED_TYPES = {
    # Giáo dục — thống kê / thông báo (thuộc nghiệp vụ, không phải cơ sở)
    ("giao-duc", "Thống kê giáo viên"),
    ("giao-duc", "Thống kê học sinh"),
    ("giao-duc", "Thông báo tuyển sinh"),
    ("giao-duc", "Tỷ lệ học sinh trái tuyến"),
    ("giao-duc", "Tỷ lệ trẻ đúng cấp"),
    # Y tế — sự kiện tiêm phòng
    ("y-te", "Tiêm phòng động vật"),
    # Văn hóa - Du lịch — sự kiện
    ("van-hoa-du-lich", "Sự kiện cộng đồng"),
    # Kinh tế — số liệu tổng hợp
    ("kinh-te", "Thống kê DN / HKD"),
    # Môi trường — hồ sơ / vụ việc
    ("moi-truong", "Đồ án quy hoạch"),
    ("moi-truong", "Vi phạm môi trường"),
    # Xã hội — danh hiệu / nhóm / đối tượng (không phải cơ sở)
    ("xa-hoi", "Danh hiệu Thôn/Tổ dân phố văn hóa"),
    ("xa-hoi", "Danh hiệu Xã/Phường văn hóa"),
    ("xa-hoi", "Danh hiệu Thôn/Tổ văn hóa 5 năm liền"),
    ("xa-hoi", "Nhóm mạng xã hội"),
    ("xa-hoi", "Đối tượng bảo trợ xã hội"),  # là người, không phải cơ sở
    # Xây dựng — hồ sơ / giấy phép / vụ việc
    ("xay-dung", "Giấy phép xây dựng"),
    ("xay-dung", "Vi phạm xây dựng"),
    ("xay-dung", "Cấp phép vỉa hè"),
    ("xay-dung", "Cấp phép cây xanh"),
    # Lao động — đối tượng hộ
    ("lao-dong", "Hộ nghèo / Hộ cận nghèo"),
    # Giao thông — sáng kiến
    ("giao-thong", "Sáng kiến giao thông"),
}


# ─── SCHEMA "CHỢ" theo cấu trúc người dùng yêu cầu ────────────────────────────

# Bảng con lồng "Thu phí cố định" — CHỈ cột số liệu theo kỳ (bỏ cột trùng KH).
FEES_COLS = [
    {"key": "ky_bao_cao", "label": "Kỳ báo cáo", "field_type": "text"},
    {"key": "no_dau_ky", "label": "Nợ đầu kỳ", "field_type": "number"},
    {"key": "phai_thu_sddtbh", "label": "Phải thu - SDDTBH", "field_type": "number"},
    {"key": "phai_thu_tgvcrt", "label": "Phải thu - TGVCRT", "field_type": "number"},
    {"key": "phai_thu_tchhbd", "label": "Phải thu - TCHHBD", "field_type": "number"},
    {"key": "phai_thu_tong", "label": "Phải thu - Tổng", "field_type": "number"},
    {"key": "thuc_thu_sddtbh", "label": "Thực thu - SDDTBH", "field_type": "number"},
    {"key": "thuc_thu_tgvcrt", "label": "Thực thu - TGVCRT", "field_type": "number"},
    {"key": "thuc_thu_tchhbd", "label": "Thực thu - TCHHBD", "field_type": "number"},
    {"key": "thuc_thu_tong", "label": "Thực thu - Tổng", "field_type": "number"},
    {"key": "so_hoa_don", "label": "Số hóa đơn", "field_type": "text"},
    {"key": "no_cuoi_ky", "label": "Số nợ cuối kỳ", "field_type": "number"},
    {"key": "da_nop_den", "label": "Đã nộp đến tháng", "field_type": "text"},
]

# Bảng con "Khách hàng" (tiểu thương) — đầy đủ thông tin định danh.
KHACH_HANG_COLS = [
    {"key": "ma_kh", "label": "Mã KH", "field_type": "text"},
    {"key": "ten_kh", "label": "Tên khách hàng", "field_type": "text"},
    {"key": "so_lo", "label": "Số lô", "field_type": "text"},
    {"key": "loai_kh", "label": "Loại KH", "field_type": "select",
     "options": ["Khách hàng cá nhân", "Khách hàng doanh nghiệp"]},
    {"key": "mst", "label": "Mã số thuế", "field_type": "text"},
    {"key": "dia_chi_dkkd", "label": "Địa chỉ ĐKKD", "field_type": "text"},
    {"key": "dia_chi_lh", "label": "Địa chỉ liên hệ", "field_type": "text"},
    {"key": "dt_lh", "label": "ĐT liên hệ", "field_type": "text"},
    {"key": "email", "label": "Email", "field_type": "text"},
    {"key": "so_giay_to", "label": "Số giấy tờ", "field_type": "text"},
    {"key": "ngay_cap_gt", "label": "Ngày cấp giấy tờ", "field_type": "text"},
    {"key": "noi_cap_gt", "label": "Nơi cấp giấy tờ", "field_type": "text"},
    {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
     "options": ["Nam", "Nữ", "Không xác định"]},
    {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "text"},
    {"key": "dan_toc", "label": "Dân tộc", "field_type": "text"},
    {"key": "nganh_hang", "label": "Ngành hàng", "field_type": "link_master",
     "options": "nganh_hang"},
    {"key": "loai_mat_bang", "label": "Loại mặt bằng", "field_type": "link_master",
     "options": "loai_mat_bang"},
    {"key": "khu_vuc", "label": "Khu vực", "field_type": "link_master",
     "options": "khu_vuc"},
    {"key": "ma_lo", "label": "Mã lô", "field_type": "text"},
    {"key": "quy_cach", "label": "Quy cách", "field_type": "text"},
    {"key": "dien_tich", "label": "Diện tích (m²)", "field_type": "number"},
    {"key": "ten_lo", "label": "Tên lô", "field_type": "text"},
]

# Bảng con "Khu vực trong chợ".
KHU_VUC_COLS = [
    {"key": "ten_khu_vuc", "label": "Tên khu vực", "field_type": "text"},
    {"key": "so_tieu_thuong", "label": "Số tiểu thương", "field_type": "number"},
    {"key": "ghi_chu", "label": "Ghi chú", "field_type": "textarea"},
]

MARKET_EXTRA_SCHEMA = [
    {"key": "phan_hang", "label": "Phân hạng chợ", "field_type": "select",
     "options": ["Hạng 1", "Hạng 2", "Hạng 3"]},
    {"key": "dien_tich_chung", "label": "Diện tích (m²)", "field_type": "number"},
    {"key": "don_vi_quan_ly", "label": "Đơn vị quản lý", "field_type": "text"},
    {"key": "so_tieu_thuong", "label": "Tổng số tiểu thương", "field_type": "number"},
]

MARKET_SUBTABLES = [
    {"key": "khach_hang", "label": "Khách hàng (tiểu thương)",
     "icon": "ri-store-2-line", "columns": KHACH_HANG_COLS,
     "sub_tables": [
         {"key": "thu_phi", "label": "Thu phí cố định (theo kỳ)",
          "icon": "ri-money-dollar-circle-line", "columns": FEES_COLS,
          "sub_tables": []},
     ]},
    {"key": "khu_vuc", "label": "Khu vực trong chợ",
     "icon": "ri-map-2-line", "columns": KHU_VUC_COLS, "sub_tables": []},
]


# ─── Facility types: seed như spec gốc, nhưng GHI ĐÈ schema "Chợ" ─────────────

def seed_facility_types_full() -> dict[tuple[str, str], str]:
    """Như seed_facility_types gốc, nhưng dùng MARKET_* cho loại 'Chợ'."""
    print("[full] Facility Types...")
    ft_map: dict[tuple[str, str], str] = {}
    now = _now()
    for (sk, tn, icon, color, extra_schema, sub_schema) in FACILITY_TYPE_SPEC:
        if (sk, tn) in EXCLUDED_TYPES:
            continue  # loại phi-cơ-sở: không tạo
        if (sk, tn) == ("kinh-te", "Chợ"):
            extra_schema = MARKET_EXTRA_SCHEMA
            sub_schema = MARKET_SUBTABLES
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
        ft_map[(sk, tn)] = ft_id
    frappe.db.commit()
    print(f"[full]   {len(ft_map)} facility types OK")
    return ft_map


# ─── CHỢ: đọc Excel → facility + khách hàng + thu phí (lồng) + khu vực ────────

# (tên chợ, file merchants hoặc None, file thu phí)
MARKET_FILES = [
    ("Chợ Mân Thái",      "FileMau_CHOMANTHAI.xlsx",     "Thu phí cố định chợ Mân Thái.xls"),
    ("Chợ Nại Hiên Đông", "FileMau_CHONAIHIENDONG.xlsx", "Thu phí cố định chợ Nại Hiên Đông.xls"),
    ("Chợ Chiều",         "FileMau_CHOCHIEU.xlsx",       "Thu phí cố định chợ Chiều.xls"),
    ("Chợ Mai",           None,                          "Thu phí cố định chợ Mai.xls"),
]


def _merchants_colmap(headers: list[str]) -> dict[str, int]:
    """Map key chuẩn → index cột (theo tên header file merchants)."""
    hmap = {unicodedata.normalize("NFC", h).strip().lower(): i
            for i, h in enumerate(headers)}

    def col(*names):
        for n in names:
            i = hmap.get(unicodedata.normalize("NFC", n).strip().lower())
            if i is not None:
                return i
        return None

    return {
        "ma_kh": col("Mã khách hàng"),
        "so_lo": col("Số lô"),
        "ten_kh": col("Tên khách hàng"),
        "loai_kh": col("Loại khách hàng"),
        "mst": col("Mã số thuế"),
        "dia_chi_dkkd": col("Địa chỉ ĐKKD"),
        "dia_chi_lh": col("Địa chỉ liên hệ"),
        "dt_lh": col("Điện thoại liên hệ"),
        "email": col("Email"),
        "so_giay_to": col("Số giấy tờ"),
        "ngay_cap_gt": col("Ngày cấp giấy tờ"),
        "noi_cap_gt": col("Nơi cấp giấy tờ"),
        "gioi_tinh": col("Giới tính"),
        "ngay_sinh": col("Ngày sinh"),
        "dan_toc": col("Dân tộc"),
        "nganh_hang": col("Ngành hàng"),
        "loai_mat_bang": col("Loại mặt bằng"),
        "khu_vuc": col("Khu vực"),
        "ma_lo": col("Mã lô"),
        "quy_cach": col("Quy cách"),
        "dien_tich": col("Diện tích"),
        "ten_lo": col("Tên lô"),
    }


def _read_fees(path: str) -> tuple[int, list[list[str]], str]:
    """File thu phí .xls: header rows 3-7, data từ row 9 (0-indexed).
    Return (ncols, rows, ky_bao_cao). ncols>=19 → có cột TCHHBD."""
    import xlrd
    wb = xlrd.open_workbook(path)
    ws = wb.sheet_by_index(0)
    ncols = ws.ncols
    title = _norm(ws.cell_value(2, 0)) if ws.nrows > 2 else ""
    m = re.search(r"(THÁNG\s*\d+\s*NĂM\s*\d+)", title, re.IGNORECASE)
    ky_bao_cao = m.group(1) if m else (title or "")
    data = []
    for r in range(9, ws.nrows):
        cells = [_norm(ws.cell_value(r, c)) for c in range(ncols)]
        if any(cells):
            data.append(cells)
    return ncols, data, ky_bao_cao


def _fee_row_data(row: list[str], has_tchhbd: bool, ky: str) -> dict:
    """Trích CHỈ cột số liệu thu phí (bỏ tên/khu vực/ngành — đã có ở KH)."""
    def g(i):
        return row[i] if 0 <= i < len(row) else ""
    if has_tchhbd:  # 19 cột (Nại Hiên Đông)
        d = {
            "no_dau_ky": g(7),
            "phai_thu_sddtbh": g(8), "phai_thu_tgvcrt": g(9),
            "phai_thu_tchhbd": g(10), "phai_thu_tong": g(11),
            "thuc_thu_sddtbh": g(12), "thuc_thu_tgvcrt": g(13),
            "thuc_thu_tchhbd": g(14), "thuc_thu_tong": g(15),
            "so_hoa_don": g(16), "no_cuoi_ky": g(17), "da_nop_den": g(18),
        }
    else:  # 17 cột (Mân Thái / Chiều / Mai)
        d = {
            "no_dau_ky": g(7),
            "phai_thu_sddtbh": g(8), "phai_thu_tgvcrt": g(9),
            "phai_thu_tong": g(10),
            "thuc_thu_sddtbh": g(11), "thuc_thu_tgvcrt": g(12),
            "thuc_thu_tong": g(13),
            "so_hoa_don": g(14), "no_cuoi_ky": g(15), "da_nop_den": g(16),
        }
    d["ky_bao_cao"] = ky
    return {k: v for k, v in d.items() if v not in ("", None)}


def seed_markets(data_dir: str, ft_map: dict) -> list[dict]:
    print("[full] CHỢ (kinh-te)...")
    market_ft = ft_map[("kinh-te", "Chợ")]
    results = []

    for v in ["Khách hàng cá nhân", "Khách hàng doanh nghiệp"]:
        ensure_master_item("loai_kh", v)
    for v in ["Cố định", "Tạm thời", "Lưu động"]:
        ensure_master_item("loai_mat_bang", v)

    for market_name, file_merchants, file_fees in MARKET_FILES:
        lat, lng = MARKET_COORDS.get(market_name, (None, None))
        polygon = _square_polygon(lat, lng) if lat is not None else None

        fac_id = insert_facility(market_ft, market_name, {
            "ward": DEFAULT_WARD,
            "latitude": lat, "longitude": lng,
            "cesium_color": "#FF9800",
            "cesium_label": market_name,
            "manager_name": "Trung tâm Cung ứng DVSN công phường Sơn Trà",
        }, {"don_vi_quan_ly": "Trung tâm Cung ứng DVSN công phường Sơn Trà"})

        # Gắn polygon vùng bao (cột polygon_geojson được thêm qua API).
        if polygon:
            frappe.db.sql(
                'UPDATE "tabDP Facility" SET polygon_geojson=%(p)s WHERE name=%(n)s',
                {"p": polygon, "n": fac_id},
            )

        # index: ma_kh / ho_ten(lower) → sub_row_name (gắn thu phí đúng tiểu thương)
        kh_by_ma: dict[str, str] = {}
        kh_by_ten: dict[str, str] = {}
        khu_vuc_count: dict[str, int] = {}
        nganh_hang_set: set[str] = set()
        merchants_n = fees_n = virtual_n = 0

        # ─── KHÁCH HÀNG (từ file merchants nếu có) ──────────────────────────
        if file_merchants:
            mpath = _find_file(data_dir, file_merchants)
            if mpath:
                headers, rows = read_xlsx_rows(mpath, "data", 0)
                cm = _merchants_colmap(headers)
                for row in rows:
                    rd = {}
                    for k, i in cm.items():
                        if i is None or i >= len(row):
                            continue
                        v = row[i].strip()
                        if v:
                            rd[k] = v
                    if not rd.get("ten_kh"):
                        continue
                    sr = insert_sub_row(fac_id, "khach_hang", rd)
                    merchants_n += 1
                    if rd.get("ma_kh"):
                        kh_by_ma[rd["ma_kh"]] = sr
                    kh_by_ten[rd["ten_kh"].lower()] = sr
                    if rd.get("khu_vuc"):
                        khu_vuc_count[rd["khu_vuc"]] = khu_vuc_count.get(rd["khu_vuc"], 0) + 1
                    if rd.get("nganh_hang"):
                        nganh_hang_set.add(rd["nganh_hang"])

        # ─── THU PHÍ + (tạo KH ảo cho Chiều/Mai nếu chưa có) ────────────────
        if file_fees:
            fpath = _find_file(data_dir, file_fees)
            if fpath:
                ncols, frows, ky = _read_fees(fpath)
                has_tchhbd = ncols >= 19
                for row in frows:
                    stt = row[0] if len(row) > 0 else ""
                    ma_kh = row[1] if len(row) > 1 else ""
                    ho_ten = row[2] if len(row) > 2 else ""
                    # Bỏ dòng section header (stt là chữ, không có mã/tên)
                    try:
                        float(stt); is_data = True
                    except (ValueError, TypeError):
                        is_data = bool(ma_kh or ho_ten)
                    if not is_data or not (ma_kh or ho_ten):
                        continue

                    khu_vuc = row[4] if len(row) > 4 else ""
                    nganh_hang = row[5] if len(row) > 5 else ""
                    vi_tri = row[3] if len(row) > 3 else ""

                    # Tìm tiểu thương cha
                    parent = kh_by_ma.get(ma_kh) if ma_kh else None
                    if not parent and ho_ten:
                        parent = kh_by_ten.get(ho_ten.lower())
                    # Chưa có (Chiều/Mai, hoặc lệch) → tạo KH từ chính dòng thu phí
                    if not parent and (ho_ten or ma_kh):
                        kh_rd = {k: v for k, v in {
                            "ma_kh": ma_kh, "ten_kh": ho_ten, "so_lo": vi_tri,
                            "khu_vuc": khu_vuc, "nganh_hang": nganh_hang,
                        }.items() if v}
                        parent = insert_sub_row(fac_id, "khach_hang", kh_rd)
                        merchants_n += 1
                        virtual_n += 1
                        if ma_kh:
                            kh_by_ma[ma_kh] = parent
                        if ho_ten:
                            kh_by_ten[ho_ten.lower()] = parent
                        if khu_vuc:
                            khu_vuc_count[khu_vuc] = khu_vuc_count.get(khu_vuc, 0) + 1
                        if nganh_hang:
                            nganh_hang_set.add(nganh_hang)

                    if not parent:
                        continue
                    fee_data = _fee_row_data(row, has_tchhbd, ky)
                    if not fee_data or set(fee_data) == {"ky_bao_cao"}:
                        continue
                    nested_key = f"khach_hang::{parent}::thu_phi"
                    insert_sub_row(fac_id, nested_key, fee_data)
                    fees_n += 1

        # ─── KHU VỰC (trích từ giá trị khu vực của tiểu thương) ─────────────
        kv_n = 0
        for kv_name, cnt in sorted(khu_vuc_count.items()):
            insert_sub_row(fac_id, "khu_vuc", {
                "ten_khu_vuc": kv_name, "so_tieu_thuong": cnt,
            })
            ensure_master_item("khu_vuc", kv_name, scope=market_name)
            kv_n += 1

        for nh in sorted(nganh_hang_set):
            ensure_master_item("nganh_hang", nh)

        # Cập nhật tổng số tiểu thương vào extra_data + label
        ed = json.dumps({
            "don_vi_quan_ly": "Trung tâm Cung ứng DVSN công phường Sơn Trà",
            "so_tieu_thuong": merchants_n,
        }, ensure_ascii=False)
        frappe.db.sql('UPDATE "tabDP Facility" SET extra_data=%(e)s WHERE name=%(n)s',
                      {"e": ed, "n": fac_id})

        frappe.db.commit()
        results.append({
            "market": market_name, "merchants": merchants_n,
            "virtual_merchants": virtual_n, "fees": fees_n, "khu_vuc": kv_n,
        })
        print(f"[full]   {market_name}: {merchants_n} KH "
              f"({virtual_n} tạo từ thu phí), {fees_n} dòng thu phí, "
              f"{kv_n} khu vực [{'có' if polygon else 'KHÔNG'} polygon]")
    return results


# ─── Loại cơ sở khác từ Excel (tái dùng importer của seed_dataplatform) ──────

def seed_from_excel(data_dir: str, ft_map: dict) -> list[dict]:
    """Gọi lại các importer Excel sẵn có cho DN/HKD/BTXH/Internet/Karaoke/tín ngưỡng.
    Mỗi importer tự bỏ qua nếu không tìm thấy file (return skipped)."""
    # KHÔNG import seed_btxh — 'Đối tượng bảo trợ xã hội' đã bị loại (là người,
    # không phải cơ sở).
    try:
        from .seed_dataplatform import (
            seed_doanh_nghiep, seed_hkd, seed_internet,
            seed_karaoke, seed_tin_nguong_dinh_mieu, seed_tin_nguong_cs,
            seed_tho_mau,
        )
    except ImportError:
        from seed_dataplatform import (  # type: ignore
            seed_doanh_nghiep, seed_hkd, seed_internet,
            seed_karaoke, seed_tin_nguong_dinh_mieu, seed_tin_nguong_cs,
            seed_tho_mau,
        )
    print("[full] Loại cơ sở khác từ Excel...")
    out = []
    for fn in (seed_doanh_nghiep, seed_hkd, seed_internet,
               seed_karaoke, seed_tin_nguong_dinh_mieu, seed_tin_nguong_cs,
               seed_tho_mau):
        try:
            out.append(fn(data_dir, ft_map))
        except Exception as e:  # noqa: BLE001 — 1 file lỗi không chặn cả mẻ
            print(f"[full]   ! {fn.__name__} lỗi: {e}")
            out.append({"importer": fn.__name__, "error": str(e)})
    frappe.db.commit()
    return out


# ─── Sinh 10 mẫu/loại cho các loại KHÔNG có Excel ────────────────────────────

# Các điểm neo NẰM CHẮC CHẮN TRÊN ĐẤT LIỀN khu dân cư phường Sơn Trà (mới) —
# Thọ Quang, Mân Thái, Nại Hiên Đông, An Hải Bắc, Phước Mỹ.
# (lat, lng) tra theo Google Maps; rải lệch nhỏ quanh các neo này để tránh ra biển.
_SAMPLE_ANCHORS = [
    (16.1045, 108.2285),  # Nại Hiên Đông (Bùi Dương Lịch / Vân Đồn) — vào sâu đất
    (16.1005, 108.2330),  # Thọ Quang (Ngô Quyền bắc)
    (16.0955, 108.2460),  # Mân Thái (ven biển dân cư)
    (16.0925, 108.2350),  # An Hải Bắc (Ngô Quyền giữa)
    (16.0870, 108.2390),  # An Hải (Phạm Văn Đồng)
    (16.0790, 108.2360),  # Phước Mỹ (Võ Nguyên Giáp nam)
    (16.0725, 108.2345),  # Phước Mỹ nam (gần Mỹ Khê)
    (16.0985, 108.2400),  # Thọ Quang đông
]


def _sample_coord(i: int) -> tuple[float, float]:
    """Rải quanh 1 điểm neo trên đất (deterministic theo i), lệch tối đa ~±170m."""
    anchor = _SAMPLE_ANCHORS[i % len(_SAMPLE_ANCHORS)]
    k = i // len(_SAMPLE_ANCHORS)  # vòng thứ mấy quanh neo
    # offset xoắn ốc nhỏ, deterministic — không dùng random (script phải reproducible)
    dlat = ((k * 37) % 31 - 15) * 0.0001   # ±0.0015 ≈ ±165m
    dlng = ((k * 53) % 31 - 15) * 0.0001
    return (round(anchor[0] + dlat, 6), round(anchor[1] + dlng, 6))


# Các (sector, type_name) ĐÃ có nguồn dữ liệu riêng → KHÔNG sinh mẫu.
_HANDLED = {
    ("kinh-te", "Chợ"),
    ("kinh-te", "Doanh nghiệp"),
    ("kinh-te", "Hộ kinh doanh"),
    ("xa-hoi", "Đối tượng bảo trợ xã hội"),
    ("xa-hoi", "Cơ sở tín ngưỡng"),
    ("cntt", "Quán Internet"),
    ("van-hoa-du-lich", "Karaoke"),
}

_WARDS = ["Sơn Trà", "Mân Thái", "Nại Hiên Đông", "An Hải", "Phước Mỹ"]
_STREETS = ["Ngô Quyền", "Phạm Văn Đồng", "Võ Nguyên Giáp", "Hồ Nghinh",
            "Lê Văn Hưu", "Hà Bổng", "Vân Đồn", "Bùi Dương Lịch",
            "Lê Tấn Trung", "Trần Cao Vân"]


def _sample_value(col: dict, fac_idx: int) -> Any:
    """Sinh giá trị mẫu cho 1 cột theo field_type."""
    ft = col.get("field_type")
    key = col.get("key", "")
    label = col.get("label", key)
    if ft == "select" and col.get("options"):
        opts = col["options"]
        return opts[fac_idx % len(opts)]
    if ft == "checkbox":
        return 1 if fac_idx % 2 == 0 else 0
    if ft == "number":
        return (fac_idx + 1) * 10
    if ft == "date":
        return f"2026-{(fac_idx % 12) + 1:02d}-15"
    if ft in ("textarea",):
        return f"{label} mẫu #{fac_idx + 1}"
    if ft == "file":
        return ""
    # text / link_master / default
    return f"{label} {fac_idx + 1}"


def seed_samples(ft_map: dict) -> dict:
    """Mỗi loại cơ sở chưa được xử lý → 10 cơ sở mẫu (có tọa độ + extra_data)."""
    print("[full] Sinh 10 mẫu/loại cho loại thiếu Excel...")
    sector_color = {sk: color for sk, _sn, _i, color, _oi in SECTOR_SPEC}

    coord_i = 0
    created_types = 0
    total = 0
    for (sk, tn, icon, color, extra_schema, sub_schema) in FACILITY_TYPE_SPEC:
        if (sk, tn) in _HANDLED or (sk, tn) in EXCLUDED_TYPES:
            continue
        if (sk, tn) not in ft_map:
            continue  # loại không được tạo (đã bị EXCLUDED ở bước tạo type)
        ft_id = ft_map[(sk, tn)]
        created_types += 1
        for n in range(10):
            lat, lng = _sample_coord(coord_i)
            coord_i += 1
            extra = {}
            for col in (extra_schema or []):
                extra[col["key"]] = _sample_value(col, n)
            name = f"{tn} {n + 1}"
            fac_id = insert_facility(ft_id, name, {
                "address": f"{(n + 1) * 7} {_STREETS[n % len(_STREETS)]}",
                "ward": _WARDS[n % len(_WARDS)],
                "phone": f"0905{(coord_i * 7) % 1000000:06d}",
                "latitude": lat, "longitude": lng,
                "cesium_color": sector_color.get(sk, "#2196F3"),
                "cesium_label": name,
            }, extra)
            total += 1
            # Sinh vài dòng mẫu cho bảng con (nếu loại có sub_table_schema)
            for st in (sub_schema or []):
                for r in range(2):
                    rd = {c["key"]: _sample_value(c, r) for c in st.get("columns", [])}
                    insert_sub_row(fac_id, st["key"], rd)
    frappe.db.commit()
    print(f"[full]   {created_types} loại × 10 = {total} cơ sở mẫu")
    return {"sample_types": created_types, "sample_facilities": total}


# ─── Wipe + Main ─────────────────────────────────────────────────────────────

def _wipe_all():
    print("[full] WIPE toàn bộ dữ liệu DP...")
    frappe.db.sql('DELETE FROM "tabDP Facility Sub Row"')
    frappe.db.sql('DELETE FROM "tabDP Facility"')
    frappe.db.sql('DELETE FROM "tabDP Facility Type"')
    frappe.db.sql('DELETE FROM "tabDP Master Item"')
    res = frappe.db.sql("SELECT to_regclass('\"tabDP Dashboard Chart\"') AS r", as_dict=True)
    if res and res[0].get("r"):
        frappe.db.sql('DELETE FROM "tabDP Dashboard Chart"')
    frappe.db.commit()


def _resolve_data_dir(data_dir: Optional[str]) -> str:
    cands = [data_dir] if data_dir else []
    cands += [
        "/tmp/data_docs",
        "/home/dthubbackend/bimspace/frontend_dataplatform/data_docs",
        "/workspace/frontend_dataplatform/data_docs",
    ]
    for c in cands:
        if c and os.path.isdir(c):
            return os.path.abspath(c)
    raise RuntimeError(
        "Không tìm thấy thư mục data_docs. Truyền --data-dir hoặc copy vào /tmp/data_docs"
    )


def run(data_dir: Optional[str] = None, wipe: bool = False) -> dict:
    if not HAS_FRAPPE:
        raise RuntimeError("Phải chạy trong môi trường Frappe")
    data_dir = _resolve_data_dir(data_dir)
    print(f"[full] data_dir = {data_dir}")
    print(f"[full] wipe     = {wipe}")

    if wipe:
        _wipe_all()

    seed_sectors()
    ft_map = seed_facility_types_full()

    summary: dict = {"data_dir": data_dir, "wipe": wipe}
    summary["markets"] = seed_markets(data_dir, ft_map)
    summary["excel"] = seed_from_excel(data_dir, ft_map)
    summary["samples"] = seed_samples(ft_map)

    frappe.db.commit()
    t = {
        "facility_types": frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility Type"')[0][0],
        "facilities": frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility"')[0][0],
        "sub_rows": frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility Sub Row"')[0][0],
        "master_items": frappe.db.sql('SELECT COUNT(*) FROM "tabDP Master Item"')[0][0],
    }
    summary["totals"] = t
    print(f"[full] DONE — {t['facility_types']} types, {t['facilities']} facilities, "
          f"{t['sub_rows']} sub rows, {t['master_items']} master items")
    return summary


def _standalone_main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--site", default="bimspace.local")
    parser.add_argument("--data-dir", default=None)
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
        run(data_dir=args.data_dir, wipe=args.wipe)
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
