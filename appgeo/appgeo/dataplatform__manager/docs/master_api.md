# Master API — Nguyên lý lấy dữ liệu bên thứ 3 & đánh giá tốc độ

Tài liệu mô tả cách bên thứ 3 lấy dữ liệu từ Dataplatform qua **API Key**, gồm:

1. Key theo từng loại cơ sở (Danh mục dữ liệu)
2. **Master API Key** (toàn hệ thống — AI Bot / Dashboard lãnh đạo)

Đánh giá tốc độ dựa trên code hiện tại (`open_data_keys.py`, `agent_gateway.py`, `open_data.py`), không phải benchmark máy thật.

---

## 1. Hai loại credential

| | Key catalog (Danh mục) | Master / Agent Key |
|---|---|---|
| **Tạo ở đâu** | Drawer từng loại cơ sở trong Danh mục dữ liệu | Trang **Quản lý API** (`/admin/api-keys`) |
| **Ai tạo** | Admin | Admin |
| **Phạm vi** | Đúng 1 `catalog_code` | `["*"]` hoặc list catalog được cấp |
| **Endpoint data** | `open_data_keys.public_fetch?catalog_code=…` | Cùng `public_fetch` + Meta-API |
| **Pagination** | `limit=0` → lấy **hết** | Giống catalog: `limit=0` → lấy **hết**; có thể truyền `limit`/`offset` |
| **Kill-switch** | Tôn trọng (Admin tắt → chặn) | Tôn trọng |

**Điều kiện chung:** Admin phải **bật** «Cho phép bên thứ 3 / AI Bot truy cập API». Tắt → mọi Guest API trả lỗi dù key còn Active.

---

## 2. Luồng chung mỗi request

```
Request
  → Kill-switch (đang bật?)
  → Đọc X-API-KEY + rate limit (IP + per-key, mặc định ~120/phút)
  → Hash token → tra DB (Active, chưa hết hạn)
  → Check scope vs catalog_code
  → (tuỳ endpoint) query data / schema / catalog list
  → Chỉ trả field công khai (lọc SĐT/email/file…)
```

Chi phí cố định mỗi lần gọi (nhỏ): ~1–3 ms Redis rate-limit + 1 query lookup key + 1 update `last_used_at`.

---

## 3. Các trường hợp cụ thể

### TH1 — Lấy dữ liệu đúng 1 loại cơ sở (key catalog)

**Ví dụ:** App quận lấy danh sách «Chợ» (`kt-02`).

```http
GET /api/method/appgeo.dataplatform__manager.api.open_data_keys.public_fetch?catalog_code=kt-02
Header: X-API-KEY: dp_live_…
```

| Bước | Việc hệ thống làm |
|---|---|
| Auth | Key phải khớp đúng `catalog_code=kt-02` |
| Data | `facility_type` lấy từ bản ghi key → COUNT + SELECT facilities |
| Build | `build_public_records` → kèm `extra_data` + **toàn bộ bảng con** của các facility |

**Tốc độ ước lượng**

| Quy mô | Latency (ước lượng) | Ghi chú |
|---|---|---|
| ≤ 100 cơ sở, ít bảng con | **Nhanh** (~50–200 ms) | OK production |
| 500–2.000 cơ sở, `limit=0` | **Trung bình → chậm** (0.5–3 s+) | Không phải vì thiếu GIN — xem mục dưới |
| Nhiều bảng con (học sinh, lớp…) | **Chậm rõ** | 1 query sub-rows theo list facility + build nested JSON |

#### Vì sao 500–2000 cơ sở vẫn có thể chậm dù đã JSONB + GIN?

**GIN không tham gia vào đường `public_fetch` hiện tại.**

| Thành phần | `public_fetch` dùng thế nào? | GIN có giúp? |
|---|---|---|
| Lọc theo loại | `WHERE f.facility_type = %(facility_type)s` (cột thường) | **Không** — GIN trên `extra_data` / `row_data` chỉ tăng tốc `@>`, `?`, … |
| Đọc `extra_data` | `SELECT … extra_data` rồi parse/lọc field public trong Python | **Không** — đây là đọc full cột, không search jsonb |
| Bảng con | `WHERE sr.facility = ANY(…)` rồi ghép nested | **Không** — lọc theo `facility`, không query trong `row_data` |

