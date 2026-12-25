# Giải thích module API — `dataplatform__manager/api`

Tài liệu mô tả nhiệm vụ từng file trong `apps/appgeo/appgeo/dataplatform__manager/api/`.
Frontend `frontend_dataplatform` gọi các endpoint qua Frappe RPC:

```
/api/method/appgeo.dataplatform__manager.api.<module>.<function>
```

---

## Tổng quan kiến trúc

```
frontend_dataplatform
        │
        ▼
┌───────────────────────────────────────────────────────────┐
│  api/  (Frappe @frappe.whitelist)                         │
├───────────────────────────────────────────────────────────┤
│  permissions.py      ← lõi phân quyền (V/E/A + cơ sở)    │
│  facilities.py       ← CRUD lõi: loại cơ sở, cơ sở, bảng con │
│  sectors.py          ← quản lý lĩnh vực                   │
│  field_validation.py ← validate trường động (mirror FE)   │
│  ...                                                      │
└───────────────────────────────────────────────────────────┘
        │
        ▼
PostgreSQL (tabDP Sector, tabDP Facility, tabDP Facility Type, …)
MinIO/S3 (media.py) · Redis cache (bulk import, dashboard KPI)
```

**Mô hình phân quyền chính**

| Cấp | Bảng | Quyền |
|-----|------|-------|
| Hệ thống | Frappe Role | `Administrator`, `System Manager`, `CSVC Admin` → toàn quyền |
| Lĩnh vực | `tabDP User Sector Permission` | **V** (view), **E** (edit), **A** (admin) |
| Cơ sở | `tabDP Facility User` | Gán user vào từng cơ sở; `can_edit`, `is_leader`, `editable_sub_table_keys` |

---

## Danh sách file

| File | Loại | Tóm tắt |
|------|------|---------|
| `__init__.py` | Package | File rỗng — đánh dấu thư mục là Python package |
| `permissions.py` | Thư viện nội bộ | Helper phân quyền động theo lĩnh vực/cơ sở |
| `field_keys.py` | Thư viện nội bộ | Validate định dạng `sector_key` và `field_key` |
| `validation.py` | Thư viện nội bộ | Validate độ dài chuỗi (VARCHAR 140) |
| `field_validation.py` | Thư viện nội bộ | Validate giá trị trường động (`extra_data`, `row_data`) |
| `geocoding.py` | Thư viện nội bộ | Geocode địa chỉ khi import (Map4D → Mapbox) |
| `bulk_import.py` | Thư viện nội bộ | Xử lý import hàng loạt (batch + async queue) |
| `sectors.py` | API | CRUD lĩnh vực (`tabDP Sector`) |
| `facilities.py` | API | CRUD loại cơ sở, cơ sở, bảng con + dashboard |
| `facility_users.py` | API | Gán tài khoản vào cơ sở |
| `facility_insights.py` | API | KPI động trên thẻ loại cơ sở |
| `master.py` | API | Danh mục dùng chung (`tabDP Master Item`) |
| `charts.py` | API | Cấu hình và tính dữ liệu biểu đồ dashboard |
| `dashboard.py` | API | KPI tổng quan CSVC (DocType cũ) |
| `sector_perms.py` | API | Admin gán quyền V/E/A theo lĩnh vực |
| `users.py` | API | Quản lý user, role CSVC, `get_my_permissions` |
| `work_tasks.py` | API | Công việc tự động từ phân quyền |
| `notifications.py` | API | Thông báo nội bộ |
| `system_log.py` | API | Nhật ký hệ thống (audit CRUD) |
| `media.py` | API | Upload/xóa file trên MinIO/S3 |
| `import_api.py` | API | Endpoint bulk import (sync/async) |
| `open_data.py` | API | Cổng dữ liệu mở — danh mục + xuất file |
| `open_data_keys.py` | API | API Key cho tích hợp dữ liệu mở bên ngoài |
| `auto_reports.py` | API | Báo cáo tự động định kỳ (KPI + lịch) |
| `branding.py` | API | Tuỳ biến tiêu đề/logo sidebar |

---

## Chi tiết từng file

### `__init__.py`

- **Nhiệm vụ:** Đánh dấu `api` là Python package để Frappe import `appgeo.dataplatform__manager.api.<module>`.
- **Nội dung:** Rỗng, không export symbol.

---

### `permissions.py`

