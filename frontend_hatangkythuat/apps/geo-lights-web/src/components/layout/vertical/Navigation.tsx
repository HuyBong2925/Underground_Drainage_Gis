'use client'

import type { ComponentType } from 'react'
import Link from 'next/link'
import { useTheme } from '@mui/material/styles'

import VerticalNav, { NavHeader } from '@menu/vertical-menu'
import Logo from '@/components/layout/shared/Logo'
import useVerticalNav from '@menu/hooks/useVerticalNav'
import navigationCustomStyles from '@core/styles/vertical/navigationCustomStyles'

type ScrollMenuFn = (container: any, isPerfectScrollbar: boolean) => void

type NavigationProps = {
  verticalMenu: ComponentType<{ scrollMenu: ScrollMenuFn }>
}

const Navigation = ({ verticalMenu: VerticalMenu }: NavigationProps) => {
  const theme = useTheme()
  const { isBreakpointReached, toggleVerticalNav } = useVerticalNav()

  const scrollMenu: ScrollMenuFn = () => {}
  const navigationWidth = isBreakpointReached ? 320 : 400

  return (
    <VerticalNav width={navigationWidth} customStyles={navigationCustomStyles(theme)}>
      <NavHeader>
        <Link href='/'>
          <Logo />
        </Link>
        <i
          className={`${isBreakpointReached ? 'ri-close-line' : 'ri-menu-line'} text-xl cursor-pointer`}
          onClick={() => toggleVerticalNav(isBreakpointReached ? false : true)}
        />
      </NavHeader>
      <VerticalMenu scrollMenu={scrollMenu} />
    </VerticalNav>
  )
}

export default Navigation
