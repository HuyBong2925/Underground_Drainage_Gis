import * as Cesium from 'cesium'

/** Xoay camera Cesium về hướng Bắc (heading = 0), giữ nguyên vị trí và góc nhìn (pitch) —
 * dùng cho nút "xoay về hướng Bắc" trên các bản đồ, vì camera có thể bị xoay lệch khi
 * người dùng kéo chuột phải (rotate gesture). */
export function resetCameraToNorth(viewer: Cesium.Viewer, duration = 0.5) {
  viewer.camera.flyTo({
    destination: viewer.camera.position,
    orientation: {
      heading: 0,
      pitch: viewer.camera.pitch,
      roll: 0,
    },
    duration,
  })
}