- **Nhiệm vụ:** Lõi phân quyền động — **không có endpoint public**, được import bởi hầu hết module khác.
- **Chức năng chính:**
  - `is_dp_admin()` — kiểm tra admin (`Administrator`, `System Manager`, `CSVC Admin`).
  * NOTE : System Manager và CSVC Admin có thể cùng tồn tại trên một user, hoặc chỉ có một trong hai — kết quả vẫn là admin.
        CSVC Education Admin, CSVC Health Admin, … là role theo lĩnh vực, khác hẳn CSVC Admin (toàn hệ thống).
  - `has_sector_perm(sector_key, action)` — quyền V/E/A trên lĩnh vực.
  - `require_sector_perm`, `require_facility_access`, `require_facility_main_edit`, `require_sub_table_edit` — throw 403 khi không đủ quyền.
  - `allowed_sector_keys(action)` — danh sách lĩnh vực user được phép.
  - `get_nav_access()` — flag menu sidebar (`ward_overview`, `exec_nav`, `is_facility_only`).
  - `can_access_ward_overview()` / `require_ward_overview_access()` — quyền xem Tổng quan / Bản đồ tổng hợp.
  - `get_assigned_facilities()`, `facility_can_edit()`, `sub_table_can_edit()` — quyền theo gán cơ sở.
  - `append_facility_scope_clause()` — thêm điều kiện SQL lọc cơ sở theo scope user.
  - `invalidate_user_grants_cache()` — xóa cache quyền sau khi đổi phân quyền.
- **Frontend:** `users.get_my_permissions` trả `nav_access`, `sector_grants`, `facility_grants` dựa trên module này.

---

### `field_keys.py`

- **Nhiệm vụ:** Validate quy tắc đặt tên key trong schema động.
- **Quy tắc:**
  - `sector_key`: kebab-case — `^[a-z][a-z0-9-]*$` (vd: `giao-duc`, `y-te`).
  - `field_key`: snake_case — `^[a-z][a-z0-9_]*$` (vd: `ten_co_so`, `so_dien_thoai`).
- **Hàm:** `validate_sector_key()`, `validate_field_key()`, `validate_facility_type_keys()` — duyệt `extra_schema` và `sub_table_schema`.
- **Dùng bởi:** `sectors.py`, `facilities.py`.

---

### `validation.py`

- **Nhiệm vụ:** Helper validate độ dài chuỗi, tránh lỗi PostgreSQL `value too long for type character varying(140)`.
- **Hằng số:** `DATA_FIELD_MAX_LENGTH = 140`.
- **Hàm:** `validate_text_length(value, field_label, max_length)`.

---

### `field_validation.py`

- **Nhiệm vụ:** Validate giá trị trường động — **mirror logic frontend** `fieldTypes.tsx` (`validateFieldValue`, `validateFormFields`).
- **Phạm vi:** `extra_data` (cơ sở) và `row_data` (bảng con).
- **Kiểu được validate:** `text`, `phone`, `email`, `url`, `number`, `percent`, `currency`, `checkbox`, `map`/`map_point`/`map_polygon`, `file`, `link_*`, `acceptance`, …
- **Bỏ qua (xử lý riêng trong `facilities.py`):** `date`, `year_range`, `status`, `count_facility`, `count_sub_table`.   
  *NOTE : những fields này Validate nghiệp vụ (Logic hệ thống) . ví dụ : Mã thiết bị này đã tồn tại trong hệ thống chưa? Phòng này hiện tại có đang trong trạng thái "Bảo trì" để cho thuê không? .
   Còn field_validation.py là validate cú pháp thuần túy 
- **Hàm chính:** `validate_dynamic_fields(values, schema, is_active=...)`.

---

### `geocoding.py`

- **Nhiệm vụ:** Forward geocode địa chỉ khi import cơ sở — tự gắn `latitude`/`longitude` và trường bản đồ nếu thiếu tọa độ.
- **Provider:** Map4D (ưu tiên) → Mapbox (fallback).
- **Hàm chính:**
  - `forward_geocode_address(query)` — geocode một chuỗi.
  - `build_import_geocode_query(address, ward)` — ghép địa chỉ + phường + "Việt Nam".
  - `needs_import_geocoding()`, `apply_import_geocoding()` — áp dụng khi import.
  - `ImportGeocodeCache` — cache theo batch, prefetch song song (tối đa 8 worker).
