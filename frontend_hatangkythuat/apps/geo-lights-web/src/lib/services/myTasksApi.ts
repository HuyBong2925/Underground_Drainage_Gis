// My Tasks API client
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type MyWorkOrder = {
  name: string
  work_order_code: string
  plan?: string
  plan_name?: string
  work_type?: string
  area?: string
  assigned_unit?: string
  assigned_person?: string
  issued_by?: string
  issue_date?: string
  expected_start_date?: string
  expected_end_date?: string
  priority_level?: string
  status?: string
  description?: string
}

export type MyTasksSummary = {
  total: number
  in_progress: number
  completed: number
  overdue: number
}

export type MyTasksResponse = {
  work_orders: MyWorkOrder[]
  summary: MyTasksSummary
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

export type MyWorkOrderDetail = MyWorkOrder & {
  completion_date?: string
  lights: Array<{
    streetlight_mapping?: string
    light_code?: string
    planned_action?: string
    note?: string
  }>
  logs: Array<{
    name: string
    work_log_code?: string
    log_date?: string
    executor_name?: string
    work_result?: string
    progress_percent?: number
    issue_found?: string
    creation?: string
  }>
  acceptances: Array<{
    name: string
    acceptance_code?: string
    acceptance_date?: string
    accepted_by?: string
    acceptance_unit?: string
    acceptance_result?: string
    acceptance_note?: string
    rework_required?: 0 | 1
    rework_note?: string
    creation?: string
  }>
}

export type VisibleWorkOrdersResponse = {
  data: MyWorkOrder[]
  total: number
  can_view_all: boolean
  user: string
}

export const myTasksApi = {
  list: (params?: { status?: string; limit?: number; offset?: number }) =>
    callMethod<MyTasksResponse>('appgeo.streetlight_management.api.my_tasks.get_my_tasks', params || {}),

  /**
   * Trả về WO theo quyền:
   * - Admin/Manager/Dispatcher/Reports/Viewer/Acceptance → toàn bộ WO
   * - User thường → chỉ WO của mình
   * Mọi authenticated user đều gọi được.
   */
  listVisible: (params?: {
    search?: string
    status?: string
    work_type?: string
    priority?: string
    unit?: string
    limit?: number
    offset?: number
  }) =>
    callMethod<VisibleWorkOrdersResponse>(
      'appgeo.streetlight_management.api.my_tasks.list_visible_work_orders',
      params || {},
    ),

  getDetail: (name: string) =>
    callMethod<MyWorkOrderDetail>('appgeo.streetlight_management.api.my_tasks.get_my_work_order_detail', { name }),

  /** Xóa Khu vực kèm cascade unlink FK trên các DocType liên quan. */
  deleteAreaCascade: (name: string, force: 0 | 1 = 0) =>
    callMethod<{
      ok: boolean
      needs_confirmation?: boolean
      linked?: Record<string, number>
      deleted?: string
      unlinked?: Record<string, number>
    }>('appgeo.streetlight_management.api.my_tasks.delete_area_cascade', { name, force }, 'POST'),

  /**
   * Xóa Work Order kèm cascade các record liên kết.
   * - force=0: trả về danh sách liên kết để confirm
   * - force=1: thực sự xóa (logs + acceptances) + unlink incidents
   */
  deleteCascade: (name: string, force: 0 | 1 = 0) =>
    callMethod<{
      ok: boolean
      needs_confirmation?: boolean
      linked?: {
        incidents: Array<{ name: string; incident_code?: string }>
        work_logs_count: number
        acceptances: Array<{ name: string; acceptance_code?: string }>
      }
      deleted?: { work_order: string; work_logs: number; acceptances: number; incidents_unlinked: number }
    }>('appgeo.streetlight_management.api.my_tasks.delete_work_order_cascade', { name, force }, 'POST'),

  submitResult: (params: {
    work_order: string
    action_type?: string
    executor_name?: string
    execution_team?: string
    work_result?: string
    progress_percent?: number
    issue_found?: string
    log_datetime?: string
    before_images?: Array<{ file_url: string; image_label?: string }>
    after_images?: Array<{ file_url: string; image_label?: string }>
  }) =>
    callMethod<{ ok: boolean; name: string; work_order_status?: string }>(
      'appgeo.streetlight_management.api.my_tasks.submit_work_result',
      params,
      'POST',
    ),
}

export const WO_STATUS_COLOR: Record<string, 'default' | 'info' | 'primary' | 'warning' | 'success' | 'error'> = {
  New: 'default',
  Assigned: 'info',
  'In Progress': 'primary',
  'On Hold': 'warning',
  'Completed Pending Acceptance': 'warning',
  'Accepted Completed': 'success',
  Closed: 'default',
  Failed: 'error',
  Cancelled: 'default',
}

export const WO_STATUS_LABEL: Record<string, string> = {
  New: 'Mới tạo',
  Assigned: 'Đã phân công',
  'In Progress': 'Đang thực hiện',
  'On Hold': 'Tạm hoãn',
  'Completed Pending Acceptance': 'Chờ nghiệm thu',
  'Accepted Completed': 'Đã nghiệm thu',
  Closed: 'Đã đóng',
  Failed: 'Thất bại',
  Cancelled: 'Đã hủy',
}
