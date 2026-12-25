'use client'

import React from 'react'
import Link from 'next/link'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import { useRouter, usePathname } from 'next/navigation'

import classnames from 'classnames'

import ModeDropdown from '@components/layout/shared/ModeDropdown'
import UserDropdown from '@/components/layout/shared/UserDropdown'
import Logo from '@/components/layout/shared/Logo'
import GlobalSearch from './GlobalSearch'
import NotificationDropdown from './NotificationDropdown'

import useVerticalNav from '@menu/hooks/useVerticalNav'

import { verticalLayoutClasses } from '@layouts/utils/layoutClasses'
import { getPageMeta } from '../../../lib/pageMeta'

import { useBreadcrumbStore } from '@/lib/store/BreadcrumbStore'

const NavbarContent = (): React.ReactNode => {
  const router = useRouter()
  const pathname = usePathname() || '/'
  const { toggleVerticalNav } = useVerticalNav()
  const customTitle = useBreadcrumbStore(state => state.customTitle)

  // Build breadcrumb segments
  const meta = getPageMeta(pathname)
  const displayedTitle = customTitle || meta.title
  const isHome = pathname === '/'

  // Detect if we're on a sub-page (has parent section)
  const segments = pathname.split('/').filter(Boolean)
  const parentPath = segments.length > 1 ? '/' + segments[0] : null
  const parentMeta = parentPath ? getPageMeta(parentPath) : null
  const showParent = parentPath && parentMeta && parentMeta.title !== displayedTitle

  return (
    <div className={classnames(verticalLayoutClasses.navbarContent, 'flex items-center justify-between gap-4 is-full')}>
      <div className='flex items-center gap-2 sm:gap-4'>
        <Box component={Link} href='/' sx={{ display: { xs: 'none', md: 'flex' }, minWidth: 0, overflow: 'hidden' }}>
          <Logo />
        </Box>
        <div
          className='cursor-pointer p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-center'
          onClick={() => toggleVerticalNav()}
        >
          <i className='ri-menu-line text-xl text-textSecondary' />
        </div>
        {!isHome && (
          <Box display='flex' alignItems='center' gap={0.5}>
            <Tooltip title='Quay lại'>
              <IconButton
                size='small'
                onClick={() => router.back()}
                sx={{ color: 'text.secondary', p: 0.5 }}
              >
                <i className='ri-arrow-left-line' style={{ fontSize: 20 }} />
              </IconButton>
            </Tooltip>
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 0.5 }}>
              <Typography
                variant='body2'
                sx={{ cursor: 'pointer', color: 'text.secondary', '&:hover': { color: 'primary.main' }, whiteSpace: 'nowrap' }}
                onClick={() => router.push('/')}
              >
                Trang chủ
              </Typography>
              {showParent && (
                <>
                  <Typography variant='body2' sx={{ color: 'text.secondary', mx: 0.25 }}>/</Typography>
                  <Typography
                    variant='body2'
                    sx={{ cursor: 'pointer', color: 'text.secondary', '&:hover': { color: 'primary.main' }, whiteSpace: 'nowrap' }}
                    onClick={() => router.push(parentPath!)}
                  >
                    {parentMeta!.title}
                  </Typography>
                </>
              )}
              <Typography variant='body2' sx={{ color: 'text.secondary', mx: 0.25 }}>/</Typography>
            </Box>
            <Typography
              variant='body2'
              sx={{
                color: 'text.primary',
                fontWeight: 500,
                whiteSpace: 'nowrap',
                maxWidth: { xs: 120, sm: 260 },
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}
            >
              {displayedTitle}
            </Typography>
          </Box>
        )}
      </div>
      <div className='flex items-center gap-2'>
        <GlobalSearch />
        <Tooltip title='Công việc của tôi'>
          <IconButton 
            className='text-textPrimary' 
            onClick={() => router.push('/my-tasks')}
            sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
          >
            <i className='ri-task-line' />
          </IconButton>
        </Tooltip>
        <ModeDropdown />
        <NotificationDropdown />
        <UserDropdown />
      </div>
    </div>
  )
}

export default NavbarContent
