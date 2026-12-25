import * as Cesium from 'cesium'
import { SOVEREIGNTY_POINTS } from '@/config/sovereigntyPoints'

/**
 * Thêm nhãn "Quần đảo Hoàng Sa/Trường Sa (Việt Nam)" vào Cesium Viewer — BẮT BUỘC trên mọi
 * bản đồ (xem CLAUDE.md). Dùng chung cho AssetViewMap3D/DrainageMap/LocationPickerMap.
 *
 * Lưu ý: nếu component có gọi viewer.entities.removeAll() để vẽ lại dữ liệu, PHẢI gọi lại
 * hàm này ngay sau đó — removeAll() xóa luôn các nhãn này vì chúng cũng nằm trong
 * viewer.entities.
 */
export function addSovereigntyLabels(viewer: Cesium.Viewer) {
  SOVEREIGNTY_POINTS.forEach(point => {
    const entity = viewer.entities.add({
      id: `sovereignty-${point.id}`,
      position: Cesium.Cartesian3.fromDegrees(point.lng, point.lat),
      label: {
        text: point.label,
        font: 'bold 18px sans-serif',
        fillColor: Cesium.Color.WHITE,
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 5,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: Cesium.VerticalOrigin.CENTER,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        showBackground: true,
        backgroundColor: Cesium.Color.fromCssColorString('#000000').withAlpha(0.45),
        backgroundPadding: new Cesium.Cartesian2(8, 5),
      },
    })
    // Cờ này cho phép các component lọc entity theo vòng lặp (thay vì removeAll) bỏ qua
    // nhãn chủ quyền khi dọn dẹp — xem cách dùng trong LocationPickerMap.tsx.
    ;(entity as any)._isSovereigntyMarker = true
  })
}
