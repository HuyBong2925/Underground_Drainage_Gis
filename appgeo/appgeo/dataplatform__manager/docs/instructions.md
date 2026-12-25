# Hướng dẫn Kiến trúc Dữ liệu, Phân quyền & Tích hợp Hệ thống thứ 3

Tài liệu này tổng hợp toàn bộ nguyên lý kiến trúc dữ liệu, mô hình phân quyền, so sánh thiết kế và hướng dẫn tích hợp/tái sử dụng dữ liệu giữa **`dataplatform__manager`** với các hệ thống khác (App thứ 3) dùng chung Database/Codebase.

---

## 1. Tổng quan Kiến trúc Dữ liệu (Data Architecture)

Module `dataplatform__manager` (`apps/appgeo/appgeo/dataplatform__manager`) sử dụng mô hình **Dynamic EAV / JSON-Schema Metamodel**, tất cả các lĩnh vực chuyên ngành (**Đảng ủy, HĐND, UBND, Giáo dục, Y tế, Văn hóa...**) **KHÔNG bị chia tách thành các bảng Database (SQL Table) riêng biệt**, mà được tổ chức chung trên các bảng danh mục và phân biệt theo dòng (rows):

| Tầng Dữ liệu | DocType / Bảng DB | Cách tổ chức & Phân loại |
| :--- | :--- | :--- |
| **Lĩnh vực (Sector)** | [`DP Sector`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/doctype/dp_sector/dp_sector.json) (`tabDP Sector`) | Tất cả lĩnh vực nằm chung 1 bảng, phân biệt theo `sector_key` (vd: `dang-uy`, `hdnd-phuong`, `giao-duc`...). |
| **Loại cơ sở (Facility Type)** | [`DP Facility Type`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/doctype/dp_facility_type/dp_facility_type.json) (`tabDP Facility Type`) | Tất cả các loại cơ sở/thực thể thuộc mọi lĩnh vực nằm chung 1 bảng, liên kết qua cột `sector` (`sector_key`). Chứa định nghĩa `extra_schema` và `sub_table_schema`. |
| **Cơ sở / Thực thể (Facility)** | [`DP Facility`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/doctype/dp_facility/dp_facility.json) (`tabDP Facility`) | Tất cả cơ sở (ví dụ: Chi bộ 1, Tổ đại biểu HĐND, Trường THCS...) nằm chung 1 bảng, phân biệt qua `facility_type`. Dữ liệu mở rộng lưu linh hoạt dạng JSON tại `extra_data`. |
| **Bảng con chi tiết (Sub Rows)** | [`DP Facility Sub Row`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/doctype/dp_facility_sub_row/dp_facility_sub_row.json) (`tabDP Facility Sub Row`) | Danh sách chi tiết con (như Giáo viên, Học sinh, Đảng viên, Tiểu thương...) nằm chung 1 bảng, liên kết qua `facility`, `sub_table_key` và chứa dữ liệu dạng JSON tại `row_data`. |

### Ưu điểm kiến trúc:
- Thêm lĩnh vực hoặc loại cơ sở mới **không cần chạy lệnh DDL tạo bảng DB mới**.
- Phân quyền, Nhật ký hệ thống (`tabDP System Log`), Báo cáo tự động và hiển thị GIS đồng nhất.

---

## 2. So sánh Kiến trúc Phân quyền: `dataplatform` vs `nha_dan`

| Đặc điểm | `nha_dan` (Cấu trúc Tĩnh) | `dataplatform__manager` (Cấu trúc Động) |
| :--- | :--- | :--- |
| **Bản chất Schema** | Các DocType cố định (`Nha Dan`, `Thanh Vien Ho`...). | Metamodel Động (`DP Facility`, `DP Facility Sub Row`). |
| **Mô hình Phân quyền** | Dùng Frappe Permission Hooks chuẩn (`permission_query_conditions`, `has_permission`) + `CROSS_READ_GRANTS`. | Phân quyền theo Lĩnh vực (V/E/A tại `tabDP User Sector Permission`), theo Cơ sở (`tabDP Facility User`) và chi tiết đến từng bảng con động (`editable_sub_table_keys`). |
| **Đánh giá Khả năng Thay thế** | Phù hợp với DocType cố định. | **Không thể** dùng DocPerm chuẩn của Frappe để phân quyền từng bảng con JSON động. Bắt buộc duy trì file [`permissions.py`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/api/permissions.py) riêng. |

---

