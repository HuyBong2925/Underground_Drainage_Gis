// ========================
// AppGeo Project API Service (geo-lights-web)
// Dùng AppGeo Project DocType trên Frappe appgeo thay vì ERPNext Project.
// Tất cả request đi qua /api/frappe/ proxy (cookie session appgeo).
// REST CRUD: response in `data` key
// Whitelist methods: response in `message` key
// ========================

import type {
  ERPNextProject,
  ERPNextProjectDetail,
  ERPNextTask,
  CreateERPNextProjectPayload,
  UpdateERPNextProjectPayload,
  CreateERPNextTaskPayload,
  UpdateERPNextTaskPayload,
  ERPNextListParams,
} from '../types/erpnextProject'
import type { FrappeListResponse, FrappeDocResponse } from '@/models/frappe-response'

// Dùng /api/frappe/ (Frappe appgeo) thay vì /api/erpnext/ (BIMSpace ERPNext)
const PROXY_BASE = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe'

// DocType AppGeo Project dùng app_name để phân biệt giữa các app (cây xanh, đèn đường, thoát nước)
const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'geo-lights'
const PROJECT_DOCTYPE = 'AppGeo Project'

function normalizeProjectPayload(
  data: CreateERPNextProjectPayload | UpdateERPNextProjectPayload
): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  const allowedFields: (keyof CreateERPNextProjectPayload)[] = [
    'project_name',
    'status',
    'priority',
    'expected_start_date',
    'expected_end_date',
    'assigned_to',
    'notes',
  ]
  allowedFields.forEach((field) => {
    const value = data[field]
    if (value !== undefined && value !== null && value !== '') payload[field] = value
  })
  return payload
}

// ========================
// Generic Frappe CRUD helpers (via proxy)
// ========================

async function erpnextList<T>(
  doctype: string,
  params?: ERPNextListParams
): Promise<T[]> {
  const query = new URLSearchParams()
  if (params?.fields) query.set('fields', JSON.stringify(params.fields))
  if (params?.filters) {
    const frappeFilters = Object.entries(params.filters).map(([key, value]) => [key, '=', value])
    query.set('filters', JSON.stringify(frappeFilters))
  }
  if (params?.order_by) query.set('order_by', params.order_by)
  if (params?.limit_page_length !== undefined)
    query.set('limit_page_length', String(params.limit_page_length))
  if (params?.limit_start !== undefined)
    query.set('limit_start', String(params.limit_start))

  const url = `${PROXY_BASE}/resource/${encodeURIComponent(doctype)}?${query.toString()}`
  const res = await fetch(url)
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Failed to list ${doctype}: ${res.status} ${errText}`)
  }
  const json: FrappeListResponse<T> = await res.json()
  return json.data
}

async function erpnextGet<T>(doctype: string, name: string): Promise<T> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`
  const res = await fetch(url)
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Failed to get ${doctype}/${name}: ${res.status} ${errText}`)
  }
  const json: FrappeDocResponse<T> = await res.json()
  return json.data
}

async function erpnextCreate<T>(doctype: string, data: Record<string, any>): Promise<T> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(doctype)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Failed to create ${doctype}: ${res.status} ${errText}`)
  }
  const json: FrappeDocResponse<T> = await res.json()
  return json.data
}

async function erpnextUpdate<T>(
  doctype: string,
  name: string,
  data: Record<string, any>
): Promise<T> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Failed to update ${doctype}/${name}: ${res.status} ${errText}`)
  }
  const json: FrappeDocResponse<T> = await res.json()
  return json.data
}

async function erpnextDelete(doctype: string, name: string): Promise<void> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`
  const res = await fetch(url, { method: 'DELETE' })
  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Failed to delete ${doctype}/${name}: ${res.status} ${errText}`)
  }
}

// ========================
// Whitelist method call helper
// ========================

async function callERPNextMethod<T>(
  method: string,
  params: Record<string, unknown>,
  httpMethod: 'GET' | 'POST' = 'GET'
): Promise<T> {
  let res: Response

  if (httpMethod === 'GET') {
    const query = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v))
    })
    res = await fetch(`${PROXY_BASE}/method/${method}?${query.toString()}`)
  } else {
    res = await fetch(`${PROXY_BASE}/method/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    })
  }

  if (!res.ok) {
    const errText = await res.text()
    throw new Error(`Method ${method} failed: ${res.status} ${errText}`)
  }

  const json = await res.json()
  // Frappe whitelist methods wrap response in `message`
  return (json.message ?? json.data ?? json) as T
}

