# Prompt — AI Agent Data Gateway (OpenAPI / Function Calling)

> Dùng prompt này để AI Gen **mở rộng** Dataplatform Frappe hiện có.
> **Không** scaffold FastAPI/Docker gateway mới.
> Mô hình tích hợp chuẩn: **OpenAPI 3.0 Spec → Tool Declarations → Function Calling**.

---

Đóng vai **Senior Frappe Backend Engineer + API Security Architect**. Thiết kế và implement **AI Agent Data Gateway** trên `apps/appgeo/appgeo/dataplatform__manager` để Dashboard lãnh đạo bên thứ 3 (có LLM Agent) **không tự viết code gọi API lẻ**, mà nhận **API Catalog + OpenAPI/Tool Manifest**, rồi tự chọn Tool đúng khi cần.

## Luồng chuẩn (Function Calling)

```
[ AI Bot bên thứ 3 ]
        │
        ├─ 1. User: "Lấy danh sách các trường THCS ở Sơn Trà"
        ├─ 2. Đọc OpenAPI Spec / Tool Manifest (hoặc gọi Meta-API catalogs)
        ├─ 3. Chọn Tool (operationId) phù hợp
        └─ 4. Gọi endpoint Dataplatform với Master API Key (X-API-KEY)
```

Frameworks mục tiêu: LangChain, LlamaIndex, AutoGen, OpenAI Assistants — đều ingest được OpenAPI 3.0.

---

## 1. Bối cảnh hệ thống (bắt buộc bám đúng)

### Dataplatform hiện có
- Stack: Frappe + PostgreSQL (jsonb) + Redis.
- Endpoint pattern:
  ```
  /api/method/appgeo.dataplatform__manager.api.<module>.<function>
  ```
- Mô hình động:
  ```
  DP Sector → DP Facility Type (extra_schema / sub_table_schema)
           → DP Facility (extra_data) + DP Facility Sub Row (row_data)
  ```
- `catalog_code` (vd `gd-11`, `kt-02`): derive `{sectorPrefix}-{nn}` (frontend `dataCatalogModel.ts`).
- Đã có: `open_data.py` (public field filter), `open_data_keys.py` (`public_fetch` + key per-catalog), `is_dp_admin()`.

### Use-case bên thứ 3
- Dashboard lãnh đạo + bot agent (so sánh số liệu đa catalog, filter theo địa bàn).
- Cần: Discovery + Schema + Query/Fetch (+ Aggregate nếu có) qua **một Master/Service API Key**.
- **Chỉ Admin** được bật/tắt cổng bên thứ 3 toàn hệ thống và cấp/thu hồi key.

### UI bắt buộc
- Trang admin **«Quản lý API»** trong sidebar **Quản trị hệ thống**, ngay dưới **«Người dùng & Phân quyền»**.
- Route FE: `/admin/api-keys` (Next.js App Router trong `frontend_dataplatform`).
- Chỉ `isCsvcAdmin` / `is_dp_admin()` thấy và dùng trang này.

---

## 2. Nguyên tắc thiết kế

1. Tái sử dụng `build_public_records`, hash pepper, rate-limit, `is_dp_admin` — không viết song song.
2. Guest endpoint chỉ trả field công khai; SQL parameterized; filter whitelist.
3. Không hardcode secrets; không invent FastAPI stack.
4. Schema migration idempotent trong `ensure_schema.py`.
5. Mô tả catalog/tool bằng **tiếng Việt** (để LLM hiểu ngữ nghĩa).

---

## 3. Yêu cầu chức năng

### A. Admin Kill-Switch toàn cục
- Flag `dp_third_party_open_data_enabled` (default `1` để tương thích key cũ; Admin có thể tắt).
- Chỉ `is_dp_admin` GET/SET.
- Khi tắt: mọi Guest agent/public endpoint → **503** với message rõ.
- Audit log khi bật/tắt.

### B. Master API Key (Service Account cho AI Bot)
- Loại key `key_scope=agent` (khác key `catalog` cũ).
- `allowed_catalog_codes`: `["*"]` (toàn hệ thống) hoặc list cụ thể / theo `allowed_sectors`.
- Read-only: `can_query_rows`, `can_aggregate` (flags).
- Admin-only: create / regenerate / revoke / list.
- Token `dp_live_…`, lưu hash+pepper, raw hiện 1 lần.
- Key per-catalog cũ vẫn hoạt động.

