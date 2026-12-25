'use client'

import { useTheme } from '@mui/material/styles'

import PerfectScrollbar from 'react-perfect-scrollbar'

import { Menu, MenuItem, MenuSection } from '@menu/vertical-menu'

import useVerticalNav from '@menu/hooks/useVerticalNav'

import menuItemStyles from '@core/styles/vertical/menuItemStyles'
import menuSectionStyles from '@core/styles/vertical/menuSectionStyles'

import { useUser } from '@/lib/store/UserContext'

// perm: khóa permission (từ PERMISSION_KEYS trong users.py).
// Nếu không có perm → luôn hiển thị (public sau khi đăng nhập).
type Item = { label: string; href: string; icon: string; perm?: string }
type Section = { label: string; items: Item[] }

const SCHEMA: Section[] = [
  {
    label: 'Tài sản cây xanh',
    items: [
      { label: 'Quản lý cây xanh', href: '/tree_management', icon: 'ri-plant-line',  perm: 'trees:view'    },
      { label: 'Loại cây',          href: '/species',          icon: 'ri-leaf-line',   perm: 'trees:species' },
    ],
  },
  {
    label: 'Sự cố & Phản ánh',
    items: [
      { label: 'Danh sách sự cố',   href: '/incidents',                  icon: 'ri-alarm-warning-line',  perm: 'incidents:view'      },
      { label: 'Báo cáo sự cố',     href: '/incidents/create',           icon: 'ri-file-add-line',       perm: 'incidents:view'      },
      { label: 'Mức độ sự cố',       href: '/categories/incident-level',  icon: 'ri-flag-line',           perm: 'categories:incident' },
      { label: 'Nguồn sự cố',        href: '/categories/incident-source', icon: 'ri-megaphone-line',      perm: 'categories:incident' },
      { label: 'Loại sự cố',         href: '/categories/incident-type',   icon: 'ri-error-warning-line',  perm: 'categories:incident' },
    ],
  },
  {
    label: 'Kiểm tra cây',
    items: [
      { label: 'Phiếu kiểm tra',          href: '/inspections',                    icon: 'ri-search-eye-line',   perm: 'inspections:view'      },
      { label: 'Loại kiểm tra',           href: '/categories/inspection-type',     icon: 'ri-list-check',        perm: 'categories:inspection' },
      { label: 'Trạng thái nghiêng',      href: '/categories/leaning-status',      icon: 'ri-stack-line',        perm: 'categories:inspection' },
      { label: 'Trạng thái sâu bệnh',    href: '/categories/pest-status',         icon: 'ri-bug-line',          perm: 'categories:inspection' },
      { label: 'Mức an toàn',              href: '/categories/safety-level',        icon: 'ri-shield-check-line', perm: 'categories:inspection' },
      { label: 'Tình trạng bộ phận cây', href: '/categories/tree-part-condition', icon: 'ri-plant-line',        perm: 'categories:inspection' },
      { label: 'Nhóm cây',                href: '/categories/tree-group',          icon: 'ri-seedling-line',     perm: 'categories:inspection' },
    ],
  },
  {
    label: 'Kế hoạch chăm sóc',
    items: [
      { label: 'Danh sách kế hoạch', href: '/plans',                     icon: 'ri-calendar-check-line', perm: 'plans:view'      },
      { label: 'Loại kế hoạch',       href: '/categories/plan-type',      icon: 'ri-clipboard-line',      perm: 'categories:plan' },
      { label: 'Mức ưu tiên',          href: '/categories/priority-level', icon: 'ri-flag-2-line',         perm: 'categories:plan' },
    ],
  },
  {
    label: 'Thi công',
    items: [
      { label: 'Phiếu công việc',  href: '/work-orders',                 icon: 'ri-task-line',         perm: 'work_orders:view'  },
      { label: 'Nhật ký thi công', href: '/work-logs',                   icon: 'ri-tools-line',        perm: 'work_orders:view'  },
      { label: 'Loại hành động',    href: '/categories/work-action-type', icon: 'ri-settings-3-line',   perm: 'categories:work'   },
    ],
  },
  {
    label: 'Nghiệm thu',
    items: [
      { label: 'Biên bản nghiệm thu', href: '/acceptances',                  icon: 'ri-checkbox-circle-line', perm: 'acceptances:view'      },
      { label: 'Kết quả nghiệm thu',  href: '/categories/acceptance-result', icon: 'ri-medal-line',           perm: 'categories:acceptance' },
    ],
  },
  {
    label: 'Tổ chức & Địa lý',
    items: [
      { label: 'Danh sách dự án', href: '/projects', icon: 'ri-folder-line', perm: 'projects:view' },
      { label: 'Khu vực',     href: '/areas',  icon: 'ri-map-pin-line',   perm: 'org:view' },
      { label: 'Tuyến đường', href: '/routes', icon: 'ri-route-line',     perm: 'org:view' },
      { label: 'Đơn vị',      href: '/units',  icon: 'ri-building-line',  perm: 'org:view' },
    ],
  },
  {
    label: 'Tài nguyên',
    items: [
      { label: 'Thư viện media', href: '/media', icon: 'ri-image-line', perm: 'media:view' },
    ],
  },
  {
    label: 'Thống kê & Báo cáo',
    items: [
      { label: 'Theo khu vực',            href: '/reports/areas',       icon: 'ri-bar-chart-2-line',       perm: 'reports:view' },
      { label: 'Sự cố',                    href: '/reports/incidents',   icon: 'ri-fire-line',              perm: 'reports:view' },
      { label: 'Phiếu công việc',          href: '/reports/work-orders', icon: 'ri-pie-chart-line',         perm: 'reports:view' },
      { label: 'Hiệu suất đơn vị',         href: '/reports/units',       icon: 'ri-bar-chart-grouped-line', perm: 'reports:view' },
      { label: 'Phân tích theo loại cây',  href: '/reports/species',     icon: 'ri-plant-line',             perm: 'reports:view' },
      { label: 'Báo cáo định kỳ',          href: '/reports/periodic',    icon: 'ri-file-chart-line',        perm: 'reports:view' },
    ],
  },
  {
    label: 'Quản trị hệ thống',
    items: [
      { label: 'Người dùng & Phân quyền', href: '/admin/users', icon: 'ri-shield-user-line', perm: 'admin:users' },
    ],
  },
]

