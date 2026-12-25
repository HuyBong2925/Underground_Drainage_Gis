// Notification API client cho geo-drainage-web — dùng chung bảng "DP Notification"
// (apps/appgeo/appgeo/dataplatform__manager/api/notifications.py) nhưng lọc theo
// source_app để không lẫn thông báo của các app khác (lights/tree...).
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type AppNotification = {
  name: string
  title: string
  message?: string
  notif_type: 'info' | 'assign' | 'status' | 'acceptance'
  ref_doctype?: string
  ref_name?: string
  ref_label?: string
  is_read: 0 | 1
  read_at?: string | null
  creation: string
  sender?: string
}

async function callMethod<T = any>(method: string, params: Record<string, any> = {}, httpMethod: 'GET' | 'POST' = 'GET'): Promise<T> {
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return
    qs.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  })
  const url = `${BASE_PATH}/api/frappe/method/${method}${httpMethod === 'GET' ? `?${qs.toString()}` : ''}`
  const res = await fetch(url, {
    method: httpMethod,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: httpMethod === 'POST' ? JSON.stringify(params) : undefined,
    cache: 'no-store',
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data?.message || `Request failed: ${method}`)
  return (data?.message ?? data) as T
}

const SOURCE_APP = 'drainage'

export const notificationApi = {
  list: () =>
    callMethod<{ items: AppNotification[]; unread: number }>(
      'appgeo.dataplatform__manager.api.notifications.get_my_notifications',
      { source_app: SOURCE_APP },
    ),
  getUnreadCount: () =>
    callMethod<{ unread: number }>(
      'appgeo.dataplatform__manager.api.notifications.get_unread_count',
      { source_app: SOURCE_APP },
    ),
  markRead: (name: string) =>
    callMethod<{ ok: boolean }>('appgeo.dataplatform__manager.api.notifications.mark_read', { name }, 'POST'),
  markAllRead: () =>
    callMethod<{ ok: boolean }>(
      'appgeo.dataplatform__manager.api.notifications.mark_all_read',
      { source_app: SOURCE_APP },
      'POST',
    ),
}

export const NOTIF_TYPE_LABEL: Record<string, string> = {
  info: 'Thông tin',
  assign: 'Giao việc',
  status: 'Cập nhật trạng thái',
  acceptance: 'Nghiệm thu',
}

export const NOTIF_TYPE_ICON: Record<string, string> = {
  info: 'ri-notification-line',
  assign: 'ri-user-add-line',
  status: 'ri-time-line',
  acceptance: 'ri-award-line',
}

/** Map ref_doctype -> tiền tố route để điều hướng khi bấm vào 1 thông báo. */
export const NOTIF_ROUTE_PREFIX: Record<string, string> = {
  'Underground Work Order': '/work-orders',
  'Underground Incident': '/incidents',
  'Underground Inspection': '/inspections',
  'Drainage Acceptance': '/acceptances',
}

export function getNotificationRoute(n: AppNotification): string | null {
  if (!n.ref_doctype || !n.ref_name) return null
  const prefix = NOTIF_ROUTE_PREFIX[n.ref_doctype]
  if (!prefix) return null
  return `${prefix}/${n.ref_name}`
}