JSONB + GIN hữu ích khi **lọc theo key/giá trị trong json** (vd `extra_data @> '{"trang_thai":"Đang hoạt động"}'`).  
`public_fetch` TH1 với `limit=0` là bài toán **xuất hàng loạt (bulk export)**:

1. Quét / lấy **hết** facility của 1 loại (500–2000 rows)  
2. Kéo **toàn bộ** sub-rows của các facility đó  
3. Build JSON lớn trong Python + serialize HTTP  

Nghẽn chính = **volume I/O + serialize + payload**, không phải “index jsonb kém”.  
500 facility × vài trăm byte đã lớn; nếu mỗi facility có bảng con (lớp / học sinh…) thì payload dễ lên MB → chậm rõ dù DB đã jsonb.

**Điểm nghẽn:** `limit=0` (mặc định) kéo **hết** rows + sub_tables. Loại có nested data lớn (trường học) dễ timeout / RAM phía client.

**Khuyến nghị:** Luôn truyền `limit` + `offset` khi tích hợp mới; chỉ dump full khi sync batch ngoài giờ. GIN sẽ phát huy khi có `agent_query` / filter trong `extra_data` — lúc đó mới cần toán tử jsonb.

---

### TH2 — Master Key lấy 1 catalog (AI Bot đã biết mã)

**Ví dụ:** Bot đã biết `gd-11` = THCS, hỏi «danh sách trường THCS».

```http
GET …/public_fetch?catalog_code=gd-11&limit=100&offset=0
Header: X-API-KEY: <Master Key>
```

| Khác TH1 | Chi tiết |
|---|---|
| Auth | Key `key_scope=agent`, `allowed` chứa `*` hoặc `gd-11` |
| Resolve | `resolve_catalog(gd-11)` → map sang `facility_type` (quét registry sector/type) |
| Limit | Không truyền / `0` → lấy **hết** (giống key catalog); có thể `limit`/`offset` |

**Tốc độ**

| Hạng mục | Đánh giá |
|---|---|
| Auth + resolve catalog | **Nhanh–trung bình** — `build_catalog_registry()` load toàn bộ Sector + Facility Type mỗi lần (chưa cache riêng cho resolve) |
| Fetch 1 loại (`limit=0` hoặc có trang) | **Nhanh–ổn** nếu ít rows/sub-table; dump lớn thì chậm như TH1 |
| So với TH1 cùng số rows | Hơi chậm hơn chút do bước resolve registry |

**Điểm nghẽn nhẹ:** `resolve_catalog` chưa Redis-cache; mỗi `public_fetch` bằng Master Key rebuild registry. Với ~15 lĩnh vực × vài chục loại → vẫn thường **&lt; 50 ms**, chưa đáng ngại trừ khi gọi rất dày.

---

### TH3 — Master Key: Bot chưa biết mã → Discover rồi mới fetch

**Ví dụ:** «Lấy danh sách các trường THCS ở Sơn Trà».

```
1) GET  agent_list_catalogs          → tìm catalog có mô tả/type_name ≈ THCS
2) GET  agent_get_catalog_schema     → xem field (ward, …)
3) GET  public_fetch?catalog_code=…&limit=100
   (lọc ward phía client hoặc sau này qua agent_query)
```

**Tốc độ từng bước**

| Bước | Cache | Lần đầu (cold) | Lần sau (warm, TTL 5 phút) | Đánh giá |
|---|---|---|---|---|
| `agent_list_catalogs` | Redis 300s | **Có thể chậm** | **Nhanh** | Cold: registry + **COUNT từng loại cơ sở** (N query COUNT) |
| `agent_get_catalog_schema` | Redis 300s / code | Trung bình | **Nhanh** | Đọc schema JSON loại cơ sở |
| `public_fetch` | Không cache data | Xem TH2 | — | Phụ thuộc số rows + sub-tables |

**Điểm nghẽn quan trọng — cold `agent_list_catalogs`:**

```text
Với ~80–150 facility types:
  1 query sectors + 1 query types
  + N lần _count_facilities(facility_type=…)   ← N query COUNT
```

Ước lượng cold: **0.5–3 giây** tùy số loại và tải DB. Warm (Redis hit): thường **&lt; 100 ms**.

