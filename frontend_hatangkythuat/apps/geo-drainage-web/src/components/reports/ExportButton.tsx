// src/components/reports/ExportButton.tsx
// Nút export Excel tái sử dụng cho tất cả trang báo cáo
'use client'

import React, { useState } from 'react'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Tooltip from '@mui/material/Tooltip'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'

interface ExportButtonProps {
  onExport: () => void | Promise<void>
  disabled?: boolean
  label?: string
  size?: 'small' | 'medium' | 'large'
  variant?: 'contained' | 'outlined' | 'text'
  color?: 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'warning' | 'inherit'
  sx?: any
}

export default function ExportButton({
  onExport,
  disabled = false,
  label = 'Xuất Excel',
  size = 'small',
  variant = 'outlined',
  color = 'success',
  sx = {},
}: ExportButtonProps) {
  const [exporting, setExporting] = useState(false)
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))

  const handleClick = async () => {
    if (exporting || disabled) return
    setExporting(true)
    try {
      await onExport()
    } finally {
      setExporting(false)
    }
  }

  return (
    <Tooltip title={disabled ? 'Chưa có dữ liệu để xuất' : 'Tải về file Excel (.xlsx)'}>
      <span style={{ display: 'inline-flex', width: '100%' }}>
        <Button
          variant={variant}
          size={size}
          color={color}
          disabled={disabled || exporting}
          onClick={handleClick}
          startIcon={
            exporting ? (
              <CircularProgress size={14} color="inherit" />
            ) : undefined
          }
          sx={{ 
            minWidth: 0, 
            whiteSpace: 'nowrap',
            fontSize: 11,
            height: 28,
            py: 0.25,
            px: 1,
            textTransform: 'none',
            ...sx 
          }}
        >
          {exporting ? 'Đang xuất…' : label}
        </Button>
      </span>
    </Tooltip>
  )
}
