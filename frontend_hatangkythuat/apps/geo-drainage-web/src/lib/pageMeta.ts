import { CATEGORY_CONFIGS } from './categoryConfig'

export type PageMeta = {
  title: string
  description?: string
}

// Top-level + section route → page meta
const ROUTE_META: Record<string, PageMeta> = {
  '/': { title: 'Tổng quan', description: 'Bảng điều khiển hệ thống quản lý hạ tầng kỹ thuật' },
  '/my-tasks': { title: 'Công việc của tôi', description: 'Danh sách công việc được giao cho bạn' },
  '/my-profile': { title: 'Hồ sơ của tôi', description: 'Thông tin tài khoản đăng nhập' },
  '/maps': { title: 'Bản đồ GIS', description: 'Hiển thị tài sản hạ tầng trên bản đồ' },

  // Admin
  '/admin/users': {
    title: 'Quản trị Người dùng & Phân quyền',
    description: 'Quản lý người dùng, gán quyền truy cập hệ thống',
  },

  // Drainage assets
  '/drainage-management': { title: 'Quản lý thoát nước', description: 'Quản lý tài sản hệ thống thoát nước' },
  '/drainage-management/create': { title: 'Thêm mới', description: 'Thêm mới tài sản thoát nước' },
  '/drainage-management/edit': { title: 'Chỉnh sửa tài sản', description: 'Chỉnh sửa tài sản thoát nước' },
  '/directories': { title: 'Lớp thoát nước', description: 'Cấu hình lớp thông tin thoát nước đồng bộ từ Server Bản đồ GIS' },

  // Water supply assets
  '/water-management': { title: 'Quản lý cấp nước', description: 'Quản lý tài sản hệ thống cấp nước' },
  '/water-management/create': { title: 'Thêm mới', description: 'Thêm mới tài sản cấp nước' },
  '/water-management/edit': { title: 'Chỉnh sửa tài sản', description: 'Chỉnh sửa tài sản cấp nước' },
  '/water-directories': { title: 'Lớp cấp nước', description: 'Cấu hình lớp thông tin cấp nước đồng bộ từ Server Bản đồ GIS' },

  // Incidents
  '/incidents': { title: 'Danh sách sự cố', description: 'Theo dõi và xử lý sự cố hạ tầng' },
  '/incidents/create': { title: 'Thêm mới', description: 'Tạo phiếu báo cáo sự cố' },

  // Inspections
  '/inspections': { title: 'Phiếu kiểm tra', description: 'Quản lý các phiếu kiểm tra kỹ thuật' },
  '/inspections/create': { title: 'Thêm mới', description: 'Thêm phiếu kiểm tra kỹ thuật mới' },

  // Pump logs
  '/pump-logs': { title: 'Nhật ký bơm', description: 'Theo dõi hoạt động trạm bơm' },
  '/pump-logs/create': { title: 'Thêm mới', description: 'Thêm bản ghi nhật ký bơm mới' },

  // Work orders / logs
  '/work-orders': { title: 'Phiếu công việc', description: 'Quản lý lệnh thi công' },
  '/work-orders/create': { title: 'Thêm mới', description: 'Thêm phiếu công việc mới' },
  '/work-orders/create-from-source': { title: 'Tạo từ sự cố/kiểm tra', description: 'Tạo phiếu công việc từ sự cố hoặc phiếu kiểm tra' },
  '/work-logs': { title: 'Nhật ký thi công', description: 'Lịch sử thi công của các đơn vị' },
  '/work-logs/create': { title: 'Thêm mới', description: 'Thêm bản ghi nhật ký thi công' },

  // Acceptances
  '/acceptances': { title: 'Biên bản nghiệm thu', description: 'Quản lý biên bản nghiệm thu công việc' },
  '/acceptances/create': { title: 'Thêm mới', description: 'Thêm biên bản nghiệm thu mới' },

  // Org & Geo
  '/areas': { title: 'Khu vực', description: 'Quản lý các khu vực địa lý' },
  '/areas/create': { title: 'Thêm mới', description: 'Thêm khu vực mới' },
  '/routes': { title: 'Tuyến đường', description: 'Quản lý các tuyến đường' },
  '/routes/create': { title: 'Thêm mới', description: 'Thêm tuyến đường mới' },
  '/units': { title: 'Đơn vị tham gia', description: 'Quản lý đơn vị thi công, bảo trì' },
  '/units/create': { title: 'Thêm mới', description: 'Thêm đơn vị mới' },

  // Asset specs
  '/asset-specs': { title: 'Thông số kỹ thuật', description: 'Quản lý thông số kỹ thuật tài sản' },
  '/asset-specs/create': { title: 'Thêm mới', description: 'Thêm thông số kỹ thuật mới' },
  '/water-asset-specs': { title: 'Thông số kỹ thuật cấp nước', description: 'Quản lý thông số kỹ thuật tài sản cấp nước' },
  '/water-asset-specs/create': { title: 'Thêm mới', description: 'Thêm thông số kỹ thuật mới' },

  // Catchment zones
  '/catchment-zones': { title: 'Quản lý lưu vực', description: 'Quản lý các lưu vực' },
  '/catchment-zones/create': { title: 'Thêm mới', description: 'Thêm lưu vực mới' },

  // Subzones
  '/subzones': { title: 'Tiểu lưu vực', description: 'Quản lý các tiểu lưu vực' },
  '/subzones/create': { title: 'Thêm mới', description: 'Thêm tiểu lưu vực mới' },

  // Flood events
  '/flood-events': { title: 'Sự kiện ngập', description: 'Theo dõi các sự kiện ngập úng' },
  '/flood-events/create': { title: 'Thêm mới', description: 'Thêm sự kiện ngập mới' },

  // Media & Attachments
  '/media': { title: 'Thư viện media', description: 'Quản lý ảnh, video, tài liệu' },
  '/attachments': { title: 'Tài liệu đính kèm', description: 'Danh sách tài liệu đính kèm' },

  // Projects
  '/projects': { title: 'Dự án', description: 'Danh sách dự án' },
  '/projects/new': { title: 'Thêm mới', description: 'Thêm dự án mới' },
  '/project-drafts': { title: 'Dự thảo dự án', description: 'Quản lý dự thảo dự án' },
  '/project-drafts/create': { title: 'Thêm mới', description: 'Thêm dự thảo dự án mới' },
  '/project-changes': { title: 'Thay đổi dự án', description: 'Theo dõi các thay đổi dự án' },

  // Reports
  '/reports': { title: 'Báo cáo & Thống kê', description: 'Tổng hợp báo cáo hệ thống' },
  '/reports/asset-subtypes': { title: 'Báo cáo theo loại tài sản', description: 'Thống kê theo loại tài sản' },
  '/reports/areas': { title: 'Báo cáo theo khu vực', description: 'Thống kê theo khu vực địa lý' },
  '/reports/incidents': { title: 'Báo cáo sự cố', description: 'Thống kê sự cố' },
  '/reports/plans': { title: 'Báo cáo kế hoạch', description: 'Thống kê kế hoạch bảo trì' },
  '/reports/work-orders': { title: 'Báo cáo công việc', description: 'Thống kê phiếu công việc' },
  '/reports/units': { title: 'Hiệu suất đơn vị', description: 'Đánh giá hiệu suất các đơn vị' },
  '/reports/inspections': { title: 'Báo cáo kiểm tra', description: 'Thống kê kết quả kiểm tra' },
  '/reports/periodic': { title: 'Báo cáo định kỳ', description: 'Báo cáo tổng hợp theo kỳ' },

  // Condition styles
  '/condition-styles': { title: 'Kiểu hiển thị tình trạng', description: 'Cấu hình màu sắc hiển thị tình trạng' },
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
