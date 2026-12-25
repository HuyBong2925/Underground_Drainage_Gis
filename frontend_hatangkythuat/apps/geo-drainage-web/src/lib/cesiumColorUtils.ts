import * as Cesium from 'cesium'

/** Parse màu CSS thành Cesium.Color, dùng fallback nếu value rỗng hoặc parse lỗi
 * (dữ liệu style của asset có thể chứa chuỗi màu không hợp lệ). */
export function safeColor(value: string | undefined, fallback: string, alpha = 1) {
  try {
    return Cesium.Color.fromCssColorString(value || fallback).withAlpha(alpha)
  } catch {
    return Cesium.Color.fromCssColorString(fallback).withAlpha(alpha)
  }
}
