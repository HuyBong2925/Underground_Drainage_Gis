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
    console.error('[next-auth] provisionFrappeUser error:', err)
  }
}

/**
 * Ghi Activity Log bên Frappe cho đăng nhập/đăng xuất qua DID SSO — luồng Bearer token
 * không đi qua LoginManager của Frappe nên không tự động ghi như đăng nhập session cookie
 * (xem appgeo.api.auth.log_sso_event). Không chặn luồng đăng nhập/đăng xuất nếu lỗi.
 */
async function logSsoEvent(accessToken: string, operation: 'Login' | 'Logout'): Promise<void> {
  const frappeUrl = process.env.NEXT_PUBLIC_BACKEND_URL
  if (!frappeUrl || !accessToken) return

  try {
    await fetch(
      `${frappeUrl}/api/method/appgeo.api.auth.log_sso_event?operation=${operation}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    )
  } catch (err) {
    console.error(`[next-auth] logSsoEvent(${operation}) error:`, err)
  }
}

/**
 * Làm mới access token khi hết hạn.
 * Dùng refresh_token để lấy access_token mới từ Keycloak.
 * Nếu refresh thất bại (invalid_grant / token hết hạn), xóa tokens và
 * đánh dấu lỗi để buộc đăng nhập lại — tránh vòng lặp retry vô tận.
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
    // Xóa tokens để tránh vòng lặp retry vô tận trên những request tiếp theo.
    // Client sẽ nhận 401 từ /api/auth/me và redirect về trang login.
    return {
      ...token,
      accessToken: undefined,
      refreshToken: undefined,
      idToken: undefined,
      error: 'RefreshAccessTokenError' as const,
    }
  }
}

export const authOptions: NextAuthOptions = {
  providers: [
    KeycloakProvider({
      clientId: process.env.KEYCLOAK_CLIENT_ID!,
      clientSecret: process.env.KEYCLOAK_CLIENT_SECRET!,
      issuer: process.env.KEYCLOAK_ISSUER!,
    }),
  ],

  session: {
    strategy: 'jwt',
    maxAge: 8 * 60 * 60, // Phiên đăng nhập kéo dài tối đa 8 tiếng
    updateAge: 30 * 60, // Cập nhật cookie phiên mỗi 30 phút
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

        // Ghi Lịch sử đăng nhập cho luồng SSO (không chặn login nếu lỗi).
        logSsoEvent(account.access_token!, 'Login')
      }

      // Đã có lỗi refresh trước đó → không thử lại, trả thẳng để tránh loop
      if (token.error === 'RefreshAccessTokenError') {
        return token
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
