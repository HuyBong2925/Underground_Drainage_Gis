// Global search API client
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type SearchResultItem = Record<string, any> & { name: string; route: string }

export type SearchResultGroup = {
  group: string
  label: string
  items: SearchResultItem[]
}

async function callMethod<T = any>(method: string, params: Record<string, any> = {}): Promise<T> {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return
    qs.append(k, String(v))
  })
  const url = `${BASE_PATH}/api/frappe/method/${method}?${qs.toString()}`
  const res = await fetch(url, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    cache: 'no-store',
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.message || `Request failed: ${method}`)
  return (data?.message ?? data) as T
}

export const searchApi = {
  global: (query: string, limit = 5) =>
    callMethod<{ groups: SearchResultGroup[] }>(
      'appgeo.underground_infrastructure.api.search.global_search',
      { query, limit },
    ),
}