## 3. Hướng dẫn Tích hợp & Tái sử dụng Code cho Hệ thống thứ 3

### Bối cảnh:
- Hệ thống thứ 3 cắm song song vào cùng Database PostgreSQL, chung codebase/bench (`apps/he_thong_thu_3`).
- Muốn gọi trực tiếp hàm Python của Dataplatform để lấy dữ liệu (không qua HTTP REST API để tránh độ trễ).
- Hệ thống thứ 3 có cơ chế phân quyền riêng.

### 🔴 Vấn đề hiện tại:
Các hàm API như [`list_facilities`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/api/facilities.py#L1241) đang gộp chung kiểm tra `_require_auth()` & [`permissions.py`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/api/permissions.py) ngay bên trong hàm API, khiến App thứ 3 bị dính chặn quyền khi gọi.

---

### 🟢 Giải pháp Tích hợp

#### Giải pháp 1: Workaround ngắn hạn (Không cần sửa code Dataplatform)
Đổi ngữ cảnh Session User sang `"Administrator"` trước khi gọi hàm Python của Dataplatform:

```python
import frappe
from appgeo.dataplatform__manager.api.facilities import list_facilities

def get_facilities_for_system_3():
    # 1. Tạm chuyển context user thành Administrator để bypass permissions.py (mất ~0.001ms)
    previous_user = frappe.session.user
    frappe.set_user("Administrator")
    try:
        # 2. Gọi hàm lấy và bóc tách dữ liệu
        result = list_facilities(facility_type="DP-FT-THCS", ward="Sơn Trà")
        # 3. Hệ thống 3 tự thực hiện logic Phân quyền riêng...
        return result
    finally:
        # 4. Trả lại session cũ
        frappe.set_user(previous_user)
```

#### Giải pháp 2: Kiến trúc Tối ưu dài hạn (2-Tier Clean Architecture Refactoring)
Tách các hàm trong [`facilities.py`](file:///home/chuong123/frappe-projects/bimspace/apps/appgeo/appgeo/dataplatform__manager/api/facilities.py) thành 2 tầng rõ ràng:

```text
┌──────────────────────────────────────────────┐    ┌──────────────────────────────────────────────┐
│ App 1 (Dataplatform Frontend / Web UI)       │    │ App 3 (Hệ thống thứ 3 / Python Call)         │
└──────────────────────┬───────────────────────┘    └──────────────────────┬───────────────────────┘
                       │                                                   │
                       ▼ (HTTP Request)                                    │
┌──────────────────────────────────────────────┐                           │
│ TẦNG 1: API Endpoint (list_facilities)       │                           │
│  - Kiểm tra Session User                     │                           │
│  - Gọi permissions.py kiểm tra V/E/A        │                           │
└──────────────────────┬───────────────────────┘                           │
                       │                                                   │
                       └───────────────────────────┬───────────────────────┘
                                                   │ (Python Direct Call)
                                                   ▼
                        ┌──────────────────────────────────────────────────┐
                        │ TẦNG 2: Core Data Service (_fetch_facilities_core)│
                        │  - Độc lập 100%, KHÔNG dính permissions.py       │
                        │  - Thực thi SQL Query + Parse JSON extra_data    │
                        │  - Trả về dữ liệu sạch cho mọi hệ thống          │
                        └──────────────────────────────────────────────────┘
```

##### Mẫu code Refactor đề xuất:
```python
# ─── TẦNG 2: Core Data Service (Dành cho App 3 & các dịch vụ nội bộ) ───
def fetch_facilities_core(facility_type=None, ward=None, search=None, limit=20, offset=0):
    """Hàm Python thuần: Query SQL & Parse JSON. KHÔNG check permissions.py."""
    # Logic query SQL & parse extra_data...
    return {"data": rows, "total": total}

# ─── TẦNG 1: API Controller (Dành cho Frontend Web App 1) ─────────────────
@frappe.whitelist()
def list_facilities(facility_type=None, ward=None, search=None, limit=20, offset=0):
    _require_auth()
    if not is_dp_admin() and not has_sector_perm(...):
        frappe.throw("Không có quyền", frappe.PermissionError)
    
    return fetch_facilities_core(facility_type, ward, search, limit, offset)
```

### Kết quả sau Refactor:
1. **Không còn API gọi lồng API.**
2. **App 3 gọi trực tiếp `fetch_facilities_core(...)`**, đạt tốc độ tối đa, code gọn gàng, không bị chặn bởi `permissions.py` và không cần dùng mẹo `set_user("Administrator")`.
