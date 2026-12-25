'use client'

import type { ComponentType } from 'react'
import { useTheme } from '@mui/material/styles'

import VerticalNav from '@menu/vertical-menu'
import navigationCustomStyles from '@core/styles/vertical/navigationCustomStyles'

type ScrollMenuFn = (container: any, isPerfectScrollbar: boolean) => void

type NavigationProps = {
  verticalMenu: ComponentType<{ scrollMenu: ScrollMenuFn }>
}

// Logo + tên hệ thống đã chuyển sang hiển thị ở Navbar (NavbarContent) — navbar
// nằm đè lên phía trên sidebar, nên sidebar không cần header riêng nữa, chỉ còn menu.
const Navigation = ({ verticalMenu: VerticalMenu }: NavigationProps) => {
  const theme = useTheme()

  const scrollMenu: ScrollMenuFn = () => {}

  return (
    <VerticalNav customStyles={navigationCustomStyles(theme)}>
      <VerticalMenu scrollMenu={scrollMenu} />
    </VerticalNav>
  )
}

export default Navigation
