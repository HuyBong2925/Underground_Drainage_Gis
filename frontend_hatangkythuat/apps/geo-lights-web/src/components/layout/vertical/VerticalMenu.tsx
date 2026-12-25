'use client'

// MUI Imports
import { useTheme } from '@mui/material/styles'

// Third-party Imports
import PerfectScrollbar from 'react-perfect-scrollbar'

// Component Imports
import { Menu, MenuItem, MenuSection, SubMenu } from '@menu/vertical-menu'

// Hook Imports
import useVerticalNav from '@menu/hooks/useVerticalNav'

// Style Imports
import menuItemStyles from '@core/styles/vertical/menuItemStyles'
import menuSectionStyles from '@core/styles/vertical/menuSectionStyles'

// User context (permission guards)
import { useUser } from '@/lib/store/UserContext'

// Menu schema grouped by streetlight business area.

type Item = { label: string; href: string; icon: string; perm: string }
type Group = { label: string; icon: string; items: Item[] }
type Entry = Item | Group
type Section = { label: string; entries: Entry[] }

const isGroup = (entry: Entry): entry is Group => 'items' in entry

const SCHEMA: Section[] = [
  {
    label: 'Bản đồ & Tổng quan',
    entries: [
      { label: 'Tổng quan', href: '/', icon: 'ri-dashboard-line', perm: '*' },
      { label: 'Bản đồ GIS', href: '/maps', icon: 'ri-map-2-line', perm: '*' },
    ],
  },
  {
    label: 'Quản lý hạ tầng',
    entries: [
      {
        label: 'Tài sản điện & chiếu sáng',
        icon: 'ri-lightbulb-flash-line',
        items: [
          { label: 'Danh sách thiết bị', href: '/streetlight_management', icon: 'ri-plug-line', perm: 'lights:view' },
          { label: 'Import hạ tầng chiếu sáng', href: '/streetlight_management/import', icon: 'ri-upload-cloud-2-line', perm: 'lights:view' },
          { label: 'Loại thiết bị', href: '/types', icon: 'ri-lightbulb-flash-line', perm: 'lights:type' },
        ],
      },
      {
        label: 'Dự án',
        icon: 'ri-folder-line',
        items: [
          { label: 'Quản lý dự án', href: '/projects', icon: 'ri-folder-line', perm: 'projects:view' },
        ],
      },
      {
        label: 'Tổ chức & Địa lý',
        icon: 'ri-map-pin-line',
        items: [
          { label: 'Khu vực', href: '/areas', icon: 'ri-map-pin-line', perm: 'org:view' },
          { label: 'Tuyến đường', href: '/routes', icon: 'ri-route-line', perm: 'org:view' },
          { label: 'Đơn vị tham gia', href: '/units', icon: 'ri-building-line', perm: 'org:view' },
        ],
      },
      {
        label: 'Tài nguyên',
        icon: 'ri-image-line',
        items: [
          { label: 'Thư viện media', href: '/media', icon: 'ri-image-line', perm: 'media:view' },
        ],
      },
    ],
  },
  {
    label: 'Vận hành & Bảo trì',
    entries: [
      { label: 'Công việc của tôi', href: '/my-tasks', icon: 'ri-user-star-line', perm: '*' },
      {
        label: 'Sự cố & Phản ánh',
        icon: 'ri-alarm-warning-line',
        items: [
          { label: 'Báo cáo sự cố mới', href: '/incidents/create', icon: 'ri-add-circle-line', perm: '*' },
          { label: 'Danh sách sự cố', href: '/incidents', icon: 'ri-alarm-warning-line', perm: 'incidents:view' },
        ],
      },
      {
        label: 'Kiểm tra kỹ thuật',
        icon: 'ri-search-eye-line',
        items: [
          { label: 'Phiếu kiểm tra', href: '/inspections', icon: 'ri-search-eye-line', perm: 'inspections:view' },
        ],
      },
      {
        label: 'Kế hoạch bảo trì',
        icon: 'ri-calendar-check-line',
        items: [
          { label: 'Danh sách kế hoạch', href: '/plans', icon: 'ri-calendar-check-line', perm: 'plans:view' },
        ],
      },
      {
        label: 'Thi công',
        icon: 'ri-tools-line',
        items: [
          // /work-orders permission-aware: admin xem toàn bộ, user thường chỉ thấy của mình.
          { label: 'Phiếu công việc', href: '/work-orders', icon: 'ri-task-line', perm: 'tasks:my' },
          { label: 'Nhật ký thi công', href: '/work-logs', icon: 'ri-tools-line', perm: 'work_orders:view' },
        ],
      },
      {
        label: 'Nghiệm thu',
        icon: 'ri-checkbox-circle-line',
        items: [
          { label: 'Biên bản nghiệm thu', href: '/acceptances', icon: 'ri-checkbox-circle-line', perm: 'acceptances:view' },
        ],
      },
    ],
  },
  {
    label: 'Thống kê & Quản trị',
    entries: [
      {
        label: 'Báo cáo & Thống kê',
        icon: 'ri-bar-chart-box-line',
        items: [
          { label: 'Theo khu vực', href: '/reports/areas', icon: 'ri-bar-chart-2-line', perm: 'reports:view' },
          { label: 'Sự cố', href: '/reports/incidents', icon: 'ri-fire-line', perm: 'reports:view' },
          { label: 'Kế hoạch', href: '/reports/plans', icon: 'ri-calendar-2-line', perm: 'reports:view' },
          { label: 'Phiếu công việc', href: '/reports/work-orders', icon: 'ri-pie-chart-line', perm: 'reports:view' },
          { label: 'Hiệu suất đơn vị', href: '/reports/units', icon: 'ri-bar-chart-grouped-line', perm: 'reports:view' },
          { label: 'Theo loại đèn', href: '/reports/species', icon: 'ri-lightbulb-flash-line', perm: 'reports:view' },
          { label: 'Báo cáo định kỳ', href: '/reports/periodic', icon: 'ri-file-chart-line', perm: 'reports:view' },
        ],
      },
      {
        label: 'Người dùng & Quyền',
        icon: 'ri-shield-user-line',
        items: [
          { label: 'Người dùng & Phân quyền', href: '/admin/users', icon: 'ri-shield-user-line', perm: 'admin:users' },
        ],
      },
    ],
  },
  {
    label: 'Cấu hình & Danh mục',
    entries: [
      {
        label: 'Danh mục sự cố',
        icon: 'ri-flag-line',
        items: [
          { label: 'Mức độ sự cố', href: '/categories/incident-level', icon: 'ri-flag-line', perm: 'categories:incident' },
          { label: 'Nguồn báo cáo', href: '/categories/incident-source', icon: 'ri-megaphone-line', perm: 'categories:incident' },
          { label: 'Loại sự cố', href: '/categories/incident-type', icon: 'ri-error-warning-line', perm: 'categories:incident' },
        ],
      },
      {
        label: 'Danh mục kiểm tra',
        icon: 'ri-list-check',
        items: [
          { label: 'Loại kiểm tra', href: '/categories/inspection-type', icon: 'ri-list-check', perm: 'categories:inspection' },
          { label: 'Tình trạng điện', href: '/categories/electrical-status', icon: 'ri-flashlight-line', perm: 'categories:inspection' },
          { label: 'Tình trạng cột', href: '/categories/pole-condition', icon: 'ri-stack-line', perm: 'categories:inspection' },
          { label: 'Tình trạng dây', href: '/categories/wiring-condition', icon: 'ri-rocket-line', perm: 'categories:inspection' },
          { label: 'Mức an toàn', href: '/categories/safety-level', icon: 'ri-shield-check-line', perm: 'categories:inspection' },
        ],
      },
      {
        label: 'Cấu hình bảo trì',
        icon: 'ri-calendar-todo-line',
        items: [
          { label: 'Loại kế hoạch', href: '/categories/plan-type', icon: 'ri-clipboard-line', perm: 'categories:plan' },
          { label: 'Mức ưu tiên', href: '/categories/priority-level', icon: 'ri-flag-2-line', perm: 'categories:plan' },
        ],
      },
      {
        label: 'Cấu hình thi công',
        icon: 'ri-settings-3-line',
        items: [
          { label: 'Loại hành động', href: '/categories/work-action-type', icon: 'ri-settings-3-line', perm: 'categories:work' },
          { label: 'Kết quả nghiệm thu', href: '/categories/acceptance-result', icon: 'ri-medal-line', perm: 'categories:acceptance' },
        ],
      },
    ],
  },
]
const VerticalMenu = ({ scrollMenu }: { scrollMenu: (container: any, isPerfectScrollbar: boolean) => void }) => {
  const theme = useTheme()
  const { isBreakpointReached } = useVerticalNav()
  const { hasPerm, isStreetlightAdmin } = useUser()

  const ScrollWrapper = isBreakpointReached ? 'div' : PerfectScrollbar

  const canShowItem = (item: Item) => item.perm === '*' || hasPerm(item.perm)

  const visibleSections = SCHEMA
    .map(section => ({
      ...section,
      entries: section.entries
        .map(entry => {
          if (!isGroup(entry)) return canShowItem(entry) ? entry : null

          const items = entry.items.filter(canShowItem)

          return items.length > 0 ? { ...entry, items } : null
        })
        .filter(Boolean) as Entry[],
    }))
    .filter(section => section.entries.length > 0)

  return (
    <ScrollWrapper
      {...(isBreakpointReached
        ? {
            className: 'bs-full overflow-y-auto overflow-x-hidden',
            onScroll: (container: any) => scrollMenu(container, false),
          }
        : {
            options: { wheelPropagation: false, suppressScrollX: true },
            onScrollY: (container: any) => scrollMenu(container, true),
          })}
    >
      <Menu menuItemStyles={menuItemStyles(theme)} menuSectionStyles={menuSectionStyles(theme)}>
        {visibleSections.map(section => (
          <MenuSection
            key={section.label}
            label={
              <span style={{ textTransform: 'uppercase', fontSize: 11, fontWeight: 600, opacity: 0.7 }}>
                {section.label}
              </span>
            }
          >
            {section.entries.map(entry =>
              isGroup(entry) ? (
                <SubMenu key={entry.label} label={entry.label} icon={<i className={entry.icon} />}>
                  {entry.items.map(it => (
                    <MenuItem key={it.href} href={it.href} icon={<i className={it.icon} />}>
                      {it.label}
                    </MenuItem>
                  ))}
                </SubMenu>
              ) : (
                <MenuItem key={entry.href} href={entry.href} icon={<i className={entry.icon} />}>
                  {entry.label}
                </MenuItem>
              )
            )}
          </MenuSection>
        ))}

        {!isStreetlightAdmin && visibleSections.length === 0 && (
          <div style={{ padding: '12px 20px', fontSize: 12, color: 'var(--mui-palette-text-secondary)' }}>
            Bạn chưa được gán quyền nào trong hệ thống cấp điện & chiếu sáng. Liên hệ quản trị viên.
          </div>
        )}
      </Menu>
    </ScrollWrapper>
  )
}

export default VerticalMenu
