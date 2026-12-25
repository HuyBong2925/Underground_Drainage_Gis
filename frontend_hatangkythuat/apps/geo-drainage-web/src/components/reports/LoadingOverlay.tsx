'use client'

import React from 'react'
import Box from '@mui/material/Box'
import Fade from '@mui/material/Fade'
import CircularProgress from '@mui/material/CircularProgress'

interface LoadingOverlayProps {
  loading: boolean
  children: React.ReactNode
}

export default function LoadingOverlay({ loading, children }: LoadingOverlayProps) {
  return (
    <Box sx={{ position: 'relative', width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ 
        flex: 1, 
        transition: 'opacity 0.25s ease', 
        opacity: loading ? 0.5 : 1,
        pointerEvents: loading ? 'none' : 'auto'
      }}>
        {children}
      </Box>
      <Fade in={loading} timeout={300} mountOnEnter unmountOnExit>
        <Box
          sx={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255, 255, 255, 0.35)',
            backdropFilter: 'blur(1.5px)',
            borderRadius: 'inherit',
          }}
        >
          <CircularProgress 
            size={36} 
            thickness={4} 
            sx={{ 
              color: 'primary.main',
              filter: 'drop-shadow(0px 2px 4px rgba(0, 0, 0, 0.1))'
            }} 
          />
        </Box>
      </Fade>
    </Box>
  )
}
