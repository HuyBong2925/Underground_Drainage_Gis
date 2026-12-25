'use client'

import type { ReactNode } from 'react'
import { useRouter } from 'next/navigation'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import { alpha, useTheme } from '@mui/material/styles'

export interface DetailPageHeaderProps {
  onBack?: () => void
  title: string
  subtitle?: string
  icon?: string
  statusChips?: ReactNode
  actions?: ReactNode
}

const DetailPageHeader = ({ onBack, title, subtitle, icon, statusChips, actions }: DetailPageHeaderProps) => {
  const router = useRouter()
  const theme = useTheme()

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'stretch', sm: 'flex-start' },
        justifyContent: 'space-between',
        gap: 2,
        pb: 2.5,
        mb: 3,
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
        <IconButton size="small" onClick={onBack || (() => router.back())} sx={{ mt: 0.25 }}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              alignItems: { xs: 'flex-start', sm: 'center' },
              gap: { xs: 1, sm: 1.5 },
              flexWrap: 'wrap'
            }}
          >
            <Typography
              variant="h5"
              fontWeight={700}
              sx={{
                wordBreak: 'break-word',
                fontSize: { xs: '1.05rem', sm: '1.3rem' },
                lineHeight: 1.3
              }}
            >
              {title}
            </Typography>
            {statusChips && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  flexWrap: 'wrap'
                }}
              >
                {statusChips}
              </Box>
            )}
          </Box>
          {subtitle && (
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{
                fontSize: '0.85rem',
                mt: 0.75
              }}
            >
              {subtitle}
            </Typography>
          )}
        </Box>
      </Box>
      {actions && (
        <Box
          sx={{
            display: 'flex',
            gap: 1,
            flexShrink: 0,
            flexWrap: 'wrap',
            justifyContent: { xs: 'stretch', sm: 'flex-end' },
            width: { xs: '100%', sm: 'auto' },
            pl: 0,
            mt: { xs: 1.5, sm: 0 },
            '& > button, & > a, & > div, & > span': {
              flex: { xs: '1 1 0px', sm: 'initial' },
              minWidth: { xs: 0, sm: 'auto' },
              width: { xs: '100%', sm: 'auto' }
            },
            '& > span > button': {
              width: '100%'
            }
          }}
        >
          {actions}
        </Box>
      )}
    </Box>
  )
}

export default DetailPageHeader
