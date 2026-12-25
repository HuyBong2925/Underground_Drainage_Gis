const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type AdminUser = {
  name: string
  full_name?: string
  email?: string
  enabled: 0 | 1
  user_type?: string
  mobile_no?: string
  phone?: string
  roles: string[]
  other_roles_count?: number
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
  if (!res.ok) throw new Error(data?.message || data?.exception || `Request failed: ${method}`)
  return (data?.message ?? data) as T
}

export type RoleMetadata = {
  roles: string[]
  labels: Record<string, string>
  descriptions: Record<string, string>
  permissions: Record<string, string[]>
  permission_keys: string[]
}

export const adminUsersApi = {
  listRoles: () => callMethod<RoleMetadata>('appgeo.tree_management.api.users.list_roles'),
  listUsers: (params?: { search?: string; role?: string; limit?: number; offset?: number; only_enabled?: 0 | 1; green_tree_only?: 0 | 1 }) =>
    callMethod<{ data: AdminUser[]; total: number }>(
      'appgeo.tree_management.api.users.list_users',
      { green_tree_only: 1, ...(params || {}) },
    ),
  getUser: (name: string) => callMethod<AdminUser>('appgeo.tree_management.api.users.get_user', { name }),
  setRoles: (user_email: string, roles: string[]) =>
    callMethod('appgeo.tree_management.api.users.set_user_roles', { user_email, roles }, 'POST'),
  setEnabled: (user_email: string, enabled: 0 | 1) =>
    callMethod('appgeo.tree_management.api.users.set_user_enabled', { user_email, enabled }, 'POST'),
  createUser: (params: {
    email: string
    full_name?: string
    first_name?: string
    last_name?: string
    mobile_no?: string
    password?: string
    roles?: string[]
  }) => callMethod('appgeo.tree_management.api.users.create_user', params, 'POST'),
  resetPassword: (user_email: string, new_password: string) =>
    callMethod('appgeo.tree_management.api.users.reset_password', { user_email, new_password }, 'POST'),
}

export const ROLE_LABEL: Record<string, string> = {
  'Green Tree Admin': 'Tổng quản trị hệ thống',
  'Green Tree Asset Admin': 'Quản trị Cây xanh',
  'Green Tree Incident Admin': 'Quản trị Sự cố / Phản ánh',
  'Green Tree Inspection Admin': 'Quản trị Kiểm tra',
  'Green Tree Plan Admin': 'Quản trị Kế hoạch',
  'Green Tree Work Order Admin': 'Quản trị Thi công',
  'Green Tree Acceptance Admin': 'Quản trị Nghiệm thu',
  'Green Tree Org Admin': 'Quản trị Tổ chức / Địa lý',
  'Green Tree Reports Admin': 'Quản trị Báo cáo',
  'Green Tree Manager': 'Quản lý / Giám sát',
  'Green Tree Dispatcher': 'Điều phối công việc',
  'Green Tree Inspector': 'Cán bộ kiểm tra',
  'Green Tree Operator': 'Thợ thi công',
  'Green Tree Acceptance Officer': 'Cán bộ nghiệm thu',
  'Green Tree Viewer': 'Chỉ xem (read-only)',
  'Green Tree Citizen': 'Người dân (phản ánh)',
}

export const ROLE_DESCRIPTION: Record<string, string> = {
  'Green Tree Admin': 'Toàn quyền hệ thống cây xanh, gán quyền cho user khác',
  'Green Tree Asset Admin': 'Chỉ thấy & quản lý cụm Tài sản cây xanh (danh sách + loài cây)',
  'Green Tree Incident Admin': 'Chỉ thấy & quản lý cụm Sự cố / Phản ánh (gồm danh mục)',
  'Green Tree Inspection Admin': 'Chỉ thấy & quản lý cụm Kiểm tra cây (gồm danh mục)',
  'Green Tree Plan Admin': 'Chỉ thấy & quản lý cụm Kế hoạch chăm sóc (gồm danh mục)',
  'Green Tree Work Order Admin': 'Chỉ thấy & quản lý cụm Thi công / Phiếu CV (gồm danh mục)',
  'Green Tree Acceptance Admin': 'Chỉ thấy & quản lý cụm Nghiệm thu (gồm danh mục)',
  'Green Tree Org Admin': 'Quản lý khu vực, tuyến đường, đơn vị tham gia',
  'Green Tree Reports Admin': 'Xem & xuất các báo cáo phân tích',
  'Green Tree Manager': 'Vai trò quản lý: nhiều cụm (plans, reports, categories, đóng sự cố)',
  'Green Tree Dispatcher': 'Vai trò điều phối: giao việc, đóng sự cố',
  'Green Tree Inspector': 'Vai trò kiểm tra: lập phiếu kiểm tra, báo cáo sự cố',
  'Green Tree Operator': 'Vai trò thi công: nhận việc, nộp kết quả',
  'Green Tree Acceptance Officer': 'Vai trò nghiệm thu: lập biên bản nghiệm thu',
  'Green Tree Viewer': 'Xem toàn bộ dữ liệu nhưng không sửa/tạo',
  'Green Tree Citizen': 'Chỉ truy cập form phản ánh sự cố',
}

export const PERMISSION_LABEL: Record<string, string> = {
  'admin:users': 'Quản lý người dùng',
  'trees:view': 'Xem cây xanh',
  'trees:edit': 'Thêm/sửa cây',
  'trees:species': 'Quản lý loài cây',
  'map:view': 'Xem bản đồ',
  'incidents:view': 'Xem sự cố',
  'incidents:report': 'Tạo sự cố',
  'incidents:manage': 'Giao/đóng sự cố',
  'categories:incident': 'Danh mục sự cố',
  'inspections:view': 'Xem kiểm tra',
  'inspections:create': 'Tạo phiếu kiểm tra',
  'categories:inspection': 'Danh mục kiểm tra',
  'plans:view': 'Xem kế hoạch',
  'plans:manage': 'Tạo/duyệt kế hoạch',
  'categories:plan': 'Danh mục kế hoạch',
  'work_orders:view': 'Xem phiếu CV',
  'work_orders:assign': 'Giao phiếu CV',
  'work_orders:execute': 'Thi công nộp kết quả',
  'categories:work': 'Danh mục công việc',
  'acceptances:view': 'Xem nghiệm thu',
  'acceptances:create': 'Lập biên bản nghiệm thu',
  'categories:acceptance': 'Danh mục nghiệm thu',
  'org:view': 'Xem tổ chức/địa lý',
  'org:edit': 'Sửa tổ chức/địa lý',
  'media:view': 'Thư viện media',
  'reports:view': 'Xem báo cáo',
  'tasks:my': 'Công việc của tôi',
}
