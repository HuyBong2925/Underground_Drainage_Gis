// Cấu hình các điểm nhãn chủ quyền BẮT BUỘC trên mọi bản đồ (xem CLAUDE.md: "Mọi map PHẢI
// có nhãn Hoàng Sa & Trường Sa Việt Nam"). Đây là nguồn duy nhất cho tọa độ + tên hiển thị —
// mọi bản đồ (Cesium 3D lẫn Leaflet 2D) trong app phải import từ đây thay vì tự khai báo lại,
// để sửa 1 chỗ là áp dụng cho toàn bộ bản đồ.

export interface SovereigntyPoint {
  id: string
  /** Tên hiển thị, dùng \n để xuống dòng ở Cesium label hoặc <br/> ở Leaflet. */
  label: string
  lat: number
  lng: number
}

export const SOVEREIGNTY_POINTS: SovereigntyPoint[] = [
  { id: 'hoang-sa', label: 'Quần đảo Hoàng Sa\n(Đà Nẵng, Việt Nam)', lat: 16.675848, lng: 112.618123 },
  { id: 'truong-sa', label: 'Quần đảo Trường Sa\n(Khánh Hòa, Việt Nam)', lat: 10.637365, lng: 115.783840 },
  // 14°34'31.7"N 113°28'30.8"E
  { id: 'bien-dong', label: 'Biển Đông', lat: 14.575472, lng: 113.475222 },
]
