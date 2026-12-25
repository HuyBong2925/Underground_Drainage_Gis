# Báo cáo hệ thống Data Platform

> Cập nhật: 2026-07-10  
> Backend: `apps/appgeo/appgeo/dataplatform__manager`  
> Frontend: `frontend_dataplatform` (Next.js 14, basePath `/dataplatform`)

---

## 1. Tổng quan

Hệ thống quản lý **Cơ sở vật chất & Dịch vụ công cấp xã/phường (CSVC)** theo mô hình **schema động**:

- **Lĩnh vực (Sector)** → **Loại cơ sở (Facility Type)** với JSON schema → **Cơ sở (Facility)** + **bảng con (Sub-row)**
- Dữ liệu mở rộng lưu trong `extra_data` / `row_data` (JSON), không cố định theo DocType tĩnh
- ~90 endpoint RPC qua Frappe (`/api/method/appgeo.dataplatform__manager.api.*`)
- Frontend gọi backend qua proxy Next.js `/api/frappe/*`

Tài liệu API chi tiết: `apps/appgeo/appgeo/dataplatform__manager/docs/explain_api.md`

---



## 2. Chức năng chính



### 2.1 Quản lý dữ liệu động


| Chức năng           | Mô tả                                                  | Backend             | Frontend                      |
| ------------------- | ------------------------------------------------------ | ------------------- | ----------------------------- |
| Lĩnh vực            | CRUD sector, bật/tắt                                   | `api/sectors.py`    | `/sectors`                    |
| Loại cơ sở          | Định nghĩa schema field (text, số, map, file, master…) | `api/facilities.py` | `/[sectorKey]/facility-types` |
| Cơ sở               | CRUD facility, filter, thống kê field                  | `api/facilities.py` | `/[sectorKey]/facilities`     |
| Bảng con            | Sub-table theo schema từng loại cơ sở                  | `api/facilities.py` | `/[sectorKey]/sub-table/...`  |
| Danh mục dùng chung | Master item (lookup)                                   | `api/master.py`     | Trong form động               |




### 2.2 Trực quan hóa (Dashboard & Bản đồ)


| Chức năng            | Mô tả                                            | Thành phần                                                      |
| -------------------- | ------------------------------------------------ | --------------------------------------------------------------- |
| Tổng quan phường     | KPI theo lĩnh vực, MoM, số cơ sở có tọa độ       | `get_overview_dashboard`, `OverviewDashboard`                   |
| Bản đồ tổng hợp      | Hiển thị cơ sở có lat/lng, clustering            | `get_spatial_facilities`, `CsvcMap` (MapLibre 2D + Cesium 3D)   |
| Bản đồ theo lĩnh vực | Marker/polygon theo sector                       | `CsvcSectorMap`, `CsvcMapViewLayout`                            |
| Biểu đồ KPI          | Cấu hình chart động, aggregate theo field schema | `api/charts.py`, `api/facility_insights.py`                     |
| Báo cáo tự động      | Metadata báo cáo định kỳ                         | `api/auto_reports.py`, `/bao-cao`                               |
| Chọn vị trí          | Picker lat/lng trên bản đồ                       | `LocationPickerMap`, field type `map`/`map_point`/`map_polygon` |
| Geocoding            | Tự gắn tọa độ khi import (Map4D → Mapbox)        | `api/geocoding.py`                                              |




### 2.3 Import / Export


| Hướng               | Định dạng                                | Giới hạn                                         | Ghi chú                                                         |
| ------------------- | ---------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------- |
| **Import bulk**     | Excel/CSV/JSON (client parse → gửi JSON) | ≤50.000 dòng; ≥5.000 dòng chạy async (Redis job) | `import_api.py`, `bulk_import.py`; `FacilityImportExportDialog` |
| **Export nội bộ**   | Excel, CSV, JSON, PDF                    | Theo schema + quyền user                         | `facilityImportExport.ts` — client-side                         |
| **Dữ liệu mở**      | CSV, XLSX, JSON, **GeoJSON**             | Chỉ cột công khai (`PUBLIC_COLUMNS`)             | `api/open_data.py`, `/du-lieu-mo`                               |
| **API công khai**   | JSON phân trang                          | Header `X-API-KEY`                               | `open_data_keys.public_fetch` (guest endpoint)                  |
| **Danh mục QĐ 804** | Excel                                    | Theo quy định                                    | `dataCatalogExport.ts`, `/danh-muc-du-lieu`                     |
| **Media**           | Upload/delete file                       | MinIO/S3, whitelist extension                    | `api/media.py`, `DpFileField`                                   |




