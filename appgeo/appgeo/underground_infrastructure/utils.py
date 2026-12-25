import frappe
from frappe.utils import today, cint


def generate_drainage_code(prefix, doctype, field):
    """Auto-generate mã: PREFIX-YYYYMMDD-NNN — atomic qua khóa hàng tabSeries
    (SELECT...FOR UPDATE), tránh sinh trùng mã khi nhiều request tạo đồng thời
    trong cùng ngày. Trước đây dùng frappe.db.count rồi +1 không khóa → 2 request
    cùng lúc có thể đọc trùng count và sinh trùng mã."""
    date_str = today().replace("-", "")
    series_key = f"{prefix}-{date_str}"

    Series = frappe.qb.DocType("Series")
    row = (
        frappe.qb.from_(Series)
        .where(Series.name == series_key)
        .for_update()
        .select("current")
    ).run()

    if row and row[0][0] is not None:
        frappe.db.sql("UPDATE `tabSeries` SET `current` = `current` + 1 WHERE `name` = %s", (series_key,))
        seq = cint(row[0][0]) + 1
    else:
        # Lần đầu trong ngày: khởi tạo từ số lượng bản ghi đã có (tương thích dữ liệu cũ)
        pattern = f"{prefix}-{date_str}-%"
        seq = frappe.db.count(doctype, {field: ["like", pattern]}) + 1
        frappe.db.sql("INSERT INTO `tabSeries` (`name`, `current`) VALUES (%s, %s)", (series_key, seq))

    return f"{prefix}-{date_str}-{str(seq).zfill(3)}"
