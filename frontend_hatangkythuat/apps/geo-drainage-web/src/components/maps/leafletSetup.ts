import L from 'leaflet'

/** Webpack/Next không tự resolve được icon marker mặc định của Leaflet (đường dẫn ảnh trong
 * package bị vỡ khi bundle) — phải trỏ lại icon qua CDN. Gọi 1 lần ở module scope của mỗi
 * component bản đồ dùng react-leaflet với <Marker> mặc định. */
export function fixLeafletDefaultIcon() {
  delete (L.Icon.Default.prototype as any)._getIconUrl
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
  })
}