// ========================
// ERPNext count helper
// ========================

async function erpnextCount(
  doctype: string,
  filters?: Record<string, any>
): Promise<number> {
  const query = new URLSearchParams()
  query.set('doctype', doctype)
  if (filters) {
    const frappeFilters = Object.entries(filters).map(([key, value]) => [key, '=', value])
    query.set('filters', JSON.stringify(frappeFilters))
  }
  const res = await fetch(`${PROXY_BASE}/method/frappe.client.get_count?${query.toString()}`)
  if (!res.ok) return 0
  const json = await res.json()
  return json.message ?? 0
}

// ========================
// Exported Project API
// ========================

export const erpnextProjectApi = {
  // --- REST CRUD via AppGeo Project (Frappe appgeo) ---
  list: (params?: ERPNextListParams) =>
    erpnextList<ERPNextProject>(PROJECT_DOCTYPE, {
      ...params,
      filters: { ...(params?.filters || {}), app_name: APP_NAME },
    }),

  get: (name: string) =>
    erpnextGet<ERPNextProject>(PROJECT_DOCTYPE, name),

  create: (data: CreateERPNextProjectPayload) =>
    erpnextCreate<ERPNextProject>(PROJECT_DOCTYPE, {
      ...normalizeProjectPayload(data),
      status: data.status || 'Open',
      app_name: APP_NAME,
    }),

  update: (name: string, data: UpdateERPNextProjectPayload) =>
    erpnextUpdate<ERPNextProject>(PROJECT_DOCTYPE, name, normalizeProjectPayload(data)),

  delete: (name: string) =>
    erpnextDelete(PROJECT_DOCTYPE, name),

  count: (filters?: Record<string, any>) =>
    erpnextCount(PROJECT_DOCTYPE, { ...(filters || {}), app_name: APP_NAME }),

  // --- Stub methods (không dùng BIMSpace/ERPNext nữa) ---
  getProjectDetail: (projectId: string) =>
    erpnextGet<ERPNextProjectDetail>(PROJECT_DOCTYPE, projectId),

  getUsersForProject: (_txt: string): Promise<any[]> =>
    Promise.resolve([]),

  setProjectStatus: (project: string, status: string) =>
    erpnextUpdate<ERPNextProject>(PROJECT_DOCTYPE, project, { status }),

  duplicateProject: (_prevDoc: ERPNextProject, _projectName: string): Promise<ERPNextProject> =>
    Promise.reject(new Error('duplicateProject không hỗ trợ trong AppGeo Project')),

  getCostCenter: (_project: string): Promise<string> =>
    Promise.resolve(''),
}

// ========================
// Exported Task API
// ========================

export const erpnextTaskApi = {
  // --- REST CRUD ---
  list: (params?: ERPNextListParams) =>
    erpnextList<ERPNextTask>('Task', params),

  get: (name: string) =>
    erpnextGet<ERPNextTask>('Task', name),

  create: (data: CreateERPNextTaskPayload) =>
    erpnextCreate<ERPNextTask>('Task', data),

  update: (name: string, data: UpdateERPNextTaskPayload) =>
    erpnextUpdate<ERPNextTask>('Task', name, data),

  delete: (name: string) =>
    erpnextDelete('Task', name),

  count: (filters?: Record<string, any>) =>
    erpnextCount('Task', filters),

  // --- Whitelist methods ---

  /** Get task tree children for tree view */
  getChildren: (params: {
    doctype?: string
    parent?: string
    task?: string
    project?: string
    is_root?: boolean
  }) =>
    callERPNextMethod<ERPNextTask[]>(
      'erpnext.projects.doctype.task.task.get_children',
      { doctype: 'Task', ...params }
    ),

  /** Bulk status update for multiple tasks */
  setMultipleStatus: (names: string[], status: string) =>
    callERPNextMethod<void>(
      'erpnext.projects.doctype.task.task.set_multiple_status',
      { names: JSON.stringify(names), status },
      'POST'
    ),

  /** Create timesheet from task */
  makeTimesheet: (sourceName: string) =>
    callERPNextMethod<any>(
      'erpnext.projects.doctype.task.task.make_timesheet',
      { source_name: sourceName },
      'POST'
    ),

  /** Add multiple tasks at once */
  addMultipleTasks: (data: CreateERPNextTaskPayload[], parent?: string) =>
    callERPNextMethod<void>(
      'erpnext.projects.doctype.task.task.add_multiple_tasks',
      { data: JSON.stringify(data), parent },
      'POST'
    ),
}
