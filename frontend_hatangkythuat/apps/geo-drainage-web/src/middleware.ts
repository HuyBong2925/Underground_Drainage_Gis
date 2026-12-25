import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  const isPublic =
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/images/') ||
    pathname === '/favicon.ico'

  const rawSid = req.cookies.get('frappe_sid')?.value
  const frappe_sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined
  const nextAuthToken = frappe_sid
    ? null
    : await getToken({ req, secret: process.env.NEXTAUTH_SECRET })

  const tokenValid = !!nextAuthToken && (nextAuthToken as any).error !== 'RefreshAccessTokenError'
  const isAuthenticated = !!frappe_sid || tokenValid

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