- **Không có endpoint public** — gọi từ `bulk_import.py` / `facilities.py`.

---

### `bulk_import.py`

- **Nhiệm vụ:** Engine xử lý import hàng loạt cơ sở và bảng con.
- **Chế độ:**
  - `< 5000` dòng (`ASYNC_THRESHOLD`): xử lý đồng bộ.
  - `≥ 5000` dòng: đưa vào background job (Redis cache, TTL 24h).
- **Tính năng:** batch INSERT (500 dòng/lô), geocode qua `geocoding.py`, localize lỗi sang tiếng Việt.
- **Hàm:** `process_facilities_import()`, `process_sub_rows_import()`, `enqueue_*()`, `get_job()`.
- **Endpoint:** expose qua `import_api.py`.

---

### `sectors.py`

- **Nhiệm vụ:** Quản lý **lĩnh vực** (`tabDP Sector`) — đơn vị phân nhóm dữ liệu động (Giáo dục, Y tế, …).
- **Endpoint:**

| Hàm | Method | Mô tả |
|-----|--------|-------|
| `list_sectors` | GET | Danh sách lĩnh vực user được view + `facility_count` |
| `get_sector` | GET | Chi tiết một lĩnh vực |
| `save_sector` | POST | Tạo/sửa — **chỉ admin** |
| `delete_sector` | POST | Xóa — **chỉ admin**, chặn nếu còn loại cơ sở |

- **Đặc biệt:** Khi đổi màu lĩnh vực, đồng bộ màu mới xuống **tất cả** `tabDP Facility Type` thuộc sector đó; ghi `system_log`.
- **Frontend:** `csvcApi.ts` → `sectors.*`

---

### `facilities.py`

- **Nhiệm vụ:** **Module lõi nhất** — CRUD loại cơ sở, cơ sở, bảng con; validate schema; dashboard tổng quan; bản đồ không gian.
- **Lý do dùng raw SQL:** Bảng tạo trực tiếp bằng psql, không qua Frappe DocType controller đầy đủ.  *NOTE

#### Nhóm chức năng

**1. Loại cơ sở (`tabDP Facility Type`)**

| Hàm | Mô tả |
|-----|-------|
| `list_facility_types` | Danh sách loại cơ sở theo sector |
| `save_facility_type` | Lưu schema (`extra_schema`, `sub_table_schema`), icon, màu |
| `delete_facility_type` | Xóa loại cơ sở |
| `check_schema_item_usage` | Kiểm tra trường/bảng con đang có dữ liệu trước khi xóa |

**2. Cơ sở (`tabDP Facility`)**

| Hàm | Mô tả |
|-----|-------|
| `list_facilities` | Danh sách có lọc, phân trang (trần **500**/trang) — chỉ cho UI |
| `list_facilities_for_export` | **Xuất file** — trả toàn bộ cơ sở khớp bộ lọc (chunk nội bộ, không trần tổng) |
| `get_facility` | Chi tiết + bảng con |
| `save_facility` | Tạo/sửa — validate đầy đủ, checkbox mapping, count fields |
| `delete_facility` | Xóa (soft/hard tùy logic) |
| `list_distinct_field_values` | Giá trị distinct cho filter/autocomplete |
| `get_facility_field_counts` | Đếm trường `count_facility` / `count_sub_table` |

**3. Bảng con (`tabDP Facility Sub Row`)**

| Hàm | Mô tả |
|-----|-------|
| `list_sub_rows` | Dòng bảng con của một cơ sở |
| `list_sub_rows_for_type` | Tất cả dòng theo loại cơ sở (cross-facility) |
| `list_nested_sub_rows` | Bảng con lồng nhau — picker liên kết |
| `save_sub_row` | Lưu dòng — workflow status, assign, push notification |
| `delete_sub_row` | Xóa dòng + bảng con lồng |

**4. Dashboard & bản đồ**

| Hàm | Mô tả |
|-----|-------|
| `get_facility_stats` | Thống kê số cơ sở theo loại |
| `get_overview_dashboard` | KPI tổng quan phường — sectors, MoM, chart count |
| `get_spatial_facilities` | Cơ sở có tọa độ cho bản đồ (loại bỏ 0,0) |

- **Validation nội bộ:** ngày, `year_range`, `status` workflow, schema uniqueness, checkbox mirror facility.
- **Frontend:** `csvcApi.ts` → `facilities.*`; `auto_reports.py` gọi `get_overview_dashboard`.

