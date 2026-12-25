'use client'

import React from 'react'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || ''

const Logo = (): React.ReactNode => {
  const { systemName, logo, siteSubtitle } = useSystemSettings()
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minHeight: 40 }}>
      <Box
        sx={{
          width: 36,
          height: 36,
          flexShrink: 0,
          background: '#ffffff',
          borderRadius: '11px',
          padding: '3px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
        }}
      >
        <Box
          component='img'
          src={logo || `${BASE}/images/logohuongtra.png`}
          alt={systemName}
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1, minWidth: 0, overflow: 'hidden' }}>
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: '1rem',
            lineHeight: 1.15,
            color: 'inherit',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {systemName}
        </Typography>
        <Typography
          sx={{
            fontWeight: 500,
            fontSize: '0.8rem',
            opacity: 0.75,
            color: 'inherit',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {siteSubtitle}
        </Typography>
      </Box>
    </Box>
  )
}

export default Logo
