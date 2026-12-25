/**
 * NextAuth configuration với Keycloak provider.
 *
 * Sau khi user đăng nhập Keycloak, NextAuth lưu access_token vào JWT session.
 * Proxy /api/frappe dùng access_token này để gọi Frappe với Bearer token.
 * Frappe validate JWT bằng auth_hooks (appgeo.auth.keycloak.validate_keycloak_jwt).
 */

import { type NextAuthOptions } from 'next-auth'
import KeycloakProvider from 'next-auth/providers/keycloak'

/**
 * Gọi Frappe get_me với Bearer token để provision user.
 * Frappe auth hook sẽ tự tạo user nếu chưa tồn tại.
 * Hàm này chỉ được gọi 1 lần ngay sau khi login Keycloak thành công.
 */
async function provisionFrappeUser(accessToken: string): Promise<void> {
  const frappeUrl = process.env.NEXT_PUBLIC_BACKEND_URL
  if (!frappeUrl || !accessToken) return

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)

  try {
    const res = await fetch(
      `${frappeUrl}/api/method/appgeo.api.auth.get_me`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        cache: 'no-store',
        signal: controller.signal,
      }
    )

    if (res.ok) {
      const data = await res.json()
      console.log('[next-auth] Frappe user provisioned:', data?.message?.user)
    } else {
      const data = await res.json().catch(() => ({}))
      console.warn('[next-auth] provisionFrappeUser failed:', res.status, data?.message)
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      console.warn('[next-auth] provisionFrappeUser timeout (>15s), skipping')
    } else {
      console.error('[next-auth] provisionFrappeUser error:', err)
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Làm mới access token khi hết hạn.
 * Dùng refresh_token để lấy access_token mới từ Keycloak.
 */
async function refreshAccessToken(token: any) {
  try {
    const issuer = process.env.KEYCLOAK_ISSUER!
    const tokenUrl = `${issuer}/protocol/openid-connect/token`

    const res = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: process.env.KEYCLOAK_CLIENT_ID!,
        client_secret: process.env.KEYCLOAK_CLIENT_SECRET!,
        refresh_token: token.refreshToken,
      }),
    })

    const refreshed = await res.json()

    if (!res.ok) {
      throw refreshed
    }

    return {
      ...token,
      accessToken: refreshed.access_token,
      idToken: refreshed.id_token ?? token.idToken,
      refreshToken: refreshed.refresh_token ?? token.refreshToken,
      accessTokenExpires: Date.now() + refreshed.expires_in * 1000,
      error: undefined,
    }
  } catch (error) {
    console.error('[next-auth] Token refresh failed:', error)
    return { ...token, error: 'RefreshAccessTokenError' }
  }
}

const useSecureCookies = process.env.NEXTAUTH_URL?.startsWith('https://')
const cookiePrefix = useSecureCookies ? '__Secure-' : ''

// Production (HTTPS): SameSite=None + Secure để Keycloak cross-origin redirect hoạt động.
// Development (HTTP localhost): SameSite=None không được phép khi Secure=false —
// dùng SameSite=lax thay thế (Keycloak redirect vẫn hoạt động vì cùng host).
const cookieSameSite = useSecureCookies ? 'none' : 'lax'

export const authOptions: NextAuthOptions = {
  providers: [
    KeycloakProvider({
      clientId: process.env.KEYCLOAK_CLIENT_ID!,
      clientSecret: process.env.KEYCLOAK_CLIENT_SECRET!,
      issuer: process.env.KEYCLOAK_ISSUER!,
      // Disable PKCE — server-side confidential client (has client_secret) doesn't need it.
      // PKCE cookie gets dropped when Keycloak redirects back through cross-origin, causing invalid_grant.
      checks: ['state'],
    }),
  ],

  cookies: {
    state: {
      name: `${cookiePrefix}next-auth.state`,
      options: {
        httpOnly: true,
        sameSite: cookieSameSite,
        path: '/',
        secure: useSecureCookies,
      },
    },
    callbackUrl: {
      name: `${cookiePrefix}next-auth.callback-url`,
      options: {
        sameSite: cookieSameSite,
        path: '/',
        secure: useSecureCookies,
      },
    },
    csrfToken: {
      name: `next-auth.csrf-token`,
      options: {
        httpOnly: true,
        sameSite: cookieSameSite,
        path: '/',
        secure: useSecureCookies,
      },
    },
  },

  session: {
    strategy: 'jwt',
  },

  callbacks: {
    /**
     * Lưu access_token và refresh_token vào JWT khi login lần đầu.
     * Đồng thời gọi Frappe để tự động tạo user nếu chưa tồn tại.
     * Mỗi request tiếp theo token.accessToken đã có sẵn.
     */
    async jwt({ token, account }) {
      if (account) {
        token.accessToken = account.access_token
        token.idToken = account.id_token
        token.refreshToken = account.refresh_token
        token.accessTokenExpires = account.expires_at
          ? account.expires_at * 1000
          : Date.now() + 60 * 60 * 1000

        // Provision user trong Frappe ngay sau khi login Keycloak.
        // Frappe auth hook (validate_keycloak_jwt) sẽ tự tạo user nếu chưa có.
        await provisionFrappeUser(account.access_token!)
      }

      // Token còn hạn → dùng tiếp
      if (Date.now() < (token.accessTokenExpires as number)) {
        return token
      }

      // Token hết hạn → thử refresh
      return refreshAccessToken(token)
    },

    async session({ session, token }) {
      // Truyền accessToken và idToken vào session để proxy và logout có thể dùng
      ;(session as any).accessToken = token.accessToken
      ;(session as any).idToken = token.idToken
      ;(session as any).error = token.error
      return session
    },
  },

  pages: {
    signIn: '/login',
    error: '/login',
  },
}
