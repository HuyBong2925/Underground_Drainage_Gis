'use client'

import type { ReactNode } from 'react'

import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { alpha, useTheme } from '@mui/material/styles'

export interface DetailSectionProps {
  title: string
  icon?: string
  actions?: ReactNode
  noPadding?: boolean
  children: ReactNode
}

const DetailSection = ({ title, icon, actions, noPadding, children }: DetailSectionProps) => {
  const theme = useTheme()

  return (
    <Card variant="outlined">
      <CardContent sx={{ p: noPadding ? 0 : 3, '&:last-child': { pb: noPadding ? 0 : 3 } }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            mb: noPadding ? 0 : 2.5,
            px: noPadding ? 3 : 0,
            pt: noPadding ? 2.5 : 0,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
            {icon && (
              <Box
                sx={{
                  width: 28,
                  height: 28,
                  borderRadius: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  color: 'primary.main',
                  fontSize: '1rem',
                  flexShrink: 0,
                }}
              >
                <i className={icon} />
              </Box>
            )}
            <Typography variant="subtitle1" fontWeight={700}>
              {title}
            </Typography>
          </Box>
          {actions}
        </Box>
        {noPadding ? <Box sx={{ mt: 1 }}>{children}</Box> : children}
      </CardContent>
    </Card>
  )
}

export default DetailSection
