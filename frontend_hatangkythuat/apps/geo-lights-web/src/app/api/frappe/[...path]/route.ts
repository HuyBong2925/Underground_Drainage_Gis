import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import http from 'http'
import https from 'https'

// FRAPPE_URL: ưu tiên biến server-side (không NEXT_PUBLIC_) để tránh gọi ra ngoài qua SSL
// khi proxy chạy server-side → dùng http://127.0.0.1:8000 (nội bộ, không 417/cert issue)
const FRAPPE_URL = process.env.FRAPPE_URL || process.env.NEXT_PUBLIC_BACKEND_URL!

// Module-level CSRF cache keyed by session id
const csrfCache = new Map<string, { token: string; expiry: number }>()
const CSRF_TTL = 5 * 60 * 1000 // 5 phút

// Dùng http.request thay vì fetch để tránh undici tự thêm "Expect: 100-continue"
// khiến Werkzeug/Frappe trả 417 Expectation Failed
function nodeRequest(
  url: string,
  method: string,
  headers: Record<string, string>,
  body?: string | ArrayBuffer
): Promise<{ status: number; contentType: string; text: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url)
    const isHttps = parsed.protocol === 'https:'
    const reqHeaders: Record<string, string> = { ...headers }
    // Ghi rõ Content-Length và xóa Transfer-Encoding để tránh chunked + Expect
    if (body) {
      const buf = typeof body === 'string' ? Buffer.from(body) : Buffer.from(body)
      reqHeaders['Content-Length'] = String(buf.length)
    }

    const options = {
      hostname: parsed.hostname,
      port: parsed.port || (isHttps ? 443 : 80),
      path: parsed.pathname + parsed.search,
      method,
      headers: reqHeaders,
    }

    const transport = isHttps ? https : http
    const req = transport.request(options, (res) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => {
        resolve({
          status: res.statusCode || 500,
          contentType: (res.headers['content-type'] as string) || 'application/json',
          text: Buffer.concat(chunks).toString('utf-8'),
        })
      })
    })

    req.on('error', reject)

    if (body) {
      if (typeof body === 'string') {
        req.write(body)
      } else {
        req.write(Buffer.from(body))
      }
    }
    req.end()
  })
}

async function getCsrfToken(sid: string): Promise<string | null> {
  const cached = csrfCache.get(sid)
  if (cached && cached.expiry > Date.now()) return cached.token

  try {
    const res = await nodeRequest(
      `${FRAPPE_URL}/api/method/frappe.sessions.get_csrf_token`,
      'GET',
      { Cookie: `sid=${sid}`, Accept: 'application/json' }
    )
    if (res.status !== 200) return null
    const data = JSON.parse(res.text)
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
  const rawSid = cookieStore.get('frappe_sid')?.value
  const sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined

  let accessToken: string | undefined
  if (!sid) {
    const session = await getServerSession(authOptions)
    accessToken = (session as any)?.accessToken as string | undefined
  }

  if (!sid && !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }

  const search = req.nextUrl.search
  const encodedPath = path.map(encodeURIComponent).join('/')
  const upstreamUrl = `${FRAPPE_URL}/api/${encodedPath}${search}`

  const contentType = req.headers.get('content-type') || ''
  const isMultipart = contentType.includes('multipart/form-data')
  const isGetOrHead = req.method === 'GET' || req.method === 'HEAD'

  let body: string | ArrayBuffer | undefined
  if (isGetOrHead) {
    body = undefined
  } else if (isMultipart) {
    body = await req.arrayBuffer()
  } else {
    body = await req.text()
  }

  if (accessToken) {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(!isGetOrHead && (isMultipart
        ? { 'Content-Type': contentType }
        : { 'Content-Type': contentType || 'application/json' })),
    }

    try {
      const res = await nodeRequest(upstreamUrl, req.method, headers, body)
      return new NextResponse(res.text, {
        status: res.status,
        headers: { 'Content-Type': res.contentType },
      })
    } catch (err) {
      console.error('[frappe-proxy/bearer] fetch error:', upstreamUrl, err)
      return NextResponse.json(
        { message: 'Proxy upstream error', detail: String(err) },
        { status: 502 }
      )
    }
  }

  // frappe_sid cookie mode
  let csrfToken: string | null = null
  if (!isGetOrHead) {
    csrfToken = req.headers.get('X-Frappe-CSRF-Token') || (await getCsrfToken(sid!))
  }

  const buildHeaders = (csrf: string | null): Record<string, string> => ({
    Accept: 'application/json',
    ...(!isGetOrHead && (isMultipart
      ? { 'Content-Type': contentType }
      : { 'Content-Type': contentType || 'application/json' })),
    Cookie: `sid=${sid}`,
    ...(csrf ? { 'X-Frappe-CSRF-Token': csrf } : {}),
  })

  try {
    const res = await nodeRequest(upstreamUrl, req.method, buildHeaders(csrfToken), body)

    // Nếu CSRF expired (403), xóa cache và thử lại 1 lần
    if (res.status === 403 && csrfToken) {
      csrfCache.delete(sid!)
      const freshToken = await getCsrfToken(sid!)
      if (freshToken) {
        const retry = await nodeRequest(upstreamUrl, req.method, buildHeaders(freshToken), body)
        return new NextResponse(retry.text, {
          status: retry.status,
          headers: { 'Content-Type': retry.contentType },
        })
      }
    }

    return new NextResponse(res.text, {
      status: res.status,
      headers: { 'Content-Type': res.contentType },
    })
  } catch (err) {
    console.error('[frappe-proxy] fetch error:', upstreamUrl, err)
    return NextResponse.json(
      { message: 'Proxy upstream error', detail: String(err) },
      { status: 502 }
    )
  }
}

export const GET = handler
export const POST = handler
export const PUT = handler
export const PATCH = handler
export const DELETE = handler