Bot lãnh đạo gọi discover mỗi câu hỏi → nên **giữ cache phía Bot** hoặc gọi list catalogs 1 lần / session.

**Lọc «Sơn Trà» hiện tại:** `public_fetch` **chưa** có filter `ward` server-side. Bot phải lấy trang dữ liệu rồi lọc client, hoặc gọi nhiều trang — **tốn bandwidth / chậm hơn** nếu catalog lớn. (Roadmap: `agent_query` với filters whitelist.)

---

### TH4 — So sánh nhiều loại (vd THCS vs THPT số học sinh)

**Hiện trạng:** Chưa có `agent_aggregate`. Bot phải:

```
fetch gd-11 (phân trang) → sum field số học sinh phía Bot
fetch gd-12 (phân trang) → sum
vẽ biểu đồ
```

| Đánh giá | Chi tiết |
|---|---|
| Số round-trip | **Nhiều** (2 catalog × số trang) |
| Tốc độ tổng | **Chậm** nếu mỗi catalog hàng nghìn records + sub-tables |
| Rủi ro | Bot dễ vượt rate limit (120 req/phút/key) |

**Khuyến nghị vận hành tạm thời:** Chỉ lấy field cần (Bot bỏ qua `sub_tables` nếu API sau này hỗ trợ `include_sub_tables=false`); ưu tiên implement `agent_aggregate` (SUM/COUNT trên DB) cho Dashboard lãnh đạo.

---

### TH5 — Đồng bộ toàn hệ thống bằng Master Key

Bot / ETL lần lượt `public_fetch` mọi `catalog_code` từ `agent_list_catalogs`.

| | |
|---|---|
| Số request | ≈ số loại cơ sở (có thể 80–150+) |
| Rate limit | 120/phút → full sync tối thiểu ~1–2 phút chỉ vì giới hạn |
| Payload | Rất lớn nếu mỗi loại dump kèm sub-tables |
| Đánh giá | **Chậm / nặng** — không dùng cho câu hỏi realtime của lãnh đạo |

Dùng job nền, ngoài giờ; hoặc chỉ sync catalog thay đổi.

---

### TH6 — Admin tắt cổng (kill-switch)

Mọi Guest call → fail nhanh (sau check flag), **không** đụng data nặng. Latency thấp; đúng thiết kế bảo mật.

---

### TH7 — Key catalog gọi sai `catalog_code`

Auth fail ngay (403). **Nhanh**, không query facility.

---

## 4. So sánh: trong Dataplatform ↔ qua API bên thứ 3 (TH1 → TH7)

Nguyên tắc chung: **cùng một bài toán “kéo hết raw data” thì trong hay ngoài đều nặng**.  
Dataplatform cảm giác nhanh trên Tổng quan vì UI/API nội bộ thường **đếm / aggregate trên DB**, không dump toàn bộ bản ghi.

| Ký hiệu tốc độ | Ý nghĩa |
|---|---|
| Nhanh | Phù hợp UI realtime |
| Ổn | Chấp nhận được với phân trang / cache |
| Chậm | Cảm nhận rõ độ trễ; tránh đường nóng |
| Rất chậm | Chỉ ETL / ngoài giờ |

### TH1 — Lấy hết (hoặc nhiều) dữ liệu **1 loại cơ sở**

| | Trong Dataplatform | Qua API (key catalog / Master) |
|---|---|---|
| **Cách làm điển hình** | Màn hình danh sách loại cơ sở: `list` + phân trang (session); hoặc xuất file Cổng dữ liệu mở | `public_fetch?catalog_code=…` (+ `limit`/`offset`) |
| **Dữ liệu trả về** | Trang hiện tại (vd 20–50 dòng) hoặc file export 1 loại | JSON public records (+ sub_tables) |
| **Tốc độ UI danh sách** | **Nhanh** (có page) | — |
| **Tốc độ lấy full 1 loại** | **Chậm** nếu export/dump hết (cùng I/O + sub_tables) | **Chậm** tương đương nếu `limit=0` / nhiều trang |
| **Khác biệt chính** | Session + ACL sector; UI không bao giờ load 2000 row một phát | Guest + API Key; dễ bị client gọi full dump |

**Kết luận TH1:** So sánh “fair” là dump full ↔ dump full → **cùng chậm**. UI nội bộ nhanh vì **không** lấy full.

