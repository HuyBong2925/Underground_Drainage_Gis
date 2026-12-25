"""Seed Dashboard Charts cho Dataplatform Manager.

Tạo 3-5 chart/sector có dữ liệu thực (chỉ seed sector nào có cơ sở).
Mỗi chart dùng các field hợp lệ đã biết từ schema + dữ liệu hiện có.

CÁCH CHẠY:
  # Xóa charts cũ + seed lại:
  docker exec -w /home/frappe/frappe-bench/sites bimspace-frappe-1 \\
      /home/frappe/frappe-bench/env/bin/python \\
      /workspace/apps/appgeo/appgeo/dataplatform__manager/seed/seed_charts.py \\
      --site bimspace.local --wipe

  # Seed thêm (không xóa):
  docker exec -w /home/frappe/frappe-bench/sites bimspace-frappe-1 \\
      /home/frappe/frappe-bench/env/bin/python \\
      /workspace/apps/appgeo/appgeo/dataplatform__manager/seed/seed_charts.py \\
      --site bimspace.local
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


def _now():
    from datetime import datetime
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")


def _id():
    return f"DP-CH-{uuid.uuid4().hex[:8].upper()}"


def _ft_name(type_name: str) -> str | None:
    """Lấy name (PK) của DP Facility Type theo type_name."""
    r = frappe.db.sql(
        'SELECT name FROM "tabDP Facility Type" WHERE type_name=%(t)s LIMIT 1',
        {"t": type_name}, as_dict=True,
    )
    return r[0]["name"] if r else None


def insert_chart(
    sector: str,
    title: str,
    chart_type: str,            # bar|horizontal_bar|pie|donut|line|area
    source: str,                # facility|sub_table
    group_by: str,              # tên cột nhóm
    metric: str = "count",      # count|sum|avg
    metric_field: str | None = None,
    facility_type: str | None = None,   # name PK của DP Facility Type (đã resolve)
    sub_table_key: str | None = None,
    filters: dict | None = None,
    color: str = "#2196F3",
    order_idx: int = 0,
) -> str:
    name = _id()
    now = _now()
    frappe.db.sql(
        '''INSERT INTO "tabDP Dashboard Chart"
           (name, creation, modified, modified_by, owner, docstatus, idx,
            sector, title, chart_type, source, facility_type, sub_table_key,
            group_by, metric, metric_field, filters, color, order_idx, extra_config)
           VALUES (%(n)s,%(now)s,%(now)s,'Administrator','Administrator',0,0,
                   %(sector)s,%(title)s,%(ct)s,%(src)s,%(ft)s,%(sk)s,
                   %(gb)s,%(m)s,%(mf)s,%(fil)s,%(color)s,%(oi)s,NULL)''',
        {
            "n": name, "now": now, "sector": sector, "title": title,
            "ct": chart_type, "src": source,
            "ft": facility_type, "sk": sub_table_key,
            "gb": group_by, "m": metric, "mf": metric_field,
            "fil": json.dumps(filters, ensure_ascii=False) if filters else None,
            "color": color, "oi": order_idx,
        },
    )
    return name


# ─── SPEC CHARTS (sector → list chart configs) ────────────────────────────────
# facility_type_name: tên hiển thị — sẽ được resolve thành PK khi chạy.
# Dùng None nếu chart nhóm tất cả loại trong sector.

CHART_SPECS = [

    # ══════════════════ GIÁO DỤC ══════════════════
    {
        "sector": "giao-duc", "color": "#4CAF50",
        "charts": [
            {
                "title": "Số lượng theo loại trường",
                "chart_type": "bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Phân bố theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
            {
                "title": "Loại hình trường (Công/Tư)",
                "chart_type": "pie", "source": "facility",
                "group_by": "loai_hinh", "metric": "count",
                "facility_type_name": "Trường Tiểu học",
                "order_idx": 3,
            },
            {
                "title": "Giáo viên theo bậc học",
                "chart_type": "horizontal_bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "filters": {"loai_hinh": "Công lập"},
                "order_idx": 4,
            },
        ],
    },

    # ══════════════════ Y TẾ ══════════════════
    {
        "sector": "y-te", "color": "#F44336",
        "charts": [
            {
                "title": "Số lượng theo loại cơ sở y tế",
                "chart_type": "bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Phân bố y tế theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
            {
                "title": "Nhà thuốc theo tiêu chuẩn",
                "chart_type": "pie", "source": "facility",
                "group_by": "dat_chuan", "metric": "count",
                "facility_type_name": "Nhà thuốc",
                "order_idx": 3,
            },
        ],
    },

    # ══════════════════ VĂN HÓA - DU LỊCH ══════════════════
    {
        "sector": "van-hoa-du-lich", "color": "#9C27B0",
        "charts": [
            {
                "title": "Số lượng theo loại cơ sở VH-DL",
                "chart_type": "bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Cơ sở lưu trú theo hạng sao",
                "chart_type": "donut", "source": "facility",
                "group_by": "hang_sao", "metric": "count",
                "facility_type_name": "Cơ sở lưu trú du lịch",
                "order_idx": 2,
            },
            {
                "title": "Loại hình lưu trú",
                "chart_type": "pie", "source": "facility",
                "group_by": "loai_luu_tru", "metric": "count",
                "facility_type_name": "Cơ sở lưu trú du lịch",
                "order_idx": 3,
            },
            {
                "title": "Phân bố VH-DL theo phường/xã",
                "chart_type": "horizontal_bar", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 4,
            },
        ],
    },

    # ══════════════════ KINH TẾ ══════════════════
    {
        "sector": "kinh-te", "color": "#FF9800",
        "charts": [
            {
                "title": "Số lượng theo loại hình kinh tế",
                "chart_type": "bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Phân bố kinh tế theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
            {
                "title": "Doanh nghiệp theo tình trạng",
                "chart_type": "pie", "source": "facility",
                "group_by": "tinh_trang", "metric": "count",
                "facility_type_name": "Doanh nghiệp",
                "order_idx": 3,
            },
            {
                "title": "Tiểu thương theo ngành hàng (Chợ Mân Thái)",
                "chart_type": "horizontal_bar", "source": "sub_table",
                "sub_table_key": "khach_hang",
                "group_by": "nganh_hang", "metric": "count",
                "facility_type_name": "Chợ",
                "order_idx": 4,
            },
            {
                "title": "Tiểu thương theo loại mặt bằng",
                "chart_type": "donut", "source": "sub_table",
                "sub_table_key": "khach_hang",
                "group_by": "loai_mat_bang", "metric": "count",
                "facility_type_name": "Chợ",
                "order_idx": 5,
            },
        ],
    },

    # ══════════════════ TÀI NGUYÊN - MÔI TRƯỜNG ══════════════════
    {
        "sector": "moi-truong", "color": "#00BCD4",
        "charts": [
            {
                "title": "Điểm thu gom theo loại",
                "chart_type": "bar", "source": "facility",
                "group_by": "loai_diem", "metric": "count",
                "facility_type_name": "Điểm thu gom rác",
                "order_idx": 1,
            },
            {
                "title": "Phân bố theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
        ],
    },

    # ══════════════════ XÃ HỘI ══════════════════
    {
        "sector": "xa-hoi", "color": "#3F51B5",
        "charts": [
            {
                "title": "Số lượng theo loại cơ sở xã hội",
                "chart_type": "bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Phân bố theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
            {
                "title": "Cơ sở tín ngưỡng theo loại hình",
                "chart_type": "horizontal_bar", "source": "facility",
                "group_by": "loai_hinh", "metric": "count",
                "facility_type_name": "Cơ sở tín ngưỡng",
                "order_idx": 3,
            },
            {
                "title": "Tín ngưỡng — Đã/Chưa đăng ký",
                "chart_type": "pie", "source": "facility",
                "group_by": "da_dang_ky", "metric": "count",
                "facility_type_name": "Cơ sở tín ngưỡng",
                "order_idx": 4,
            },
        ],
    },

    # ══════════════════ CNTT ══════════════════
    {
        "sector": "cntt", "color": "#E91E63",
        "charts": [
            {
                "title": "Số lượng theo loại hình CNTT",
                "chart_type": "bar", "source": "facility",
                "group_by": "facility_type", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Phân bố CNTT theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
        ],
    },

    # ══════════════════ CÔNG THƯƠNG ══════════════════
    {
        "sector": "cong-thuong", "color": "#FF5722",
        "charts": [
            {
                "title": "Cửa hàng LPG theo loại chủ sở hữu",
                "chart_type": "pie", "source": "facility",
                "group_by": "loai_chu_so_huu", "metric": "count",
                "order_idx": 1,
            },
            {
                "title": "Phân bố theo phường/xã",
                "chart_type": "donut", "source": "facility",
                "group_by": "ward", "metric": "count",
                "order_idx": 2,
            },
        ],
    },
]


def seed_charts(wipe: bool = False) -> dict:
    if not HAS_FRAPPE:
        raise RuntimeError("Phải chạy trong môi trường Frappe")

    if wipe:
        print("[charts] Xóa charts cũ...")
        frappe.db.sql('DELETE FROM "tabDP Dashboard Chart"')
        frappe.db.commit()

    total = 0
    skipped = 0

    for sector_spec in CHART_SPECS:
        sector = sector_spec["sector"]
        color = sector_spec["color"]
        # Kiểm tra sector có cơ sở không
        cnt = frappe.db.sql(
            '''SELECT COUNT(*) FROM "tabDP Facility" f
               JOIN "tabDP Facility Type" ft ON ft.name=f.facility_type
               WHERE ft.sector=%(s)s''',
            {"s": sector},
        )[0][0]
        if cnt == 0:
            print(f"[charts] Bỏ qua {sector} — không có cơ sở")
            skipped += 1
            continue

        created = 0
        for c in sector_spec["charts"]:
            # Resolve facility_type_name → PK
            ft_pk = None
            ft_name = c.get("facility_type_name")
            if ft_name:
                ft_pk = _ft_name(ft_name)
                if not ft_pk:
                    print(f"[charts]   ! Không tìm thấy loại '{ft_name}' — bỏ chart '{c['title']}'")
                    continue

            insert_chart(
                sector=sector,
                title=c["title"],
                chart_type=c["chart_type"],
                source=c["source"],
                group_by=c["group_by"],
                metric=c.get("metric", "count"),
                metric_field=c.get("metric_field"),
                facility_type=ft_pk,
                sub_table_key=c.get("sub_table_key"),
                filters=c.get("filters"),
                color=color,
                order_idx=c.get("order_idx", 0),
            )
            created += 1
            total += 1

        frappe.db.commit()
        print(f"[charts] {sector}: {created} charts")

    print(f"[charts] DONE — {total} charts (bỏ qua {skipped} sector trống)")
    return {"total": total, "skipped": skipped}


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
        seed_charts(wipe=args.wipe)
    finally:
        frappe.destroy()


if __name__ == "__main__":
    _standalone_main()
