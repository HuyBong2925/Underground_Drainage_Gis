"""
Dashboard API cho module CSVC Xã/Phường.
Trả về KPI tổng quan và chi tiết theo từng lĩnh vực.
"""
import frappe

# KPI tổng quan là số liệu toàn hệ thống (không scope theo user/sector), cache ngắn
# hạn để tránh chạy lại ~25 câu COUNT tuần tự trên mỗi lần mở dashboard.
_OVERVIEW_KPI_CACHE_KEY = "dp_dashboard_overview_kpi"
_OVERVIEW_KPI_CACHE_TTL = 60


def _count(doctype, filters=None):
    """Đếm số bản ghi, bỏ qua permission (KPI tổng quan công khai cho user authenticated)."""
    where = ""
    values = []
    if filters:
        clauses = []
        for k, v in filters.items():
            if isinstance(v, list) and len(v) == 2 and v[0] in ("like", "=", "!="):
                clauses.append(f'"{k}" {v[0]} %s')
                values.append(v[1])
            else:
                clauses.append(f'"{k}" = %s')
                values.append(v)
        if clauses:
            where = " WHERE " + " AND ".join(clauses)
    sql = f'SELECT COUNT(*) FROM "tab{doctype}"{where}'
    row = frappe.db.sql(sql, tuple(values))
    return row[0][0] if row else 0


def _count_or_zero(doctype):
    """Như _count nhưng trả 0 nếu bảng chưa tồn tại (DocType mới chưa migrate)."""
    try:
        frappe.db.sql("SAVEPOINT _coz")
        result = _count(doctype)
        frappe.db.sql("RELEASE SAVEPOINT _coz")
        return result
    except Exception:
        try:
            frappe.db.sql("ROLLBACK TO SAVEPOINT _coz")
        except Exception:
            pass
        return 0


def _count_or_zero_with_filter(doctype, filters):
    try:
        frappe.db.sql("SAVEPOINT _cozf")
        result = _count(doctype, filters)
        frappe.db.sql("RELEASE SAVEPOINT _cozf")
        return result
    except Exception:
        try:
            frappe.db.sql("ROLLBACK TO SAVEPOINT _cozf")
        except Exception:
            pass
        return 0


@frappe.whitelist()
def get_overview_kpi():
    """Returns total count per sector for overview dashboard"""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    cached = frappe.cache().get_value(_OVERVIEW_KPI_CACHE_KEY)
    if cached is not None:
        return cached

    result = _build_overview_kpi()
    frappe.cache().set_value(_OVERVIEW_KPI_CACHE_KEY, result, expires_in_sec=_OVERVIEW_KPI_CACHE_TTL)
    return result


def _build_overview_kpi():
    out_of_zone_students = _count_or_zero_with_filter("CSVC Student", {"is_out_of_zone": 1})
    return {
        "education": {
            "schools": _count_or_zero("CSVC School"),
            "bookstores": _count_or_zero("CSVC Bookstore"),
            "students": _count_or_zero("CSVC Student"),
            "out_of_zone_students": out_of_zone_students,
        },
        "health": {
            "food_safety": _count_or_zero("CSVC Food Safety Facility"),
            "pharmacies": _count_or_zero("CSVC Pharmacy"),
            "beauty_salons": _count_or_zero("CSVC Beauty Salon"),
            "pet_vaccinations": _count_or_zero("CSVC Pet Vaccination"),
        },
        "culture_tourism": {
            "accommodations": _count_or_zero("CSVC Tourist Accommodation"),
            "attractions": _count_or_zero("CSVC Attraction"),
            "events": _count_or_zero("CSVC Community Event"),
            "libraries": _count_or_zero("CSVC Library"),
            "food_services": _count_or_zero("CSVC Food Service"),
            "karaoke": _count_or_zero("CSVC Karaoke"),
            "spas": _count_or_zero("CSVC Spa"),
            "homestays": _count_or_zero("CSVC Homestay"),
            "historical_sites": _count_or_zero("CSVC Historical Site"),
        },
        "economy": {
            "businesses": _count_or_zero("CSVC Business"),
            "cooperatives": _count_or_zero("CSVC Cooperative"),
            "markets": _count_or_zero("CSVC Market"),
        },
        "environment": {
            "waste_points": _count_or_zero("CSVC Waste Collection Point"),
            "planning_docs": _count_or_zero("CSVC Planning Document"),
            "violations": _count_or_zero("CSVC Environment Violation"),
        },
        "society": {
            "evacuation_houses": _count_or_zero("CSVC Evacuation House"),
            "trusted_addresses": _count_or_zero("CSVC Trusted Address"),
            "community_centers": _count_or_zero("CSVC Community Center"),
            "cultural_institutions": _count_or_zero("CSVC Cultural Institution"),
            "parks": _count_or_zero("CSVC Park"),
            "cultural_titles": _count_or_zero("CSVC Cultural Title"),
            "religious_sites": _count_or_zero("CSVC Religious Site"),
            "internet_cafes": _count_or_zero("CSVC Internet Cafe"),
            "social_media_groups": _count_or_zero("CSVC Social Media Group"),
        },
        "construction": {
            "building_permits": _count_or_zero("CSVC Building Permit"),
            "violations": _count_or_zero("CSVC Construction Violation"),
            "sidewalk_permits": _count_or_zero("CSVC Sidewalk Permit"),
            "tree_permits": _count_or_zero("CSVC Tree Permit"),
        },
        "labor": {
            "poor_households": _count_or_zero("CSVC Poor Household"),
        },
        "transport": {
            "initiatives": _count_or_zero("CSVC Transport Initiative"),
        },
        "ict": {
            "gaming_centers": _count_or_zero("CSVC Gaming Center"),
        },
        "industry": {
            "lpg_stores": _count_or_zero("CSVC LPG Store"),
        },
    }