---

### TH2 — Đã biết mã loại, lấy dữ liệu 1 catalog (Master Key)

| | Trong Dataplatform | Qua Master API |
|---|---|---|
| **Cách làm** | Mở loại cơ sở / filter trên UI | `public_fetch` + Master Key (`limit=0` = hết loại, hoặc `limit`/`offset`) |
| **Tốc độ** | **Nhanh** (UI có trang) / chậm nếu export full | **Nhanh–ổn** nếu phân trang; full dump = chậm như TH1 |
| **Khác biệt** | Session + ACL | API Key + kill-switch + rate limit; **không trần số rows/request** |

**Kết luận TH2:** Cùng Core fetch → cùng volume thì cùng tốc độ. Master Key lấy hết 1 loại như key catalog.

---

### TH3 — Chưa biết mã / cần khám phá + lọc địa bàn (vd THCS ở Sơn Trà)

| | Trong Dataplatform | Qua Master API |
|---|---|---|
| **Khám phá danh mục** | Sidebar / Danh mục dữ liệu (đã có sẵn trên UI, không COUNT lại mỗi click theo kiểu cold Meta) | `agent_list_catalogs` (cold: N× COUNT; warm: Redis) |
| **Schema / cột** | Form động theo `extra_schema` đã load khi vào loại | `agent_get_catalog_schema` (có cache) |
| **Lọc phường / địa bàn** | Filter server-side trên `list` facilities | **Chưa có** trên `public_fetch` → Bot lọc client hoặc tải thừa |
| **Tốc độ tổng** | **Nhanh–ổn** | Cold discover **chậm hơn**; lọc địa bàn **chậm hơn** nội bộ |

**Kết luận TH3:** Nội bộ thắng nhờ filter sẵn + không cold Meta mỗi lần. Bot nên cache `list_catalogs` và tránh fetch full để lọc `ward`.

---

### TH4 — Biểu đồ so sánh chỉ số (THCS vs THPT, hoặc tổng cơ sở theo lĩnh vực)

| Nhu cầu | Trong Dataplatform | Qua Master API (đúng cách) | Qua Master API (sai cách) |
|---|---|---|---|
| **Tổng số cơ sở theo lĩnh vực** | `get_overview_dashboard` → 1 SQL `GROUP BY` + `COUNT` | `agent_list_catalogs` → cộng `record_count` theo sector | `public_fetch` mọi loại rồi đếm |
| **Tốc độ** | **Rất nhanh** | **Nhanh–ổn** (warm); cold list hơi nặng hơn overview | **Rất chậm** |
| **Sum field động (số HS…)** | KPI/chart nội bộ / SQL aggregate trên schema | Hiện phải fetch raw rồi sum phía Bot (**chậm**) — thiếu `agent_aggregate` | Giống cột giữa |

**Kết luận TH4:**  
- Cùng bài **đếm** → nội bộ nhanh nhất; Bot dùng `record_count` vẫn ổn.  
- Cùng bài **kéo raw rồi đếm** → trong hay ngoài đều chậm; Bot hay mắc sai lầm này.

---

### TH5 — Lấy **toàn bộ** dữ liệu mọi loại × mọi lĩnh vực

| | Trong Dataplatform | Qua Master API |
|---|---|---|
| **Cách làm** | Xuất lần lượt từng dataset Cổng dữ liệu mở / job nội bộ | Loop `public_fetch` mọi `catalog_code` |
| **Tốc độ** | **Rất chậm / rất nặng** | **Rất chậm / rất nặng** (+ rate limit 120/phút) |
| **Khác biệt** | Không bị Guest rate-limit; vẫn cùng volume I/O + sub_tables + file/JSON | Thêm overhead auth mỗi request; dễ bị 429 |

**Kết luận TH5:** **Không có đường “trong nhà” thần kỳ.** Full dump toàn hệ thống luôn nặng — dù gọi từ Dataplatform hay từ bên thứ 3.

---

### TH6 — Tắt quyền truy cập bên thứ 3

| | Trong Dataplatform | Qua Master / catalog API |
|---|---|---|
| **Hành vi** | User đăng nhập vẫn dùng UI/API session bình thường | Kill-switch off → mọi Guest API **reject nhanh** |
| **Tốc độ** | Không đổi | **Nhanh** (fail sớm, không đụng data) |

