"""Seed comprehensive cho Dataplatform Manager — phường Sơn Trà, Đà Nẵng.

Phân tích cấu trúc dữ liệu thực + đảm bảo KHÔNG bỏ sót cột/hàng nào trong các
file Excel. Hierarchy được suy ra từ ngữ nghĩa:

  Chợ (facility)
    ├─ Khách hàng/tiểu thương (sub_table "khach_hang" — 1 row/người)
    │   └─ Thu phí cố định (NESTED "thu_phi" — n row/kỳ, gắn qua mã KH)
    └─ Khu vực trong chợ (sub_table "khu_vuc")

  Trường học (facility)
    ├─ Giáo viên (sub_table "giao_vien")
    └─ Lớp học (sub_table "lop_hoc")
        └─ Học sinh (NESTED "hoc_sinh")

  Cơ sở tín ngưỡng (facility)
    └─ Nhân sự (sub_table "nhan_su" — chức sắc/việc/nhà tu hành)

  Hộ kinh doanh (facility)
    └─ Chủ hộ (sub_table "chu_ho" — thông tin cá nhân)

NẾU 1 row Excel có nhiều cột hơn schema → dồn vào field `_extra` JSON, không bỏ.

CÁCH CHẠY:
  docker exec bimspace-frappe-1 /home/frappe/frappe-bench/env/bin/python \\
      /workspace/apps/appgeo/appgeo/dataplatform__manager/seed/seed_dataplatform.py \\
      --data-dir /tmp/data_docs --wipe
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import unicodedata
import uuid
from datetime import datetime
from typing import Any, Optional

try:
    import frappe  # noqa: F401
    HAS_FRAPPE = True
except ImportError:
    HAS_FRAPPE = False


DEFAULT_WARD = "Sơn Trà"


# ─── SECTORS ─────────────────────────────────────────────────────────────────

SECTOR_SPEC = [
    ("giao-duc",        "Giáo dục",                "ri-book-open-line",   "#4CAF50", 1),
    ("y-te",            "Y tế",                    "ri-heart-pulse-line", "#F44336", 2),
    ("van-hoa-du-lich", "Văn hóa - Du lịch",       "ri-gallery-line",     "#9C27B0", 3),
    ("kinh-te",         "Kinh tế",                 "ri-briefcase-line",   "#FF9800", 4),
    ("moi-truong",      "Tài nguyên - Môi trường", "ri-leaf-line",        "#00BCD4", 5),
    ("xa-hoi",          "Xã hội",                  "ri-community-line",   "#3F51B5", 6),
    ("xay-dung",        "Xây dựng",                "ri-building-line",    "#795548", 7),
    ("lao-dong",        "Lao động",                "ri-team-line",        "#607D8B", 8),
    ("giao-thong",      "Giao thông",              "ri-road-map-line",    "#FFC107", 9),
    ("cntt",            "Thông tin & TT",          "ri-computer-line",    "#E91E63", 10),
    ("cong-thuong",     "Công thương",             "ri-tools-line",       "#FF5722", 11),
    # ─── Khối điều hành phường ───────────────────────────────────────────────
    ("dang-uy",         "Đảng ủy",                 "ri-star-line",        "#C62828", 12),
    ("hdnd-phuong",     "HĐND phường",             "ri-government-line",  "#1565C0", 13),
    ("ubnd-phuong",     "UBND phường",             "ri-building-4-line",  "#2E7D32", 14),
    ("mttq-phuong",     "MTTQ phường",             "ri-group-3-line",     "#E65100", 15),
]


# ─── REUSABLE COMMON SUB-TABLES (recursive structures) ───────────────────────

HOC_SINH_COLS = [
    {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
    {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
     "options": ["Nam", "Nữ"]},
    {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "date"},
    {"key": "dia_chi", "label": "Địa chỉ", "field_type": "text"},
    {"key": "ho_ten_phu_huynh", "label": "Họ tên phụ huynh", "field_type": "text"},
    {"key": "sdt_phu_huynh", "label": "SĐT phụ huynh", "field_type": "text"},
]

LOP_HOC_COLS = [
    {"key": "ten_lop", "label": "Tên lớp", "field_type": "text"},
    {"key": "khoi", "label": "Khối", "field_type": "text"},
    {"key": "nam_hoc", "label": "Năm học", "field_type": "text"},
    {"key": "si_so", "label": "Sĩ số", "field_type": "number"},
    {"key": "gvcn", "label": "Giáo viên chủ nhiệm", "field_type": "link_sub_row",
     "link_target": "giao_vien", "link_display_field": "ho_ten"},
]

GIAO_VIEN_COLS = [
    {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
    {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "date"},
    {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
     "options": ["Nam", "Nữ"]},
    {"key": "trinh_do", "label": "Trình độ", "field_type": "text"},
    {"key": "mon_day", "label": "Môn dạy", "field_type": "text"},
    {"key": "vai_tro", "label": "Vai trò", "field_type": "select",
     "options": ["Hiệu trưởng", "Hiệu phó", "Giáo viên", "Tổ trưởng CM", "Chủ nhiệm"]},
    {"key": "sdt", "label": "SĐT", "field_type": "text"},
    {"key": "email", "label": "Email", "field_type": "text"},
]

THUC_DON_COLS = [
    {"key": "ngay", "label": "Ngày trong tuần", "field_type": "select",
     "options": ["Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy", "Chủ nhật"]},
    {"key": "do_tuoi", "label": "Độ tuổi áp dụng", "field_type": "text"},
    {"key": "bua_sang", "label": "Bữa sáng", "field_type": "textarea"},
    {"key": "bua_trua", "label": "Bữa trưa", "field_type": "textarea"},
    {"key": "bua_xe", "label": "Bữa xế", "field_type": "textarea"},
]

SCHOOL_COMMON_FIELDS = [
    {"key": "mst", "label": "Mã số thuế", "field_type": "text"},
    {"key": "website", "label": "Website", "field_type": "text"},
    {"key": "email", "label": "Email", "field_type": "text"},
    {"key": "so_gv", "label": "Số giáo viên", "field_type": "number"},
    {"key": "so_hs", "label": "Số học sinh", "field_type": "number"},
    {"key": "kiem_dinh", "label": "Kiểm định CLGD", "field_type": "text"},
    {"key": "dat_chuan_qg", "label": "Đạt chuẩn quốc gia", "field_type": "checkbox"},
    {"key": "loai_hinh", "label": "Loại hình", "field_type": "select",
     "options": ["Công lập", "Dân lập", "Tư thục", "Tư thục có vốn nước ngoài"]},
    {"key": "do_tuoi", "label": "Độ tuổi tiếp nhận", "field_type": "text"},
    {"key": "chuong_trinh", "label": "Phương pháp/chương trình", "field_type": "textarea"},
    {"key": "song_ngu", "label": "Đào tạo song ngữ", "field_type": "checkbox"},
    {"key": "ngay_khai_giang", "label": "Ngày khai giảng", "field_type": "date"},
    {"key": "hoc_phi", "label": "Học phí theo độ tuổi", "field_type": "textarea"},
]

SCHOOL_SUB_TABLES = [
    {"key": "giao_vien", "label": "Giáo viên", "icon": "ri-user-star-line",
     "columns": GIAO_VIEN_COLS, "sub_tables": []},
    {"key": "lop_hoc", "label": "Lớp học", "icon": "ri-group-line",
     "columns": LOP_HOC_COLS,
     "sub_tables": [
         {"key": "hoc_sinh", "label": "Học sinh", "icon": "ri-user-3-line",
          "columns": HOC_SINH_COLS, "sub_tables": []},
     ]},
    {"key": "thuc_don", "label": "Thực đơn tuần", "icon": "ri-restaurant-line",
     "columns": THUC_DON_COLS, "sub_tables": []},
]


# ─── FACILITY TYPES (Comprehensive theo .doc spec + hierarchy đúng) ──────────

FACILITY_TYPE_SPEC = [
    # ═════════════════ GIÁO DỤC ═════════════════
    ("giao-duc", "Nhà trẻ", "ri-parent-line", "#4CAF50",
     SCHOOL_COMMON_FIELDS, SCHOOL_SUB_TABLES),
    ("giao-duc", "Trường mẫu giáo", "ri-emotion-happy-line", "#4CAF50",
     SCHOOL_COMMON_FIELDS, SCHOOL_SUB_TABLES),
    ("giao-duc", "Trường mầm non", "ri-bear-smile-line", "#4CAF50",
     SCHOOL_COMMON_FIELDS, SCHOOL_SUB_TABLES),
    ("giao-duc", "Nhóm trẻ độc lập", "ri-group-line", "#4CAF50",
     [{"key": "quy_mo", "label": "Quy mô", "field_type": "select",
       "options": ["≤ 7 trẻ", "> 7 trẻ"]},
      *SCHOOL_COMMON_FIELDS], SCHOOL_SUB_TABLES),
    ("giao-duc", "Trường Tiểu học", "ri-graduation-cap-line", "#4CAF50",
     [{"key": "mo_hinh", "label": "Mô hình hoạt động", "field_type": "select",
       "options": ["Bán trú", "Không bán trú"]},
      *SCHOOL_COMMON_FIELDS], SCHOOL_SUB_TABLES),
    ("giao-duc", "Trường THCS", "ri-school-line", "#4CAF50",
     SCHOOL_COMMON_FIELDS, SCHOOL_SUB_TABLES),
    ("giao-duc", "Nhà sách", "ri-book-2-line", "#4CAF50",
     [{"key": "website", "label": "Website", "field_type": "text"}], []),
    ("giao-duc", "Nhóm lớp tư thục / Nhóm trẻ gia đình", "ri-home-smile-line", "#4CAF50",
     [{"key": "dia_chi_hd", "label": "Địa chỉ hoạt động", "field_type": "text"},
      {"key": "so_tre", "label": "Số lượng trẻ", "field_type": "number"},
      {"key": "dien_tich_lop", "label": "Diện tích phòng lớp (m²/trẻ)", "field_type": "number"}], []),
    ("giao-duc", "Thống kê giáo viên", "ri-bar-chart-2-line", "#4CAF50",
     [{"key": "nam_hoc", "label": "Năm học", "field_type": "text"},
      {"key": "so_gv_mn", "label": "Số GV Mầm non", "field_type": "number"},
      {"key": "so_gv_th", "label": "Số GV Tiểu học", "field_type": "number"},
      {"key": "so_gv_thcs", "label": "Số GV THCS", "field_type": "number"},
      {"key": "td_tien_si", "label": "Trình độ Tiến sĩ", "field_type": "number"},
      {"key": "td_thac_si", "label": "Trình độ Thạc sĩ", "field_type": "number"},
      {"key": "td_dai_hoc", "label": "Trình độ Đại học", "field_type": "number"},
      {"key": "td_cao_dang", "label": "Trình độ Cao đẳng", "field_type": "number"},
      {"key": "td_trung_cap", "label": "Trình độ Trung cấp", "field_type": "number"},
      {"key": "td_khac", "label": "Trình độ khác", "field_type": "number"},
      {"key": "hinh_thuc_hd", "label": "Hình thức hợp đồng", "field_type": "text"}], []),
    ("giao-duc", "Thống kê học sinh", "ri-pie-chart-line", "#4CAF50",
     [{"key": "nam_hoc", "label": "Năm học", "field_type": "text"},
      {"key": "so_hs_mn", "label": "Số HS Mầm non", "field_type": "number"},
      {"key": "so_hs_th", "label": "Số HS Tiểu học", "field_type": "number"},
      {"key": "so_hs_thcs", "label": "Số HS THCS", "field_type": "number"},
      {"key": "ty_le_hoc_luc", "label": "Tỷ lệ xếp loại học lực", "field_type": "textarea"},
      {"key": "ty_le_hanh_kiem", "label": "Tỷ lệ xếp loại hạnh kiểm", "field_type": "textarea"}], []),
    ("giao-duc", "Thông báo tuyển sinh", "ri-megaphone-line", "#4CAF50",
     [{"key": "cap_hoc", "label": "Cấp học", "field_type": "select",
       "options": ["Mầm non", "Lớp 1", "Lớp 6"]},
      {"key": "nam_hoc", "label": "Năm học", "field_type": "text"},
      {"key": "ten_truong", "label": "Tên trường", "field_type": "text"},
      {"key": "noi_dung", "label": "Nội dung thông báo", "field_type": "textarea"},
      {"key": "file_dinh_kem", "label": "File đính kèm", "field_type": "file"}], []),
    ("giao-duc", "Tỷ lệ học sinh trái tuyến", "ri-line-chart-line", "#4CAF50",
     [{"key": "ten_truong", "label": "Tên trường", "field_type": "text"},
      {"key": "nam_hoc", "label": "Năm học", "field_type": "text"},
      {"key": "so_hs_trai_tuyen", "label": "Số HS trái tuyến", "field_type": "number"},
      {"key": "tong_so_hs", "label": "Tổng số HS", "field_type": "number"},
      {"key": "ty_le", "label": "Tỷ lệ (%)", "field_type": "number"}], []),
    ("giao-duc", "Tỷ lệ trẻ đúng cấp", "ri-percent-line", "#4CAF50",
     [{"key": "nam_hoc", "label": "Năm học", "field_type": "text"},
      {"key": "phuong_xa", "label": "Phường/Xã", "field_type": "text"},
      {"key": "do_tuoi_mn", "label": "Tỷ lệ trẻ đúng cấp Mầm non (%)", "field_type": "number"},
      {"key": "do_tuoi_th", "label": "Tỷ lệ trẻ đúng cấp Tiểu học (%)", "field_type": "number"},
      {"key": "do_tuoi_thcs", "label": "Tỷ lệ trẻ đúng cấp THCS (%)", "field_type": "number"}], []),

    # ═════════════════ Y TẾ ═════════════════
    ("y-te", "Cơ sở ATTP", "ri-restaurant-line", "#F44336",
     [{"key": "mst", "label": "Mã số thuế / ĐKKD", "field_type": "text"},
      {"key": "ngay_cap_dkkd", "label": "Ngày cấp ĐKKD", "field_type": "date"},
      {"key": "chu_co_so", "label": "Tên chủ cơ sở", "field_type": "text"},
      {"key": "loai_hinh", "label": "Loại hình KD, ngành nghề", "field_type": "textarea"},
      {"key": "so_chung_nhan_attp", "label": "Số chứng nhận ATTP", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "date"},
      {"key": "ngay_het_han", "label": "Ngày hết hạn", "field_type": "date"}], []),
    ("y-te", "Nhà thuốc", "ri-medicine-bottle-line", "#F44336",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "chu_co_so", "label": "Chủ cơ sở", "field_type": "text"},
      {"key": "van_bang_cchn", "label": "Văn bằng (CCHN)", "field_type": "text"},
      {"key": "so_giay_phep", "label": "Số giấy phép", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "date"},
      {"key": "noi_cap", "label": "Nơi cấp", "field_type": "text"},
      {"key": "dat_chuan", "label": "Công nhận đạt chuẩn", "field_type": "text"},
      {"key": "website", "label": "Website", "field_type": "text"}], []),
    ("y-te", "Thẩm mỹ viện", "ri-scissors-line", "#F44336",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "website", "label": "Website", "field_type": "text"},
      {"key": "email", "label": "Email", "field_type": "text"},
      {"key": "so_nv", "label": "Số lượng nhân viên", "field_type": "number"},
      {"key": "so_dkkd", "label": "Giấy CN ĐKKD", "field_type": "text"}], []),
    ("y-te", "Tiêm phòng động vật", "ri-footprint-line", "#F44336",
     [{"key": "phuong_xa", "label": "Phường/Xã", "field_type": "text"},
      {"key": "loai_dv", "label": "Loại động vật nuôi", "field_type": "select",
       "options": ["Chó", "Mèo", "Khác"]},
      {"key": "tuoi_dv", "label": "Tuổi của động vật", "field_type": "text"},
      {"key": "giong", "label": "Giống", "field_type": "text"},
      {"key": "mau_long", "label": "Màu lông", "field_type": "text"},
      {"key": "tinh_biet", "label": "Tính biệt", "field_type": "select",
       "options": ["Đực", "Cái"]},
      {"key": "ngay_tiem", "label": "Ngày tiêm phòng", "field_type": "date"},
      {"key": "ly_do_khong_tiem", "label": "Lý do không tiêm", "field_type": "textarea"},
      {"key": "chu_nuoi", "label": "Họ tên chủ nuôi", "field_type": "text"}], []),

    # ═════════════════ VĂN HÓA - DU LỊCH ═════════════════
    ("van-hoa-du-lich", "Cơ sở lưu trú du lịch", "ri-hotel-line", "#9C27B0",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "website", "label": "Website", "field_type": "text"},
      {"key": "qd_cong_nhan_hang", "label": "QĐ công nhận hạng cơ sở lưu trú", "field_type": "text"},
      {"key": "hang_sao", "label": "Hạng sao", "field_type": "select",
       "options": ["1 sao", "2 sao", "3 sao", "4 sao", "5 sao", "Không xếp hạng"]},
      {"key": "loai_luu_tru", "label": "Loại lưu trú", "field_type": "select",
       "options": ["Khách sạn", "Nhà nghỉ", "Homestay", "Resort", "Motel", "Villa"]},
      {"key": "so_phong", "label": "Số phòng", "field_type": "number"}], []),
    ("van-hoa-du-lich", "Danh lam thắng cảnh", "ri-map-pin-line", "#9C27B0",
     [{"key": "loai_hinh", "label": "Loại hình", "field_type": "select",
       "options": ["Thắng cảnh tự nhiên", "Công trình kiến trúc", "Bãi biển",
                   "Khu vui chơi", "Khác"]},
      {"key": "mo_ta", "label": "Mô tả", "field_type": "textarea"}], []),
    ("van-hoa-du-lich", "Sự kiện cộng đồng", "ri-calendar-event-line", "#9C27B0",
     [{"key": "noi_dung", "label": "Nội dung", "field_type": "textarea"},
      {"key": "loai_su_kien", "label": "Loại hình sự kiện", "field_type": "text"},
      {"key": "thoi_gian", "label": "Thời gian thực hiện", "field_type": "text"},
      {"key": "dia_diem", "label": "Địa điểm", "field_type": "text"},
      {"key": "don_vi_chu_tri", "label": "Đơn vị chủ trì", "field_type": "text"},
      {"key": "don_vi_phoi_hop", "label": "Đơn vị phối hợp", "field_type": "text"}], []),
    ("van-hoa-du-lich", "Thư viện", "ri-book-3-line", "#9C27B0",
     [{"key": "toa_do", "label": "Tọa độ địa lý", "field_type": "text"},
      {"key": "gio_mo_cua", "label": "Giờ mở cửa", "field_type": "text"},
      {"key": "gio_dong_cua", "label": "Giờ đóng cửa", "field_type": "text"},
      {"key": "website", "label": "Website", "field_type": "text"},
      {"key": "gioi_thieu", "label": "Giới thiệu", "field_type": "textarea"},
      {"key": "so_dau_sach", "label": "Số đầu sách", "field_type": "number"},
      {"key": "loai_hinh", "label": "Loại hình", "field_type": "select",
       "options": ["Công lập", "Tư nhân"]}], []),
    ("van-hoa-du-lich", "Cơ sở ăn uống & thức ăn đường phố", "ri-restaurant-2-line", "#9C27B0",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "mat_hang_kd", "label": "Mặt hàng kinh doanh", "field_type": "textarea"},
      {"key": "ban_cam_ket_attp", "label": "Bản cam kết ATTP", "field_type": "file"},
      {"key": "so_ban", "label": "Số bàn", "field_type": "number"}], []),
    ("van-hoa-du-lich", "Karaoke", "ri-music-line", "#9C27B0",
     [{"key": "mst", "label": "Mã số thuế / ĐKKD", "field_type": "text"},
      {"key": "chu_co_so", "label": "Tên chủ cơ sở", "field_type": "text"},
      {"key": "giay_phep_dieu_kien", "label": "Giấy phép đủ điều kiện", "field_type": "text"},
      {"key": "so_phong", "label": "Số phòng", "field_type": "number"},
      {"key": "so_giay_phep", "label": "Số giấy phép", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp phép", "field_type": "date"},
      {"key": "ghi_chu", "label": "Ghi chú", "field_type": "textarea"}], []),
    ("van-hoa-du-lich", "Spa - Massage", "ri-hand-heart-line", "#9C27B0",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "chu_co_so", "label": "Tên chủ cơ sở", "field_type": "text"},
      {"key": "so_phong", "label": "Số phòng", "field_type": "number"},
      {"key": "so_lao_dong", "label": "Số lao động", "field_type": "number"},
      {"key": "loai_dv", "label": "Loại dịch vụ", "field_type": "textarea"}], []),
    ("van-hoa-du-lich", "Homestay / Farm du lịch cộng đồng", "ri-home-heart-line", "#9C27B0",
     [{"key": "website", "label": "Website", "field_type": "text"},
      {"key": "gio_mo_cua", "label": "Giờ mở cửa", "field_type": "text"},
      {"key": "gio_dong_cua", "label": "Giờ đóng cửa", "field_type": "text"},
      {"key": "gia_ve_cong", "label": "Giá vé vào cổng", "field_type": "text"},
      {"key": "gia_ve_dv", "label": "Giá vé từng loại dịch vụ", "field_type": "textarea"},
      {"key": "giay_phep_hd", "label": "Giấy phép hoạt động", "field_type": "text"},
      {"key": "dv_phuc_vu", "label": "Loại hình phục vụ", "field_type": "textarea"},
      {"key": "so_phong", "label": "Số phòng", "field_type": "number"}], []),
    ("van-hoa-du-lich", "Di tích lịch sử", "ri-ancient-pavilion-line", "#9C27B0",
     [{"key": "loai_di_tich", "label": "Loại di tích", "field_type": "text"},
      {"key": "cap_di_tich", "label": "Cấp di tích", "field_type": "select",
       "options": ["Cấp tỉnh/thành phố", "Cấp quốc gia", "Cấp quốc gia đặc biệt"]},
      {"key": "qd_cong_nhan", "label": "Quyết định công nhận", "field_type": "text"},
      {"key": "mo_ta", "label": "Tóm tắt thông tin di tích", "field_type": "textarea"}], []),

    # ═════════════════ KINH TẾ ═════════════════
    ("kinh-te", "Doanh nghiệp", "ri-briefcase-4-line", "#FF9800",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "tinh_trang", "label": "Tình trạng", "field_type": "select",
       "options": ["Đang hoạt động", "Tạm ngừng", "Giải thể", "Phá sản",
                   "Mất tích / Bỏ trốn", "Hoạt động trở lại"]}],
     []),
    ("kinh-te", "Thống kê DN / HKD", "ri-pie-chart-line", "#FF9800",
     [{"key": "ky_thong_ke", "label": "Kỳ thống kê (tháng/quý/năm)", "field_type": "text"},
      {"key": "phuong_xa", "label": "Phường/Xã", "field_type": "text"},
      {"key": "dn_dang_ky_moi", "label": "DN đăng ký mới", "field_type": "number"},
      {"key": "dn_thay_doi", "label": "DN thay đổi", "field_type": "number"},
      {"key": "dn_tam_ngung", "label": "DN tạm ngừng", "field_type": "number"},
      {"key": "dn_giai_the", "label": "DN giải thể", "field_type": "number"},
      {"key": "dn_hoat_dong_lai", "label": "DN hoạt động trở lại", "field_type": "number"},
      {"key": "hkd_dang_ky_moi", "label": "HKD đăng ký mới", "field_type": "number"},
      {"key": "hkd_thay_doi", "label": "HKD thay đổi", "field_type": "number"},
      {"key": "hkd_tam_ngung", "label": "HKD tạm ngừng", "field_type": "number"},
      {"key": "hkd_giai_the", "label": "HKD giải thể", "field_type": "number"},
      {"key": "hkd_hoat_dong_lai", "label": "HKD hoạt động trở lại", "field_type": "number"}],
     []),
    ("kinh-te", "Hộ kinh doanh", "ri-store-line", "#FF9800",
     [{"key": "mst", "label": "Mã số HKD", "field_type": "text"},
      {"key": "ma_dkkd", "label": "Mã số ĐKKD", "field_type": "text"},
      {"key": "hinh_thuc_dk", "label": "Hình thức đăng ký", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "text"},
      {"key": "von", "label": "Vốn", "field_type": "text"},
      {"key": "lao_dong", "label": "Số lao động", "field_type": "number"},
      {"key": "ma_nganh_chinh", "label": "Mã ngành chính", "field_type": "text"},
      {"key": "ten_nganh_chinh", "label": "Tên ngành chính", "field_type": "text"},
      {"key": "tinh_trang", "label": "Tình trạng", "field_type": "text"},
      {"key": "phong_tckh", "label": "Tên phòng TCKH", "field_type": "text"}],
     [{"key": "chu_ho", "label": "Chủ hộ kinh doanh", "icon": "ri-user-line",
       "columns": [
           {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
           {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
            "options": ["Nam", "Nữ", "Khác"]},
           {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "text"},
           {"key": "dan_toc", "label": "Dân tộc", "field_type": "text"},
           {"key": "quoc_tich", "label": "Quốc tịch", "field_type": "text"},
           {"key": "cccd", "label": "CMND/CCCD", "field_type": "text"},
           {"key": "dia_chi_lh", "label": "Địa chỉ liên hệ", "field_type": "text"},
           {"key": "dia_chi_tt", "label": "Địa chỉ thường trú", "field_type": "text"},
       ], "sub_tables": []}]),
    ("kinh-te", "Hợp tác xã", "ri-team-line", "#FF9800",
     [{"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "linh_vuc", "label": "Lĩnh vực hoạt động", "field_type": "text"},
      {"key": "so_thanh_vien", "label": "Số thành viên", "field_type": "number"},
      {"key": "von", "label": "Vốn điều lệ", "field_type": "text"}], []),
    ("kinh-te", "Chợ", "ri-store-2-line", "#FF9800",
     [{"key": "phan_hang", "label": "Phân hạng chợ", "field_type": "select",
       "options": ["Hạng 1", "Hạng 2", "Hạng 3"]},
      {"key": "dien_tich_chung", "label": "Diện tích (m²)", "field_type": "number"},
      {"key": "don_vi_quan_ly", "label": "Đơn vị quản lý", "field_type": "text"},
      {"key": "so_tieu_thuong", "label": "Tổng số tiểu thương", "field_type": "number"}],
     [{"key": "khach_hang", "label": "Khách hàng (tiểu thương)",
       "icon": "ri-store-2-line",
       "columns": [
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
       ],
       # NESTED: thu phí cố định gắn vào TỪNG khách hàng
       "sub_tables": [
           {"key": "thu_phi", "label": "Thu phí cố định (theo kỳ)",
            "icon": "ri-money-dollar-circle-line",
            "columns": [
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
            ], "sub_tables": []},
       ]},
      {"key": "khu_vuc", "label": "Khu vực trong chợ",
       "icon": "ri-map-2-line",
       "columns": [
           {"key": "ten_khu_vuc", "label": "Tên khu vực", "field_type": "text"},
           {"key": "so_tieu_thuong", "label": "Số tiểu thương", "field_type": "number"},
           {"key": "ghi_chu", "label": "Ghi chú", "field_type": "textarea"},
       ], "sub_tables": []}]),

    # ═════════════════ TÀI NGUYÊN - MÔI TRƯỜNG ═════════════════
    ("moi-truong", "Điểm thu gom rác", "ri-delete-bin-line", "#00BCD4",
     [{"key": "loai_diem", "label": "Loại điểm", "field_type": "select",
       "options": ["Điểm tập kết", "Điểm trung chuyển", "Thùng rác công cộng"]},
      {"key": "tan_suat", "label": "Tần suất thu gom", "field_type": "text"}], []),
    ("moi-truong", "Đồ án quy hoạch", "ri-file-text-line", "#00BCD4",
     [{"key": "loai_qh", "label": "Loại quy hoạch", "field_type": "text"},
      {"key": "qd_phe_duyet", "label": "QĐ phê duyệt", "field_type": "text"},
      {"key": "ngay_phe_duyet", "label": "Ngày phê duyệt", "field_type": "date"}], []),
    ("moi-truong", "Vi phạm môi trường", "ri-alarm-warning-line", "#00BCD4",
     [{"key": "loai_vi_pham", "label": "Loại vi phạm", "field_type": "text"},
      {"key": "muc_phat", "label": "Mức phạt (đ)", "field_type": "number"},
      {"key": "ngay_xu_phat", "label": "Ngày xử phạt", "field_type": "date"},
      {"key": "qd_xu_phat", "label": "QĐ xử phạt", "field_type": "text"}], []),

    # ═════════════════ XÃ HỘI ═════════════════
    ("xa-hoi", "Nhà sơ tán", "ri-home-wifi-line", "#3F51B5",
     [{"key": "suc_chua", "label": "Sức chứa (người)", "field_type": "number"},
      {"key": "tien_nghi", "label": "Tiện nghi", "field_type": "textarea"}], []),
    ("xa-hoi", "Địa chỉ tin cậy", "ri-shield-check-line", "#3F51B5",
     [{"key": "loai_ho_tro", "label": "Loại hỗ trợ", "field_type": "text"},
      {"key": "lien_he", "label": "Người liên hệ", "field_type": "text"}], []),
    ("xa-hoi", "Nhà sinh hoạt cộng đồng", "ri-community-line", "#3F51B5",
     [{"key": "suc_chua", "label": "Sức chứa", "field_type": "number"},
      {"key": "dien_tich", "label": "Diện tích (m²)", "field_type": "number"}], []),
    ("xa-hoi", "Thiết chế VH-TT", "ri-trophy-line", "#3F51B5",
     [{"key": "loai_thiet_che", "label": "Loại thiết chế", "field_type": "text"}], []),
    ("xa-hoi", "Vườn dạo / Công viên", "ri-plant-line", "#3F51B5",
     [{"key": "dien_tich", "label": "Diện tích (m²)", "field_type": "number"},
      {"key": "tien_ich", "label": "Tiện ích", "field_type": "textarea"}], []),
    ("xa-hoi", "Danh hiệu Thôn/Tổ dân phố văn hóa", "ri-award-line", "#3F51B5",
     [{"key": "ten_thon", "label": "Tên thôn/tổ dân phố", "field_type": "text"},
      {"key": "xa_phuong", "label": "Xã/Phường", "field_type": "text"},
      {"key": "nam_cong_nhan", "label": "Năm công nhận", "field_type": "number"},
      {"key": "so_qd", "label": "Số Quyết định công nhận", "field_type": "text"}], []),
    ("xa-hoi", "Danh hiệu Xã/Phường văn hóa", "ri-medal-line", "#3F51B5",
     [{"key": "ten_xa_phuong", "label": "Tên xã/phường", "field_type": "text"},
      {"key": "nam_cong_nhan", "label": "Năm công nhận", "field_type": "number"},
      {"key": "so_qd", "label": "Số Quyết định công nhận", "field_type": "text"}], []),
    ("xa-hoi", "Danh hiệu Thôn/Tổ văn hóa 5 năm liền", "ri-vip-crown-line", "#3F51B5",
     [{"key": "ten_thon", "label": "Tên thôn/tổ dân phố", "field_type": "text"},
      {"key": "ten_xa_phuong", "label": "Tên xã/phường", "field_type": "text"},
      {"key": "giai_doan", "label": "Giai đoạn công nhận", "field_type": "text"},
      {"key": "so_qd", "label": "Số Quyết định công nhận", "field_type": "text"}], []),
    ("xa-hoi", "Cơ sở tín ngưỡng", "ri-ancient-gate-line", "#3F51B5",
     [{"key": "loai_hinh", "label": "Loại hình", "field_type": "select",
       "options": ["Đình", "Đền", "Chùa", "Miếu", "Lăng", "Tộc họ", "Nhà thờ",
                   "Đền - Am - Điện - Cảnh", "Khác"]},
      {"key": "nguoi_dai_dien", "label": "Người đại diện", "field_type": "text"},
      {"key": "chuc_vu", "label": "Chức vụ", "field_type": "text"},
      {"key": "di_tich", "label": "Là di tích lịch sử", "field_type": "checkbox"},
      {"key": "da_dang_ky", "label": "Đã đăng ký hoạt động", "field_type": "checkbox"},
      {"key": "chua_dang_ky", "label": "Chưa đăng ký hoạt động", "field_type": "checkbox"},
      {"key": "dien_tich_dat", "label": "Diện tích đất", "field_type": "text"},
      {"key": "da_cap_gcn_dt", "label": "Đã cấp GCNQSDĐ (m²)", "field_type": "text"},
      {"key": "so_gcn_qsdd", "label": "Số GCNQSDĐ", "field_type": "text"},
      {"key": "chua_cap_gcn", "label": "Chưa cấp GCN", "field_type": "text"},
      {"key": "le_trong_nam", "label": "Các cuộc lễ trong năm", "field_type": "textarea"},
      {"key": "nam_xay_dung", "label": "Năm xây dựng", "field_type": "text"},
      {"key": "nam_thanh_lap", "label": "Năm thành lập", "field_type": "text"},
      {"key": "so_chuc_sac", "label": "SL chức sắc", "field_type": "number"},
      {"key": "so_chuc_viec", "label": "SL chức việc", "field_type": "number"},
      {"key": "so_nha_tu_hanh", "label": "SL nhà tu hành", "field_type": "number"},
      {"key": "so_tin_do", "label": "SL tín đồ", "field_type": "number"},
      {"key": "so_nguoi_tham_gia", "label": "SL người tham gia", "field_type": "number"},
      {"key": "danh_muc_hoat_dong", "label": "Danh mục hoạt động", "field_type": "textarea"},
      {"key": "nam_trung_tu", "label": "Năm trùng tu, sửa chữa", "field_type": "text"},
      {"key": "da_cong_nhan", "label": "Đã được công nhận", "field_type": "checkbox"},
      {"key": "cap_cong_nhan", "label": "Cấp công nhận", "field_type": "text"},
      {"key": "ghi_chu", "label": "Ghi chú", "field_type": "textarea"}],
     [{"key": "nhan_su", "label": "Nhân sự (chức sắc / việc / tu hành)",
       "icon": "ri-user-3-line",
       "columns": [
           {"key": "ho_ten", "label": "Họ tên / pháp danh", "field_type": "text"},
           {"key": "nam_sinh", "label": "Năm sinh", "field_type": "text"},
           {"key": "chuc_sac", "label": "Chức sắc", "field_type": "text"},
           {"key": "chuc_vu", "label": "Chức vụ", "field_type": "text"},
           {"key": "que_quan", "label": "Quê quán", "field_type": "text"},
           {"key": "ly_lich", "label": "Lý lịch", "field_type": "textarea"},
       ], "sub_tables": []}]),
    ("xa-hoi", "Cơ sở Internet", "ri-wifi-line", "#3F51B5",
     [{"key": "chu_co_so", "label": "Chủ cơ sở", "field_type": "text"},
      {"key": "nam_sinh_chu", "label": "Năm sinh chủ", "field_type": "text"},
      {"key": "so_giay_cn", "label": "Số giấy chứng nhận", "field_type": "text"},
      {"key": "ngay_cap_gcn", "label": "Ngày cấp GCN", "field_type": "date"},
      {"key": "so_dkkd", "label": "Số giấy ĐKKD", "field_type": "text"},
      {"key": "ngay_cap_dkkd", "label": "Ngày cấp ĐKKD", "field_type": "date"},
      {"key": "dien_tich_phong_may", "label": "Diện tích phòng máy", "field_type": "text"},
      {"key": "loai_diem", "label": "Loại điểm", "field_type": "text"}], []),
    ("xa-hoi", "Nhóm mạng xã hội", "ri-group-2-line", "#3F51B5",
     [{"key": "nen_tang", "label": "Nền tảng", "field_type": "select",
       "options": ["Facebook", "Zalo", "Instagram", "TikTok", "Telegram", "Khác"]},
      {"key": "link", "label": "Link", "field_type": "text"},
      {"key": "ten_qtv", "label": "Tên quản trị viên", "field_type": "text"},
      {"key": "sdt_qtv", "label": "SĐT quản trị viên", "field_type": "text"},
      {"key": "so_thanh_vien", "label": "Số thành viên", "field_type": "number"}], []),
    ("xa-hoi", "Đối tượng bảo trợ xã hội", "ri-user-heart-line", "#3F51B5",
     [{"key": "ma_doi_tuong", "label": "Mã đối tượng", "field_type": "text"},
      {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "text"},
      {"key": "so_dinh_danh", "label": "Số định danh cá nhân", "field_type": "text"},
      {"key": "nguoi_giam_ho", "label": "Người giám hộ/uỷ quyền", "field_type": "text"},
      {"key": "loai_doi_tuong", "label": "Loại đối tượng", "field_type": "text"}], []),

    # ═════════════════ XÂY DỰNG ═════════════════
    ("xay-dung", "Giấy phép xây dựng", "ri-building-2-line", "#795548",
     [{"key": "chu_dau_tu", "label": "Tên chủ đầu tư", "field_type": "text"},
      {"key": "ten_du_an", "label": "Tên dự án / công trình", "field_type": "text"},
      {"key": "quy_mo", "label": "Quy mô", "field_type": "text"},
      {"key": "dia_diem_xd", "label": "Địa điểm xây dựng", "field_type": "text"},
      {"key": "so_gp", "label": "Số giấy phép", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "date"},
      {"key": "loai_cong_trinh", "label": "Loại công trình", "field_type": "text"},
      {"key": "dien_tich", "label": "Diện tích", "field_type": "text"}], []),
    ("xay-dung", "Vi phạm xây dựng", "ri-error-warning-line", "#795548",
     [{"key": "chu_vi_pham", "label": "Tên chủ đầu tư / chủ hộ vi phạm", "field_type": "text"},
      {"key": "loai_vi_pham", "label": "Loại vi phạm", "field_type": "text"},
      {"key": "ngay_qd_xu_phat", "label": "Ngày ra QĐ xử phạt", "field_type": "date"},
      {"key": "so_qd_xu_phat", "label": "Số QĐ xử phạt", "field_type": "text"},
      {"key": "muc_phat", "label": "Số tiền xử phạt VPHC (đ)", "field_type": "number"}], []),
    ("xay-dung", "Cấp phép vỉa hè", "ri-road-line", "#795548",
     [{"key": "so_gp", "label": "Số giấy phép", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "date"},
      {"key": "dia_diem", "label": "Địa điểm", "field_type": "text"},
      {"key": "dien_tich", "label": "Diện tích sử dụng (m²)", "field_type": "number"},
      {"key": "muc_dich", "label": "Mục đích sử dụng", "field_type": "text"},
      {"key": "thoi_han", "label": "Thời hạn", "field_type": "text"}], []),
    ("xay-dung", "Cấp phép cây xanh", "ri-leaf-line", "#795548",
     [{"key": "so_gp", "label": "Số giấy phép", "field_type": "text"},
      {"key": "loai_cay", "label": "Loại cây", "field_type": "text"},
      {"key": "vi_tri", "label": "Vị trí", "field_type": "text"},
      {"key": "so_luong", "label": "Số lượng", "field_type": "number"},
      {"key": "hanh_dong", "label": "Hành động", "field_type": "select",
       "options": ["Trồng mới", "Chặt hạ", "Đốn tỉa", "Di dời"]}], []),

    # ═════════════════ LAO ĐỘNG ═════════════════
    ("lao-dong", "Hộ nghèo / Hộ cận nghèo", "ri-user-heart-line", "#607D8B",
     [{"key": "phan_loai", "label": "Phân loại", "field_type": "select",
       "options": ["Hộ nghèo", "Hộ cận nghèo"]},
      {"key": "chu_ho", "label": "Họ tên chủ hộ", "field_type": "text"},
      {"key": "so_thanh_vien", "label": "Số thành viên", "field_type": "number"},
      {"key": "so_lao_dong", "label": "Số lao động trong hộ", "field_type": "number"},
      {"key": "chinh_sach_ho_tro", "label": "Chính sách đã hỗ trợ", "field_type": "textarea"}], []),

    # ═════════════════ GIAO THÔNG ═════════════════
    ("giao-thong", "Sáng kiến giao thông", "ri-road-map-line", "#FFC107",
     [{"key": "tac_gia", "label": "Tác giả", "field_type": "text"},
      {"key": "phong_ban", "label": "Phòng ban", "field_type": "text"},
      {"key": "nam", "label": "Năm", "field_type": "number"},
      {"key": "xep_hang", "label": "Xếp hạng", "field_type": "text"},
      {"key": "mo_ta", "label": "Mô tả", "field_type": "textarea"}], []),

    # ═════════════════ CNTT ═════════════════
    ("cntt", "Quán Internet", "ri-wifi-line", "#E91E63",
     [{"key": "mst", "label": "Mã số thuế / ĐKKD", "field_type": "text"},
      {"key": "so_giay_cn", "label": "Số giấy chứng nhận", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "date"},
      {"key": "dien_tich_phong_may", "label": "Diện tích phòng máy", "field_type": "text"},
      {"key": "loai_diem", "label": "Loại điểm", "field_type": "text"},
      {"key": "ho_ten_dai_dien", "label": "Họ tên đại diện", "field_type": "text"},
      {"key": "sdt", "label": "SĐT", "field_type": "text"}], []),
    ("cntt", "Điểm trò chơi điện tử", "ri-gamepad-line", "#E91E63",
     [{"key": "mst", "label": "Mã số thuế / ĐKKD", "field_type": "text"},
      {"key": "ten_dn_hkd", "label": "Tên DN / HKD", "field_type": "text"},
      {"key": "dien_tich_phong_may", "label": "Diện tích phòng máy", "field_type": "text"},
      {"key": "thoi_gian_hd", "label": "Thời gian hoạt động", "field_type": "text"},
      {"key": "hieu_luc_tu", "label": "Hiệu lực từ ngày", "field_type": "date"},
      {"key": "hieu_luc_den", "label": "Hiệu lực đến ngày", "field_type": "date"},
      {"key": "so_may", "label": "Số máy", "field_type": "number"}], []),

    # ═════════════════ CÔNG THƯƠNG ═════════════════
    ("cong-thuong", "Cửa hàng bán lẻ LPG chai", "ri-fire-line", "#FF5722",
     [{"key": "loai_chu_so_huu", "label": "Loại chủ sở hữu", "field_type": "select",
       "options": ["Doanh nghiệp", "Hợp tác xã", "Hộ kinh doanh"]},
      {"key": "mst", "label": "Mã số thuế", "field_type": "text"},
      {"key": "tru_so_chinh", "label": "Trụ sở chính", "field_type": "text"},
      {"key": "dt_tru_so", "label": "Điện thoại trụ sở", "field_type": "text"},
      {"key": "dia_diem_kd", "label": "Địa điểm kinh doanh", "field_type": "text"},
      {"key": "dt_kd", "label": "Điện thoại kinh doanh", "field_type": "text"},
      {"key": "so_giay_cn", "label": "Số giấy CN đủ điều kiện", "field_type": "text"},
      {"key": "ngay_cap", "label": "Ngày cấp", "field_type": "date"},
      {"key": "thoi_han_gcn", "label": "Thời hạn giấy chứng nhận", "field_type": "text"}], []),
    # ═════════════════ ĐẢNG ỦY ═════════════════
    # 1. Chi bộ — danh mục tổ chức chi bộ trực thuộc đảng bộ phường
    ("dang-uy", "Chi bộ", "ri-organization-chart", "#C62828",
     [{"key": "ma_chi_bo", "label": "Mã Chi bộ", "field_type": "text"},
      {"key": "ten_chi_bo", "label": "Tên Chi bộ", "field_type": "text"},
      {"key": "khoi_truc_thuoc", "label": "Khối trực thuộc", "field_type": "select",
       "options": ["Cơ quan", "Trường học", "Dân cư", "Doanh nghiệp",
                   "Khu dân cư", "Hành chính", "Giáo dục", "LLVT", "Khác"]},
      {"key": "ho_ten_bi_thu", "label": "Họ tên Bí thư", "field_type": "text"},
      {"key": "so_dien_thoai_bi_thu", "label": "SĐT Bí thư", "field_type": "text"},
      {"key": "ho_ten_pho_bi_thu", "label": "Họ tên Phó Bí thư", "field_type": "text"},
      {"key": "ngay_thanh_lap", "label": "Ngày thành lập", "field_type": "date"},
      {"key": "mo_ta", "label": "Mô tả", "field_type": "textarea"}],
     []),

    # 2. Đảng viên — hồ sơ từng đảng viên
    ("dang-uy", "Đảng viên", "ri-user-star-line", "#C62828",
     [{"key": "ma_dang_vien", "label": "Mã / Số thẻ Đảng viên", "field_type": "text"},
      {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
      {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "date"},
      {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
       "options": ["Nam", "Nữ", "Khác"]},
      {"key": "dan_toc", "label": "Dân tộc", "field_type": "text"},
      {"key": "ma_chi_bo", "label": "Mã Chi bộ", "field_type": "text"},
      {"key": "ngay_vao_dang", "label": "Ngày vào Đảng (Dự bị)", "field_type": "date"},
      {"key": "ngay_chinh_thuc", "label": "Ngày chính thức", "field_type": "date"},
      {"key": "don_vi_ket_nap", "label": "Đơn vị/Chi bộ nơi kết nạp", "field_type": "text"},
      {"key": "trinh_do_llct", "label": "Trình độ LLCT", "field_type": "select",
       "options": ["Sơ cấp", "Trung cấp", "Cao cấp"]},
      {"key": "huy_hieu_dang", "label": "Huy hiệu Đảng", "field_type": "select",
       "options": ["30 năm", "40 năm", "45 năm", "50 năm", "55 năm", "60 năm", "Chưa có"]},
      {"key": "trang_thai", "label": "Trạng thái", "field_type": "select",
       "options": ["CHINH_THUC", "DU_BI", "MIEN_SINH_HOAT", "CHUYEN_DI"]},
      {"key": "nhom_tuoi", "label": "Nhóm tuổi", "field_type": "select",
       "options": ["≤30", "31-40", "41-50", "51-60", ">60"]}],
     []),

    # 3. Sinh hoạt Đảng — chất lượng sinh hoạt chi bộ hàng tháng
    ("dang-uy", "Sinh hoạt Đảng", "ri-calendar-check-line", "#C62828",
     [{"key": "ma_chi_bo", "label": "Mã Chi bộ", "field_type": "text"},
      {"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "ngay_sinh_hoat", "label": "Ngày sinh hoạt", "field_type": "date"},
      {"key": "tong_so_dang_vien", "label": "Tổng số Đảng viên", "field_type": "number"},
      {"key": "so_dang_vien_du", "label": "Số Đảng viên dự", "field_type": "number"},
      {"key": "ty_le_du_hop", "label": "Tỷ lệ dự họp (%)", "field_type": "number"},
      {"key": "chat_luong_noi_dung", "label": "Chất lượng nội dung", "field_type": "select",
       "options": ["Tốt", "Khá", "Trung bình", "Kém"]},
      {"key": "cong_tac_chuan_bi", "label": "Công tác chuẩn bị", "field_type": "select",
       "options": ["Tốt", "Khá", "Trung bình", "Kém"]},
      {"key": "chat_luong_nghi_quyet", "label": "Chất lượng nghị quyết", "field_type": "select",
       "options": ["Tốt", "Khá", "Trung bình", "Kém"]},
      {"key": "danh_gia_chung", "label": "Đánh giá chung", "field_type": "textarea"}],
     []),

    # 4. Kiểm tra - Giám sát Đảng
    ("dang-uy", "Kiểm tra - Giám sát Đảng", "ri-search-eye-line", "#C62828",
     [{"key": "ma_cuoc_ktgs", "label": "Mã cuộc KTGS", "field_type": "text"},
      {"key": "ten_cuoc_ktgs", "label": "Tên/Nội dung cuộc KTGS", "field_type": "text"},
      {"key": "doi_tuong_ktgs", "label": "Đối tượng KTGS", "field_type": "text"},
      {"key": "ma_chi_bo", "label": "Mã Chi bộ liên quan", "field_type": "text"},
      {"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "hinh_thuc_ktgs", "label": "Hình thức KTGS", "field_type": "select",
       "options": ["Kiểm tra định kỳ", "Giám sát chuyên đề", "Đột xuất"]},
      {"key": "so_vu_viec_da_kt", "label": "Tổng số vụ việc", "field_type": "number"},
      {"key": "so_da_ket_luan", "label": "Số đã có kết luận", "field_type": "number"},
      {"key": "so_dang_xu_ly", "label": "Số đang xử lý", "field_type": "number"},
      {"key": "so_chuyen_cap_tren", "label": "Số chuyển cấp trên", "field_type": "number"},
      {"key": "so_vi_pham", "label": "Số có vi phạm", "field_type": "number"},
      {"key": "so_khong_vi_pham", "label": "Số không vi phạm", "field_type": "number"},
      {"key": "ket_luan_chi_tiet", "label": "Kết luận chi tiết", "field_type": "textarea"}],
     []),

    # 5. Đánh giá - Xếp loại Đảng
    ("dang-uy", "Đánh giá - Xếp loại Đảng", "ri-medal-line", "#C62828",
     [{"key": "loai_doi_tuong", "label": "Loại đối tượng", "field_type": "select",
       "options": ["CHI_BO", "DANG_VIEN"]},
      {"key": "ma_doi_tuong", "label": "Mã Chi bộ / Mã Đảng viên", "field_type": "text"},
      {"key": "nam_danh_gia", "label": "Năm đánh giá", "field_type": "number"},
      {"key": "ten_doi_tuong", "label": "Tên Chi bộ / Họ tên Đảng viên", "field_type": "text"},
      {"key": "muc_xep_loai", "label": "Mức xếp loại", "field_type": "select",
       "options": ["TSVM", "HTXSNV", "HTTN", "HTNV", "KHTNV"]},
      {"key": "hinh_thuc_khen_thuong", "label": "Hình thức khen thưởng", "field_type": "text"},
      {"key": "hinh_thuc_ky_luat", "label": "Hình thức kỷ luật", "field_type": "select",
       "options": ["Không có", "Khiển trách", "Cảnh cáo", "Cách chức", "Khai trừ"]}],
     []),

    # 6. Đào tạo - Bồi dưỡng Đảng
    ("dang-uy", "Đào tạo - Bồi dưỡng Đảng", "ri-book-open-line", "#C62828",
     [{"key": "ma_lop", "label": "Mã lớp học", "field_type": "text"},
      {"key": "ten_lop_hoc", "label": "Tên lớp bồi dưỡng", "field_type": "text"},
      {"key": "loai_hinh_dao_tao", "label": "Loại hình đào tạo", "field_type": "select",
       "options": ["Sơ cấp LLCT", "Bồi dưỡng nhận thức về Đảng",
                   "Bồi dưỡng Đảng viên mới", "Tập huấn Cán bộ", "Khác"]},
      {"key": "nam_hoc", "label": "Năm tổ chức", "field_type": "number"},
      {"key": "so_luong_hoc_vien", "label": "Số học viên", "field_type": "number"},
      {"key": "co_quan_to_chuc", "label": "Đơn vị tổ chức", "field_type": "text"},
      {"key": "thoi_gian_bat_dau", "label": "Ngày khai giảng", "field_type": "date"},
      {"key": "thoi_gian_ket_thuc", "label": "Ngày bế giảng", "field_type": "date"}],
     []),

    # 7. Đảng phí
    ("dang-uy", "Đảng phí", "ri-money-dollar-circle-line", "#C62828",
     [{"key": "ma_chi_bo", "label": "Mã Chi bộ", "field_type": "text"},
      {"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "tong_dang_phi_phai_nop", "label": "Tổng đảng phí phải nộp", "field_type": "number"},
      {"key": "tong_dang_phi_da_nop", "label": "Tổng đảng phí đã nộp", "field_type": "number"},
      {"key": "ty_le_dong_dang_phi", "label": "Tỷ lệ nộp (%)", "field_type": "number"},
      {"key": "trang_thai_nop", "label": "Trạng thái", "field_type": "select",
       "options": ["HOAN_THANH", "CHUA_HOAN_THANH", "TRE_HAN"]},
      {"key": "ghi_chu", "label": "Ghi chú", "field_type": "textarea"}],
     []),

    # ═════════════════ HỘI ĐỒNG NHÂN DÂN PHƯỜNG ═════════════════
    # 1. Đại biểu HĐND
    ("hdnd-phuong", "Đại biểu HĐND", "ri-user-3-line", "#1565C0",
     [{"key": "ma_dai_bieu", "label": "Mã Đại biểu", "field_type": "text"},
      {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
      {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "date"},
      {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
       "options": ["Nam", "Nữ"]},
      {"key": "trinh_do_hoc_van", "label": "Trình độ học vấn", "field_type": "text"},
      {"key": "ban_hdnd", "label": "Ban HĐND", "field_type": "select",
       "options": ["Ban Pháp chế", "Ban Kinh tế - Xã hội", "Thường trực"]},
      {"key": "to_dai_bieu", "label": "Tổ Đại biểu", "field_type": "text"},
      {"key": "chuc_vu_hdnd", "label": "Chức vụ HĐND", "field_type": "select",
       "options": ["Chủ tịch", "Phó Chủ tịch", "Trưởng ban", "Phó ban", "Ủy viên"]},
      {"key": "don_vi_cong_tac", "label": "Đơn vị công tác", "field_type": "text"},
      {"key": "so_luot_txct", "label": "Số lượt TXCT", "field_type": "number"}],
     []),

    # 2. Kỳ họp HĐND
    ("hdnd-phuong", "Kỳ họp HĐND", "ri-calendar-event-line", "#1565C0",
     [{"key": "ma_ky_hop", "label": "Mã Kỳ họp", "field_type": "text"},
      {"key": "ten_ky_hop", "label": "Tên Kỳ họp", "field_type": "text"},
      {"key": "loai_ky_hop", "label": "Loại Kỳ họp", "field_type": "select",
       "options": ["THUONG_KY", "CHUYEN_DE"]},
      {"key": "ngay_to_chuc", "label": "Ngày tổ chức", "field_type": "date"},
      {"key": "thoi_luong_ngay", "label": "Thời lượng (ngày)", "field_type": "number"},
      {"key": "tong_so_dai_bieu", "label": "Tổng số Đại biểu", "field_type": "number"},
      {"key": "so_dai_bieu_tham_gia", "label": "Số Đại biểu tham gia", "field_type": "number"},
      {"key": "ty_le_tham_gia", "label": "Tỷ lệ tham gia (%)", "field_type": "number"},
      {"key": "so_nghi_quyet_ban_hanh", "label": "Số NQ ban hành", "field_type": "number"}],
     []),

    # 3. Nghị quyết HĐND
    ("hdnd-phuong", "Nghị quyết HĐND", "ri-file-text-line", "#1565C0",
     [{"key": "so_nghi_quyet", "label": "Số/Ký hiệu Nghị quyết", "field_type": "text"},
      {"key": "ten_nghi_quyet", "label": "Tên Nghị quyết", "field_type": "textarea"},
      {"key": "ma_ky_hop", "label": "Mã Kỳ họp ban hành", "field_type": "text"},
      {"key": "ngay_ban_hanh", "label": "Ngày ban hành", "field_type": "date"},
      {"key": "linh_vuc", "label": "Lĩnh vực", "field_type": "select",
       "options": ["Kinh tế", "Ngân sách", "Đô thị", "An ninh", "Pháp chế", "Giáo dục", "Khác"]},
      {"key": "tien_do_thuc_hien", "label": "Tiến độ (%)", "field_type": "number"},
      {"key": "trang_thai", "label": "Trạng thái", "field_type": "select",
       "options": ["DANG_HIEU_LUC", "DA_HOAN_THANH", "HET_HIEU_LUC"]}],
     []),

    # 4. Tiếp xúc cử tri
    ("hdnd-phuong", "Tiếp xúc cử tri", "ri-discuss-line", "#1565C0",
     [{"key": "ma_kien_nghi", "label": "Mã Kiến nghị", "field_type": "text"},
      {"key": "khu_dan_cu", "label": "Khu dân cư", "field_type": "text"},
      {"key": "loai_kien_nghi", "label": "Loại kiến nghị", "field_type": "select",
       "options": ["Giao thông", "Đất đai", "Môi trường", "Trật tự đô thị",
                   "Giáo dục", "Y tế", "An ninh", "Khác"]},
      {"key": "noi_dung_kien_nghi", "label": "Nội dung kiến nghị", "field_type": "textarea"},
      {"key": "co_quan_giai_quyet", "label": "Cơ quan giải quyết", "field_type": "text"},
      {"key": "han_giai_quyet", "label": "Hạn giải quyết", "field_type": "date"},
      {"key": "trang_thai", "label": "Trạng thái", "field_type": "select",
       "options": ["MOI_TIEP_NHAN", "DANG_XU_LY", "DA_XU_LY", "QUA_HAN"]},
      {"key": "ket_qua_giai_quyet", "label": "Kết quả giải quyết", "field_type": "textarea"}],
     []),

    # 5. Giám sát HĐND
    ("hdnd-phuong", "Giám sát HĐND", "ri-eye-line", "#1565C0",
     [{"key": "ma_dot_giam_sat", "label": "Mã đợt giám sát", "field_type": "text"},
      {"key": "ten_chuyen_de_giam_sat", "label": "Tên chuyên đề giám sát", "field_type": "text"},
      {"key": "linh_vuc", "label": "Lĩnh vực", "field_type": "select",
       "options": ["Đầu tư công", "Ngân sách", "Đất đai", "Xây dựng",
                   "Giáo dục", "Y tế", "An ninh", "Khác"]},
      {"key": "ban_hdnd", "label": "Ban HĐND chủ trì", "field_type": "select",
       "options": ["Ban Pháp chế", "Ban Kinh tế - Xã hội", "Thường trực HĐND"]},
      {"key": "thoi_gian_giam_sat", "label": "Thời gian giám sát", "field_type": "date"},
      {"key": "ket_luan_giam_sat", "label": "Kết luận giám sát", "field_type": "textarea"},
      {"key": "so_vu_can_khac_phuc", "label": "Số vụ cần khắc phục", "field_type": "number"},
      {"key": "so_vu_da_khac_phuc", "label": "Số vụ đã khắc phục", "field_type": "number"},
      {"key": "so_vu_dang_khac_phuc", "label": "Số vụ đang khắc phục", "field_type": "number"}],
     []),

    # 6. Chất vấn tại kỳ họp
    ("hdnd-phuong", "Chất vấn tại kỳ họp", "ri-question-answer-line", "#1565C0",
     [{"key": "ma_chat_van", "label": "Mã Chất vấn", "field_type": "text"},
      {"key": "ma_ky_hop", "label": "Mã Kỳ họp", "field_type": "text"},
      {"key": "ma_dai_bieu", "label": "Mã Đại biểu", "field_type": "text"},
      {"key": "linh_vuc", "label": "Lĩnh vực", "field_type": "select",
       "options": ["Đất đai", "Đầu tư công", "Tài chính", "Tài nguyên môi trường",
                   "Giáo dục", "Y tế", "An ninh", "Khác"]},
      {"key": "noi_dung_chat_van", "label": "Nội dung chất vấn", "field_type": "textarea"},
      {"key": "don_vi_tra_loi", "label": "Đơn vị trả lời", "field_type": "text"},
      {"key": "tra_loi_dung_hen", "label": "Trả lời đúng hẹn", "field_type": "select",
       "options": ["Đúng hẹn", "Trễ hẹn", "Chưa trả lời"]},
      {"key": "noi_dung_tra_loi", "label": "Nội dung trả lời", "field_type": "textarea"}],
     []),

    # 7. Hoạt động Ban HĐND
    ("hdnd-phuong", "Hoạt động Ban HĐND", "ri-team-line", "#1565C0",
     [{"key": "ten_ban", "label": "Tên Ban", "field_type": "select",
       "options": ["BAN_PHAP_CHE", "BAN_KT_XH"]},
      {"key": "nam_thuc_hien", "label": "Năm thực hiện", "field_type": "number"},
      {"key": "so_cuoc_tham_tra", "label": "Số cuộc thẩm tra", "field_type": "number"},
      {"key": "so_cuoc_giam_sat", "label": "Số cuộc giám sát", "field_type": "number"},
      {"key": "so_cuoc_khao_sat", "label": "Số cuộc khảo sát", "field_type": "number"},
      {"key": "so_bao_cao_ban_hanh", "label": "Số báo cáo ban hành", "field_type": "number"},
      {"key": "hoan_thanh_ke_hoach_nam", "label": "Hoàn thành KH năm", "field_type": "select",
       "options": ["Hoàn thành", "Không hoàn thành"]}],
     []),

    # ═════════════════ UBND PHƯỜNG ═════════════════
    # 1. Kinh tế - Ngân sách
    ("ubnd-phuong", "Kinh tế - Ngân sách", "ri-money-cny-box-line", "#2E7D32",
     [{"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "tong_thu_ngan_sach", "label": "Tổng thu ngân sách (VNĐ)", "field_type": "number"},
      {"key": "thu_thue_phi", "label": "Thu thuế, phí", "field_type": "number"},
      {"key": "thu_khac", "label": "Thu khác", "field_type": "number"},
      {"key": "tong_chi_ngan_sach", "label": "Tổng chi ngân sách (VNĐ)", "field_type": "number"},
      {"key": "chi_dau_tu_phat_trien", "label": "Chi đầu tư phát triển", "field_type": "number"},
      {"key": "chi_thuong_xuyen", "label": "Chi thường xuyên", "field_type": "number"},
      {"key": "ty_le_giai_ngan_dtc", "label": "Tỷ lệ giải ngân ĐTC (%)", "field_type": "number"}],
     []),

    # 2. An ninh trật tự
    ("ubnd-phuong", "An ninh trật tự", "ri-shield-line", "#2E7D32",
     [{"key": "ma_vu_viec", "label": "Mã Vụ việc", "field_type": "text"},
      {"key": "loai_vu_viec", "label": "Loại vụ việc", "field_type": "select",
       "options": ["Trộm cắp", "Ma túy", "TNGT", "Mâu thuẫn dân sự",
                   "Cháy nổ", "Vi phạm TTATGT", "Khác"]},
      {"key": "thoi_gian_xay_ra", "label": "Thời gian xảy ra", "field_type": "text"},
      {"key": "dia_diem", "label": "Địa điểm", "field_type": "text"},
      {"key": "mo_ta_tom_tat", "label": "Mô tả tóm tắt", "field_type": "textarea"},
      {"key": "don_vi_xu_ly", "label": "Đơn vị xử lý", "field_type": "text"},
      {"key": "trang_thai_xu_ly", "label": "Trạng thái xử lý", "field_type": "select",
       "options": ["DANG_DIEU_TRA", "DA_XU_LY", "CHUYEN_CAP_TREN", "TAM_DINH_CHI"]},
      {"key": "ket_qua_xu_ly", "label": "Kết quả xử lý", "field_type": "textarea"}],
     []),

    # 3. Thủ tục hành chính
    ("ubnd-phuong", "Thủ tục hành chính", "ri-file-list-3-line", "#2E7D32",
     [{"key": "linh_vuc_tthc", "label": "Lĩnh vực TTHC", "field_type": "select",
       "options": ["Tư pháp - Hộ tịch", "Đất đai", "Xây dựng",
                   "Hộ khẩu", "Kinh doanh", "Khác"]},
      {"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "tong_so_ho_so_tiep_nhan", "label": "Tổng hồ sơ tiếp nhận", "field_type": "number"},
      {"key": "so_ho_so_dung_han", "label": "Số hồ sơ đúng hạn", "field_type": "number"},
      {"key": "so_ho_so_qua_han", "label": "Số hồ sơ quá hạn", "field_type": "number"},
      {"key": "so_ho_so_dang_giai_quyet", "label": "Số hồ sơ đang giải quyết", "field_type": "number"},
      {"key": "ty_le_truc_tuyen", "label": "Tỷ lệ trực tuyến (%)", "field_type": "number"}],
     []),

    # 4. Hài lòng người dân
    ("ubnd-phuong", "Hài lòng người dân", "ri-emotion-happy-line", "#2E7D32",
     [{"key": "linh_vuc_tthc", "label": "Lĩnh vực TTHC", "field_type": "text"},
      {"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "tong_luot_danh_gia", "label": "Tổng lượt đánh giá", "field_type": "number"},
      {"key": "so_luot_rat_hai_long", "label": "Số lượt Rất hài lòng", "field_type": "number"},
      {"key": "so_luot_hai_long", "label": "Số lượt Hài lòng", "field_type": "number"},
      {"key": "so_luot_khong_hai_long", "label": "Số lượt Không hài lòng", "field_type": "number"},
      {"key": "ty_le_hai_long_chung", "label": "Tỷ lệ hài lòng chung (%)", "field_type": "number"}],
     []),

    # 5. Chuyển đổi số (DTI)
    ("ubnd-phuong", "Chuyển đổi số (DTI)", "ri-computer-line", "#2E7D32",
     [{"key": "ma_chi_so", "label": "Mã chỉ số DTI", "field_type": "text"},
      {"key": "ten_chi_so", "label": "Tên chỉ số", "field_type": "text"},
      {"key": "tru_cot", "label": "Trụ cột", "field_type": "select",
       "options": ["CHINH_QUYEN_SO", "KINH_TE_SO", "XA_HOI_SO"]},
      {"key": "don_vi_tinh", "label": "Đơn vị tính", "field_type": "text"},
      {"key": "chi_tieu_de_ra", "label": "Chỉ tiêu đề ra", "field_type": "number"},
      {"key": "gia_tri_thuc_dat", "label": "Giá trị thực đạt", "field_type": "number"},
      {"key": "ty_le_hoan_thanh", "label": "Tỷ lệ hoàn thành (%)", "field_type": "number"},
      {"key": "ky_danh_gia", "label": "Kỳ đánh giá", "field_type": "text"}],
     []),

    # 6. Hạ tầng đô thị
    ("ubnd-phuong", "Hạ tầng đô thị", "ri-road-map-line", "#2E7D32",
     [{"key": "khu_dan_cu", "label": "Khu dân cư", "field_type": "text"},
      {"key": "chieu_dai_duong_gt_km", "label": "Chiều dài đường GT (km)", "field_type": "number"},
      {"key": "ty_le_be_tong_hoa_gt", "label": "Tỷ lệ bê tông hóa (%)", "field_type": "number"},
      {"key": "chieu_dai_duong_dien_km", "label": "Chiều dài đường điện (km)", "field_type": "number"},
      {"key": "chieu_dai_cap_nuoc_km", "label": "Chiều dài cấp nước (km)", "field_type": "number"},
      {"key": "trang_thai_ha_tang", "label": "Trạng thái hạ tầng", "field_type": "select",
       "options": ["Tốt", "Cần nâng cấp", "Xuống cấp"]}],
     []),

    # 7. Cơ cấu sử dụng đất
    ("ubnd-phuong", "Cơ cấu sử dụng đất", "ri-map-2-line", "#2E7D32",
     [{"key": "loai_dat", "label": "Loại đất", "field_type": "select",
       "options": ["Đất ở đô thị", "Đất nông nghiệp", "Đất công cộng",
                   "Đất giao thông", "Đất thương mại - dịch vụ", "Khác"]},
      {"key": "nam_thong_ke", "label": "Năm thống kê", "field_type": "number"},
      {"key": "dien_tich_ha", "label": "Diện tích (ha)", "field_type": "number"},
      {"key": "ty_le_phan_bo", "label": "Tỷ lệ phân bổ (%)", "field_type": "number"},
      {"key": "ghi_chu", "label": "Ghi chú / biến động", "field_type": "textarea"}],
     []),

    # ═════════════════ MẶT TRẬN TỔ QUỐC PHƯỜNG ═════════════════
    # 1. Tổ chức thành viên MTTQ (với sub-table hội viên)
    ("mttq-phuong", "Tổ chức thành viên MTTQ", "ri-organization-chart", "#E65100",
     [{"key": "ma_to_chuc", "label": "Mã Tổ chức", "field_type": "text"},
      {"key": "ten_to_chuc", "label": "Tên Tổ chức", "field_type": "text"},
      {"key": "nguoi_dai_dien", "label": "Người đại diện", "field_type": "text"},
      {"key": "so_luong_hoi_vien", "label": "Số lượng hội viên", "field_type": "number"},
      {"key": "ngay_than_lap", "label": "Ngày thành lập", "field_type": "date"}],
     [{"key": "hoi_vien", "label": "Danh sách hội viên", "icon": "ri-user-3-line",
       "columns": [
           {"key": "ma_hoi_vien", "label": "Mã hội viên", "field_type": "text"},
           {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
           {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "date"},
           {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
            "options": ["Nam", "Nữ"]},
           {"key": "khu_dan_cu", "label": "Khu dân cư", "field_type": "text"},
           {"key": "ngay_gia_nhap", "label": "Ngày gia nhập", "field_type": "date"},
           {"key": "chuc_vu", "label": "Chức vụ", "field_type": "select",
            "options": ["Hội viên", "Chi hội trưởng", "Chi hội phó"]},
       ], "sub_tables": []}]),

    # 2. Hội viên MTTQ (standalone)
    ("mttq-phuong", "Hội viên MTTQ", "ri-user-heart-line", "#E65100",
     [{"key": "ma_hoi_vien", "label": "Mã hội viên", "field_type": "text"},
      {"key": "ho_ten", "label": "Họ và tên", "field_type": "text"},
      {"key": "ngay_sinh", "label": "Ngày sinh", "field_type": "date"},
      {"key": "gioi_tinh", "label": "Giới tính", "field_type": "select",
       "options": ["Nam", "Nữ"]},
      {"key": "ma_to_chuc", "label": "Mã Tổ chức", "field_type": "text"},
      {"key": "khu_dan_cu", "label": "Khu dân cư", "field_type": "text"},
      {"key": "ngay_gia_nhap", "label": "Ngày gia nhập", "field_type": "date"},
      {"key": "chuc_vu", "label": "Chức vụ", "field_type": "select",
       "options": ["Hội viên", "Chi hội trưởng", "Chi hội phó"]}],
     []),

    # 3. Cuộc vận động
    ("mttq-phuong", "Cuộc vận động", "ri-flag-line", "#E65100",
     [{"key": "ma_cuoc_van_dong", "label": "Mã cuộc vận động", "field_type": "text"},
      {"key": "ten_cuoc_van_dong", "label": "Tên cuộc vận động", "field_type": "text"},
      {"key": "thoi_gian_bat_dau", "label": "Thời gian bắt đầu", "field_type": "date"},
      {"key": "thoi_gian_ket_thuc", "label": "Thời gian kết thúc", "field_type": "date"},
      {"key": "so_ho_tham_gia", "label": "Số hộ tham gia", "field_type": "number"},
      {"key": "ty_le_tham_gia", "label": "Tỷ lệ tham gia (%)", "field_type": "number"},
      {"key": "ket_qua_dat_duoc", "label": "Kết quả đạt được", "field_type": "textarea"}],
     []),

    # 4. Giám sát - Phản biện xã hội
    ("mttq-phuong", "Giám sát - Phản biện", "ri-eye-2-line", "#E65100",
     [{"key": "ma_chuyen_de", "label": "Mã chuyên đề", "field_type": "text"},
      {"key": "ten_chuyen_de", "label": "Tên chuyên đề", "field_type": "text"},
      {"key": "loai_hinh", "label": "Loại hình", "field_type": "select",
       "options": ["GIAM_SAT", "PHAN_BIEN_XA_HOI"]},
      {"key": "don_vi_duoc_giam_sat", "label": "Đơn vị được giám sát", "field_type": "text"},
      {"key": "y_kien_phan_hoi", "label": "Ý kiến phản hồi", "field_type": "textarea"},
      {"key": "ty_le_tiep_thu", "label": "Tỷ lệ tiếp thu (%)", "field_type": "number"},
      {"key": "trang_thai", "label": "Trạng thái", "field_type": "select",
       "options": ["DANG_THUC_HIEN", "DA_BAN_HANH_KL", "HOAN_THANH"]}],
     []),

    # 5. Quỹ vì người nghèo
    ("mttq-phuong", "Quỹ vì người nghèo", "ri-hand-coin-line", "#E65100",
     [{"key": "thang_nam", "label": "Tháng/Năm (YYYY-MM)", "field_type": "text"},
      {"key": "nguon_van_dong", "label": "Nguồn vận động", "field_type": "select",
       "options": ["Doanh nghiệp", "Nhân dân", "Cán bộ", "Tài trợ", "Khác"]},
      {"key": "so_tien_van_dong", "label": "Số tiền vận động (VNĐ)", "field_type": "number"},
      {"key": "so_tien_giai_ngan", "label": "Số tiền giải ngân (VNĐ)", "field_type": "number"},
      {"key": "so_ho_duoc_ho_tro", "label": "Số hộ được hỗ trợ", "field_type": "number"},
      {"key": "ghi_chu", "label": "Ghi chú", "field_type": "textarea"}],
     []),

    # 6. Nhà đại đoàn kết
    ("mttq-phuong", "Nhà đại đoàn kết", "ri-home-heart-line", "#E65100",
     [{"key": "ma_du_an_nha", "label": "Mã dự án nhà", "field_type": "text"},
      {"key": "ten_ho_thu_huong", "label": "Tên hộ thụ hưởng", "field_type": "text"},
      {"key": "dia_chi_kdc", "label": "Địa chỉ / Khu dân cư", "field_type": "text"},
      {"key": "loai_hinh_ho_tro", "label": "Loại hình hỗ trợ", "field_type": "select",
       "options": ["XAY_MOI", "SUA_CHUA"]},
      {"key": "kinh_phi_ho_tro", "label": "Kinh phí hỗ trợ (VNĐ)", "field_type": "number"},
      {"key": "nguon_kinh_phi", "label": "Nguồn kinh phí", "field_type": "text"},
      {"key": "ngay_hoan_thanh", "label": "Ngày hoàn thành", "field_type": "date"},
      {"key": "trang_thai", "label": "Trạng thái", "field_type": "select",
       "options": ["DANG_XAY_DUNG", "DA_BAN_GIAO", "DANG_XET_DUYET"]}],
     []),

    # 7. Hòa giải cơ sở
    ("mttq-phuong", "Hòa giải cơ sở", "ri-scales-line", "#E65100",
     [{"key": "ma_vu_hoa_giai", "label": "Mã vụ hòa giải", "field_type": "text"},
      {"key": "the_loai_mau_thuan", "label": "Thể loại mâu thuẫn", "field_type": "select",
       "options": ["Tranh chấp đất đai", "Mâu thuẫn gia đình",
                   "Mâu thuẫn xóm giềng", "Vấn đề bồi thường", "Khác"]},
      {"key": "khu_dan_cu", "label": "Khu dân cư", "field_type": "text"},
      {"key": "noi_dung_vu_viec", "label": "Nội dung vụ việc", "field_type": "textarea"},
      {"key": "ngay_phat_sinh", "label": "Ngày phát sinh", "field_type": "date"},
      {"key": "trang_thai_hoa_giai", "label": "Trạng thái hòa giải", "field_type": "select",
       "options": ["HOA_GIAI_THANH", "HOA_GIAI_KHONG_THANH", "DANG_HOA_GIAI"]},
      {"key": "so_luot_hoa_giai", "label": "Số lượt hòa giải", "field_type": "number"},
      {"key": "ket_qua_chi_tiet", "label": "Kết quả chi tiết", "field_type": "textarea"}],
     []),

]


# ─── DB Helpers ──────────────────────────────────────────────────────────────

def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _gen_name(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


def _find_file(data_dir: str, fname: str) -> Optional[str]:
    target_nfc = unicodedata.normalize("NFC", fname)
    direct = os.path.join(data_dir, fname)
    if os.path.exists(direct):
        return direct
    for f in os.listdir(data_dir):
        if unicodedata.normalize("NFC", f) == target_nfc:
            return os.path.join(data_dir, f)
    return None


def wipe_all_data():
    print("[wipe] Đang xóa toàn bộ dữ liệu...")
    frappe.db.sql('DELETE FROM "tabDP Facility Sub Row"')
    frappe.db.sql('DELETE FROM "tabDP Facility"')
    frappe.db.sql('DELETE FROM "tabDP Facility Type"')
    frappe.db.sql('DELETE FROM "tabDP Master Item"')
    frappe.db.commit()
    print("[wipe] DONE")


def seed_sectors():
    print("[seed] Sectors...")
    now = _now()
    for sk, sn, icon, color, oi in SECTOR_SPEC:
        if frappe.db.sql('SELECT name FROM "tabDP Sector" WHERE sector_key=%(k)s',
                          {"k": sk}, as_dict=True):
            frappe.db.sql(
                'UPDATE "tabDP Sector" SET sector_name=%(n)s, icon=%(i)s, color=%(c)s, order_idx=%(o)s, is_active=1, modified=%(now)s WHERE sector_key=%(k)s',
                {"k": sk, "n": sn, "i": icon, "c": color, "o": oi, "now": now},
            )
        else:
            frappe.db.sql(
                'INSERT INTO "tabDP Sector" (name, sector_key, sector_name, icon, color, order_idx, is_active, creation, modified) VALUES (%(k)s, %(k)s, %(n)s, %(i)s, %(c)s, %(o)s, 1, %(now)s, %(now)s)',
                {"k": sk, "n": sn, "i": icon, "c": color, "o": oi, "now": now},
            )
    frappe.db.commit()
    print(f"[seed]   {len(SECTOR_SPEC)} sectors OK")


def seed_facility_types() -> dict[tuple[str, str], str]:
    print("[seed] Facility Types...")
    ft_map = {}
    now = _now()
    for (sk, tn, icon, color, extra_schema, sub_schema) in FACILITY_TYPE_SPEC:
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
    print(f"[seed]   {len(ft_map)} facility types OK")
    return ft_map


_master_cache: dict[tuple[str, str, str], str] = {}

def ensure_master_item(master_key: str, label: str, scope: str = "", code: str = "") -> Optional[str]:
    label = (label or "").strip()
    if not label:
        return None
    ck = (master_key, label, scope or "")
    if ck in _master_cache:
        return _master_cache[ck]
    name = f"DP-MI-{uuid.uuid4().hex[:10].upper()}"
    now = _now()
    frappe.db.sql(
        '''INSERT INTO "tabDP Master Item"
           (name, creation, modified, modified_by, owner, docstatus, idx,
            master_key, code, label, scope, order_idx, is_active, extra_data)
           VALUES (%(n)s, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0,
                   %(k)s, %(c)s, %(l)s, %(sc)s, 0, 1, '{}')''',
        {"n": name, "now": now, "k": master_key, "c": code, "l": label, "sc": scope or ""},
    )
    _master_cache[ck] = name
    return name


def insert_facility(facility_type_id: str, facility_name: str,
                    payload: dict, extra_data: dict) -> str:
    db_name = _gen_name("DP-F")
    now = _now()
    params = {
        "name": db_name, "now": now,
        "facility_name": facility_name,
        "facility_type": facility_type_id,
        "address": payload.get("address") or "",
        "ward": payload.get("ward") or DEFAULT_WARD,
        "phone": payload.get("phone") or "",
        "email": payload.get("email") or "",
        "website": payload.get("website") or "",
        "manager_name": payload.get("manager_name") or "",
        "license_ref": payload.get("license_ref") or "",
        "license_date": payload.get("license_date") or None,
        "issued_by": payload.get("issued_by") or "",
        "is_active": 1,
        "latitude": payload.get("latitude") if payload.get("latitude") is not None else 0,
        "longitude": payload.get("longitude") if payload.get("longitude") is not None else 0,
        "altitude": payload.get("altitude") if payload.get("altitude") is not None else 0,
        "cesium_color": payload.get("cesium_color") or "#2196F3",
        "cesium_label": payload.get("cesium_label") or "",
        "cesium_model_url": payload.get("cesium_model_url") or "",
        # Cột kiểu json — Postgres không nhận '' → chuẩn hóa rỗng về '{}'.
        "model_3d_properties": payload.get("model_3d_properties") or "{}",
        "extra_data": json.dumps(extra_data or {}, ensure_ascii=False),
        "license_images": "[]",
    }
    frappe.db.sql(
        '''INSERT INTO "tabDP Facility"
          (name, creation, modified, modified_by, owner, docstatus, idx,
           facility_name, facility_type, address, ward, phone, email, website,
           manager_name, license_ref, license_date, issued_by, is_active,
           latitude, longitude, altitude, cesium_color, cesium_label,
           cesium_model_url, model_3d_properties, extra_data, license_images)
         VALUES (%(name)s, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0,
                 %(facility_name)s, %(facility_type)s, %(address)s, %(ward)s,
                 %(phone)s, %(email)s, %(website)s, %(manager_name)s,
                 %(license_ref)s, %(license_date)s, %(issued_by)s, %(is_active)s,
                 %(latitude)s, %(longitude)s, %(altitude)s, %(cesium_color)s, %(cesium_label)s,
                 %(cesium_model_url)s, %(model_3d_properties)s, %(extra_data)s, %(license_images)s)''',
        params,
    )
    return db_name


def insert_sub_row(facility_id: str, sub_table_key: str, row_data: dict) -> str:
    new_name = _gen_name("DP-SR")
    now = _now()
    frappe.db.sql(
        '''INSERT INTO "tabDP Facility Sub Row"
           (name, creation, modified, modified_by, owner, docstatus, idx, facility, sub_table_key, row_data)
           VALUES (%(n)s, %(now)s, %(now)s, 'Administrator', 'Administrator', 0, 0, %(f)s, %(k)s, %(d)s)''',
        {"n": new_name, "now": now, "f": facility_id, "k": sub_table_key,
         "d": json.dumps(row_data, ensure_ascii=False)},
    )
    return new_name


# ─── Excel readers ───────────────────────────────────────────────────────────

def _norm(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, float):
        return str(int(v)) if v.is_integer() else str(v)
    return str(v).strip()


def read_xlsx_rows(path: str, sheet, header_row: int):
    """Trả về (headers, list_of_row_lists). header_row 0-indexed."""
    from openpyxl import load_workbook
    wb = load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet] if isinstance(sheet, str) else wb.worksheets[sheet]
    rows_all = list(ws.iter_rows(values_only=True))
    if header_row >= len(rows_all):
        return [], []
    headers = [_norm(c) for c in rows_all[header_row]]
    data = []
    for r in rows_all[header_row + 1:]:
        cells = [_norm(c) for c in r]
        # pad to header length
        while len(cells) < len(headers):
            cells.append("")
        if any(cells):
            data.append(cells)
    return headers, data


def read_xls_rows(path: str, sheet, header_row: int):
    import xlrd
    wb = xlrd.open_workbook(path)
    ws = wb.sheet_by_name(sheet) if isinstance(sheet, str) else wb.sheet_by_index(sheet)
    headers = [_norm(ws.cell_value(header_row, c)) for c in range(ws.ncols)]
    data = []
    for r in range(header_row + 1, ws.nrows):
        cells = [_norm(ws.cell_value(r, c)) for c in range(ws.ncols)]
        if any(cells):
            data.append(cells)
    return headers, data


def read_rows(path: str, sheet, header_row: int):
    if path.lower().endswith(".xlsx"):
        return read_xlsx_rows(path, sheet, header_row)
    return read_xls_rows(path, sheet, header_row)


# ─── Importers ───────────────────────────────────────────────────────────────

def seed_doanh_nghiep(data_dir: str, ft_map: dict) -> dict:
    """Danh bạ DN Sơn Trà → facility (Doanh nghiệp)."""
    path = _find_file(data_dir, "Danh bạ - DN Sơn Trà.xlsx")
    if not path:
        return {"file": "Danh bạ - DN Sơn Trà.xlsx", "skipped": "not_found"}
    ft_id = ft_map[("kinh-te", "Doanh nghiệp")]
    headers, rows = read_xlsx_rows(path, "NNT", 2)
    # Cột: STT(0), Tên NNT(1), Số nhà/Đường phố(2), Tên Phường Xã(3)
    created = 0
    for row in rows:
        name = row[1].strip() if len(row) > 1 else ""
        if not name:
            continue
        addr = row[2].strip() if len(row) > 2 else ""
        ward = row[3].strip() if len(row) > 3 else ""
        # Strip "Phường " prefix
        if ward.lower().startswith("phường "):
            ward = ward[7:].strip()
        insert_facility(ft_id, name, {"address": addr, "ward": ward}, {})
        created += 1
    print(f"[seed]   Danh bạ DN Sơn Trà: {created}")
    return {"file": "Danh bạ - DN Sơn Trà.xlsx", "created": created}


def seed_hkd(data_dir: str, ft_map: dict) -> dict:
    """DS HKD — facility (Hộ kinh doanh) + nested sub-row chủ hộ."""
    path = _find_file(data_dir, "DS HKD duocchapthuan tu 1.7.25 den 18.12.25.xls")
    if not path:
        return {"file": "DS HKD", "skipped": "not_found"}
    ft_id = ft_map[("kinh-te", "Hộ kinh doanh")]
    headers, rows = read_xls_rows(path, 0, 12)
    # Cột (1-indexed như inspect): 2:STT 3:Mã HKD 4:Mã ĐKKD 8:Tên HKD 9:Địa chỉ 10:ĐT 11:Email
    # 14:Hình thức ĐK 15:Ngày cấp 16:Vốn 17:Lao động 21:Mã ngành 22:Tên ngành
    # 23:Quận 24:Xã 25:Ngày thay đổi 26:Lần thay đổi 27:Tình trạng
    # 28:Họ tên 29:Giới tính 30:Dân tộc 31:Quốc tịch 32:Ngày sinh 33:CMND
    # 34:Địa chỉ liên hệ 35:Địa chỉ thường trú 36:Phòng TCKH 37:ĐK qua mạng
    def g(row, i):
        # 1-indexed → 0-indexed
        i0 = i - 1
        return row[i0].strip() if 0 <= i0 < len(row) else ""

    created, chu_ho_inserted = 0, 0
    for row in rows:
        name = g(row, 8)
        if not name:
            continue
        if name.upper().startswith("HỘ KINH DOANH "):
            name = name[len("HỘ KINH DOANH "):].strip()

        ward = g(row, 24) or DEFAULT_WARD
        if ward.lower().startswith("phường "):
            ward = ward[7:].strip()

        extra = {
            "mst": g(row, 3),
            "ma_dkkd": g(row, 4),
            "hinh_thuc_dk": g(row, 14),
            "ngay_cap": g(row, 15),
            "von": g(row, 16),
            "lao_dong": g(row, 17),
            "ma_nganh_chinh": g(row, 21),
            "ten_nganh_chinh": g(row, 22),
            "tinh_trang": g(row, 27),
            "phong_tckh": g(row, 36),
        }
        extra = {k: v for k, v in extra.items() if v}
        fac_id = insert_facility(ft_id, name, {
            "address": g(row, 9), "phone": g(row, 10), "email": g(row, 11),
            "ward": ward, "manager_name": g(row, 28),
        }, extra)

        # Chủ hộ sub-row (nếu có thông tin)
        chu_ho_data = {
            "ho_ten": g(row, 28),
            "gioi_tinh": g(row, 29),
            "dan_toc": g(row, 30),
            "quoc_tich": g(row, 31),
            "ngay_sinh": g(row, 32),
            "cccd": g(row, 33),
            "dia_chi_lh": g(row, 34),
            "dia_chi_tt": g(row, 35),
        }
        chu_ho_data = {k: v for k, v in chu_ho_data.items() if v}
        if chu_ho_data:
            insert_sub_row(fac_id, "chu_ho", chu_ho_data)
            chu_ho_inserted += 1
        created += 1
    print(f"[seed]   DS HKD: {created} hộ, {chu_ho_inserted} chủ hộ")
    return {"file": "DS HKD", "created": created, "chu_ho": chu_ho_inserted}


def seed_btxh(data_dir: str, ft_map: dict) -> dict:
    """DS BTXH → facility (Đối tượng bảo trợ xã hội)."""
    path = _find_file(data_dir, "DS BTXH.xls")
    if not path:
        return {"file": "DS BTXH.xls", "skipped": "not_found"}
    ft_id = ft_map[("xa-hoi", "Đối tượng bảo trợ xã hội")]
    # Header row 10, data spread potentially across 2 rows per record
    import xlrd
    wb = xlrd.open_workbook(path)
    ws = wb.sheet_by_index(0)
    # Cột (1-indexed): 2:STT 3:Mã đối tượng 6:Họ tên 9:Ngày sinh
    # 11:Số định danh 12:Địa chỉ 14:SĐT
    # Plus dòng tiếp theo có thể chứa người giám hộ ở cột 6
    def cv(r, c):
        try:
            v = ws.cell_value(r, c)
            return _norm(v)
        except Exception:
            return ""

    created = 0
    r = 13  # data start row 14 = index 13
    while r < ws.nrows:
        ma_dt = cv(r, 2)  # col 3 = index 2
        stt = cv(r, 1)
        if not ma_dt:
            r += 1
            continue
        try:
            float(stt)
            has_stt = True
        except (ValueError, TypeError):
            has_stt = False
        if not has_stt and not ma_dt:
            r += 1; continue

        name_obj = cv(r, 5)  # col 6 = index 5 — Họ tên đối tượng
        nguoi_giam_ho = cv(r + 1, 5) if r + 1 < ws.nrows else ""
        ngay_sinh = cv(r, 8)
        so_dd = cv(r, 10)
        addr = cv(r, 11)
        sdt = cv(r, 13)

        # Skip row if has next-row contain just supplementary (giam ho) — detect by no MaDT
        if not name_obj:
            r += 1; continue

        extra = {
            "ma_doi_tuong": ma_dt,
            "ngay_sinh": ngay_sinh,
            "so_dinh_danh": so_dd,
            "nguoi_giam_ho": nguoi_giam_ho,
        }
        extra = {k: v for k, v in extra.items() if v}
        insert_facility(ft_id, name_obj, {
            "address": addr, "phone": sdt,
        }, extra)
        created += 1
        # advance — skip giam ho row if exists (next row has empty Mã)
        nxt = cv(r + 1, 2) if r + 1 < ws.nrows else ""
        r += 2 if not nxt else 1

    print(f"[seed]   DS BTXH: {created}")
    return {"file": "DS BTXH", "created": created}


def seed_internet(data_dir: str, ft_map: dict) -> dict:
    """DANH SÁCH Internet → facility (CNTT/Quán Internet)."""
    path = _find_file(data_dir, "DANH SÁCH INTENET, KARAOKE.xlsx")
    if not path:
        return {"file": "INTERNET", "skipped": "not_found"}
    ft_id = ft_map[("cntt", "Quán Internet")]
    headers, rows = read_xlsx_rows(path, "Intenet(07CS)", 1)
    # Cột: 1:STT 2:Tên đại lý 3:Địa chỉ 4:Phường 5:MST 6:Số GP 7:Ngày cấp
    # 8:Diện tích 9:Loại điểm 10:Họ tên đại diện 11:SĐT
    def g(row, i):
        i0 = i - 1
        return row[i0].strip() if 0 <= i0 < len(row) else ""
    created = 0
    for row in rows:
        name = g(row, 2)
        if not name:
            continue
        extra = {
            "mst": g(row, 5),
            "so_giay_cn": g(row, 6),
            "ngay_cap": g(row, 7),
            "dien_tich_phong_may": g(row, 8),
            "loai_diem": g(row, 9),
            "ho_ten_dai_dien": g(row, 10),
            "sdt": g(row, 11),
        }
        extra = {k: v for k, v in extra.items() if v}
        insert_facility(ft_id, name, {
            "address": g(row, 3), "ward": g(row, 4) or DEFAULT_WARD,
            "phone": g(row, 11),
        }, extra)
        created += 1
    print(f"[seed]   Internet: {created}")
    return {"file": "Internet sheet", "created": created}


def seed_karaoke(data_dir: str, ft_map: dict) -> dict:
    path = _find_file(data_dir, "DANH SÁCH INTENET, KARAOKE.xlsx")
    if not path:
        return {"file": "KARAOKE", "skipped": "not_found"}
    ft_id = ft_map[("van-hoa-du-lich", "Karaoke")]
    headers, rows = read_xlsx_rows(path, "Karaoke(03 CS)", 2)
    # Cột: 2:STT 3:Tên CS 4:Chủ ĐT 5:Địa chỉ 6:Số phòng 7:Ngày cấp 8:Số GP 9:Ghi chú
    def g(row, i):
        i0 = i - 1
        return row[i0].strip() if 0 <= i0 < len(row) else ""
    created = 0
    for row in rows:
        name = g(row, 3)
        if not name:
            continue
        extra = {
            "chu_co_so": g(row, 4),
            "so_phong": g(row, 6),
            "ngay_cap": g(row, 7),
            "so_giay_phep": g(row, 8),
            "ghi_chu": g(row, 9),
        }
        extra = {k: v for k, v in extra.items() if v}
        insert_facility(ft_id, name, {
            "address": g(row, 5),
            "manager_name": g(row, 4),
        }, extra)
        created += 1
    print(f"[seed]   Karaoke: {created}")
    return {"file": "Karaoke sheet", "created": created}


def seed_tin_nguong_dinh_mieu(data_dir: str, ft_map: dict) -> dict:
    """Sheet Đình, Miếu, Lăng, Tộc họ — facility + nhân sự sub-row."""
    path = _find_file(data_dir, "DANH SÁCH THỐNG KÊ ĐÌNH, MIẾU, CƠ SỞ TÔN GIÁO SẠCH.xlsx")
    if not path:
        return {"file": "DINH MIEU", "skipped": "not_found"}
    ft_id = ft_map[("xa-hoi", "Cơ sở tín ngưỡng")]
    headers, rows = read_xlsx_rows(path, "Đình, Miếu, Lăng, Tộc họ", 1)
    # 13 cột: 1:TT 2:Tên 3:Loại hình 4:Địa chỉ 5:Người đại diện
    # 6:Là di tích 7:Đã đăng ký 8:Chưa đăng ký 9:Diện tích đất
    # 10:Lễ trong năm 11:SĐT 12:Năm XD 13:Ghi chú
    def g(row, i):
        i0 = i - 1
        return row[i0].strip() if 0 <= i0 < len(row) else ""
    created = 0
    current_section = ""
    for row in rows:
        tt = g(row, 1)
        name = g(row, 2)
        # Section header (vd "A — ĐÌNH LÀNG"): chỉ có TT (chữ cái) hoặc name kèm uppercase đặc biệt
        if name and not g(row, 4) and not g(row, 3) and tt and not tt.isdigit():
            current_section = name
            continue
        if not name:
            continue
        extra = {
            "loai_hinh": g(row, 3) or current_section,
            "nguoi_dai_dien": g(row, 5),
            "di_tich": 1 if g(row, 6) else 0,
            "ghi_chu_di_tich": g(row, 6),  # full text
            "da_dang_ky": 1 if g(row, 7) else 0,
            "chua_dang_ky": 1 if g(row, 8) else 0,
            "dien_tich_dat": g(row, 9),
            "le_trong_nam": g(row, 10),
            "nam_xay_dung": g(row, 12),
            "ghi_chu": g(row, 13),
        }
        extra = {k: v for k, v in extra.items() if v}
        insert_facility(ft_id, name, {
            "address": g(row, 4),
            "manager_name": g(row, 5),
            "phone": g(row, 11),
        }, extra)
        created += 1
    print(f"[seed]   Đình Miếu: {created}")
    return {"file": "Đình Miếu sheet", "created": created}


def seed_tin_nguong_cs(data_dir: str, ft_map: dict) -> dict:
    """Sheet CS TÔN GIÁO — facility + sub-row nhân sự."""
    path = _find_file(data_dir, "DANH SÁCH THỐNG KÊ ĐÌNH, MIẾU, CƠ SỞ TÔN GIÁO SẠCH.xlsx")
    if not path:
        return {"file": "CS TON GIAO", "skipped": "not_found"}
    ft_id = ft_map[("xa-hoi", "Cơ sở tín ngưỡng")]
    headers, rows = read_xlsx_rows(path, "CS TÔN GIÁO", 2)
    # 21 cột: 1:TT 2:Tên CS 3:Địa chỉ 4:Người ĐD 5:Chức vụ
    # 6-9:SL chức sắc/việc/tu hành/tín đồ 10:Đã cấp GCN 11:Số GCN 12:Chưa cấp
    # 13:SĐT 14-19:Họ tên/Năm sinh/Chức sắc/Chức vụ/Quê quán/Lý lịch (nhân sự)
    # 20:Năm XD 21:Danh mục hoạt động
    def g(row, i):
        i0 = i - 1
        return row[i0].strip() if 0 <= i0 < len(row) else ""
    created, ns_inserted = 0, 0
    for row in rows:
        name = g(row, 2)
        if not name:
            continue
        extra = {
            "nguoi_dai_dien": g(row, 4),
            "chuc_vu": g(row, 5),
            "so_chuc_sac": g(row, 6),
            "so_chuc_viec": g(row, 7),
            "so_nha_tu_hanh": g(row, 8),
            "so_tin_do": g(row, 9),
            "da_cap_gcn_dt": g(row, 10),
            "so_gcn_qsdd": g(row, 11),
            "chua_cap_gcn": g(row, 12),
            "nam_xay_dung": g(row, 20),
            "danh_muc_hoat_dong": g(row, 21),
        }
        extra = {k: v for k, v in extra.items() if v}
        fac_id = insert_facility(ft_id, name, {
            "address": g(row, 3),
            "manager_name": g(row, 4),
            "phone": g(row, 13),
        }, extra)

        # Nhân sự sub-row (cols 14-19)
        ns_data = {
            "ho_ten": g(row, 14),
            "nam_sinh": g(row, 15),
            "chuc_sac": g(row, 16),
            "chuc_vu": g(row, 17),
            "que_quan": g(row, 18),
            "ly_lich": g(row, 19),
        }
        ns_data = {k: v for k, v in ns_data.items() if v}
        if ns_data:
            insert_sub_row(fac_id, "nhan_su", ns_data)
            ns_inserted += 1
        created += 1
    print(f"[seed]   CS Tôn Giáo: {created} (+{ns_inserted} nhân sự)")
    return {"file": "CS TÔN GIÁO sheet", "created": created, "nhan_su": ns_inserted}


def seed_tho_mau(data_dir: str, ft_map: dict) -> dict:
    """Sheet DS thờ mẫu — Đền/Am/Điện/Cảnh."""
    path = _find_file(data_dir, "DANH SÁCH THỐNG KÊ ĐÌNH, MIẾU, CƠ SỞ TÔN GIÁO SẠCH.xlsx")
    if not path:
        return {"file": "THO MAU", "skipped": "not_found"}
    ft_id = ft_map[("xa-hoi", "Cơ sở tín ngưỡng")]
    headers, rows = read_xlsx_rows(path, "DS thờ mẫu", 1)
    # 9 cột: 1:STT 2:Họ tên(người đại diện) 3:Năm sinh 4:Tên đền/am
    # 5:Địa chỉ 6:SĐT 7:Số người 8:Năm thành lập 9:Ghi chú
    def g(row, i):
        i0 = i - 1
        return row[i0].strip() if 0 <= i0 < len(row) else ""
    created = 0
    for row in rows:
        nguoi_dd = g(row, 2)
        ten_cs = g(row, 4)
        # Nếu tên cơ sở trống → dùng họ tên người đại diện làm tên
        name = ten_cs or nguoi_dd
        if not name:
            continue
        extra = {
            "loai_hinh": "Đền - Am - Điện - Cảnh",
            "nguoi_dai_dien": nguoi_dd,
            "nam_sinh_dai_dien": g(row, 3),
            "so_nguoi_tham_gia": g(row, 7),
            "nam_thanh_lap": g(row, 8),
            "ghi_chu": g(row, 9),
        }
        extra = {k: v for k, v in extra.items() if v}
        insert_facility(ft_id, name, {
            "address": g(row, 5),
            "phone": g(row, 6),
            "manager_name": nguoi_dd,
        }, extra)
        created += 1
    print(f"[seed]   Thờ Mẫu: {created}")
    return {"file": "DS thờ mẫu sheet", "created": created}


# ─── MARKETS — Hierarchy: Chợ → Tiểu thương → Thu phí (nested) ───────────────

def _read_merchants(path: str) -> tuple[list[str], list[list[str]]]:
    """FileMau_CHO*.xlsx — header row 0."""
    return read_xlsx_rows(path, "data", 0)


def _read_fees(path: str) -> tuple[int, list[list[str]], str]:
    """Đọc file Thu phí cố định, return (ncols, rows từ row 9, ky_bao_cao).

    Cấu trúc header row 4-8, nhưng dữ liệu bắt đầu từ row 9 trở đi (0-indexed 9).
    Nếu ncols==19 thì có thêm TCHHBD.
    """
    import xlrd
    wb = xlrd.open_workbook(path)
    ws = wb.sheet_by_index(0)
    ncols = ws.ncols
    # Lấy kỳ báo cáo từ title row 3
    title = _norm(ws.cell_value(2, 0))
    m = re.search(r'(THÁNG\s*\d+\s*NĂM\s*\d+)', title, re.IGNORECASE)
    ky_bao_cao = m.group(1) if m else title
    data = []
    for r in range(9, ws.nrows):
        cells = [_norm(ws.cell_value(r, c)) for c in range(ncols)]
        if any(cells):
            data.append(cells)
    return ncols, data, ky_bao_cao


# ─── TỌA ĐỘ THẬT 4 CHỢ ─────────────────────────────────────────────────────────
MARKET_COORDS = {
    "Chợ Mân Thái":      (16.0975, 108.2486),  # ngã ba Lê Tấn Trung – Hồ Học Lãm
    "Chợ Nại Hiên Đông": (16.1090, 108.2275),  # đường Bùi Dương Lịch
    "Chợ Chiều":         (16.0930, 108.2440),  # Ngô Quyền, P. Mân Thái
    "Chợ Mai":           (16.0680, 108.2360),  # khu Phước Mỹ
}


def _square_polygon(lat: float, lng: float, half_m: float = 45.0) -> str:
    """Sinh polygon vuông (GeoJSON) bao quanh điểm, cạnh ~2*half_m mét."""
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


MARKET_FILES = [
    ("Chợ Mân Thái",      "FileMau_CHOMANTHAI.xlsx",     "Thu phí cố định chợ Mân Thái.xls"),
    ("Chợ Nại Hiên Đông", "FileMau_CHONAIHIENDONG.xlsx", "Thu phí cố định chợ Nại Hiên Đông.xls"),
    ("Chợ Chiều",         "FileMau_CHOCHIEU.xlsx",       "Thu phí cố định chợ Chiều.xls"),
    ("Chợ Mai",           None,                          "Thu phí cố định chợ Mai.xls"),
]


def seed_markets(data_dir: str, ft_map: dict) -> list[dict]:
    print("[seed] CHỢ (kinh-te)...")
    results = []
    market_ft = ft_map[("kinh-te", "Chợ")]

    # Global master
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

        # Gắn polygon vùng bao
        if polygon:
            frappe.db.sql(
                'UPDATE "tabDP Facility" SET polygon_geojson=%(p)s WHERE name=%(n)s',
                {"p": polygon, "n": fac_id},
            )

        # index: ma_kh / ten_kh(lower) → sub_row_name
        kh_by_ma: dict[str, str] = {}
        kh_by_ten: dict[str, str] = {}
        khu_vuc_count: dict[str, int] = {}
        nganh_hang_set: set[str] = set()
        merchants_n = fees_n = virtual_n = 0

        # ─── KHÁCH HÀNG (từ file merchants nếu có) ──────────────────────
        if file_merchants:
            mpath = _find_file(data_dir, file_merchants)
            if mpath:
                headers, rows = _read_merchants(mpath)
                hmap = {unicodedata.normalize("NFC", h).strip().lower(): i
                        for i, h in enumerate(headers)}

                def col(*names):
                    for n in names:
                        i = hmap.get(unicodedata.normalize("NFC", n).strip().lower())
                        if i is not None:
                            return i
                    return None

                cm = {
                    "ma_kh":        col("Mã khách hàng"),
                    "ten_kh":       col("Tên khách hàng"),
                    "so_lo":        col("Số lô"),
                    "loai_kh":      col("Loại khách hàng"),
                    "mst":          col("Mã số thuế"),
                    "dia_chi_dkkd": col("Địa chỉ ĐKKD"),
                    "dia_chi_lh":   col("Địa chỉ liên hệ"),
                    "dt_lh":        col("Điện thoại liên hệ"),
                    "email":        col("Email"),
                    "so_giay_to":   col("Số giấy tờ"),
                    "ngay_cap_gt":  col("Ngày cấp giấy tờ"),
                    "noi_cap_gt":   col("Nơi cấp giấy tờ"),
                    "gioi_tinh":    col("Giới tính"),
                    "ngay_sinh":    col("Ngày sinh"),
                    "dan_toc":      col("Dân tộc"),
                    "nganh_hang":   col("Ngành hàng"),
                    "loai_mat_bang": col("Loại mặt bằng"),
                    "khu_vuc":      col("Khu vực"),
                    "ma_lo":        col("Mã lô"),
                    "quy_cach":     col("Quy cách"),
                    "dien_tich":    col("Diện tích"),
                    "ten_lo":       col("Tên lô"),
                }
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

        # ─── THU PHÍ + (tạo KH ảo cho Chiều/Mai nếu chưa có) ────────────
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
                        float(stt)
                        is_data = True
                    except (ValueError, TypeError):
                        is_data = bool(ma_kh or ho_ten)
                    if not is_data or not (ma_kh or ho_ten):
                        continue

                    khu_vuc = row[4] if len(row) > 4 else ""
                    nganh_hang = row[5] if len(row) > 5 else ""
                    vi_tri = row[3] if len(row) > 3 else ""

                    # Tìm khách hàng cha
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

                    # Trích chỉ cột số liệu thu phí (bỏ tên/khu vực/ngành — đã có ở KH)
                    def g(i):
                        return row[i] if 0 <= i < len(row) else ""

                    if has_tchhbd:
                        fee_data = {
                            "no_dau_ky": g(7),
                            "phai_thu_sddtbh": g(8), "phai_thu_tgvcrt": g(9),
                            "phai_thu_tchhbd": g(10), "phai_thu_tong": g(11),
                            "thuc_thu_sddtbh": g(12), "thuc_thu_tgvcrt": g(13),
                            "thuc_thu_tchhbd": g(14), "thuc_thu_tong": g(15),
                            "so_hoa_don": g(16), "no_cuoi_ky": g(17), "da_nop_den": g(18),
                        }
                    else:
                        fee_data = {
                            "no_dau_ky": g(7),
                            "phai_thu_sddtbh": g(8), "phai_thu_tgvcrt": g(9),
                            "phai_thu_tong": g(10),
                            "thuc_thu_sddtbh": g(11), "thuc_thu_tgvcrt": g(12),
                            "thuc_thu_tong": g(13),
                            "so_hoa_don": g(14), "no_cuoi_ky": g(15), "da_nop_den": g(16),
                        }
                    fee_data["ky_bao_cao"] = ky
                    fee_data = {k: v for k, v in fee_data.items() if v not in ("", None)}
                    if not fee_data or set(fee_data) == {"ky_bao_cao"}:
                        continue
                    nested_key = f"khach_hang::{parent}::thu_phi"
                    insert_sub_row(fac_id, nested_key, fee_data)
                    fees_n += 1

        # ─── KHU VỰC (trích từ giá trị khu vực của tiểu thương) ─────────
        kv_n = 0
        for kv_name, cnt in sorted(khu_vuc_count.items()):
            insert_sub_row(fac_id, "khu_vuc", {
                "ten_khu_vuc": kv_name, "so_tieu_thuong": cnt,
            })
            ensure_master_item("khu_vuc", kv_name, scope=market_name)
            kv_n += 1

        for nh in sorted(nganh_hang_set):
            ensure_master_item("nganh_hang", nh)

        # Cập nhật tổng số tiểu thương vào extra_data
        ed = json.dumps({
            "don_vi_quan_ly": "Trung tâm Cung ứng DVSN công phường Sơn Trà",
            "so_tieu_thuong": merchants_n,
        }, ensure_ascii=False)
        frappe.db.sql('UPDATE "tabDP Facility" SET extra_data=%(e)s WHERE name=%(n)s',
                      {"e": ed, "n": fac_id})

        frappe.db.commit()
        results.append({
            "market": market_name, "facility_id": fac_id,
            "merchants": merchants_n, "virtual_merchants": virtual_n,
            "fees": fees_n, "khu_vuc": kv_n,
        })
        print(f"[seed]   {market_name}: {merchants_n} KH "
              f"({virtual_n} tạo từ thu phí), {fees_n} dòng thu phí, "
              f"{kv_n} khu vực [{'có' if polygon else 'KHÔNG'} polygon]")

    return results


# ─── Main ────────────────────────────────────────────────────────────────────

def run(data_dir: Optional[str] = None, wipe: bool = False) -> dict:
    if not HAS_FRAPPE:
        raise RuntimeError("Phải chạy trong môi trường Frappe")

    if not data_dir:
        for c in ["/tmp/data_docs",
                  "/workspace/../frontend_dataplatform/data_docs",
                  "/home/dthubbackend/bimspace/frontend_dataplatform/data_docs"]:
            c = os.path.abspath(c)
            if os.path.isdir(c):
                data_dir = c; break
        if not data_dir:
            raise RuntimeError("Không tìm thấy data_docs")

    print(f"[seed] data_dir = {data_dir}")
    print(f"[seed] wipe     = {wipe}")
    if not os.path.isdir(data_dir):
        raise RuntimeError(f"data_dir không tồn tại: {data_dir}")

    if wipe:
        wipe_all_data()

    seed_sectors()
    ft_map = seed_facility_types()

    summary = {"data_dir": data_dir, "wipe": wipe}
    summary["singles"] = [
        seed_doanh_nghiep(data_dir, ft_map),
        seed_hkd(data_dir, ft_map),
        seed_btxh(data_dir, ft_map),
        seed_internet(data_dir, ft_map),
        seed_karaoke(data_dir, ft_map),
        seed_tin_nguong_dinh_mieu(data_dir, ft_map),
        seed_tin_nguong_cs(data_dir, ft_map),
        seed_tho_mau(data_dir, ft_map),
    ]
    summary["markets"] = seed_markets(data_dir, ft_map)

    frappe.db.commit()

    total_fac = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility"', as_dict=False)[0][0]
    total_sub = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility Sub Row"', as_dict=False)[0][0]
    total_mi = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Master Item"', as_dict=False)[0][0]
    total_ft = frappe.db.sql('SELECT COUNT(*) FROM "tabDP Facility Type"', as_dict=False)[0][0]
    summary["totals"] = {"sectors": len(SECTOR_SPEC), "facility_types": total_ft,
                          "facilities": total_fac, "sub_rows": total_sub,
                          "master_items": total_mi}
    print(f"[seed] DONE — {total_ft} types, {total_fac} facilities, "
          f"{total_sub} sub rows, {total_mi} master items")
    return summary


def _standalone_main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", required=False)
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
        run(data_dir=args.data_dir, wipe=args.wipe)
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