@frappe.whitelist()
def get_sector_kpi(sector=None, year=None, ward=None):
    """KPI for a specific sector with optional year and ward filters"""
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    if sector == "education":
        filters = {}
        if year:
            filters["semester_start"] = ["like", f"{year}%"]
        if ward:
            filters["ward"] = ward
        schools = frappe.get_list(
            "CSVC School",
            filters=filters,
            fields=["name", "school_type", "num_teachers", "num_students"],
            limit_page_length=0,
        )
        by_type = {}
        for s in schools:
            t = s.get("school_type") or "Unknown"
            by_type[t] = by_type.get(t, 0) + 1
        return {
            "total_schools": len(schools),
            "total_teachers": sum(s.get("num_teachers") or 0 for s in schools),
            "total_students": sum(s.get("num_students") or 0 for s in schools),
            "by_type": by_type,
        }

    if sector == "economy":
        filters = {}
        if ward:
            filters["ward"] = ward
        businesses = frappe.get_list(
            "CSVC Business",
            filters=filters,
            fields=["name", "business_type", "status"],
            limit_page_length=0,
        )
        by_type = {}
        by_status = {}
        for b in businesses:
            t = b.get("business_type") or "Unknown"
            s = b.get("status") or "Unknown"
            by_type[t] = by_type.get(t, 0) + 1
            by_status[s] = by_status.get(s, 0) + 1
        return {
            "total_businesses": len(businesses),
            "markets": _count_or_zero_with_filter("CSVC Market", {"ward": ward} if ward else {}),
            "by_type": by_type,
            "by_status": by_status,
        }

    if sector == "health":
        filters = {"ward": ward} if ward else {}
        return {
            "food_safety": _count_or_zero_with_filter("CSVC Food Safety Facility", filters) if filters else _count_or_zero("CSVC Food Safety Facility"),
            "pharmacies": _count_or_zero_with_filter("CSVC Pharmacy", filters) if filters else _count_or_zero("CSVC Pharmacy"),
            "beauty_salons": _count_or_zero_with_filter("CSVC Beauty Salon", filters) if filters else _count_or_zero("CSVC Beauty Salon"),
        }

    if sector == "construction":
        filters = {}
        if year:
            filters["permit_date"] = ["like", f"{year}%"]
        if ward:
            filters["ward"] = ward
        ward_filters = {"ward": ward} if ward else {}
        return {
            "building_permits": _count_or_zero_with_filter("CSVC Building Permit", filters) if filters else _count_or_zero("CSVC Building Permit"),
            "violations": _count_or_zero_with_filter("CSVC Construction Violation", ward_filters) if ward_filters else _count_or_zero("CSVC Construction Violation"),
            "sidewalk_permits": _count_or_zero_with_filter("CSVC Sidewalk Permit", ward_filters) if ward_filters else _count_or_zero("CSVC Sidewalk Permit"),
            "tree_permits": _count_or_zero_with_filter("CSVC Tree Permit", ward_filters) if ward_filters else _count_or_zero("CSVC Tree Permit"),
        }

    if sector == "society":
        filters = {"ward": ward} if ward else {}
        coz = lambda dt: _count_or_zero_with_filter(dt, filters) if filters else _count_or_zero(dt)
        return {
            "evacuation_houses": coz("CSVC Evacuation House"),
            "trusted_addresses": coz("CSVC Trusted Address"),
            "community_centers": coz("CSVC Community Center"),
            "cultural_institutions": coz("CSVC Cultural Institution"),
            "parks": coz("CSVC Park"),
            "religious_sites": coz("CSVC Religious Site"),
            "internet_cafes": coz("CSVC Internet Cafe"),
        }

    if sector == "culture_tourism":
        filters = {"ward": ward} if ward else {}
        coz = lambda dt: _count_or_zero_with_filter(dt, filters) if filters else _count_or_zero(dt)
        return {
            "accommodations": coz("CSVC Tourist Accommodation"),
            "attractions": _count_or_zero("CSVC Attraction"),
            "events": _count_or_zero("CSVC Community Event"),
            "libraries": coz("CSVC Library"),
            "food_services": coz("CSVC Food Service"),
            "karaoke": coz("CSVC Karaoke"),
            "spas": coz("CSVC Spa"),
            "homestays": coz("CSVC Homestay"),
            "historical_sites": coz("CSVC Historical Site"),
        }

    return {}


