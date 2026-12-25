'use client'

import type { ReactNode } from 'react'

import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

export interface DetailFieldProps {
  label: string
  value?: ReactNode
  emptyText?: string
  fullWidth?: boolean
  xs?: number
  sm?: number
  md?: number
}

const DetailField = ({ label, value, emptyText = '—', fullWidth, xs = 12, sm = 6, md = 4 }: DetailFieldProps) => {
  const isEmpty = value === undefined || value === null || value === ''
  const display = isEmpty ? emptyText : value

  if (fullWidth) {
    return (
      <Grid item xs={12}>
        <Box>
          <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
            {label}
          </Typography>
          <Typography
            variant="body1"
            color={isEmpty ? 'text.disabled' : 'text.primary'}
            sx={{ mt: 0.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}
          >
            {display}
          </Typography>
        </Box>
      </Grid>
    )
  }

  return (
    <Grid item xs={xs} sm={sm} md={md}>
      <Box>
        <Typography variant="caption" color="text.secondary" fontWeight={500}>
          {label}
        </Typography>
        <Typography
          variant="body1"
          fontWeight={600}
          color={isEmpty ? 'text.disabled' : 'text.primary'}
          sx={{ mt: 0.25, wordBreak: 'break-word' }}
        >
          {display}
        </Typography>
      </Box>
    </Grid>
  )
}

export default DetailField
