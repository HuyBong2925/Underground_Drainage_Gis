'use client'

// Third-party Imports
import classnames from 'classnames'

// Hook Imports
import useVerticalNav from '@menu/hooks/useVerticalNav'

// Util Imports
import { verticalLayoutClasses } from '@layouts/utils/layoutClasses'

const NavbarContent = () => {
  const { isToggled, isBreakpointReached, toggleVerticalNav } = useVerticalNav()

  // Sidebar được coi là "đang ẩn":
  // - Desktop: isToggled=true (margin-inline-start: -width đẩy sidebar khỏi viewport)
  // - Mobile: isToggled=false (sidebar mặc định ẩn, mở khi toggle=true)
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
    </div>
  )
}

export default NavbarContent
