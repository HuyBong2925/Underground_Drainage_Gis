'use client'

import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || ''

const Logo = () => {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minHeight: 40 }}>
      <Box
        sx={{
          width: 44,
          height: 44,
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
          src={`${BASE}/images/logohuongtra.png`}
          alt='Quản lý cây xanh'
          sx={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
          }}
        />
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', lineHeight: 1.1, minWidth: 0 }}>
        <Typography
          sx={{
            fontWeight: 700,
            fontSize: '0.95rem',
            lineHeight: 1.15,
            color: 'inherit',
            whiteSpace: 'nowrap',
          }}
        >
          Quản lý cây xanh
        </Typography>
        <Typography
          sx={{
            fontWeight: 500,
            fontSize: '0.78rem',
            opacity: 0.75,
            color: 'inherit',
            whiteSpace: 'nowrap',
          }}
        >
          đô thị thông minh
        </Typography>
      </Box>
    </Box>
  )
}

export default Logo
