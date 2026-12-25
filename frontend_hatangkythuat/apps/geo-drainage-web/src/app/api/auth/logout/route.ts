import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

const FRAPPE_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

export async function POST() {
  const cookieStore = await cookies()
  const sid = cookieStore.get('frappe_sid')?.value

  if (sid && sid !== 'Guest') {
    await fetch(`${FRAPPE_URL}/api/method/logout`, {
      method: 'GET',
      headers: { Cookie: `sid=${sid}` },
      cache: 'no-store',
    }).catch(() => {})
  }

  // Xóa frappe_sid cookie dù giá trị là gì (kể cả Guest)
  if (sid) {
    cookieStore.delete('frappe_sid')
  }

  const session = await getServerSession(authOptions)
  const idToken = (session as any)?.idToken as string | undefined
  const accessToken = (session as any)?.accessToken as string | undefined

  if (accessToken) {
    // Ghi Lịch sử đăng nhập cho luồng SSO — gọi TRƯỚC khi logout Keycloak vì lúc đó
    // access token vẫn còn hợp lệ. Không chặn luồng đăng xuất nếu lỗi.
    await fetch(`${FRAPPE_URL}/api/method/appgeo.api.auth.log_sso_event?operation=Logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }).catch(() => {})
  }

  if (idToken) {
    const issuer = process.env.KEYCLOAK_ISSUER
    if (issuer) {
      const logoutUrl =
        `${issuer}/protocol/openid-connect/logout` +
        `?id_token_hint=${encodeURIComponent(idToken)}` +
        `&post_logout_redirect_uri=${encodeURIComponent(process.env.NEXTAUTH_URL || '/')}`

      // Gọi Keycloak logout endpoint (back-channel)
      await fetch(logoutUrl, { cache: 'no-store' }).catch(() => {})
    }
  }

  return NextResponse.json({ ok: true })
}

