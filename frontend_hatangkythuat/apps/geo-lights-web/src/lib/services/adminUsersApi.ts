// User & Role admin API client
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || ''

export type AdminUser = {
  name: string
  full_name?: string
  email?: string
  enabled: 0 | 1
  user_type?: string
  mobile_no?: string
  phone?: string
  roles: string[]              // chỉ chứa Streetlight roles của user
  other_roles_count?: number   // số role khác (system / custom) - chỉ hiển thị, không sửa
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
  listRoles: () => callMethod<RoleMetadata>('appgeo.streetlight_management.api.users.list_roles'),
  listUsers: (params?: { search?: string; role?: string; limit?: number; offset?: number; only_enabled?: 0 | 1; streetlight_only?: 0 | 1 }) =>
    callMethod<{ data: AdminUser[]; total: number }>(
      'appgeo.streetlight_management.api.users.list_users',
      { streetlight_only: 1, ...(params || {}) },
    ),
  getUser: (name: string) => callMethod<AdminUser>('appgeo.streetlight_management.api.users.get_user', { name }),
  setRoles: (user_email: string, roles: string[]) =>
    callMethod('appgeo.streetlight_management.api.users.set_user_roles', { user_email, roles }, 'POST'),
  setEnabled: (user_email: string, enabled: 0 | 1) =>
    callMethod('appgeo.streetlight_management.api.users.set_user_enabled', { user_email, enabled }, 'POST'),
  createUser: (params: {
    email: string
    full_name?: string
    first_name?: string
    last_name?: string
    mobile_no?: string
    password?: string
    roles?: string[]
  }) => callMethod('appgeo.streetlight_management.api.users.create_user', params, 'POST'),
  resetPassword: (user_email: string, new_password: string) =>
    callMethod('appgeo.streetlight_management.api.users.reset_password', { user_email, new_password }, 'POST'),
}

// Fallback labels for offline / pre-load. Source of truth is the backend (list_roles API).
export const ROLE_LABEL: Record<string, string> = {
  'Streetlight Admin': 'Tổng quản trị hệ thống',
  'Streetlight Asset Admin': 'Quản trị Đèn đường',
  'Streetlight Incident Admin': 'Quản trị Sự cố / Phản ánh',
  'Streetlight Inspection Admin': 'Quản trị Kiểm tra',
  'Streetlight Plan Admin': 'Quản trị Kế hoạch',
  'Streetlight Work Order Admin': 'Quản trị Thi công',
  'Streetlight Acceptance Admin': 'Quản trị Nghiệm thu',
  'Streetlight Org Admin': 'Quản trị Tổ chức / Địa lý',
  'Streetlight Reports Admin': 'Quản trị Báo cáo',
  'Streetlight Manager': 'Quản lý / Giám sát',
  'Streetlight Dispatcher': 'Điều phối công việc',
  'Streetlight Inspector': 'Cán bộ kiểm tra',
  'Streetlight Operator': 'Thợ thi công',
  'Streetlight Acceptance Officer': 'Cán bộ nghiệm thu',
  'Streetlight Viewer': 'Chỉ xem (read-only)',
  'Streetlight Citizen': 'Người dân (phản ánh)',
}

export const ROLE_DESCRIPTION: Record<string, string> = {
  'Streetlight Admin': 'Toàn quyền hệ thống đèn đường, gán quyền cho user khác',
  'Streetlight Asset Admin': 'Chỉ thấy & quản lý cụm Tài sản đèn đường (danh sách + loại đèn)',
  'Streetlight Incident Admin': 'Chỉ thấy & quản lý cụm Sự cố / Phản ánh (gồm danh mục)',
  'Streetlight Inspection Admin': 'Chỉ thấy & quản lý cụm Kiểm tra kỹ thuật (gồm danh mục)',
  'Streetlight Plan Admin': 'Chỉ thấy & quản lý cụm Kế hoạch bảo trì (gồm danh mục)',
  'Streetlight Work Order Admin': 'Chỉ thấy & quản lý cụm Thi công / Phiếu CV (gồm danh mục)',
  'Streetlight Acceptance Admin': 'Chỉ thấy & quản lý cụm Nghiệm thu (gồm danh mục)',
  'Streetlight Org Admin': 'Quản lý khu vực, tuyến đường, đơn vị tham gia',
  'Streetlight Reports Admin': 'Xem & xuất báo cáo phân tích',
  'Streetlight Manager': 'Vai trò quản lý: nhiều cụm (plans, reports, categories, đóng sự cố)',
  'Streetlight Dispatcher': 'Vai trò điều phối: giao việc, đóng sự cố',
  'Streetlight Inspector': 'Vai trò kiểm tra: lập phiếu kiểm tra, báo cáo sự cố',
  'Streetlight Operator': 'Vai trò thi công: nhận việc, nộp kết quả',
  'Streetlight Acceptance Officer': 'Vai trò nghiệm thu: lập biên bản nghiệm thu',
  'Streetlight Viewer': 'Xem toàn bộ dữ liệu nhưng không sửa/tạo',
  'Streetlight Citizen': 'Chỉ truy cập form phản ánh sự cố',
}

// Permission key → Vietnamese label (for showing what a role grants)
export const PERMISSION_LABEL: Record<string, string> = {
  'admin:users': 'Quản lý người dùng',
  'lights:view': 'Xem đèn đường',
  'lights:edit': 'Thêm/sửa đèn',
  'lights:type': 'Quản lý loại đèn',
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
