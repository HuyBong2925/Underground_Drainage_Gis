// ========================
// ERPNext Project & Task API Service
// All requests go through /api/erpnext/ proxy (handles session cookie + CSRF)
// REST CRUD: response in `data` key
// Whitelist methods: response in `message` key
// ========================

import type {
  ERPNextProject,
  ERPNextProjectDetail,
  ERPNextTask,
  ProjectType,
  CreateERPNextProjectPayload,
  UpdateERPNextProjectPayload,
  CreateERPNextTaskPayload,
  UpdateERPNextTaskPayload,
  ERPNextListParams,
} from '../types/erpnextProject'
import type { FrappeListResponse, FrappeDocResponse } from '@/models/frappe-response'

// Dùng proxy nội bộ /api/erpnext/* để forward session cookie
const PROXY_BASE = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/erpnext'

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
// Project Type helpers
// ========================

async function ensureProjectType(projectTypeName: string): Promise<void> {
  const url = `${PROXY_BASE}/resource/Project%20Type/${encodeURIComponent(projectTypeName)}`
  const checkRes = await fetch(url)
  if (checkRes.ok) return

  const createRes = await fetch(`${PROXY_BASE}/resource/Project%20Type`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ project_type: projectTypeName, description: projectTypeName }),
  })

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '')
    if (errText.includes('DuplicateEntryError') || errText.includes('already exists')) {
      return
    }
    throw new Error(`Failed to create Project Type "${projectTypeName}": ${createRes.status} ${errText}`)
  }
}

// ========================
// Exported Project API
// ========================

export const erpnextProjectApi = {
  // --- REST CRUD ---
  list: (params?: ERPNextListParams) =>
    erpnextList<ERPNextProject>('Project', params),

  get: (name: string) =>
    erpnextGet<ERPNextProject>('Project', name),

  create: async (data: CreateERPNextProjectPayload) => {
    const cleaned = Object.fromEntries(
      Object.entries(data).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    )
    if (!cleaned.company) {
      cleaned.company = await erpnextProjectApi.resolveCompany()
    }
    if (cleaned.project_type) {
      await ensureProjectType(cleaned.project_type as string)
    }
    return erpnextCreate<ERPNextProject>('Project', cleaned)
  },

  update: async (name: string, data: UpdateERPNextProjectPayload | CreateERPNextProjectPayload) => {
    const { owner, creation, modified, ...safeData } = data as Record<string, any>
    if (!safeData.company) {
      safeData.company = await erpnextProjectApi.resolveCompany()
    }
    return erpnextUpdate<ERPNextProject>('Project', name, safeData)
  },

  delete: (name: string) =>
    erpnextDelete('Project', name),

  count: (filters?: Record<string, any>) =>
    erpnextCount('Project', filters),

  // --- Whitelist methods ---

  /** BIMSpace: get project detail with resolved link field display values */
  getProjectDetail: (projectId: string) =>
    callERPNextMethod<ERPNextProjectDetail>(
      'bimspace.project.api.project.get_project_detail',
      { project_id: projectId }
    ),

  /** BIMSpace: get project type catalog */
  getProjectTypes: () =>
    callERPNextMethod<ProjectType[]>(
      'bimspace.project.api.project.get_project_types',
      {}
    ),

  /** ERPNext core: search users for project assignment (autocomplete) */
  getUsersForProject: (txt: string, filters?: Record<string, any>) =>
    callERPNextMethod<any[]>(
      'erpnext.projects.doctype.project.project.get_users_for_project',
      {
        doctype: 'Project',
        txt,
        searchfield: 'full_name',
        start: 0,
        page_len: 20,
        filters: filters ? JSON.stringify(filters) : undefined,
      }
    ),

  /** Frappe: search users by name/email from User doctype */
  getUsers: (search?: string) => {
    const params: ERPNextListParams = {
      fields: ['name', 'full_name', 'email', 'user_image'],
      filters: { enabled: 1 },
      order_by: 'full_name asc',
      limit_page_length: 50,
    };
    if (search && search.trim()) {
      // Add search via custom query param — use erpnextList with or_filters via URL
      return erpnextList<any>('User', {
        ...params,
        filters: { enabled: 1 },
      }).then((users: any[]) =>
        users.filter(
          (u: any) =>
            (u.full_name || '').toLowerCase().includes(search.toLowerCase()) ||
            (u.name || '').toLowerCase().includes(search.toLowerCase())
        )
      );
    }
    return erpnextList<any>('User', params);
  },

  /** ERPNext core: set project status (only accepts Completed | Cancelled) */
  setProjectStatus: (project: string, status: 'Completed' | 'Cancelled') =>
    callERPNextMethod<void>(
      'erpnext.projects.doctype.project.project.set_project_status',
      { project, status },
      'POST'
    ),

  /** ERPNext core: duplicate project with tasks */
  duplicateProject: (prevDoc: ERPNextProject, projectName: string) =>
    callERPNextMethod<ERPNextProject>(
      'erpnext.projects.doctype.project.project.create_duplicate_project',
      { prev_doc: JSON.stringify(prevDoc), project_name: projectName },
      'POST'
    ),

  /** ERPNext core: get cost center name for project */
  getCostCenter: (project: string) =>
    callERPNextMethod<string>(
      'erpnext.projects.doctype.project.project.get_cost_center_name',
      { project }
    ),

  /** Frappe: get default company by listing the first Company record */
  getDefaultCompany: async (): Promise<string> => {
    try {
      const companies = await erpnextList<{ name: string }>('Company', {
        fields: ['name'],
        limit_page_length: 1,
        order_by: 'creation asc',
      })
      return companies[0]?.name ?? ''
    } catch {
      return ''
    }
  },

  /** Resolve a usable company name */
  resolveCompany: async (): Promise<string> => {
    return erpnextProjectApi.getDefaultCompany()
  },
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