### C. Meta-API (API Catalog) — Discovery
Guest + `X-API-KEY` (Master/Agent key hoặc catalog key trong scope):

| Logical OpenAPI path | Frappe method (thực thi) | Mô tả |
|---|---|---|
| `GET /api/v1/catalogs` | `agent_gateway.agent_list_catalogs` | Danh sách lĩnh vực + `catalog_code` + mô tả VI |
| `GET /api/v1/catalogs/{catalog_code}/schema` | `agent_gateway.agent_get_catalog_schema` | JSON Schema / field list public + gợi ý filter/aggregate |

### D. Data execution
| Logical path | Method | Mô tả |
|---|---|---|
| `GET /api/v1/data/{catalog_code}` | `open_data_keys.public_fetch` (mở rộng nhận agent key) | Lấy records public, pagination cứng trên agent path |
| `POST /api/v1/data/query` (khuyến nghị) | `agent_gateway.agent_query` | filters whitelist + limit ceiling |
| `POST /api/v1/data/aggregate` (khuyến nghị) | `agent_gateway.agent_aggregate` | so sánh đa catalog (THCS vs THPT) |

### E. OpenAPI Spec + Tool Manifest (bắt buộc)
- Endpoint admin/guest-authenticated: `get_openapi_spec` → OpenAPI **3.0** JSON.
- `get_tool_manifest` → dạng tools array (name, description, parameters JSON Schema) sẵn cho OpenAI function calling / LangChain.
- Spec phải có: `operationId`, `summary`/`description` tiếng Việt, `securitySchemes: ApiKeyAuth (header X-API-KEY)`, servers = site URL.
- Trang **Quản lý API** cho phép **Tải OpenAPI JSON** và **Copy Tool Manifest** để gửi bên thứ 3.

### F. Trang «Quản lý API» (FE)
Nội dung trang:
1. Switch **«Cho phép bên thứ 3 / AI Bot truy cập API»** (kill-switch).
2. Card **Master API Key (AI Agent)** — tạo / cấp lại / thu hồi; cảnh báo hiện token 1 lần.
3. Nút tải OpenAPI Spec + copy Tool Manifest + URL Meta-API.
4. Bảng toàn bộ API Key (catalog + agent): tên tích hợp, scope, catalog, status, last_used, actions.
5. Ghi chú hướng dẫn ngắn cho bên thứ 3 (3 bước Function Calling).

---

## 4. Bảo mật & hiệu suất

- Kill-switch → Key scope → Rate limit (IP + per-key) → Public field projection.
- Pagination cứng cho agent query (max limit, cấm dump vô hạn trên agent API).
- Redis cache Meta-API (catalog list / schema) TTL ngắn.
- Aggregate bằng SQL aggregate, không kéo hết rows.
- Không lộ stack trace cho Guest; không log raw token.

---

## 5. Deliverables

1. Sequence diagram Mermaid (Bot → Spec/Tools → Meta → Query).
2. `ensure_schema` columns cho agent key + settings kill-switch.
3. Code: `agent_gateway.py` (+ mở rộng `open_data_keys.py` nếu cần), không phá `public_fetch` cũ.
4. OpenAPI 3.0 JSON generator + Tool Manifest.
5. FE: sidebar item, `pageMeta`, `/admin/api-keys/page.tsx`, service client.
6. Ví dụ: Bot hỏi THCS Sơn Trà → chọn `agent_list_catalogs` / schema → `public_fetch` hoặc `agent_query`.
7. Test checklist: kill-switch off, agent key `*`, catalog key lệch scope, OpenAPI loadable.

## Definition of Done

- [ ] Admin tắt cổng → Bot không gọi được dù còn key Active.
- [ ] Admin cấp Master Key → Bot ingest OpenAPI/Tool Manifest và gọi đúng Tool.
- [ ] Meta-API trả catalog + schema tiếng Việt.
- [ ] Trang Quản lý API nằm dưới «Người dùng & Phân quyền».
- [ ] Key per-catalog cũ vẫn chạy; không trả field nhạy cảm.

Đọc trước: `open_data.py`, `open_data_keys.py`, `permissions.py`, `ensure_schema.py`, `VerticalMenu.tsx`, `admin/sector-permissions/page.tsx`. Code đầy đủ, không placeholder.