**Kết luận TH6:** Chỉ ảnh hưởng cổng bên thứ 3; không làm chậm (hay tắt) Tổng quan nội bộ.

---

### TH7 — Sai quyền / sai catalog

| | Trong Dataplatform | Qua API Key |
|---|---|---|
| **Hành vi** | 403 theo sector ACL / không thấy menu | 401/403 nếu key sai hoặc lệch `catalog_code` |
| **Tốc độ** | **Nhanh** (fail sớm) | **Nhanh** (fail sớm) |

**Kết luận TH7:** Tương đương — không query data nặng.

---

### Bảng tổng hợp so sánh tốc độ

| # | Bài toán | Trong Dataplatform | Qua API bên thứ 3 | Ai “nhanh hơn”? |
|---|---|---|---|---|
| TH1 | Full data 1 loại | Chậm (export/dump) | Chậm (`limit=0`) | **Hòa** (cùng volume) |
| TH1b | Xem danh sách 1 loại có trang | **Nhanh** | Ổn nếu có `limit` | **Nội bộ** (UX sẵn phân trang) |
| TH2 | 1 loại (có trang hoặc full) | Nhanh / chậm nếu full | Nhanh–ổn / chậm nếu full | **Hòa** (cùng volume) |
| TH3 | Discover + lọc địa bàn | Nhanh–ổn | Cold chậm hơn; thiếu filter server | **Nội bộ** |
| TH4a | Biểu đồ đếm theo lĩnh vực | **Rất nhanh** (overview) | Nhanh nếu dùng `record_count` | **Nội bộ** nhẹ; Bot đúng cách vẫn ổn |
| TH4b | Sum field đa catalog | Nhanh nếu có KPI/SQL | Chậm (multi-fetch) | **Nội bộ** |
| TH5 | Full dump toàn hệ thống | **Rất chậm** | **Rất chậm** | **Hòa** (đều nặng) |
| TH6 | Tắt cổng 3rd party | Không ảnh hưởng UI | Reject nhanh | — |
| TH7 | Sai quyền | Fail nhanh | Fail nhanh | Hòa |

**Nhớ một câu:**  
Dataplatform “nhanh” trên Tổng quan vì làm **aggregate**.  
Bên thứ 3 chỉ chậm hơn rõ khi Bot (hoặc thiếu API) buộc phải **kéo raw** thay vì lấy **số đã đếm**.

---

## 5. Kiến trúc mục tiêu: một Core dùng chung — hai cửa External / Internal

Có thể (và nên) làm đúng mô hình bạn mô tả: **Gateway khác nhau**, **lõi xử lý + truy vấn DB giống nhau**. Trên stack hiện tại đó là **Frappe whitelist**, không cần FastAPI song song.

### 5.1 Sơ đồ

```text
[Bên thứ 3 / AI Bot]
        │
        ▼
┌───────────────────────────────────────────┐
│  EXTERNAL GATEWAY                         │
│  agent_gateway.* / open_data_keys.public_*│
│  • X-API-KEY (Master / catalog)           │
│  • Kill-switch                            │
│  • Rate limit IP + per-key                │
│  • Chỉ field công khai (masking)          │
│  • Pagination tùy chọn (limit=0 = lấy hết)│
└───────────────────┬───────────────────────┘
                    │
                    ▼
        ┌───────────────────────┐
        │   CORE SERVICE LAYER  │──────► PostgreSQL
        │   (logic + SQL chung) │
        └───────────────────────┘
                    ▲
                    │
┌───────────────────┴───────────────────────┐
│  INTERNAL GATEWAY                         │
│  facilities.get_overview_dashboard        │
│  facilities.list_* / open_data.export_*   │
│  • Session Frappe (+ Keycloak)            │
│  • is_dp_admin / sector V-E-A ACL         │
│  • Ít/không rate-limit Guest              │
│  • Có thể xem đủ field theo quyền         │
└───────────────────────────────────────────┘
        ▲
[UI Dataplatform / Admin]
```

### 5.2 Điểm KHÁC — chỉ ở Gateway / Middleware

