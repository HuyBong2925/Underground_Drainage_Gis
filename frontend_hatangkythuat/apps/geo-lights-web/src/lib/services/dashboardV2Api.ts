// Field-driven dashboard API client
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type AggregateBucket = { label: string; count: number }
export type AggregateResponse = { doctype: string; field: string; total: number; data: AggregateBucket[] }
export type TrendRow = { bucket: string; cnt: number; [k: string]: any }
export type TrendResponse = { doctype: string; date_field: string; interval: string; data: TrendRow[] }
export type SummaryV2 = {
  lights: { total: number; under_management: number; faulty: number; needs_repair: number; asset_records?: number }
  incidents: { total: number; new: number; in_progress: number; resolved: number }
  work_orders: { total: number; in_progress: number; pending_acceptance: number; completed: number }
  plans: { total: number; draft: number; approved: number; in_progress: number; completed: number }
}

async function call<T = any>(method: string, params: Record<string, any> = {}): Promise<T> {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return
    qs.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  })
  const res = await fetch(`${BASE_PATH}/api/frappe/method/${method}?${qs.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.message || `Request failed: ${method}`)
  return (data?.message ?? data) as T
}

export const dashboardV2Api = {
  summary: () => call<SummaryV2>('appgeo.streetlight_management.api.dashboard_v2.summary_v2'),
  aggregate: (doctype: string, field: string, filters?: Record<string, any>, limit = 20) =>
    call<AggregateResponse>('appgeo.streetlight_management.api.dashboard_v2.aggregate', {
      doctype,
      field,
      filters,
      limit,
    }),
  trend: (doctype: string, date_field: string, interval = 'day', from_date?: string, to_date?: string) =>
    call<TrendResponse>('appgeo.streetlight_management.api.dashboard_v2.trend', {
      doctype,
      date_field,
      interval,
      from_date,
      to_date,
    }),
}
