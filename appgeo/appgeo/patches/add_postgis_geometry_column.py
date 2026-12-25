import frappe


def execute():
    """Thêm cột PostGIS geom (geometry(Geometry,4326)) + GiST index cho Drainage Asset
    và Water Supply Asset, để tự lưu geometry thay cho gismap.dthub.cloud.
    Chạy sau khi schema sync (post_model_sync) nên bảng đã tồn tại.
    """
    # Lưu ý: tạo extension PostGIS cần quyền superuser, app user của Frappe không có quyền này.
    # Phải chạy 1 lần thủ công trước khi migrate: `CREATE EXTENSION IF NOT EXISTS postgis;`
    # (vd qua `sudo -u postgres psql -d <db_name> -c "CREATE EXTENSION IF NOT EXISTS postgis;"`)
    if not frappe.db.sql("SELECT 1 FROM pg_extension WHERE extname = 'postgis'"):
        frappe.throw(
            "Extension PostGIS chưa được tạo trên database này. "
            "Nhờ admin DB chạy: CREATE EXTENSION IF NOT EXISTS postgis; (cần quyền superuser) rồi chạy lại bench migrate."
        )

    for table in ("Drainage Asset", "Water Supply Asset"):
        if not frappe.db.table_exists(table):
            # Site mới / đã migrate sang Underground Asset — bảng legacy này không tồn tại.
            continue
        frappe.db.sql(f'ALTER TABLE "tab{table}" ADD COLUMN IF NOT EXISTS geom geometry(Geometry,4326)')
        index_name = f"idx_{table.lower().replace(' ', '_')}_geom"
        frappe.db.sql(f'CREATE INDEX IF NOT EXISTS {index_name} ON "tab{table}" USING GIST (geom)')

    frappe.db.commit()
