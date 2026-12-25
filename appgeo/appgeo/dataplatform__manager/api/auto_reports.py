"""
API báo cáo tự động — tổng hợp KPI và lịch báo cáo định kỳ cho lãnh đạo xã/phường.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

import frappe

from .facilities import get_overview_dashboard


def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)


def _ward_label() -> str:
    """Tên đơn vị hiển thị trên báo cáo (giữ đúng hoa/thường)."""
    raw = (
        frappe.conf.get("ward_display_name")
        or frappe.db.get_default("ward_display_name")
        or "Phường Sơn Trà"
    )
    return str(raw).strip() or "Phường Sơn Trà"


def _fmt_date(d: date) -> str:
    return d.strftime("%d/%m/%Y")


def _month_label(d: date) -> str:
    return f"tháng {d.month}/{d.year}"


def _week_label(d: date) -> tuple[int, int]:
    iso = d.isocalendar()
    return iso.week, iso.year


def _build_periodic_reports(now: date | None = None) -> list[dict]:
    """Danh sách báo cáo định kỳ — cấu hình mặc định cho nền tảng DataPlatform (CSVC xã/phường)."""
    now = now or date.today()
    ward = _ward_label()
    month_start = date(now.year, now.month, 1)
    prev_month_end = month_start - timedelta(days=1)
    prev_month_start = date(prev_month_end.year, prev_month_end.month, 1)
    week_num, week_year = _week_label(now)
    prev_week = now - timedelta(days=7)
    pw_num, pw_year = _week_label(prev_week)

    quarter = (now.month - 1) // 3 + 1
    next_month = now.month + 1 if now.month < 12 else 1
    next_year = now.year if now.month < 12 else now.year + 1
    next_period_month = date(next_year, next_month, 1)
    next_monday = now + timedelta(days=(7 - now.weekday()) % 7 or 7)
    prev_monday = prev_week - timedelta(days=prev_week.weekday())

    reports = [
        {
            "id": f"DP-TH-{now.year}-{now.month:02d}",
            "title": f"Báo cáo tổng hợp cơ sở & dịch vụ công {_month_label(now)}",
            "code": f"DP-TH-{now.year}-{now.month:02d}",
            "audience": f"Lãnh đạo {ward} · Tổng hợp DataPlatform",
            "cycle": "Hàng tháng",
            "cycle_key": "monthly",
            "last_sent": _fmt_date(prev_month_start),
            "next_period": _fmt_date(next_period_month),
            "status": "scheduled",
            "status_label": "Đã lên lịch",
        },
        {
            "id": f"DP-GIS-{pw_year}-W{pw_num:02d}",
            "title": f"Báo cáo độ phủ định vị trên bản đồ & tọa độ cơ sở tuần {pw_num}/{pw_year}",
            "code": f"DP-GIS-{pw_year}-W{pw_num:02d}",
            "audience": f"Phòng KT-HT · {ward}",
            "cycle": "Hàng tuần",
            "cycle_key": "weekly",
            "last_sent": _fmt_date(prev_monday),
            "next_period": _fmt_date(next_monday),
            "status": "sent",
            "status_label": "Đã gửi",
        },
        {
            "id": f"DP-LV-{now.year}-Q{quarter}",
            "title": f"Báo cáo khai thác dữ liệu theo lĩnh vực Quý {quarter}/{now.year}",
            "code": f"DP-LV-{now.year}-Q{quarter}",
            "audience": f"Lãnh đạo {ward} · Ban quản lý lĩnh vực",
            "cycle": "Hàng quý",
            "cycle_key": "quarterly",
            "last_sent": _fmt_date(
                date(now.year, (quarter - 1) * 3 + 1, 1) if quarter > 1 else date(now.year - 1, 10, 1)
            ),
            "next_period": _fmt_date(
                date(now.year, quarter * 3 + 1, 1) if quarter < 4 else date(now.year + 1, 1, 1)
            ),
            "status": "sent",
            "status_label": "Đã gửi",
        },
        {
            "id": f"DP-DM804-{now.year}-{now.month:02d}",
            "title": f"Báo cáo danh mục chỉ tiêu QĐ 804 {_month_label(now)}",
            "code": f"DP-DM804-{now.year}-{now.month:02d}",
            "audience": f"Văn phòng HĐND · {ward}",
            "cycle": "Hàng tháng",
            "cycle_key": "monthly",
            "last_sent": _fmt_date(prev_month_start),
            "next_period": _fmt_date(next_period_month),
            "status": "draft",
            "status_label": "Bản nháp",
        },
        {
            "id": f"DP-CV-{week_year}-W{week_num:02d}",
            "title": f"Báo cáo tiến độ khai thác & công việc tuần {week_num}/{week_year}",
            "code": f"DP-CV-{week_year}-W{week_num:02d}",
            "audience": f"Lãnh đạo {ward} · Phân công DataPlatform",
            "cycle": "Hàng tuần",
            "cycle_key": "weekly",
            "last_sent": _fmt_date(now - timedelta(days=14)),
            "next_period": _fmt_date(now - timedelta(days=2)),
            "status": "overdue",
            "status_label": "Trễ hạn gửi",
        },
    ]
    return reports


def _compute_kpi(reports: list[dict], now: date | None = None) -> dict:
    now = now or date.today()

    sent_this_month = 0
    scheduled = 0
    draft = 0
    overdue = 0

    for r in reports:
        status = r.get("status")
        if status == "scheduled":
            scheduled += 1
        elif status == "draft":
            draft += 1
        elif status == "overdue":
            overdue += 1
        elif status == "sent":
            sent_this_month += 1

    return {
        "sent_this_month": sent_this_month,
        "scheduled": scheduled,
        "draft": draft,
        "overdue": overdue,
    }


@frappe.whitelist()
def get_auto_report_summary():
    """KPI báo cáo tự động + trạng thái dữ liệu biểu đồ."""
    _require_auth()

    reports = _build_periodic_reports()
    kpi = _compute_kpi(reports)

    overview = get_overview_dashboard() or {}
    summary = overview.get("summary") or {}
    total_facilities = int(summary.get("total_facilities") or 0)
    sector_count = int(summary.get("sector_count") or 0)

    if total_facilities > 0:
        data_state = "data"
    elif sector_count > 0:
        data_state = "empty"
    else:
        data_state = "empty"

    return {
        "kpi": kpi,
        "data_state": data_state,
        "ward_label": _ward_label(),
        "generated_at": datetime.now().isoformat(),
    }


@frappe.whitelist()
def list_periodic_reports():
    """Danh sách báo cáo định kỳ đã cấu hình."""
    _require_auth()
    return _build_periodic_reports()
