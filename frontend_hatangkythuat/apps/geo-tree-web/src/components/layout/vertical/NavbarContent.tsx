'use client'

import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { useRouter } from 'next/navigation'

import classnames from 'classnames'

import ModeDropdown from '@components/layout/shared/ModeDropdown'
import UserDropdown from '@components/layout/shared/UserDropdown'

import useVerticalNav from '@menu/hooks/useVerticalNav'

import { verticalLayoutClasses } from '@layouts/utils/layoutClasses'

const NavbarContent = () => {
  const router = useRouter()
  const { isToggled, isBreakpointReached, toggleVerticalNav } = useVerticalNav()

  const sidebarHidden = isBreakpointReached ? !isToggled : !!isToggled

  return (
    <div className={classnames(verticalLayoutClasses.navbarContent, 'flex items-center justify-between gap-4 is-full')}>
      <div className='flex items-center gap-2 sm:gap-4'>
        {sidebarHidden && (
          <i
            className='ri-menu-line text-xl cursor-pointer'
            onClick={() => toggleVerticalNav(isBreakpointReached ? true : false)}
            style={{
              position: 'fixed',
              top: 16,
              insetInlineStart: 12,
              zIndex: 1200,
              padding: '8px 10px',
              borderRadius: 6,
              backgroundColor: 'var(--sidebar-bg)',
              color: 'var(--sidebar-text)',
              boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
              lineHeight: 1,
            }}
          />
        )}
      </div>
      <div className='flex items-center gap-1'>
        <Tooltip title='Công việc của tôi'>
          <IconButton className='text-textPrimary' onClick={() => router.push('/my-tasks')}>
            <i className='ri-task-line' />
          </IconButton>
        </Tooltip>
        <ModeDropdown />
        <IconButton className='text-textPrimary'>
          <i className='ri-notification-2-line' />
        </IconButton>
        <UserDropdown />
      </div>
    </div>
  )
}

export default NavbarContent
