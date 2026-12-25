import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

const FRAPPE_URL = process.env.FRAPPE_URL || process.env.NEXT_PUBLIC_BACKEND_URL!

// Module-level CSRF cache keyed by session id
const csrfCache = new Map<string, { token: string; expiry: number }>()
const CSRF_TTL = 5 * 60 * 1000 // 5 phút

async function getCsrfToken(sid: string): Promise<string | null> {
  const cached = csrfCache.get(sid)
  if (cached && cached.expiry > Date.now()) return cached.token

  try {
    const res = await fetch(`${FRAPPE_URL}/api/method/frappe.auth.get_csrf_token`, {
      headers: { Cookie: `sid=${sid}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const data = await res.json()
    const token: string | undefined = data.message
    if (token) {
      csrfCache.set(sid, { token, expiry: Date.now() + CSRF_TTL })
      return token
    }
    return null
  } catch {
    return null
  }
}

async function handler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params
  const cookieStore = await cookies()
  // Skip frappe_sid=Guest — it's a stale unauthenticated cookie.
  // Keycloak users must use the Bearer token path instead.
  const rawSid = cookieStore.get('frappe_sid')?.value
  const sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined

  // ─── Xác định auth mode ────────────────────────────────────────────────────
  // Mode 1: frappe_sid cookie (đăng nhập username/password)
  // Mode 2: Keycloak Bearer token từ NextAuth session
  let accessToken: string | undefined

  if (!sid) {
    const session = await getServerSession(authOptions)
    accessToken = (session as any)?.accessToken as string | undefined
  }

  if (!sid && !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }

  // nextUrl is Next.js resolved URL — preserves query string correctly
  // req.url may be the internal URL without query string in some Next.js builds
  const search = req.nextUrl.search
  // Re-encode mỗi segment vì Next.js App Router đã decode params
  const encodedPath = path.map(encodeURIComponent).join('/')
  const upstreamUrl = `${FRAPPE_URL}/api/${encodedPath}${search}`

  console.log('[proxy] nextUrl.search:', search)
  console.log('[proxy] upstreamUrl:', upstreamUrl)
  console.log('[proxy] method:', req.method)

  const contentType = req.headers.get('content-type') || ''
  const isMultipart = contentType.includes('multipart/form-data')

  let body: string | ArrayBuffer | undefined
  if (req.method === 'GET' || req.method === 'HEAD') {
    body = undefined
  } else if (isMultipart) {
    body = await req.arrayBuffer()
  } else {
    body = await req.text()
  }

  // ─── Build headers theo auth mode ──────────────────────────────────────────
  if (accessToken) {
    // Keycloak Bearer token mode — không cần CSRF (Bearer inherently CSRF-safe)
    const isGetOrHead = req.method === 'GET' || req.method === 'HEAD'
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      // Không set Content-Type cho GET/HEAD — Frappe dùng Content-Type: application/json
      // để nhận diện request.is_json=True và đọc body thay vì query string → mất params
      ...(!isGetOrHead && (isMultipart
        ? { 'Content-Type': contentType }
        : { 'Content-Type': contentType || 'application/json' })),
    }

    let upstream: Response
    try {
      upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers,
        body,
        cache: 'no-store',
      })
    } catch (err) {
      console.error('[frappe-proxy/bearer] fetch error:', upstreamUrl, err)
      return NextResponse.json(
        { message: 'Proxy upstream error', detail: String(err) },
        { status: 502 }
      )
    }

    const text = await upstream.text()
    return new NextResponse(text, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      },
    })
  }

  // ─── frappe_sid cookie mode (legacy) ──────────────────────────────────────
  // Lấy CSRF token tự động cho các request thay đổi dữ liệu
  let csrfToken: string | null = null
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    csrfToken = req.headers.get('X-Frappe-CSRF-Token') || (await getCsrfToken(sid!))
  }

  const isGetOrHead = req.method === 'GET' || req.method === 'HEAD'
  const buildHeaders = (csrf: string | null) => ({
    Accept: 'application/json',
    // Không set Content-Type cho GET/HEAD — tránh Frappe đọc body thay vì query string
    ...(!isGetOrHead && (isMultipart
      ? { 'Content-Type': contentType }
      : { 'Content-Type': contentType || 'application/json' })),
    Cookie: `sid=${sid}`,
    ...(csrf ? { 'X-Frappe-CSRF-Token': csrf } : {}),
  })

  let upstream: Response
  try {
    upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers: buildHeaders(csrfToken),
      body,
      cache: 'no-store',
    })
  } catch (err) {
    console.error('[frappe-proxy] fetch error:', upstreamUrl, err)
    return NextResponse.json(
      { message: 'Proxy upstream error', detail: String(err) },
      { status: 502 }
    )
  }

  // Nếu CSRF expired (403), xóa cache và thử lại 1 lần
  if (upstream.status === 403 && csrfToken) {
    csrfCache.delete(sid!)
    const freshToken = await getCsrfToken(sid!)
    if (freshToken) {
      const retry = await fetch(upstreamUrl, {
        method: req.method,
        headers: buildHeaders(freshToken),
        body,
        cache: 'no-store',
      })
      const retryText = await retry.text()
      return new NextResponse(retryText, {
        status: retry.status,
        headers: {
          'Content-Type': retry.headers.get('content-type') || 'application/json',
        },
      })
    }
  }

  const text = await upstream.text()

  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'application/json',
    },
  })
}

export const GET = handler
export const POST = handler
export const PUT = handler
export const PATCH = handler
export const DELETE = handler

