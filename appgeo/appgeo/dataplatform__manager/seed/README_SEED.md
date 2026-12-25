# Seed dữ liệu Dataplatform Manager

Có 3 script seed:

| Script | Dùng khi | Cần gì |
|---|---|---|
| **`seed_full.py`** | Seed dữ liệu THẬT (4 chợ + DN/HKD/Internet/tín ngưỡng từ Excel) + 10 mẫu/loại cho loại còn lại. **Khuyến nghị.** | Thư mục `data_docs` (Excel) + `openpyxl`, `xlrd` |
| **`seed_phuong_chinh_quyen.py`** | Seed **4 lĩnh vực điều hành phường** (Đảng ủy, HĐND, UBND, MTTQ) — chỉ seed Sector + Facility Type, KHÔNG đụng Facility/Sub-row. Chạy độc lập. | — |
| `seed_demo.py` | Chỉ dữ liệu mẫu nhẹ, KHÔNG cần Excel | — |

`seed_dataplatform.py` là importer Excel cấp thấp + định nghĩa `SECTOR_SPEC` (15 sectors),
`FACILITY_TYPE_SPEC` (83 loại, gồm 28 loại cho 4 khối phường) — được các script trên tái dùng. KHÔNG chạy trực tiếp.


---

## Yêu cầu trước khi chạy

1. **App `appgeo` đã cài + `bench migrate` đã chạy** → các bảng `tabDP Facility`,
   `tabDP Facility Type`, `tabDP Facility Sub Row`, `tabDP Master Item`,
   `tabDP Sector` đã tồn tại, kèm các cột mở rộng (`sector`, `polygon_geojson`,
   `license_images`, `extra_data`...). Script KHÔNG tự tạo bảng.
2. **Thư viện đọc Excel** trong env của bench:
   ```bash
   <bench>/env/bin/pip install openpyxl xlrd
   ```
3. **Thư mục `data_docs`** chứa các file Excel — đã có sẵn trong repo tại
   `frontend_dataplatform/data_docs/`.

---

## Chạy seed (server đã có app + bảng DP)

```bash
# 1. Lấy code mới nhất (chứa seed_full.py + data_docs)
cd <bench>/apps/appgeo && git pull

# 2. Chạy seed — KHÔNG dùng bench, gọi python của env trực tiếp,
#    cwd phải là <bench>/sites để frappe.init tìm được site.
cd <bench>/sites
<bench>/env/bin/python \
  <bench>/apps/appgeo/appgeo/dataplatform__manager/seed/seed_full.py \
  --site <tên-site> \
  --data-dir <đường-dẫn-tuyệt-đối>/frontend_dataplatform/data_docs \
  --wipe
```

Ví dụ với Docker (container `<frappe-container>`, site `bimspace.local`):

```bash
# copy data_docs vào container nếu repo không mount sẵn
docker cp frontend_dataplatform/data_docs <frappe-container>:/tmp/data_docs

docker exec -w /home/frappe/frappe-bench/sites <frappe-container> \
  /home/frappe/frappe-bench/env/bin/python \
  /home/frappe/frappe-bench/apps/appgeo/appgeo/dataplatform__manager/seed/seed_full.py \
  --site bimspace.local --data-dir /tmp/data_docs --wipe
```

---

## Phạm vi của `--wipe` — CHỈ bảng của ứng dụng dataplatform

`--wipe` chỉ chạy `DELETE FROM` trên đúng 5 bảng của module này:

| Bảng bị xóa khi `--wipe` |
|---|
| `tabDP Facility Sub Row` |
| `tabDP Facility` |
| `tabDP Facility Type` |
| `tabDP Master Item` |
| `tabDP Dashboard Chart` (nếu tồn tại) |

**KHÔNG đụng** tới bất kỳ bảng nào khác trong DB (User, các module/app khác như
CSVC, nhadan...). Không `TRUNCATE CASCADE`, không `DROP`, không quét bảng động —
mỗi lệnh là `DELETE FROM` đích danh từng bảng `tabDP*`.

`tabDP Sector` (lĩnh vực) KHÔNG bị xóa — `seed_sectors()` dùng UPSERT nên giữ
nguyên + cập nhật, không mất dữ liệu sector.

**LUÔN backup các bảng DP trước** (kể cả khi nghĩ là trống):
```bash
docker exec <db-container> pg_dump -U <user> -d <db> \
  -t '"tabDP Facility"' -t '"tabDP Facility Type"' \
  -t '"tabDP Facility Sub Row"' -t '"tabDP Master Item"' \
  -t '"tabDP Sector"' --no-owner > dp_backup_$(date +%Y%m%d_%H%M%S).sql
```

Nếu server đích ĐÃ có dữ liệu DP cần giữ → **bỏ `--wipe`** (seed thêm, không xóa).
Lưu ý: bỏ wipe có thể tạo trùng loại cơ sở nếu đã seed trước đó.

---

## Kết quả mong đợi (với data_docs phường Sơn Trà)

```
34 facility types, ~2629 facilities, ~4175 sub rows, ~147 master items
```

- 4 chợ (Mân Thái, Nại Hiên Đông, Chiều, Mai) — có tọa độ thật + polygon vùng bao,
  bảng con Khách hàng (→ Thu phí cố định lồng) + Khu vực.
- DN (~1067), HKD (~1189), Internet, Karaoke, tín ngưỡng — từ Excel (không tọa độ).
- 28 loại còn lại × 10 mẫu — có tọa độ rải trên đất khu dân cư Sơn Trà.

Các loại PHI-CƠ-SỞ (thống kê, thông báo tuyển sinh, vụ việc, đối tượng BTXH,
giấy phép...) đã được loại khỏi danh sách loại cơ sở — xem `EXCLUDED_TYPES`
trong `seed_full.py`.