---

### `facility_users.py`

- **Nhiệm vụ:** Quản lý **tài khoản gán vào từng cơ sở** (`tabDP Facility User`).
- **Ai được quản lý:** Admin hệ thống hoặc quản trị lĩnh vực (A).
- **Ai được gán:** User thường — **không** gán admin, A, hoặc E cùng lĩnh vực.

| Hàm | Mô tả |
|-----|-------|
| `list_facility_users` | Danh sách user đã gán |
| `search_assignable_users` | Tìm user có thể gán (autocomplete + phân trang) |
| `add_facility_user` | Gán user (mặc định chỉ xem) |
| `set_facility_user_edit` | Bật/tắt quyền sửa cơ sở |
| `set_all_facility_users_edit` | Bật/tắt sửa hàng loạt |
| `set_facility_user_leader` | Đặt/bỏ lãnh đạo cơ sở (tối đa 1 người) |
| `set_facility_user_sub_tables` | Giao nhiệm vụ bảng con cụ thể |
| `get_facility_account_access` | Flag `can_manage` / `can_assign_tasks` |
| `remove_facility_user` | Gỡ gán |
| `can_manage_accounts` | Kiểm tra quyền quản lý tài khoản |

- **Side effect:** `reconcile_work_for_user()` — đồng bộ công việc; `invalidate_user_grants_cache()`.
- **Frontend:** `csvcApi.ts` → `facility_users.*`

---

### `facility_insights.py`

- **Nhiệm vụ:** Tính **KPI động** trên thẻ loại cơ sở (dashboard tổng quan + drawer chi tiết).
- **Nguồn dữ liệu:** `extra_schema` của loại cơ sở — tự chọn trường số, checkbox, phân bổ select/status.
- **Hàm:**
  - `compute_facility_type_insights()` — logic tính toán (sum/avg/ratio/distribution).
  - `get_facility_type_insights` — endpoint cho drawer chi tiết.
  - `enrich_types_with_card_metrics()` — gắn `card_metrics` nhẹ vào overview (gọi từ `facilities.get_overview_dashboard`).
- **Frontend:** `csvcApi.ts` → `facility_insights.*`

---

### `master.py`

- **Nhiệm vụ:** CRUD **danh mục dùng chung** (`tabDP Master Item`) — ngành hàng, khu vực, …
- **Dùng khi:** Cột bảng con có `field_type = 'Link Master'` tham chiếu `master_key`.
- **Quyền:** Chỉ admin sửa/xóa; mọi user đăng nhập được đọc.

| Hàm | Mô tả |
|-----|-------|
| `list_master_keys` | Dropdown các `master_key` đang có |
| `list_master_items` | Items theo `master_key` (+ `scope`, `search`) |
| `save_master_item` | Tạo/sửa — admin |
| `delete_master_item` | Xóa — admin |

- **Frontend:** `csvcApi.ts` → `master.*`

---

### `charts.py`

- **Nhiệm vụ:** **Dashboard Chart Builder** — CRUD cấu hình biểu đồ + aggregate dữ liệu (`tabDP Dashboard Chart`).
- **Nguồn dữ liệu (`source`):**
  - `facility` — nhóm theo cột gốc hoặc `extra_data` JSON.
  - `sub_table` — nhóm theo cột `row_data` của bảng con.

| Hàm | Mô tả |
|-----|-------|
| `list_charts` | Danh sách biểu đồ theo sector + quyền |
| `save_chart` | Tạo/sửa cấu hình |
| `delete_chart` | Xóa |
| `get_chart_data` | Tính `labels` + `values` cho biểu đồ đã lưu |
| `preview_chart_data` | Preview live trước khi lưu |

- **Metric:** `count`, `sum`, `avg` — có chống SQL injection qua `_safe_key()`.
- **Frontend:** `csvcApi.ts` → `charts.*`

---

### `dashboard.py`

- **Nhiệm vụ:** KPI tổng quan cho **module CSVC cũ** (DocType `CSVC School`, `CSVC Business`, …) — không phải `tabDP Facility`.
- **Cache:** Redis 60 giây cho `get_overview_kpi`.

| Hàm | Mô tả |
|-----|-------|
| `get_overview_kpi` | Đếm bản ghi theo 11 nhóm lĩnh vực CSVC |
| `get_sector_kpi` | KPI chi tiết một sector (education, economy, health, …) |
| `get_out_of_zone_stats` | Tỷ lệ học sinh trái tuyến theo trường |
| `get_in_age_enrollment_stats` | Thống kê HS đến trường theo cấp + phường |