const VerticalMenu = ({ scrollMenu }: { scrollMenu: (container: any, isPerfectScrollbar: boolean) => void }) => {
  const theme = useTheme()
  const { isBreakpointReached } = useVerticalNav()
  const { hasPerm, loading } = useUser()

  const ScrollWrapper = isBreakpointReached ? 'div' : PerfectScrollbar

  // Trong khi đang tải quyền, chưa render menu để tránh hiển thị sai
  if (loading) return null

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
        {/* ── Top fixed items ───────────────────────────────────── */}
        <MenuItem href='/' icon={<i className='ri-dashboard-line' />}>
          Tổng quan
        </MenuItem>
        {hasPerm('tasks:my') && (
          <MenuItem href='/my-tasks' icon={<i className='ri-user-star-line' />}>
            Công việc của tôi
          </MenuItem>
        )}
        {hasPerm('map:view') && (
          <MenuItem href='/maps' icon={<i className='ri-map-2-line' />}>
            Bản đồ cây xanh
          </MenuItem>
        )}

        {/* ── Grouped sections — chỉ hiện section nếu có ít nhất 1 item được phép ── */}
        {SCHEMA.map(section => {
          const visibleItems = section.items.filter(it => !it.perm || hasPerm(it.perm))
          if (visibleItems.length === 0) return null

          return (
            <MenuSection
              key={section.label}
              label={
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 600,
                    letterSpacing: 0.5,
                  }}
                >
                  <span style={{ textTransform: 'uppercase', fontSize: 11, opacity: 0.7 }}>
                    {section.label}
                  </span>
                  <span
                    style={{
                      minWidth: 18,
                      height: 18,
                      padding: '0 6px',
                      borderRadius: 10,
                      background: 'var(--mui-palette-action-selected, rgba(0,0,0,0.08))',
                      color: 'var(--mui-palette-text-secondary)',
                      fontSize: 10,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {visibleItems.length}
                  </span>
                </span>
              }
            >
              {visibleItems.map(it => (
                <MenuItem key={it.href} href={it.href} icon={<i className={it.icon} />}>
                  {it.label}
                </MenuItem>
              ))}
            </MenuSection>
          )
        })}
      </Menu>
    </ScrollWrapper>
  )
}

export default VerticalMenu
