'use client'

import type { ComponentType } from 'react'
import dynamic from 'next/dynamic'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import type { MapWithEditorProps } from './MapWithEditor'

const DynamicMapWithEditor: ComponentType<MapWithEditorProps> = dynamic(() => import('./MapWithEditor'), {
  ssr: false,
  loading: () => (
    <Box className='flex items-center justify-center' sx={{ height: '500px', backgroundColor: '#f5f5f5', borderRadius: '12px' }}>
      <Box className='flex flex-col items-center gap-2'>
        <CircularProgress size={32} />
        <Typography variant='body2' color='text.secondary'>Đang tải bản đồ và trình soạn thảo...</Typography>
      </Box>
    </Box>
  ),
})

export default DynamicMapWithEditor