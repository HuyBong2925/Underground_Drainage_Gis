'use client'

import React from 'react'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import IconButton from '@mui/material/IconButton'
import { alpha, useTheme } from '@mui/material/styles'

export interface MapPickerDialogProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  /** 'select' tô màu accent + icon khác để phân biệt rõ với chế độ chỉ xem */
  mode?: 'view' | 'select'
  count: number
  countLabel?: string
  children: React.ReactNode
  actions: React.ReactNode
}

export default function MapPickerDialog({
  open,
  onClose,
  title,
  subtitle,
  mode = 'view',
  count,
  countLabel,
  children,
  actions,
}: MapPickerDialogProps) {
  const theme = useTheme()
  const accentColor = mode === 'select' ? theme.palette.success.main : theme.palette.primary.main
  const icon = mode === 'select' ? 'ri-cursor-line' : 'ri-map-2-line'

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xl"
      fullWidth
      PaperProps={{
        sx: {
          height: '90vh',
          borderRadius: 3,
          overflow: 'hidden',
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          px: 2.5,
          py: 1.75,
          borderBottom: '1px solid',
          borderColor: 'divider',
          background: `linear-gradient(180deg, ${alpha(accentColor, 0.06)} 0%, transparent 100%)`,
        }}
      >
        <Box
          sx={{
            width: 38,
            height: 38,
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: alpha(accentColor, 0.12),
            color: accentColor,
            fontSize: '1.2rem',
            flexShrink: 0,
          }}
        >
          <i className={icon} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="subtitle1" fontWeight={700} noWrap>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        <Chip
          size="small"
          label={countLabel ?? `${count} tài sản`}
          sx={{
            bgcolor: alpha(accentColor, 0.12),
            color: accentColor,
            fontWeight: 600,
          }}
        />
        <IconButton size="small" onClick={onClose} sx={{ ml: 0.5 }}>
          <i className="ri-close-line" />
        </IconButton>
      </Box>

      <DialogContent dividers={false} sx={{ p: 0, flex: 1, display: 'flex', minHeight: 0 }}>
        <Box height="100%" width="100%">
          {children}
        </Box>
      </DialogContent>

      <DialogActions
        sx={{
          px: 2.5,
          py: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
        }}
      >
        {actions}
      </DialogActions>
    </Dialog>
  )
}
