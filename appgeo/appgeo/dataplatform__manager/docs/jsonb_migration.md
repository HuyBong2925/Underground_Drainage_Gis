# Dataplatform: JSON → JSONB + GIN

## Mục tiêu

Chuyển các cột cấu hình/dữ liệu động sang PostgreSQL `jsonb` để:

- Hỗ trợ toán tử jsonb (`?`, `@>`, …) và GIN index
- Giữ nguyên giá trị ngữ nghĩa của dữ liệu hiện có
- Không bị `bench migrate` đổi ngược về `json`

## Phạm vi

| Bảng | Cột | Sau migrate | GIN |
|---|---|---|---|
| `tabDP Facility` | `extra_data` | `jsonb` | `idx_dp_facility_extra_data_gin` |
| `tabDP Facility Type` | `extra_schema` | `jsonb` | không |
| `tabDP Facility Type` | `sub_table_schema` | `jsonb` | không |
| `tabDP Facility Sub Row` | `row_data` | `jsonb` | `idx_dp_facility_sub_row_row_data_gin` |

Không đổi: `polygon_geojson` (Long Text), `license_images`, `model_3d_properties`.

## Patch

- File: `appgeo/patches/migrate_dataplatform_dynamic_json_to_jsonb.py`
- Đăng ký cuối `[post_model_sync]` trong `appgeo/patches.txt`
- Idempotent: đã `jsonb` thì chỉ đảm bảo GIN; kiểu khác `json`/`jsonb` → throw
- Trước/sau ALTER so sánh snapshot: `row_count`, `null_count`, `md5(...::jsonb::text)`
- Không `frappe.db.commit()` trong patch (transaction do Patch Handler)

## Tương thích Frappe

`frappe/database/schema.py` coi cột vật lý `jsonb` là tương thích với DocType fieldtype `JSON` trên PostgreSQL.
Mapping tạo cột mới mặc định vẫn là `json`; chỉ các cột đã migrate mới giữ `jsonb`.

## Triển khai (bắt buộc)

1. **Backup** trước khi migrate:

```bash
cd <bench>
bench --site bimspace.local backup --with-files
# hoặc pg_dump bimspace_local
```

2. Chạy migrate **không** dùng `--skip-failing`:

```bash
bench --site bimspace.local migrate
```

3. Xác minh kiểu cột + index:

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'tabDP Facility' AND column_name = 'extra_data')
    OR (table_name = 'tabDP Facility Type'
        AND column_name IN ('extra_schema', 'sub_table_schema'))
    OR (table_name = 'tabDP Facility Sub Row' AND column_name = 'row_data')
  )
ORDER BY table_name, column_name;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'idx_dp_facility_extra_data_gin',
    'idx_dp_facility_sub_row_row_data_gin'
  );
```

4. Chạy migrate lần hai — các cột phải **vẫn là `jsonb`** (không bị revert).

5. Smoke-test: tạo/sửa cơ sở + trường động + bảng con, lọc, bản đồ, import/export.

## Giới hạn GIN

GIN `jsonb_ops` tăng tốc toán tử:

```sql
extra_data @> '{"status":"active"}'::jsonb
extra_data ? 'status'
```

Các truy vấn hiện tại dạng `extra_data->>'key' ILIKE ...` hoặc `row_data::text ILIKE ...`
**không** dùng GIN mặc định. GIN vẫn hữu ích cho containment / key-existence và các query tối ưu sau này.

## Rollback

Semantic rollback (không khôi phục whitespace/thứ tự key gốc):

```sql
DROP INDEX IF EXISTS "idx_dp_facility_extra_data_gin";
DROP INDEX IF EXISTS "idx_dp_facility_sub_row_row_data_gin";

ALTER TABLE "tabDP Facility"
  ALTER COLUMN "extra_data" TYPE json USING "extra_data"::json;
ALTER TABLE "tabDP Facility Type"
  ALTER COLUMN "extra_schema" TYPE json USING "extra_schema"::json;
ALTER TABLE "tabDP Facility Type"
  ALTER COLUMN "sub_table_schema" TYPE json USING "sub_table_schema"::json;
ALTER TABLE "tabDP Facility Sub Row"
  ALTER COLUMN "row_data" TYPE json USING "row_data"::json;
```

Muốn khôi phục byte-exact JSON cũ: restore từ backup trước migrate.

Nếu đã ghi Patch Log, chỉ xóa entry patch khi chủ đích re-run sau rollback có kiểm soát.

## Maintenance window

`ALTER COLUMN TYPE` lấy `ACCESS EXCLUSIVE` lock. Nên chạy trong cửa sổ bảo trì.
Với dữ liệu seed (~vài nghìn facility/sub-row) thời gian thường ngắn; production lớn hơn thì cân nhắc tách `CREATE INDEX CONCURRENTLY` ngoài patch.