| | External (Master / Public API) | Internal (Dataplatform UI) |
|---|---|---|
| Điểm vào | Guest + `X-API-KEY` | Session đăng nhập |
| Kill-switch | Có | Không áp (user nội bộ vẫn làm việc) |
| Rate limit | Chặt (IP + key) | Không cùng hạn Guest |
| Data masking | `build_public_records` — ẩn SĐT/email/file… | Theo ACL; admin/user đủ quyền xem field nghiệp vụ |
| Phạm vi | Theo allow-list catalog của key | Theo `has_sector_perm` / gán cơ sở |

### 5.3 Điểm CHUNG — Core phải gọi chung

| Nhu cầu | Hàm Core nên dùng chung | Internal gọi từ | External nên gọi từ |
|---|---|---|---|
| Đếm / KPI theo lĩnh vực–loại | `_query_facility_stats` / overview builder | `get_overview_dashboard` | `agent_overview_stats` (cần thêm) |
| Lấy trang facility 1 loại | `_fetch_open_rows` (+ filter ward…) | `list` facilities UI | `public_fetch` / `agent_query` |
| Dự chiếu public record | `build_public_records` | export mở / preview | mọi Guest fetch |
| Catalog registry | `build_catalog_registry` | Danh mục FE (+ BE sau) | `agent_list_catalogs` |

**Hiện trạng:** một phần đã chung (`_fetch_open_rows`, `build_public_records`, `_count_facilities`).  
**Chưa chung:** Tổng quan nội bộ dùng **1 SQL `GROUP BY`**; Meta External cold path vẫn **N× COUNT** riêng → Bot chưa “cùng luồng” overview nên dễ chậm / lệch cảm nhận.

### 5.4 Cách triển khai trên Frappe (không dựng gateway FastAPI mới)

1. **Tách / giữ Core** trong module nội bộ (vd tiếp tục `open_data.py` + `facilities._query_facility_stats`), **không** nhúng auth vào hàm Core.  
2. **Internal router** = `@frappe.whitelist()` session + `require_*` rồi gọi Core.  
3. **External router** = `@frappe.whitelist(allow_guest=True)` + kill-switch + API Key + rate limit rồi gọi **cùng** Core; trước khi return → masking nếu là raw rows.  
4. Thêm endpoint External kiểu overview:

```text
agent_overview_stats  →  Core._query_facility_stats / _build_overview_payload
                         (ignore session ACL; scope = allowed_catalogs của Master Key)
```

5. `agent_list_catalogs` cold path: thay N× COUNT bằng **cùng** `GROUP BY` của Core (hoặc đọc từ kết quả overview) → tốc độ gần Tổng quan.  
6. OpenAPI / Tool Manifest: thêm tool `getOverviewStats` để Bot biểu đồ cột **không** đi `fetchCatalogData`.

### 5.5 Lợi ích

- **Nhất quán số liệu** Dashboard lãnh đạo bên ngoài ↔ Tổng quan nội bộ (cùng SQL).  
- **Bảo trì một nơi** khi đổi schema / quy tắc đếm `is_active`.  
- **Bảo mật vẫn tách cửa** — bên thứ 3 không bao giờ đi nhầm cửa Internal.  
- **Tốc độ KPI** của Bot có thể ngang UI Tổng quan (aggregate), thay vì dump raw.

### 5.6 Ranh giới không gộp

| Không đưa vào External Core response | Lý do |
|---|---|
| SĐT / email / file / field nhạy cảm | Masking bắt buộc Guest |
| Dữ liệu ngoài allow-list của Master Key | Scope key |
| Ghi / sửa / xóa | Master Key read-only |
| Bypass kill-switch | Chỉ Admin bật cổng |

---

## 6. Bảng tổng hợp tốc độ (phía API bên thứ 3)

| # | Trường hợp | Tốc độ | Rủi ro chậm |
|---|---|---|---|
| TH1 | Key catalog + `limit` hợp lý | Nhanh | Thấp |
| TH1b | Key catalog + `limit=0` + nhiều sub-table | **Chậm** | **Cao** |
| TH2 | Master fetch 1 catalog (`limit=0` = hết) | Nhanh–ổn / chậm nếu dump lớn | Volume + sub-table |
| TH3 | Discover cold (`list_catalogs`) | **Chậm lần đầu** | Cao (N× COUNT) |
| TH3b | Discover warm | Nhanh | Thấp |
| TH4 | So sánh đa catalog (chưa aggregate) | **Chậm** | Cao |
| TH5 | Full sync toàn hệ thống | **Rất chậm** | Rất cao |
| TH6 | Kill-switch off | Nhanh (reject) | Không |

