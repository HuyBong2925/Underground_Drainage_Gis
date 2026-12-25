import { NextResponse } from 'next/server'

const FRAPPE_URL = process.env.FRAPPE_URL || process.env.NEXT_PUBLIC_BACKEND_URL!

/**
 * Cấu hình công khai (logo, tên hệ thống, vị trí bản đồ mặc định...) — gọi trực tiếp
 * tới Frappe (allow_guest=True), KHÔNG qua proxy /api/frappe vì proxy đó yêu cầu
 * đăng nhập (sid/Keycloak token). Trang đăng nhập cần hiển thị logo/tên hệ thống
 * trước khi user đăng nhập, nên route này phải hoạt động cho cả Guest.
 */
export async function GET() {
  try {
    const upstream = await fetch(
      `${FRAPPE_URL}/api/method/appgeo.underground_infrastructure.api.settings.get_settings`,
      { headers: { Accept: 'application/json' }, cache: 'no-store' }
    )
    if (!upstream.ok) {
      return NextResponse.json({ message: {} }, { status: 200 })
    }
    const data = await upstream.json()
    return NextResponse.json({ message: data?.message || {} })
  } catch (err) {
    console.error('[public-settings] fetch error:', err)
    return NextResponse.json({ message: {} }, { status: 200 })
  }
}
