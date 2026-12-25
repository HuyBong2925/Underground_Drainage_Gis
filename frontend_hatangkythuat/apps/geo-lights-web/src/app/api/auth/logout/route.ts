import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

const FRAPPE_URL = process.env.NEXT_PUBLIC_BACKEND_URL!

export async function POST() {
  const cookieStore = await cookies()
  const sid = cookieStore.get('frappe_sid')?.value

  // ─── Frappe session logout (chỉ khi sid thật, bỏ qua Guest) ─────────────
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

  // ─── Keycloak session: logout từ Keycloak IDP nếu có idToken ─────────────
  const session = await getServerSession(authOptions)
  const idToken = (session as any)?.idToken as string | undefined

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


  // ─── Clear NextAuth session cookies (both __Secure- prefix for HTTPS and plain for HTTP)
  for (const n of [
    'next-auth.session-token',
    '__Secure-next-auth.session-token',
    'next-auth.callback-url',
    '__Secure-next-auth.callback-url',
    'next-auth.csrf-token',
    '__Host-next-auth.csrf-token',
    'next-auth.pkce.code_verifier',
    '__Secure-next-auth.pkce.code_verifier',
    'next-auth.state',
    '__Secure-next-auth.state',
  ]) {
    try { cookieStore.delete(n) } catch {}
  }

    return NextResponse.json({ ok: true })
}