- **Lưu ý:** Song song với `facilities.get_overview_dashboard` (hệ DP động). Frontend có thể dùng cả hai tùy màn hình.

---

### `sector_perms.py`

- **Nhiệm vụ:** Admin quản lý **phân quyền V/E/A theo lĩnh vực** (`tabDP User Sector Permission`).
- **Chỉ admin** gọi được.

| Hàm | Mô tả |
|-----|-------|
| `list_users` | Danh sách user để chọn gán quyền |
| `get_user_sector_perms` | Grants của một user |
| `save_user_sector_perms` | Bulk replace toàn bộ grants |
| `list_all_user_grants` | Tổng hợp user + grants (ma trận phân quyền) |

- **Quy tắc imply:** A → E → V.
- **Frontend:** `sectorPermsApi.ts`

---

### `users.py`

- **Nhiệm vụ:** Quản lý user CSVC + trả quyền cho frontend bootstrap.

| Hàm | Mô tả |
|-----|-------|
| `setup_csvc_permissions` | Apply DocPerm thủ công — admin |
| `list_roles` | Danh sách role CSVC + label + permission keys |
| `get_my_permissions` | **Quan trọng** — quyền user hiện tại (roles, sector_grants, nav_access, facility_grants) |
| `list_users` | Danh sách user có lọc — admin |
| `create_user` | Tạo user mới — admin |
| `set_user_roles` | Gán role Frappe — admin |
| `set_user_enabled` | Bật/tắt tài khoản — admin |
| `reset_password` | Đặt lại mật khẩu — admin |

- **Role CSVC:** `CSVC Admin`, `CSVC Education Admin`, …, `CSVC Manager`, `CSVC Viewer`.
- **Frontend:** `UserContext.tsx` gọi `get_my_permissions` khi load app; `sectorPermsApi.ts` cho CRUD user.

---

### `work_tasks.py`

- **Nhiệm vụ:** **Công việc tự động** — đồng bộ từ phân quyền (`tabDP Work Assignment`).
- **Nguồn công việc (`assignment_source`):** `facility_sub_table`, `facility_full_edit`, `sector_edit`, `sector_admin`.
- **Nguyên tắc:** Mỗi user chỉ xem công việc của chính mình (assignee hoặc assigner).

| Hàm | Mô tả |
|-----|-------|
| `list_my_tasks` | Việc được giao cho tôi |
| `list_delegated_tasks` | Việc tôi đã giao |
| `list_overdue_tasks` | Việc quá hạn |
| `get_work_summary` | KPI công việc (đang làm, chờ, quá hạn, hoàn thành) |
| `get_delegated_summary` | KPI việc đã giao |
| `update_task_status` | Cập nhật trạng thái (`assigned` → `in_progress` → `done`) |
| `get_work_menu_badges` | Badge chưa đọc trên menu |
| `mark_work_section_seen` | Đánh dấu đã xem section |

- **Hàm nội bộ:** `reconcile_work_for_user()` — gọi khi đổi phân quyền/gán cơ sở.
- **Frontend:** `workApi.ts`

---

### `notifications.py`

- **Nhiệm vụ:** Thông báo nội bộ (`tabDP Notification`) — assign, đổi status, nghiệm thu, …
- **Helper:** `push_notification()` — gọi từ `facilities.save_sub_row` khi có thay đổi assign/status.

| Hàm | Mô tả |
|-----|-------|
| `get_my_notifications` | Tối đa 50 thông báo, chưa đọc trước |
| `mark_read` | Đánh dấu một thông báo đã đọc |
| `mark_all_read` | Đánh dấu tất cả đã đọc |
| `get_unread_count` | Polling số chưa đọc |

- **Lọc:** `source_app` — phân biệt app nguồn.
- **Frontend:** `csvcApi.ts` → `notifications.*`

---

### `system_log.py`

- **Nhiệm vụ:** Ghi và truy vấn **nhật ký hệ thống** (`tabDP System Log`) — audit CRUD.
- **Quyền xem:** Admin toàn hệ thống; quản trị lĩnh vực (A) chỉ xem log lĩnh vực mình.