---

## 7. Chi tiết kỹ thuật gây chậm (theo code)

1. **`build_public_records` luôn kéo sub_tables**  
   `_build_export_bundle` → `_fetch_sub_rows_for_facilities` một lần theo list facility. Loại có bảng con lớn (học sinh…) → CPU + IO tăng mạnh.

2. **`agent_list_catalogs` cold path = N COUNT**  
   Mỗi facility type một `_count_facilities`. Nên batch `GROUP BY facility_type` hoặc cache lâu hơn / invalidate khi CRUD. (Trong khi overview nội bộ dùng **1** `GROUP BY`.)

3. **`resolve_catalog` không cache**  
   Mỗi Master `public_fetch` rebuild registry sector/type. Nhẹ nhưng gọi dày thì lãng phí.

4. **Không có filter server-side trên `public_fetch`**  
   Câu hỏi theo phường/địa bàn buộc tải thừa dữ liệu.

5. **Chưa có aggregate API**  
   Biểu đồ lãnh đạo phải kéo raw → chậm và dễ rate-limit — trong khi Dataplatform đã có `get_overview_dashboard`.

6. **Rate limit 120/phút**  
   An toàn chống spam; cản full-sync / bot hỏi liên tục nhiều catalog. API session nội bộ không cùng giới hạn Guest này.

---

## 8. Nguyên lý khuyến nghị cho bên thứ 3

```text
[Dashboard / AI Bot]
    │
    ├─ (một lần) Nhận Master Key + OpenAPI / Tool Manifest từ Admin
    ├─ (một lần / session) listCatalogs  → cache local
    ├─ getCatalogSchema(code)           → biết field
    └─ fetchCatalogData(code, limit, offset)  → phân trang; tránh dump all
```

- **Realtime lãnh đạo (đếm / KPI):** ưu tiên `listCatalogs.record_count` — **đừng** `public_fetch` rồi đếm. Tốt hơn nữa: tool `getOverviewStats` gọi cùng Core với Tổng quan.  
- **Realtime lãnh đạo (danh sách):** Meta + fetch có `limit`; cache catalog list.  
- **Báo cáo / ETL:** job nền, tôn trọng rate limit, ưu tiên từng sector.  
- **Biểu đồ so sánh field động:** đợi `agent_aggregate` hoặc pre-compute KPI nội bộ Dataplatform.

---

## 9. Checklist vận hành Admin

- [ ] Bật cổng bên thứ 3 trước khi cấp key  
- [ ] Master Key: đặt tên rõ (vd `Dashboard-LanhDao-Agent`), lưu token ngoài hệ thống  
- [ ] Không dùng Master Key cho app chỉ cần 1 loại — dùng key catalog hẹp hơn  
- [ ] Theo dõi `last_used_at` trên trang Quản lý API  
- [ ] Nếu Bot báo chậm: kiểm tra cold `list_catalogs`, Bot có đang dump raw để đếm không, số rows/`limit`, loại có nhiều bảng con  

---

## 10. Kết luận ngắn

| Nhu cầu | Trong Dataplatform | Qua Master / API Key | Ghi chú |
|---|---|---|---|
| 1 loại, có phân trang | Nhanh | Nhanh–ổn | Gần hòa |
| Full 1 loại / full toàn hệ thống | Chậm / rất chậm | Chậm / rất chậm | **Hòa — volume quyết định** |
| Biểu đồ đếm theo lĩnh vực | Rất nhanh (overview) | Nhanh nếu dùng `record_count` / Core chung | Bot sai cách → rất chậm |
| So sánh field động realtime | Nhanh (KPI/SQL) | Hiện chậm | Cần `agent_aggregate` |
| AI Bot discover + fetch có limit | — | Tốt nếu cache discover | |

**Chỗ chậm nhất phía API bên thứ 3 cần ưu tiên tối ưu:**  
(1) cold `agent_list_catalogs` → dùng chung `GROUP BY` với overview,  
(2) `public_fetch` kèm full sub_tables khi volume lớn,  
(3) thiếu aggregate/filter server-side + endpoint External gọi cùng Core Tổng quan.
