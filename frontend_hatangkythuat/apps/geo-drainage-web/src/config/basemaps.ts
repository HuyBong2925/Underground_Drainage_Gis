// Cấu hình lớp nền (tile layer) dùng chung cho các bản đồ Leaflet trong app — trước đây
// URL/attribution/subdomains bị copy-paste giống hệt ở nhiều component bản đồ, sửa 1 nơi
// (ví dụ đổi provider tile) phải rà lại tất cả các file.

/** Lớp nền vệ tinh đường phố Google Maps — spread vào <TileLayer> của react-leaflet.
 * Các prop khác (maxZoom, keepBuffer, updateWhenZooming...) tùy nhu cầu từng bản đồ, không đưa vào đây. */
export const GOOGLE_MAPS_STREET_TILE = {
  attribution: '&copy; Google Maps',
  subdomains: ['0', '1', '2', '3'],
  url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
}
