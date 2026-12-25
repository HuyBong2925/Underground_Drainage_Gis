// src/components/reports/ExportButton.tsx
// Nút export Excel tái sử dụng cho tất cả trang báo cáo
'use client'

import React, { useState } from 'react'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Tooltip from '@mui/material/Tooltip'

interface ExportButtonProps {
  onExport: () => void | Promise<void>
  disabled?: boolean
  label?: string
  size?: 'small' | 'medium' | 'large'
  variant?: 'contained' | 'outlined' | 'text'
}

export default function ExportButton({
  onExport,
  disabled = false,
  label = 'Xuất Excel',
  size = 'small',
  variant = 'outlined',
}: ExportButtonProps) {
  const [exporting, setExporting] = useState(false)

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
      <span>
        <Button
          variant={variant}
          size={size}
          disabled={disabled || exporting}
          onClick={handleClick}
          startIcon={
            exporting ? (
              <CircularProgress size={14} color="inherit" />
            ) : (
              <i className="ri-file-excel-2-line" style={{ fontSize: 16 }} />
            )
          }
          sx={{ minWidth: 120, whiteSpace: 'nowrap' }}
        >
          {exporting ? 'Đang xuất…' : label}
        </Button>
      </span>
    </Tooltip>
  )
}
