'use client'

import type { ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'

import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'

import ModeDropdown from '@components/layout/shared/ModeDropdown'
import UserDropdown from '@components/layout/shared/UserDropdown'
import NotificationDropdown from '@/components/notifications/NotificationDropdown'
import useVerticalNav from '@menu/hooks/useVerticalNav'

import { getPageMeta } from '../../lib/pageMeta'

type PageHeaderProps = {
  title?: ReactNode
  description?: ReactNode
  showActions?: boolean
}

const PageHeader = ({ title, description, showActions = true }: PageHeaderProps) => {
  const router = useRouter()
  const pathname = usePathname() || '/'
  const { isToggled, isBreakpointReached, toggleVerticalNav } = useVerticalNav()

  const meta = getPageMeta(pathname)
  const finalTitle = title ?? meta.title
  const finalDescription = description ?? meta.description

  const sidebarHidden = isBreakpointReached ? !isToggled : !!isToggled

  if (!finalTitle && !finalDescription) return null

  return (
    <Box
      component='header'
      sx={{
        mx: -3,
        mt: -3,
        mb: 3,
        px: { xs: 3, md: 4 },
        py: { xs: 1.75, md: 2.25 },
        backgroundColor: 'background.paper',
        borderBottom: 1,
        borderColor: 'divider',
        boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}
    >
      <Stack direction='row' justifyContent='space-between' alignItems='center' gap={2}>
        <Stack direction='row' alignItems='center' gap={1.5} sx={{ minWidth: 0 }}>
          {sidebarHidden && (
            <IconButton
              size='small'
              onClick={() => toggleVerticalNav(isBreakpointReached ? true : false)}
              sx={{ mr: 0.5 }}
            >
              <i className='ri-menu-line text-xl' />
            </IconButton>
          )}
          <Box sx={{ minWidth: 0 }}>
            {finalTitle && (
              <Typography
                variant='h4'
                fontWeight={700}
                sx={{
                  lineHeight: 1.2,
                  fontSize: { xs: '1.4rem', md: '1.75rem' },
                  color: 'text.primary',
                }}
                noWrap
              >
                {finalTitle}
              </Typography>
            )}
            {finalDescription && (
              <Typography
                variant='body1'
                color='text.secondary'
                sx={{ mt: 0.25, fontSize: { xs: '0.85rem', md: '0.9rem' } }}
                noWrap
              >
                {finalDescription}
              </Typography>
            )}
          </Box>
        </Stack>

        {showActions && (
          <Stack direction='row' alignItems='center' gap={0.5} flexShrink={0}>
            <Tooltip title='Công việc của tôi'>
              <IconButton className='text-textPrimary' onClick={() => router.push('/my-tasks')}>
                <i className='ri-task-line' />
              </IconButton>
            </Tooltip>
            <ModeDropdown />
            <NotificationDropdown />
            <UserDropdown />
          </Stack>
        )}
      </Stack>
    </Box>
  )
}

export default PageHeader
