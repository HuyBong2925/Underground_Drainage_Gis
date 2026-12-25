import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Bảo vệ tất cả route trừ /login và /api/*
  const isPublic =
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/images/') ||
    pathname.startsWith('/models/') ||
    pathname.startsWith('/appConfig_data/') ||
    pathname.startsWith('/cesium/') ||
    pathname === '/favicon.ico'

  // ─── Kiểm tra auth: frappe_sid (mode 1) hoặc NextAuth JWT (mode 2) ────────
  // Bỏ qua frappe_sid=Guest — đây là cookie stale chưa xác thực
  const rawSid = req.cookies.get('frappe_sid')?.value
  const frappe_sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined
  const nextAuthToken = frappe_sid
    ? null
    : await getToken({ req, secret: process.env.NEXTAUTH_SECRET })

  const hasValidNextAuthToken =
    !!nextAuthToken && nextAuthToken.error !== 'RefreshAccessTokenError'

  const isAuthenticated = !!frappe_sid || hasValidNextAuthToken

  if (!isPublic && !isAuthenticated) {
    return NextResponse.redirect(new URL('/login', req.url))
  }

  // Nếu đã login mà vào /login → redirect về home
  if (pathname.startsWith('/login') && isAuthenticated) {
    return NextResponse.redirect(new URL('/', req.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}