### 2.4 Phân quyền & quản trị


| Chức năng              | Mô tả                                                          |
| ---------------------- | -------------------------------------------------------------- |
| Ma trận quyền lĩnh vực | V (xem) / E (sửa) / A (admin) — `tabDP User Sector Permission` |
| Gán user theo cơ sở    | Lãnh đạo, văn thư, quyền sửa bảng con — `tabDP Facility User`  |
| Quản lý user           | CRUD user, role, reset mật khẩu (admin)                        |
| Nhật ký hệ thống       | Audit trail                                                    |
| Thông báo              | In-app notification                                            |
| Công việc              | Task tự sinh từ quyền                                          |
| Branding               | Logo, tiêu đề app                                              |




### 2.5 API tích hợp

```
Browser → /api/frappe/* (Next.js proxy) → Frappe RPC
        → /api/minio/* (proxy file)
        → /api/erpnext/* (module BIMSpace/green-tree)
```

- Client chính: `src/lib/services/csvcApi.ts` (~1200 dòng)
- Bootstrap quyền: `get_my_permissions` → `UserContext`
- CSRF: mutation yêu cầu `X-Frappe-CSRF-Token`

---



## 3. Xác thực & phân quyền



### 3.1 Luồng xác thực (dual mode)


| Mode               | Cơ chế                         | Luồng                                                                 |
| ------------------ | ------------------------------ | --------------------------------------------------------------------- |
| **Frappe session** | Cookie `frappe_sid` (httpOnly) | Login form → `POST /api/auth/login` → proxy gắn sid                   |
| **Keycloak SSO**   | NextAuth JWT + Bearer token    | Login Keycloak → `auth_hooks` validate JWT → `frappe.set_user(email)` |


Hook Keycloak: `apps/appgeo/appgeo/hooks.py` → `appgeo.auth.keycloak.validate_keycloak_jwt`

### 3.2 Mô hình phân quyền (3 tầng)

```
Administrator / System Manager / CSVC Admin  →  toàn quyền
        ↓
Sector permission (V/E/A)  →  theo lĩnh vực, lọc dữ liệu
        ↓
Facility User grant  →  theo từng cơ sở (view / edit / leader / sub-table keys)
```

- Logic tập trung: `api/permissions.py`
- Menu sidebar: `get_nav_access()` — `ward_overview`, `exec_nav`, `is_facility_only`
- Frontend guard: `middleware.ts` (page), `NavAccessGuard` (menu) — **chỉ UX, backend mới là nguồn thật**



### 3.3 API key (dữ liệu mở)

- Endpoint guest: `public_fetch` — xác thực bằng `X-API-KEY`
- Hash SHA-256 với pepper (`dp_api_key_pepper`)
- Rate limit: `@rate_limit` + Redis per-key



### 3.4 Vấn đề xác thực cần lưu ý


| Mức            | Vấn đề                         | Chi tiết                                                                       |
| -------------- | ------------------------------ | ------------------------------------------------------------------------------ |
| **Cao**        | Pepper mặc định yếu            | `open_data_keys.py` fallback `"dp-open-data-default-pepper"` nếu chưa cấu hình |
| **Trung bình** | Mật khẩu yếu                   | `users.py` — tối thiểu 6 ký tự                                                 |
| **Trung bình** | API route không qua middleware | `middleware.ts` bỏ qua `/api/`* — mỗi route phải tự kiểm tra                   |
| **Trung bình** | Proxy MinIO không auth         | `GET /api/minio/[...path]` — ai biết path có thể tải file                      |
| **Trung bình** | Proxy frappe-files public      | `GET /api/frappe-files/`* — CORS `*`, không kiểm tra session                   |
| **Thấp**       | Login không rate limit         | `POST /api/auth/login` — không thấy giới hạn brute-force ở frontend            |
| **Thấp**       | Token Cesium lộ client         | `NEXT_PUBLIC_CESIUM_ION_TOKEN` trong bundle browser                            |


---



## 4. Vấn đề bảo mật code

> Phạm vi: lỗ hổng trong mã nguồn ứng dụng. Không bao gồm SSL, WAF, firewall hạ tầng.



### 4.1 Mức cao


