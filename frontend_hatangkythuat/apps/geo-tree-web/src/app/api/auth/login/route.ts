import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

const FRAPPE_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

function extractSid(setCookie: string | null): string | null {
  if (!setCookie) return null
  // Frappe có thể gửi nhiều Set-Cookie trong 1 header, tách bằng dấu phẩy
  const match = setCookie.match(/(?:^|,\s*)sid=([^;,]+)/)
  return match?.[1] ?? null
}

export async function POST(req: Request) {
  try {
    const { usr, pwd } = await req.json()

    const body = new URLSearchParams()
    body.set('usr', usr)
    body.set('pwd', pwd)

    const upstream = await fetch(`${FRAPPE_URL}/api/method/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      cache: 'no-store',
    })

    const text = await upstream.text()
    let data: any = {}
    try {
      data = JSON.parse(text)
    } catch {
      data = { message: text }
    }

    if (!upstream.ok) {
      return NextResponse.json(
        { ok: false, message: data.message || 'Đăng nhập thất bại' },
        { status: upstream.status }
      )
    }

    const rawSetCookie = upstream.headers.get('set-cookie')
    const sid = extractSid(rawSetCookie)

    if (!sid || sid === 'Guest') {
      return NextResponse.json(
        { ok: false, message: 'Không lấy được session từ Frappe. Kiểm tra lại thông tin đăng nhập.' },
        { status: 401 }
      )
    }

    const cookieStore = await cookies()
    cookieStore.set('frappe_sid', sid, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24, // 24 giờ
    })

    return NextResponse.json({
      ok: true,
      message: data.message || 'Đăng nhập thành công',
      full_name: data.full_name,
      home_page: data.home_page,
    })
  } catch (error) {
    console.error('[auth/login] error:', error)
    return NextResponse.json(
      { ok: false, message: 'Lỗi server', error: String(error) },
      { status: 500 }
    )
  }
}
