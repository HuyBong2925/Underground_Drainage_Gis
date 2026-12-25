import { SxProps, Theme } from '@mui/material/styles'

export const filterBarCardSx: SxProps<Theme> = {
  mb: 3,
  borderRadius: 2,
  boxShadow: '0 1px 8px rgba(0,0,0,0.07)',
  border: theme => `1px solid ${theme.palette.divider}`,
}

export const filterBarContentSx: SxProps<Theme> = {
  py: 2,
  px: { xs: 2, md: 2.5 },
}

export const filterFormControlSx: SxProps<Theme> = {
  '& .MuiOutlinedInput-root': {
    borderRadius: 2,
    bgcolor: 'background.paper',
    height: 32,
    fontSize: '0.875rem',
  },
  '& .MuiInputLabel-root': {
    fontSize: '0.875rem',
    transform: 'translate(14px, 7px) scale(1)',
  },
  '& .MuiInputLabel-shrink': {
    transform: 'translate(14px, -8px) scale(0.75)',
  },
}

export const pageTitleSx: SxProps<Theme> = {
  fontWeight: 700,
  fontSize: '1.75rem',
  color: theme => theme.palette.mode === 'dark' ? 'text.primary' : '#1e293b',
}

export const headerActionsBoxSx: SxProps<Theme> = {
  display: 'flex',
  gap: 1.5,
  alignItems: 'center',
  flexWrap: 'wrap',
  justifyContent: { xs: 'flex-start', md: 'flex-end' },
}

export const searchInputSx: SxProps<Theme> = {
  backgroundColor: 'background.paper',
  borderRadius: 2,
  '& .MuiOutlinedInput-root': {
    borderRadius: 2,
    height: 32,
    fontSize: '0.875rem',
  },
  '& .MuiInputAdornment-root': {
    color: '#9ca3af',
  },
}

export const actionBtnSquareSx: SxProps<Theme> = {
  height: 32,
  borderRadius: 2,
  px: 2,
  gap: 0.75,
  textTransform: 'none',
  fontWeight: 600,
  fontSize: '0.875rem',
  whiteSpace: 'nowrap',
}

export const resetFilterButtonSx = (hasActiveFilter: boolean): SxProps<Theme> => ({
  border: '1px solid',
  borderColor: theme => hasActiveFilter ? '#fecaca' : (theme.palette.mode === 'dark' ? 'divider' : '#e5e7eb'),
  color: hasActiveFilter ? '#ef4444' : '#9ca3af',
  borderRadius: 2,
  width: 32,
  height: 32,
  backgroundColor: theme => theme.palette.mode === 'dark' ? 'background.default' : '#fff',
  '&:hover': {
    backgroundColor: theme => hasActiveFilter 
      ? (theme.palette.mode === 'dark' ? 'rgba(239, 68, 68, 0.16)' : '#fef2f2') 
      : (theme.palette.mode === 'dark' ? 'action.hover' : '#f9fafb'),
    borderColor: hasActiveFilter ? '#fca5a5' : '#d1d5db',
  },
  '&.Mui-disabled': {
    borderColor: theme => theme.palette.mode === 'dark' ? 'action.disabledBackground' : '#e5e7eb',
    color: '#d1d5db',
    backgroundColor: theme => theme.palette.mode === 'dark' ? 'transparent' : '#fff',
  },
})


export const tableCardSx: SxProps<Theme> = {
  borderRadius: 2,
  boxShadow: '0 1px 8px rgba(0,0,0,0.07)',
  border: theme => `1px solid ${theme.palette.divider}`,
  overflow: 'hidden',
}

export const tableCardHeaderBoxSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  px: 3,
  pt: 2,
  pb: 1.5,
  fontWeight: 700,
  fontSize: '1rem',
  color: theme => theme.palette.mode === 'dark' ? 'text.primary' : '#1e293b',
}

export const tableHeadCellSx: SxProps<Theme> = {
  fontWeight: 700,
  color: theme => theme.palette.mode === 'dark' ? 'text.primary' : '#374151',
  fontSize: '0.875rem',
  bgcolor: 'action.hover',
  borderBottom: theme => `2px solid ${theme.palette.divider}`,
  py: 1.5,
  px: 2,
  whiteSpace: 'nowrap',
}

export const tableBodyRowHoverSx: SxProps<Theme> = {
  '&:hover': { bgcolor: theme => theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : '#f8faff' },
  '& .MuiTableCell-root': {
    borderBottom: theme => `1px solid ${theme.palette.divider}`,
    py: 1.25,
    px: 2,
    fontSize: '0.875rem',
    color: theme => theme.palette.mode === 'dark' ? 'text.primary' : '#374151',
  },
}

export const assetNameCellBoxSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 1.5,
}

export const assetIconSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#0369a1',
  fontSize: '1.1rem',
  flexShrink: 0,
}

export const projectBadgeSx: SxProps<Theme> = {
  display: 'inline-flex',
  alignItems: 'center',
  px: 1.5,
  py: 0.35,
  borderRadius: '20px',
  bgcolor: '#ede9fe',
  color: '#7c3aed',
  fontSize: '0.75rem',
  fontWeight: 500,
  whiteSpace: 'nowrap',
}

export const actionCellBoxSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 0.25,
}

export const viewIconBtnSx: SxProps<Theme> = {
  color: '#2563eb',
  p: 0.75,
  '&:hover': { bgcolor: '#dbeafe', borderRadius: 1.5 },
}

export const editIconBtnSx: SxProps<Theme> = {
  color: '#2563eb',
  p: 0.75,
  '&:hover': { bgcolor: '#dbeafe', borderRadius: 1.5 },
}

export const delete3dIconBtnSx: SxProps<Theme> = {
  color: '#d97706',
  p: 0.75,
  '&:hover': { bgcolor: '#fef3c7', borderRadius: 1.5 },
}

export const deleteIconBtnSx: SxProps<Theme> = {
  color: '#dc2626',
  p: 0.75,
  '&:hover': { bgcolor: '#fee2e2', borderRadius: 1.5 },
}