/** Độ mờ fill polygon: ưu tiên style cấu hình trong app (map_style.polygon_fill_opacity),
 * sau đó style gốc từ GeoJSON (propertiesGeojson.fillOpacity), mặc định 0.35 nếu không có gì.
 * Lặp lại giống hệt ở nhiều component bản đồ trước khi gộp vào đây. */
export function resolvePolygonFillOpacity(asset: any): number {
  return asset?.map_style?.polygon_fill_opacity ?? asset?.propertiesGeojson?.fillOpacity ?? 0.35
}
