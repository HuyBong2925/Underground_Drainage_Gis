import { CATEGORY_CONFIGS } from './categoryConfig'

export type PageMeta = {
  title: string
  description?: string
}

// Top-level + section route → page meta
const ROUTE_META: Record<string, PageMeta> = {
  '/': { title: 'Tổng quan', description: 'Bảng điều khiển hệ thống quản lý đèn chiếu sáng' },
  '/my-tasks': { title: 'Công việc của tôi', description: 'Danh sách công việc được giao cho bạn' },
  '/notifications': { title: 'Thông báo', description: 'Tất cả thông báo trong hệ thống' },
  '/maps': { title: 'Bản đồ GIS', description: 'Hiển thị tài sản đèn đường trên bản đồ' },

  // Streetlight assets
  '/streetlight_management': { title: 'Danh sách đèn', description: 'Quản lý tài sản đèn đường' },
  '/types': { title: 'Loại đèn', description: 'Cấu hình các loại đèn đường' },

  // Incidents
  '/incidents': { title: 'Danh sách sự cố', description: 'Theo dõi và xử lý sự cố đèn đường' },
  '/incidents/create': { title: 'Báo cáo sự cố mới', description: 'Tạo phiếu báo cáo sự cố' },

  // Inspections
  '/inspections': { title: 'Phiếu kiểm tra', description: 'Quản lý các phiếu kiểm tra kỹ thuật' },
  '/inspections/create': { title: 'Tạo phiếu kiểm tra', description: 'Thêm phiếu kiểm tra kỹ thuật mới' },

  // Plans
  '/plans': { title: 'Danh sách kế hoạch', description: 'Kế hoạch bảo trì đèn đường' },
  '/plans/create': { title: 'Tạo kế hoạch', description: 'Thêm kế hoạch bảo trì mới' },

  // Work orders / logs
  '/work-orders': { title: 'Phiếu công việc', description: 'Quản lý lệnh thi công' },
  '/work-orders/create': { title: 'Tạo phiếu công việc', description: 'Thêm phiếu công việc mới' },
  '/work-logs': { title: 'Nhật ký thi công', description: 'Lịch sử thi công của các đơn vị' },
  '/work-logs/create': { title: 'Tạo nhật ký', description: 'Thêm bản ghi nhật ký thi công' },

  // Acceptances
  '/acceptances': { title: 'Biên bản nghiệm thu', description: 'Quản lý biên bản nghiệm thu công việc' },
  '/acceptances/create': { title: 'Tạo biên bản nghiệm thu', description: 'Thêm biên bản nghiệm thu mới' },

  // Org & Geo
  '/areas': { title: 'Khu vực', description: 'Quản lý các khu vực địa lý' },
  '/areas/create': { title: 'Tạo khu vực', description: 'Thêm khu vực mới' },
  '/routes': { title: 'Tuyến đường', description: 'Quản lý các tuyến đường' },
  '/routes/create': { title: 'Tạo tuyến đường', description: 'Thêm tuyến đường mới' },
  '/units': { title: 'Đơn vị tham gia', description: 'Quản lý đơn vị thi công, bảo trì' },
  '/units/create': { title: 'Tạo đơn vị', description: 'Thêm đơn vị mới' },

  // Species (loại đèn chi tiết)
  '/species': { title: 'Chủng loại', description: 'Quản lý chủng loại' },
  '/species/create': { title: 'Tạo chủng loại', description: 'Thêm chủng loại mới' },

  // Types
  '/types/create': { title: 'Tạo loại đèn', description: 'Thêm loại đèn mới' },

  // Media & Attachments
  '/media': { title: 'Thư viện media', description: 'Quản lý ảnh, video, tài liệu' },
  '/attachments': { title: 'Tài liệu đính kèm', description: 'Danh sách tài liệu đính kèm' },

  // Projects
  '/projects': { title: 'Dự án', description: 'Danh sách dự án' },
  '/projects/new': { title: 'Tạo dự án mới', description: 'Thêm dự án mới' },
  '/project-drafts': { title: 'Dự thảo dự án', description: 'Quản lý dự thảo dự án' },
  '/project-drafts/create': { title: 'Tạo dự thảo', description: 'Thêm dự thảo dự án mới' },
  '/project-changes': { title: 'Thay đổi dự án', description: 'Theo dõi các thay đổi dự án' },

  // Reports
  '/reports': { title: 'Báo cáo & Thống kê', description: 'Tổng hợp báo cáo hệ thống' },
  '/reports/areas': { title: 'Báo cáo theo khu vực', description: 'Thống kê theo khu vực địa lý' },
  '/reports/incidents': { title: 'Báo cáo sự cố', description: 'Thống kê sự cố đèn đường' },
  '/reports/plans': { title: 'Báo cáo kế hoạch', description: 'Thống kê kế hoạch bảo trì' },
  '/reports/work-orders': { title: 'Báo cáo công việc', description: 'Thống kê phiếu công việc' },
  '/reports/units': { title: 'Hiệu suất đơn vị', description: 'Đánh giá hiệu suất các đơn vị' },
  '/reports/species': { title: 'Báo cáo loại đèn', description: 'Thống kê theo loại đèn' },
  '/reports/periodic': { title: 'Báo cáo định kỳ', description: 'Báo cáo tổng hợp theo kỳ' },

  // Admin
  '/admin/users': {
    title: 'Quản trị Người dùng & Phân quyền',
    description: 'Quản lý người dùng, gán quyền truy cập module đèn đường',
  },

  // Other
  '/tree_management': { title: 'Quản lý cây xanh', description: 'Tài sản cây xanh' },
}

const stripLeading = (p: string) => (p.endsWith('/') && p !== '/' ? p.slice(0, -1) : p)

export const getPageMeta = (pathname: string): PageMeta => {
  const path = stripLeading(pathname)

  // Exact match
  if (ROUTE_META[path]) return ROUTE_META[path]

  // Category slug
  const catMatch = path.match(/^\/categories\/([^/]+)/)
  if (catMatch) {
    const slug = catMatch[1]
    const cfg = CATEGORY_CONFIGS[slug]
    if (cfg) return { title: cfg.title, description: `Danh mục: ${cfg.title.toLowerCase()}` }
    return { title: 'Danh mục', description: 'Quản lý danh mục hệ thống' }
  }

  // Detail pages: /<section>/[id] — show parent section title with "Chi tiết"
  const detailMatch = path.match(/^(\/[^/]+(?:\/[^/]+)?)\/[^/]+$/)
  if (detailMatch) {
    const parent = detailMatch[1]
    if (ROUTE_META[parent]) {
      return { title: `Chi tiết · ${ROUTE_META[parent].title}`, description: ROUTE_META[parent].description }
    }
  }

  // Fallback: title from last segment
  const segments = path.split('/').filter(Boolean)
  if (segments.length === 0) return { title: 'Tổng quan' }
  const last = segments[segments.length - 1]
  return { title: last.charAt(0).toUpperCase() + last.slice(1).replace(/-/g, ' ') }
}
