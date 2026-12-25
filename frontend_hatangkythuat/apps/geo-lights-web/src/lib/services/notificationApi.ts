// Notification API client for Streetlight Management
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type StreetlightNotification = {
  name: string
  title: string
  message?: string
  notification_type:
    | 'Work Order Assigned'
    | 'Work Order Updated'
    | 'Incident Reported'
    | 'Incident Assigned'
    | 'Inspection Scheduled'
    | 'Plan Approved'
    | 'Acceptance Required'
    | 'General'
  priority: 'Low' | 'Normal' | 'High' | 'Urgent'
  link_doctype?: string
  link_name?: string
  link_url?: string
  is_read: 0 | 1
  read_at?: string | null
  source_user?: string
  icon?: string
  creation: string
}

export type ListNotificationsResponse = {
  data: StreetlightNotification[]
  total: number
  unread_count: number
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

export const notificationApi = {
  list: (params?: { limit?: number; offset?: number; only_unread?: 0 | 1; notification_type?: string }) =>
    callMethod<ListNotificationsResponse>(
      'appgeo.streetlight_management.api.notifications.list_my_notifications',
      params || {},
    ),

  getUnreadCount: () =>
    callMethod<{ unread_count: number }>(
      'appgeo.streetlight_management.api.notifications.get_unread_count',
    ),

  markRead: (name: string) =>
    callMethod<{ ok: boolean }>('appgeo.streetlight_management.api.notifications.mark_read', { name }, 'POST'),

  markAllRead: () =>
    callMethod<{ ok: boolean }>('appgeo.streetlight_management.api.notifications.mark_all_read', {}, 'POST'),

  delete: (name: string) =>
    callMethod<{ ok: boolean }>('appgeo.streetlight_management.api.notifications.delete_notification', { name }, 'POST'),

  push: (params: {
    recipient: string
    title: string
    message?: string
    notification_type?: string
    priority?: string
    link_doctype?: string
    link_name?: string
    link_url?: string
  }) =>
    callMethod<{ ok: boolean; name?: string }>(
      'appgeo.streetlight_management.api.notifications.push_notification',
      params,
      'POST',
    ),
}

export const NOTIFICATION_TYPE_LABEL: Record<string, string> = {
  'Work Order Assigned': 'Phân công công việc',
  'Work Order Updated': 'Cập nhật phiếu CV',
  'Incident Reported': 'Sự cố mới',
  'Incident Assigned': 'Sự cố được giao',
  'Inspection Scheduled': 'Lịch kiểm tra',
  'Plan Approved': 'Kế hoạch duyệt',
  'Acceptance Required': 'Cần nghiệm thu',
  General: 'Khác',
}

export const PRIORITY_COLOR: Record<string, 'default' | 'info' | 'warning' | 'error' | 'success'> = {
  Low: 'default',
  Normal: 'info',
  High: 'warning',
  Urgent: 'error',
}
