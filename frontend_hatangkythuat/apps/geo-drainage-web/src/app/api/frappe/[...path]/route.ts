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

// Request tới Frappe đi qua proxy này (browser -> Next.js server -> Frappe), nên nếu
// không forward IP thật của client thì Frappe luôn thấy request "đến từ" server Next.js
// (127.0.0.1 khi chạy cùng máy) — sai IP trong Activity Log/lịch sử đăng nhập. Lấy IP thật
// từ header nginx đã gắn vào request gốc, rồi forward tiếp.
//
// KHÔNG lấy phần tử ĐẦU của x-forwarded-for — nginx dùng $proxy_add_x_forwarded_for, tức
// NỐI THÊM vào header client tự gửi lên chứ không ghi đè, nên client có thể tự chèn
// "X-Forwarded-For: 1.2.3.4" để phần tử đầu tiên là IP giả do họ chọn. Ưu tiên x-real-ip
// (nginx luôn set = $remote_addr, GHI ĐÈ chứ không nối, nên không giả mạo được) — chỉ dùng
// x-forwarded-for làm phương án dự phòng, và lấy phần tử CUỐI (do chính nginx nối vào,
// đáng tin hơn phần đầu do client tự gửi).
function getClientIp(req: NextRequest): string | null {
  const realIp = req.headers.get('x-real-ip')
  if (realIp) return realIp.trim()
  const forwardedFor = req.headers.get('x-forwarded-for')
  if (forwardedFor) {
    const parts = forwardedFor.split(',').map(s => s.trim()).filter(Boolean)
    return parts[parts.length - 1] || null
  }
  return null
}

async function handler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const clientIp = getClientIp(req)
  const { path } = await context.params
  const cookieStore = await cookies()
  // Skip frappe_sid=Guest — it's a stale unauthenticated cookie.
  // Keycloak users must use the Bearer token path instead.
  const rawSid = cookieStore.get('frappe_sid')?.value
  const sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined

  // Mode 1: frappe_sid cookie (đăng nhập username/password)
  // Mode 2: Keycloak Bearer token từ NextAuth session
  let accessToken: string | undefined

  if (!sid) {
    try {
      const session = await getServerSession(authOptions)
      accessToken = (session as any)?.accessToken as string | undefined
    } catch (err) {
      console.error('[frappe-proxy] getServerSession error:', err)
    }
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
      ...(clientIp ? { 'X-Forwarded-For': clientIp } : {}),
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

    let text = await upstream.text()
    
    text = text.replace(/\\(?!["\\\/bfnrtu])/g, '\\\\')

    return new NextResponse(text, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      },
    })
  }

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
    ...(clientIp ? { 'X-Forwarded-For': clientIp } : {}),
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
      let retryText = await retry.text()
      
      // Sanitize invalid backslashes
      retryText = retryText.replace(/\\(?!["\\\/bfnrtu])/g, '\\\\')
      
      return new NextResponse(retryText, {
        status: retry.status,
        headers: {
          'Content-Type': retry.headers.get('content-type') || 'application/json',
        },
      })
    }
  }

  let text = await upstream.text()



  // Sanitize invalid backslashes to prevent SyntaxError: Octal escape sequences
  text = text.replace(/\\(?!["\\\/bfnrtu])/g, '\\\\')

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