| Hàm | Mô tả |
|-----|-------|
| `get_my_log_access` | Kiểm tra quyền xem + danh sách sector được lọc |
| `get_system_logs` | Danh sách có phân trang, lọc sector/user/action/ngày |
| `get_recent_activity` | Hoạt động gần đây cho dashboard admin |

- **Helper:** `log_system_action()`, `diff_fields()` — gọi từ `sectors`, `facility_users`, `sector_perms`, …
- **Frontend:** `systemLogApi.ts`

---

### `media.py`

- **Nhiệm vụ:** Upload và xóa file đính kèm trên **MinIO/S3**.
- **Đường dẫn:** `dataplatform/<folder>/<uuid>.<ext>`
- **Cấu hình S3:** Ưu tiên `DFP External Storage` (tileset service), fallback `site_config minio_*`.

| Hàm | Mô tả |
|-----|-------|
| `upload_file` | POST multipart — trả `url`, `s3_key`, `mime`, `is_image` |
| `delete_file` | Xóa theo `s3_key` — kiểm tra quyền qua bản ghi DB hoặc context client |

- **Phân quyền:** `facility`, `sub_table_key`, `facility_type`, `scope` — bắt buộc nếu không phải admin.
- **Frontend:** `mediaApi.ts`

---

### `import_api.py`

- **Nhiệm vụ:** **Endpoint HTTP** cho bulk import — bọc `bulk_import.py`.

| Hàm | Mô tả |
|-----|-------|
| `bulk_import_facilities` | Import danh sách cơ sở (+ sub_rows tùy chọn) |
| `bulk_import_sub_rows` | Import dòng bảng con |
| `get_import_job_status` | Poll tiến trình job async (HTTP 202) |

- **Giới hạn:** Tối đa 50.000 dòng/file.
- **Frontend:** `csvcApi.ts` → `import_api.*`

---

### `open_data.py`

- **Nhiệm vụ:** **Cổng dữ liệu mở** — danh mục dataset và xuất CSV / XLSX / JSON / GeoJSON.
- **Dữ liệu công khai:** Chỉ cột trong `PUBLIC_COLUMNS` — **không** có SĐT, người quản lý, `extra_data`.

| Hàm | Mô tả |
|-----|-------|
| `list_open_datasets` | Danh mục bộ dữ liệu (theo sector, loại cơ sở, geo) |
| `export_open_dataset` | Xuất file — trả `content` + `filename` + `mime_type` |

- **Dataset ID:** `geo:all`, `sector:<key>`, `type:<facility_type_name>`.
- **Thống kê tải:** `tabDP Open Data Download Stat`.
- **Frontend:** `csvcApi.ts` → `open_data.*`

---

### `open_data_keys.py`

- **Nhiệm vụ:** Quản lý **API Key** cho tích hợp dữ liệu mở với hệ thống bên ngoài.
- **Bảo mật:** Token lưu dạng SHA-256 hash; chỉ hiển thị token gốc **một lần** khi tạo.

| Hàm | Mô tả |
|-----|-------|
| `get_catalog_api_integration` | Metadata tích hợp + schema field + preview |
| `create_catalog_api_key` | Admin tạo key mới |
| `regenerate_catalog_api_key` | Admin cấp lại key (thu hồi key cũ) |
| `revoke_catalog_api_key` | Admin thu hồi key |
| `public_fetch` | **Guest OK** — API công khai, xác thực header `X-API-KEY` |

- **Frontend:** `openDataApiKeyApi.ts`

---

### `auto_reports.py`

- **Nhiệm vụ:** **Báo cáo tự động định kỳ** — KPI + lịch báo cáo cho lãnh đạo xã/phường.
- **Dữ liệu:** Cấu hình mặc định (hàng tháng/tuần/quý) + trạng thái từ `get_overview_dashboard`.

| Hàm | Mô tả |
|-----|-------|
| `get_auto_report_summary` | KPI (đã gửi, lên lịch, nháp, trễ hạn) + `data_state` |
| `list_periodic_reports` | Danh sách báo cáo định kỳ |

- **Frontend:** `autoReportApi.ts`

---

### `branding.py`

- **Nhiệm vụ:** Tuỳ biến **thương hiệu sidebar** — tiêu đề, phụ đề, logo (lưu Frappe site default).

| Hàm | Mô tả |
|-----|-------|
| `get_app_branding` | Đọc branding + flag `can_edit` |
| `save_app_branding` | Lưu text — admin |
| `upload_branding_logo` | Upload logo lên Frappe File (không qua MinIO) |

