import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

const ERPNEXT_URL = process.env.NEXT_PUBLIC_ERPNEXT_URL!

// CSRF token cache (module-level, shared across requests in the same server instance)
let csrfTokenCache: { token: string; expiresAt: number } | null = null
const CSRF_TTL_MS = 5 * 60 * 1000 // 5 minutes

/**
 * Fetch CSRF token from BIMSpace API.
 * Caches the token for 5 minutes to avoid unnecessary requests.
 */
async function getCsrfToken(sid: string): Promise<string> {
  if (csrfTokenCache && Date.now() < csrfTokenCache.expiresAt) {
    return csrfTokenCache.token
  }

  const res = await fetch(
    `${ERPNEXT_URL}/api/method/bimspace.api.auth.get_csrf_token`,
    {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Cookie: `sid=${sid}`,
      },
      cache: 'no-store',
    }
  )

  if (!res.ok) {
    throw new Error(`Failed to fetch CSRF token: ${res.status} ${res.statusText}`)
  }

  const json = await res.json()
  // Frappe wraps whitelist method responses in `message`
  const token = json.message ?? json.csrf_token ?? json.data
  if (!token || typeof token !== 'string') {
    throw new Error('Invalid CSRF token response')
  }

  csrfTokenCache = { token, expiresAt: Date.now() + CSRF_TTL_MS }
  return token
}

function invalidateCsrfCache() {
  csrfTokenCache = null
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

async function handler(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params
  const cookieStore = await cookies()
  const rawSid = cookieStore.get('frappe_sid')?.value
  const sid = rawSid && rawSid !== 'Guest' ? rawSid : undefined

  // Fallback to Keycloak Bearer token if no frappe_sid
  let accessToken: string | undefined
  if (!sid) {
    const session = await getServerSession(authOptions)
    accessToken = (session as any)?.accessToken as string | undefined
  }

  if (!sid && !accessToken) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  }

  const incomingUrl = new URL(req.url)
  const upstreamUrl = `${ERPNEXT_URL}/api/${path.join('/')}${incomingUrl.search}`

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
    const isGetOrHead = req.method === 'GET' || req.method === 'HEAD'
    const headers: Record<string, string> = {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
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
      return NextResponse.json(
        { message: 'Proxy upstream error', detail: String(err) },
        { status: 502 }
      )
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

  const isGetOrHead = req.method === 'GET' || req.method === 'HEAD'

  // Build headers
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': req.headers.get('content-type') || 'application/json',
    Cookie: `sid=${sid}`,
  }

  // Inject CSRF token for write operations
  if (WRITE_METHODS.has(req.method)) {
    try {
      const csrfToken = await getCsrfToken(sid!)
      headers['X-Frappe-CSRF-Token'] = csrfToken
    } catch {
      return NextResponse.json(
        { message: 'Failed to obtain CSRF token' },
        { status: 403 }
      )
    }
  }

  // First attempt
  let upstream = await fetch(upstreamUrl, {
    method: req.method,
    headers,
    body,
    cache: 'no-store',
  })

  // On 403 for write operations, invalidate CSRF cache and retry once
  if (upstream.status === 403 && WRITE_METHODS.has(req.method)) {
    invalidateCsrfCache()
    try {
      const newCsrfToken = await getCsrfToken(sid)
      headers['X-Frappe-CSRF-Token'] = newCsrfToken

      upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers,
        body,
        cache: 'no-store',
      })
    } catch {
      // CSRF refresh failed, return the original 403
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