| #   | Vấn đề                                                              | File                           | Khuyến nghị                                               |
| --- | ------------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------- |
| 1   | **Hardcoded Mapbox token** — fallback trong source nếu thiếu config | `api/geocoding.py:15-19`       | Xóa fallback; bắt buộc `mapbox_token` trong `site_config` |
| 2   | **Pepper API key mặc định** — hash yếu khi deploy thiếu config      | `api/open_data_keys.py:96-103` | Bắt buộc `dp_api_key_pepper` unique per deployment        |




### 4.2 Mức trung bình


| #   | Vấn đề                                                                                                 | File                                                        | Khuyến nghị                                          |
| --- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ---------------------------------------------------- |
| 3   | **Dashboard legacy bypass quyền** — `_count()` chạy SQL không check permission                         | `api/dashboard.py:13-30`                                    | Scope theo sector/user hoặc deprecate module CSVC cũ |
| 4   | `frappe.db.commit()` **trong API handlers** — vi phạm convention Frappe, rủi ro partial commit         | Nhiều file (`facilities.py`, `bulk_import.py`, `users.py`…) | Để framework quản lý transaction                     |
| 5   | `auto_reports` **thiếu guard** — `list_periodic_reports` chỉ `_require_auth()`, không check `exec_nav` | `api/auto_reports.py`                                       | Thêm `require_exec_nav_access()`                     |
| 6   | **Proxy MinIO/frappe-files không auth**                                                                | `src/app/api/minio/`, `frappe-files/`                       | Kiểm tra session hoặc signed URL có TTL              |
| 7   | **Master data đọc toàn bộ** — mọi user đăng nhập đọc hết master item                                   | `api/master.py`                                             | Cân nhắc scope theo sector nếu có dữ liệu nhạy cảm   |




### 4.3 Mức thấp / đã mitigated


| #                         | Trạng thái       | Ghi chú                                                                                 |
| ------------------------- | ---------------- | --------------------------------------------------------------------------------------- |
| SQL injection             | **Mitigated**    | Parameterized query `%(name)s`; column name whitelist (`charts._safe_key`, regex field) |
| `ignore_permissions=True` | **Có kiểm soát** | Chỉ trong `users.py` sau `_require_admin()`                                             |
| `public_fetch` guest      | **By design**    | Chỉ trả `PUBLIC_COLUMNS`; có rate limit                                                 |
| `categories.py` bypass    | **Đã gỡ**        | Theo `explain_api.md`                                                                   |
| Media upload              | **Ổn**           | Extension whitelist, size cap, `_authorize_media_write`                                 |
| MinIO credentials         | **Ổn**           | Từ config, reject nếu thiếu                                                             |


---



## 5. Sơ đồ kiến trúc

```mermaid
flowchart LR
    FE[frontend_dataplatform] -->|/api/frappe| Proxy[Next.js Proxy]
    Proxy -->|sid / Bearer JWT| Frappe[Frappe appgeo]
    Frappe --> Auth[Keycloak JWT Hook]
    Frappe --> Perm[permissions.py V/E/A]
    Frappe --> SQL[(PostgreSQL tabDP *)]
    Frappe --> MINIO[MinIO media]
    Frappe --> GEO[Geocoding Map4D/Mapbox]
    Guest[External API] -->|X-API-KEY| Frappe
```



---



## 6. Tóm tắt & ưu tiên xử lý

**Điểm mạnh:**

- Mô hình phân quyền 3 tầng rõ ràng, check trên CRUD chính
- Import/export đầy đủ, geocoding tự động, dữ liệu mở có cột công khai riêng
- Dual auth (Frappe + Keycloak) linh hoạt
- SQL injection được phòng ở hầu hết endpoint

**Ưu tiên sửa (theo thứ tự):**

1. X*óa hardcoded Mapbox token và pepper mặc định*
2. Bảo vệ proxy MinIO / frappe-files bằng session hoặc signed URL
3. Rà soát `dashboard.py` legacy — scope KPI hoặc deprecate
4. Tăng policy mật khẩu; thêm rate limit login
5. Loại bỏ `frappe.db.commit()` thừa trong API handlers
6. Đồng bộ guard `auto_reports` với `exec_nav`

---

*Tài liệu tham khảo thêm:* `docs/SYSTEM-DATAFLATFORM-BACKEND.md`, `docs/FRONTEND-DATAPLATFORM-PERMISSIONS.md`, `docs/KEYCLOAK-SSO-SETUP.md`