- **Frontend:** `brandingApi.ts`

---

## Sơ đồ phụ thuộc chính

```mermaid
flowchart TB
    subgraph core [Lõi]
        permissions
        field_keys
        field_validation
        validation
    end

    subgraph data [Dữ liệu nghiệp vụ]
        sectors
        facilities
        master
        facility_users
        sector_perms
    end

    subgraph features [Tính năng mở rộng]
        charts
        facility_insights
        work_tasks
        notifications
        system_log
        media
        import_api
        bulk_import
        geocoding
        open_data
        open_data_keys
    end

    subgraph legacy [CSVC legacy]
        dashboard
    end

    subgraph admin [Quản trị & UI]
        users
        branding
        auto_reports
    end

    facilities --> permissions
    facilities --> field_validation
    facilities --> field_keys
    facilities --> notifications
    facilities --> system_log

    facility_users --> permissions
    facility_users --> work_tasks
    facility_users --> system_log

    sector_perms --> permissions
    sector_perms --> work_tasks

    import_api --> bulk_import
    bulk_import --> facilities
    bulk_import --> geocoding

    charts --> facilities
    charts --> permissions

    open_data --> permissions
    open_data_keys --> open_data

    users --> permissions
```

---

## Mapping Frontend → Backend

| Service frontend | Module API |
|------------------|------------|
| `csvcApi.ts` | `sectors`, `master`, `facilities`, `facility_insights`, `import_api`, `facility_users`, `charts`, `notifications`, `open_data` |
| `UserContext.tsx` | `users.get_my_permissions` |
| `sectorPermsApi.ts` | `sector_perms`, `users` |
| `workApi.ts` | `work_tasks` |
| `systemLogApi.ts` | `system_log` |
| `mediaApi.ts` | `media` |
| `brandingApi.ts` | `branding` |
| `autoReportApi.ts` | `auto_reports` |
| `openDataApiKeyApi.ts` | `open_data_keys` |

---

## Ghi chú triển khai

1. **Raw SQL + `frappe.db.commit()`:** Nhiều module ghi trực tiếp bảng tạo bằng psql (`charts`, `master`, `notifications`, …) — cần `bench migrate` / `ensure_schema` khi đổi schema.
2. **Hệ dữ liệu chính:** DP động (`tabDP *`) qua `facilities.py` / `sectors.py` / `master.py`. `dashboard.py` vẫn đếm KPI trên DocType CSVC cũ nếu bảng còn trên DB — không dùng trong luồng CRUD hiện tại. Endpoint `categories.py` (lookup CSVC + `ignore_permissions`) đã **gỡ** vì dead code và lỗ hổng phân quyền.
3. **Phân quyền luôn qua `permissions.py`:** Không check role trực tiếp trong logic nghiệp vụ (trừ `users.py` quản lý role Frappe).
4. **Audit:** Mọi thao tác quan trọng nên gọi `system_log.log_system_action()` — đã tích hợp ở sectors, facility_users, sector_perms.

---

*Tài liệu sinh từ mã nguồn `dataplatform__manager/api` — cập nhật khi thêm/sửa module.*


# NOTE : không được xóa setup/ensure_schema trước khi thực hiện đủ các yêu cầu sau :
1. Lỗi import (chắc chắn)
facilities.py, work_tasks.py, open_data.py, open_data_keys.py import từ file này → app crash khi load module.

2. Môi trường mới / DB trống
open_data_keys sẽ lỗi vì không có DocType DP Open Data API Key.
Nếu ai đó deploy mà quên migrate, các API trên không còn tự tạo bảng → lỗi kiểu relation "tabDP …" does not exist.
3. DB cũ (đã chạy production một thời gian)
DB tạo trước khi thêm entity_kind / allow_mapping vào JSON: xóa ensure_* mà không chạy migrate/patch → save_facility_type có thể lỗi thiếu cột.
4. Index đặc biệt
ensure_schema tạo index mà DocType JSON không khai báo, ví dụ:

UNIQUE (user, facility) trên tabDP Facility User
UNIQUE (user, section) trên tabDP Work Menu Read
index key_hash trên API Key
bench migrate thuần không tạo hết các index này → có thể chậm hơn hoặc trùng dữ liệu (logic app thường chặn, nhưng DB không enforce).