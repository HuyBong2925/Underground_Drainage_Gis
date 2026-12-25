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
  default_unit?: string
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
  listRoles: () => callMethod<RoleMetadata>('appgeo.underground_infrastructure.api.users.list_roles'),
  listUsers: (params?: { search?: string; role?: string; limit?: number; offset?: number; only_enabled?: 0 | 1; drainage_only?: 0 | 1 }) =>
    callMethod<{ data: AdminUser[]; total: number }>(
      'appgeo.underground_infrastructure.api.users.list_users',
      { drainage_only: 1, ...(params || {}) },
    ),
  getUser: (name: string) => callMethod<AdminUser>('appgeo.underground_infrastructure.api.users.get_user', { name }),
  setRoles: (user_email: string, roles: string[]) =>
    callMethod('appgeo.underground_infrastructure.api.users.set_user_roles', { user_email, roles }, 'POST'),
  setEnabled: (user_email: string, enabled: 0 | 1) =>
    callMethod('appgeo.underground_infrastructure.api.users.set_user_enabled', { user_email, enabled }, 'POST'),
  createUser: (params: {
    email: string
    full_name?: string
    first_name?: string
    last_name?: string
    mobile_no?: string
    password?: string
    roles?: string[]
  }) => callMethod('appgeo.underground_infrastructure.api.users.create_user', params, 'POST'),
  resetPassword: (user_email: string, new_password: string) =>
    callMethod('appgeo.underground_infrastructure.api.users.reset_password', { user_email, new_password }, 'POST'),
}

export const ROLE_LABEL: Record<string, string> = {
  'App Super Admin': 'Tổng quản trị hệ thống',
  'Infrastructure Viewer': 'Ban Lãnh đạo (Chỉ xem)',
  'Drainage Manager': 'Quản lý Thoát nước',
  'Drainage Operator': 'Thợ thi công Thoát nước',
  'Drainage Acceptance Officer': 'Cán bộ nghiệm thu Thoát nước',
  'Drainage Viewer': 'Chỉ xem Thoát nước (read-only)',
  'Water Supply Manager': 'Quản lý Cấp nước',
  'Water Supply Operator': 'Thợ thi công Cấp nước',
  'Water Supply Acceptance Officer': 'Cán bộ nghiệm thu Cấp nước',
  'Water Supply Viewer': 'Chỉ xem Cấp nước (read-only)',
}

export const ROLE_DESCRIPTION: Record<string, string> = {
  'App Super Admin': 'Toàn quyền toàn bộ hệ thống (cả Thoát nước & Cấp nước), quản lý người dùng và gán vai trò',
  'Infrastructure Viewer': 'Ban Lãnh đạo: Chỉ xem toàn bộ dữ liệu, bản đồ, báo cáo của cả 2 phân hệ (Thoát nước & Cấp nước)',
  'Drainage Manager': 'Toàn quyền quản lý phân hệ Thoát nước (tài sản, kế hoạch, giao việc, sự cố và nghiệm thu)',
  'Drainage Operator': 'Kỹ thuật viên đi hiện trường: lập phiếu kiểm tra, báo cáo sự cố, thực hiện thi công sửa chữa',
  'Drainage Acceptance Officer': 'Cán bộ kiểm định: xem công việc thi công và thực hiện lập biên bản nghiệm thu',
  'Drainage Viewer': 'Xem toàn bộ dữ liệu phân hệ Thoát nước nhưng không thể tạo mới/chỉnh sửa',
  'Water Supply Manager': 'Toàn quyền quản lý phân hệ Cấp nước (tài sản, kế hoạch, giao việc, sự cố và nghiệm thu)',
  'Water Supply Operator': 'Kỹ thuật viên đi hiện trường cấp nước: lập phiếu kiểm tra, báo cáo sự cố, thực hiện thi công sửa chữa',
  'Water Supply Acceptance Officer': 'Cán bộ kiểm định cấp nước: xem công việc thi công và thực hiện lập biên bản nghiệm thu',
  'Water Supply Viewer': 'Xem toàn bộ dữ liệu phân hệ Cấp nước nhưng không thể tạo mới/chỉnh sửa',
}

export const PERMISSION_LABEL: Record<string, string> = {
  'admin:users': 'Quản lý người dùng',
  'drainage:view': 'Xem thoát nước',
  'drainage:edit': 'Thêm/sửa thoát nước',
  'drainage:specs': 'Thông số kỹ thuật',
  'water_supply:view': 'Xem cấp nước',
  'water_supply:edit': 'Thêm/sửa cấp nước',
  'water_supply:specs': 'Thông số kỹ thuật (cấp nước)',
  'electric_cable:view': 'Xem cáp điện ngầm',
  'electric_cable:edit': 'Thêm/sửa cáp điện ngầm',
  'electric_cable:specs': 'Thông số kỹ thuật (cáp điện)',
  'telecom_cable:view': 'Xem cáp viễn thông',
  'telecom_cable:edit': 'Thêm/sửa cáp viễn thông',
  'telecom_cable:specs': 'Thông số kỹ thuật (cáp viễn thông)',
  'projects:view': 'Xem dự án',
  'projects:manage': 'Quản lý dự án',
  'map:view': 'Xem bản đồ',
  'incidents:view': 'Xem sự cố',
  'incidents:report': 'Tạo sự cố',
  'incidents:manage': 'Giao/đóng sự cố',
  'categories:incident': 'Danh mục sự cố',
  'inspections:view': 'Xem kiểm tra',
  'inspections:create': 'Tạo phiếu kiểm tra',
  'categories:inspection': 'Danh mục kiểm tra',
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
