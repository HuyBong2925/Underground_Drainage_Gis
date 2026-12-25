'use client'

// Hook Imports
import useVerticalNav from '@menu/hooks/useVerticalNav'

const NavToggle = () => {
  // Hooks
  const { toggleVerticalNav, isBreakpointReached } = useVerticalNav()

  const handleClick = () => {
    toggleVerticalNav()
  }

  return (
    <>
      {/* Toggle menu trên tất cả màn hình */}
      <i className='ri-menu-line text-xl cursor-pointer' onClick={handleClick} />
    </>
  )
}

export default NavToggle
