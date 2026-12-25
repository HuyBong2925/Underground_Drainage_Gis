import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

const FRAPPE_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

export async function GET() {
  const cookieStore = await cookies()
  const rawSid = cookieStore.get('frappe_sid')?.value
  // Bỏ qua sid nếu rỗng hoặc là "Guest" (session Frappe không hợp lệ)
  const sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined

  // ─── Keycloak Bearer token mode ──────────────────────────────────────────
  if (!sid) {
    const session = await getServerSession(authOptions)
    const accessToken = (session as any)?.accessToken as string | undefined

    if (!accessToken) {
      return NextResponse.json({ authenticated: false }, { status: 401 })
    }

    // Token refresh lỗi → buộc đăng nhập lại
    if ((session as any)?.error === 'RefreshAccessTokenError') {
      return NextResponse.json(
        { authenticated: false, message: 'Session expired, please login again' },
        { status: 401 }
      )
    }

    try {
      const upstream = await fetch(
        `${FRAPPE_URL}/api/method/appgeo.api.auth.get_me`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          cache: 'no-store',
        }
      )

      const data = await upstream.json()

      if (!upstream.ok) {
        if (upstream.status === 401 || upstream.status === 403) {
          cookieStore.delete('frappe_sid')
          return NextResponse.json({
            authenticated: false,
            message: data.message || 'Unauthorized',
          })
        }

        return NextResponse.json(
          { authenticated: false, message: data.message || 'Unauthorized' },
          { status: upstream.status }
        )
      }

      return NextResponse.json({
        authenticated: true,
        authMode: 'keycloak',
        ...(data.message ?? {}),
      })
    } catch (error) {
      console.error('[auth/me/keycloak] error:', error)
      return NextResponse.json(
        { authenticated: false, message: 'Lỗi server' },
        { status: 500 }
      )
    }
  }

  // ─── frappe_sid cookie mode (legacy) ────────────────────────────────────
  try {
    const upstream = await fetch(
      `${FRAPPE_URL}/api/method/appgeo.api.auth.get_me`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Cookie: `sid=${sid}`,
        },
        cache: 'no-store',
      }
    )

    const data = await upstream.json()

    if (!upstream.ok) {
      if (upstream.status === 401 || upstream.status === 403) {
        cookieStore.delete('frappe_sid')
        return NextResponse.json({
          authenticated: false,
          message: data.message || 'Unauthorized',
        })
      }

      return NextResponse.json(
        { authenticated: false, message: data.message || 'Unauthorized' },
        { status: upstream.status }
      )
    }

    return NextResponse.json({
      authenticated: true,
      authMode: 'frappe',
      ...(data.message ?? {}),
    })
  } catch (error) {
    console.error('[auth/me] error:', error)
    return NextResponse.json(
      { authenticated: false, message: 'Lỗi server' },
      { status: 500 }
    )
  }
}

