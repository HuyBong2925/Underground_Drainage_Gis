'use client'

import React, { useState } from 'react'

// MUI Imports
import { useTheme } from '@mui/material/styles'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'

// Third-party Imports
import PerfectScrollbar from 'react-perfect-scrollbar'

// Component Imports
import { Menu, MenuItem, MenuSection, SubMenu } from '@menu/vertical-menu'

// Hook Imports
import useVerticalNav from '@menu/hooks/useVerticalNav'
import { useUser } from '@/lib/store/UserContext'

// Style Imports
import menuItemStyles from '@core/styles/vertical/menuItemStyles'
import menuSectionStyles from '@core/styles/vertical/menuSectionStyles'

// Config Imports
import { MENU_CONFIGS, MenuItemConfig } from '@/config/menuRoutes'

type ScrollMenuFn = (container: any, isPerfectScrollbar: boolean) => void

// Bỏ dấu tiếng Việt + thường hóa — để gõ "duong" vẫn khớp được "Tuyến đường".
const normalize = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const HELP_ITEM: MenuItemConfig = {
  label: 'Hướng dẫn sử dụng',
  href: '/help',
  icon: 'ri-question-line',
}

const VerticalMenu = ({ scrollMenu }: { scrollMenu: ScrollMenuFn }): React.ReactNode => {
  const theme = useTheme()
  const { isBreakpointReached } = useVerticalNav()
  const { hasPerm, loading } = useUser()
  const [query, setQuery] = useState('')

  const ScrollWrapper = isBreakpointReached ? 'div' : PerfectScrollbar
  const normalizedQuery = normalize(query.trim())
  const hasQuery = normalizedQuery.length > 0

  // Check if user has permission for menu item
  const checkItemPerm = (item: MenuItemConfig): boolean => {
    if (!item.perm) return true
    if (Array.isArray(item.perm)) {
      return item.perm.some(p => hasPerm(p))
    }
    return hasPerm(item.perm)
  }

  // Determine item visibility including nested submenus + từ khóa tìm kiếm hiện tại
  const checkItemVisibility = (item: MenuItemConfig): boolean => {
    if (!checkItemPerm(item)) return false

    if (item.submenu) {
      const visibleSubmenu = item.submenu.filter(sub => checkItemVisibility(sub))
      return visibleSubmenu.length > 0
    }

    if (!hasQuery) return true
    return normalize(item.label).includes(normalizedQuery)
  }

  // Recursively render menu item or submenu
  const renderMenuItem = (item: MenuItemConfig) => {
    if (!checkItemVisibility(item)) return null

    if (item.submenu) {
      const visibleSubitems = item.submenu.filter(sub => checkItemVisibility(sub))

      // Đang tìm kiếm: hiện PHẲNG luôn các mục con khớp thay vì bung SubMenu ra — thư viện
      // menu chỉ đồng bộ trạng thái "đang mở" vào lúc đổi route (Menu.tsx effect phụ thuộc
      // pathname), không phản ứng khi gõ tìm kiếm, nên defaultOpen sau khi đã mount không
      // đáng tin cậy. Hiện phẳng đảm bảo luôn thấy được mục con khớp ngay lập tức.
      if (hasQuery) {
        return visibleSubitems.map(sub => renderMenuItem(sub))
      }

      return (
        <SubMenu
          key={item.label}
          label={item.label}
          icon={item.icon ? <i className={item.icon} /> : undefined}
        >
          {visibleSubitems.map(sub => renderMenuItem(sub))}
        </SubMenu>
      )
    }

    return (
      <MenuItem
        key={item.href}
        href={item.href!}
        icon={item.icon ? <i className={item.icon} /> : undefined}
      >
        {item.label}
      </MenuItem>
    )
  }

  // While loading permissions, do not render to avoid blinking/rendering incorrect options
  if (loading) return null

  const visibleSectionsCount = MENU_CONFIGS.reduce(
    (count, section) => count + (section.items.some(item => checkItemVisibility(item)) ? 1 : 0),
    0,
  )
  const helpVisible = checkItemVisibility(HELP_ITEM)
  const noResults = hasQuery && visibleSectionsCount === 0 && !helpVisible

  return (
    <Box className='flex flex-col bs-full'>
      <Box sx={{ px: 3, py: 2, flexShrink: 0 }}>
        <TextField
          size='small'
          fullWidth
          placeholder='Tìm trong menu...'
          value={query}
          onChange={e => setQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position='start'>
                <i className='ri-search-line' style={{ fontSize: 16, opacity: 0.6 }} />
              </InputAdornment>
            ),
            endAdornment: query ? (
              <InputAdornment position='end'>
                <IconButton size='small' onClick={() => setQuery('')} edge='end'>
                  <i className='ri-close-line' style={{ fontSize: 16 }} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
      </Box>

      <ScrollWrapper
        {...(isBreakpointReached
          ? {
            className: 'flex-1 min-bs-0 overflow-y-auto overflow-x-hidden',
            onScroll: (container: any) => scrollMenu(container, false),
          }
          : {
            className: 'flex-1 min-bs-0',
            options: { wheelPropagation: false, suppressScrollX: true },
            onScrollY: (container: any) => scrollMenu(container, true),
          })}
      >
        <Menu menuItemStyles={menuItemStyles(theme)} menuSectionStyles={menuSectionStyles(theme)} textTruncate={false}>
          {MENU_CONFIGS.map(section => {
            const visibleItems = section.items.filter(item => checkItemVisibility(item))
            if (visibleItems.length === 0) return null
            return (
              <MenuSection key={section.section} label={section.section}>
                {visibleItems.map(item => renderMenuItem(item))}
              </MenuSection>
            )
          })}

          {helpVisible && (
            <MenuSection label='Trợ giúp'>
              <MenuItem href='/help' icon={<i className='ri-question-line' />}>
                Hướng dẫn sử dụng
              </MenuItem>
            </MenuSection>
          )}
        </Menu>

        {noResults && (
          <Typography variant='caption' color='text.secondary' sx={{ display: 'block', px: 3, py: 2 }}>
            Không tìm thấy mục nào phù hợp với &laquo;{query.trim()}&raquo;
          </Typography>
        )}
      </ScrollWrapper>
    </Box>
  )
}

export default VerticalMenu