@frappe.whitelist()
def get_out_of_zone_stats(year=None):
    """Tỷ lệ học sinh trái tuyến — tính từ CSVC Student → School Class → School.

    Trả về: list theo trường, gồm tổng số HS, số HS trái tuyến, tỷ lệ %.
    Field nguồn: tabCSVC Student.is_out_of_zone (Check), parent → School Class → parent → School.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    year_filter = ""
    params = []
    if year:
        year_filter = "AND COALESCE(NULLIF(c.academic_year,''), to_char(s.creation, 'YYYY')) LIKE %s"
        params = [f"{year}%"]

    rows = frappe.db.sql(
        f"""
        SELECT
            sc.name AS school_id,
            sc.school_name AS school_name,
            COALESCE(NULLIF(c.academic_year,''), to_char(s.creation, 'YYYY')) AS academic_year,
            COUNT(*) AS total_students,
            SUM(CASE WHEN COALESCE(s.is_out_of_zone,0)=1 THEN 1 ELSE 0 END) AS num_out_zone
        FROM "tabCSVC Student" s
        JOIN "tabCSVC School Class" c ON c.name = s.parent
        JOIN "tabCSVC School" sc ON sc.name = c.parent
        WHERE 1=1 {year_filter}
        GROUP BY sc.name, sc.school_name, COALESCE(NULLIF(c.academic_year,''), to_char(s.creation, 'YYYY'))
        ORDER BY 3 DESC NULLS LAST, sc.school_name
        """,
        tuple(params),
        as_dict=True,
    )
    for r in rows:
        total = r.get("total_students") or 0
        num = r.get("num_out_zone") or 0
        r["rate_pct"] = round(num * 100.0 / total, 2) if total else 0
    return rows


@frappe.whitelist()
def get_in_age_enrollment_stats(year=None):
    """Thống kê HS đến trường theo cấp + phường, nhóm theo tuổi (tính từ birth_date).

    Trả về: list theo (school_level, ward), gồm số HS đang theo học.
    Cấp được lấy từ CSVC School.school_type. Phường lấy từ CSVC School.ward.
    Lưu ý: chỉ có tử số (HS đang đi học); mẫu số (tổng dân số trong tuổi) cần dữ liệu ngoài.
    """
    user = frappe.session.user
    if user == "Guest":
        frappe.throw("Unauthorized", frappe.AuthenticationError)

    year_filter = ""
    params = []
    if year:
        year_filter = "AND COALESCE(NULLIF(c.academic_year,''), to_char(s.creation, 'YYYY')) LIKE %s"
        params = [f"{year}%"]

    rows = frappe.db.sql(
        f"""
        SELECT
            COALESCE(NULLIF(c.academic_year,''), to_char(s.creation, 'YYYY')) AS academic_year,
            sc.school_type AS school_level,
            sc.ward AS ward,
            COUNT(*) AS num_attending
        FROM "tabCSVC Student" s
        JOIN "tabCSVC School Class" c ON c.name = s.parent
        JOIN "tabCSVC School" sc ON sc.name = c.parent
        WHERE 1=1 {year_filter}
        GROUP BY COALESCE(NULLIF(c.academic_year,''), to_char(s.creation, 'YYYY')), sc.school_type, sc.ward
        ORDER BY 1 DESC NULLS LAST, sc.school_type, sc.ward
        """,
        tuple(params),
        as_dict=True,
    )
    return rows
