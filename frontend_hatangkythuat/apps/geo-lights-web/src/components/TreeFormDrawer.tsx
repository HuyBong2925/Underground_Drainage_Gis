'use client'

import React from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Button from '@mui/material/Button'
import Divider from '@mui/material/Divider'
import CircularProgress from '@mui/material/CircularProgress'
import CloseIcon from '@mui/icons-material/Close'
import EditIcon from '@mui/icons-material/Edit'
import VisibilityIcon from '@mui/icons-material/Visibility'
import DynamicForm from './DynamicForm'

interface TreeFormDrawerProps {
  open: boolean
  onClose: () => void
  mode: 'view' | 'edit'
  treeData?: {
    id: string
    fields?: any[]
    object3D?: any
    geometry?: {
      type: string
      coordinates: [number, number]
    }
  } | null
  onSubmit?: (data: any) => void
  onSwitchToEdit?: () => void
  isSubmitting?: boolean
  options: {
    projects: any[]
    roads: any[]
    regions: any[]
    directories: any[]
  }
}

export default function TreeFormDrawer({
  open,
  onClose,
  mode,
  treeData,
  onSubmit,
  onSwitchToEdit,
  isSubmitting = false,
  options,
}: TreeFormDrawerProps) {
  const isViewMode = mode === 'view'
  const title = isViewMode ? 'Chi tiết đèn' : 'Chỉnh sửa đèn'

  const handleSubmit = (data: any) => {
    onSubmit?.(data)
  }

  // Handler riêng cho nút chỉnh sửa - ngăn mọi side effect
  const handleSwitchToEditClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    onSwitchToEdit?.()
  }

  // Không render gì nếu drawer đóng (giữ DOM clean)
  if (!open) return null

  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'white',
        boxShadow: '4px 0 12px rgba(0,0,0,0.15)',
        zIndex: 30,
        // Animation slide từ trái
        animation: 'slideInFromLeft 0.2s ease-out',
        '@keyframes slideInFromLeft': {
          '0%': {
            transform: 'translateX(-100%)',
            opacity: 0,
          },
          '100%': {
            transform: 'translateX(0)',
            opacity: 1,
          },
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          p: 2,
          borderBottom: '1px solid #e0e0e0',
          backgroundColor: isViewMode ? '#f5f5f5' : '#e3f2fd',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {isViewMode ? (
            <VisibilityIcon color="action" />
          ) : (
            <EditIcon color="primary" />
          )}
          <Typography variant="h6" fontWeight={600}>
            {title}
          </Typography>
        </Box>
        <IconButton onClick={onClose} size="small">
          <CloseIcon />
        </IconButton>
      </Box>

      {/* Content */}
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          p: 2,
          backgroundColor: '#f8f9fa',
          // Custom scrollbar
          '&::-webkit-scrollbar': { width: '6px' },
          '&::-webkit-scrollbar-track': { background: '#f1f1f1', borderRadius: '4px' },
          '&::-webkit-scrollbar-thumb': { background: '#c1c1c1', borderRadius: '4px' },
          '&::-webkit-scrollbar-thumb:hover': { background: '#a8a8a8' },
        }}
      >
        {treeData ? (
          <DynamicForm
            key={`form-${mode}-${treeData.id}`}
            onSubmit={handleSubmit}
            initialValues={treeData.fields}
            initialObject3D={treeData.object3D}
            initialGeometry={treeData.geometry}
            options={options}
            isMappingMode={false}
            readOnly={isViewMode}
            variant="drawer"
          />
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 200 }}>
            <CircularProgress />
          </Box>
        )}
      </Box>

      {/* Footer Actions */}
      <Divider />
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          p: 2,
          backgroundColor: 'white',
        }}
      >
        <Button type="button" onClick={onClose} color="inherit" disabled={isSubmitting}>
          Đóng
        </Button>

        <Box sx={{ display: 'flex', gap: 1 }}>
          {isViewMode ? (
            // View mode: button to switch to Edit
            <Button
              type="button"
              variant="contained"
              color="primary"
              startIcon={<EditIcon />}
              onClick={handleSwitchToEditClick}
            >
              Chỉnh sửa
            </Button>
          ) : (
            // Edit mode: Save button
            <Button
              type="submit"
              form="tree-form"
              variant="contained"
              color="primary"
              disabled={isSubmitting}
              startIcon={isSubmitting ? <CircularProgress size={16} color="inherit" /> : null}
            >
              {isSubmitting ? 'Đang lưu...' : 'Lưu thay đổi'}
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  )
}
