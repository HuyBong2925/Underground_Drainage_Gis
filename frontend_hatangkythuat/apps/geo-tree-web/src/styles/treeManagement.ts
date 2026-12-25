import { SxProps, Theme } from '@mui/material/styles'

// ─── Filter Sidebar ───────────────────────────────────────────────────────────

export const filterCardSx: SxProps<Theme> = {
  borderRadius: 3,
  boxShadow: '0 1px 8px rgba(0,0,0,0.07)',
  border: '1px solid #f0f0f0',
}

export const filterCardHeaderBoxSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  px: 2,
  pt: 2,
  pb: 1,
}

export const filterTitleSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  fontWeight: 700,
  fontSize: '0.95rem',
  color: '#1e293b',
}

export const clearFilterLinkSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 0.5,
  fontSize: '0.8rem',
  color: '#3b82f6',
  cursor: 'pointer',
  '&:hover': { color: '#1d4ed8' },
  transition: 'color 0.15s',
  fontWeight: 500,
  textDecoration: 'none',
  border: 'none',
  background: 'none',
  p: 0,
}

export const filterCardContentSx: SxProps<Theme> = {
  display: 'flex',
  flexDirection: 'column',
  gap: 0,
  pt: '0 !important',
  px: 2,
  pb: 2,
}

export const filterFormControlSx: SxProps<Theme> = {
  '& .MuiOutlinedInput-root': {
    borderRadius: 2,
    bgcolor: '#fff',
    fontSize: '0.875rem',
  },
  '& .MuiInputLabel-root': {
    fontSize: '0.875rem',
  },
}

export const applyFilterBtnSx: SxProps<Theme> = {
  mt: 2,
  borderRadius: 2,
  textTransform: 'none',
  fontWeight: 600,
  py: 1.2,
  fontSize: '0.875rem',
  width: '100%',
  display: 'flex',
  gap: 1,
}

// ─── Page Header ──────────────────────────────────────────────────────────────

export const pageTitleSx: SxProps<Theme> = {
  fontWeight: 700,
  fontSize: '1.75rem',
  color: '#1e293b',
}

export const headerActionsBoxSx: SxProps<Theme> = {
  display: 'flex',
  gap: 1.5,
  alignItems: 'center',
}

export const searchInputSx: SxProps<Theme> = {
  backgroundColor: 'white',
  borderRadius: 2,
  minWidth: 320,
  '& .MuiOutlinedInput-root': {
    borderRadius: 2,
    height: 42,
    fontSize: '0.875rem',
  },
  '& .MuiInputAdornment-root': {
    color: '#9ca3af',
  },
}

export const actionBtnSquareSx: SxProps<Theme> = {
  height: 42,
  borderRadius: 2,
  px: 2,
  gap: 0.75,
  textTransform: 'none',
  fontWeight: 600,
  fontSize: '0.875rem',
  whiteSpace: 'nowrap',
}

// ─── Table Card ───────────────────────────────────────────────────────────────

export const tableCardSx: SxProps<Theme> = {
  borderRadius: 3,
  boxShadow: '0 1px 8px rgba(0,0,0,0.07)',
  border: '1px solid #f0f0f0',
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
  color: '#1e293b',
}

export const tableContainerSx: SxProps<Theme> = {
  '& .MuiTableContainer-root': {
    borderRadius: 0,
    border: 'none',
  },
}

export const tableHeadCellSx: SxProps<Theme> = {
  fontWeight: 700,
  color: '#374151',
  fontSize: '0.875rem',
  bgcolor: 'transparent',
  borderBottom: '2px solid #e5e7eb',
  py: 1.5,
  px: 2,
  whiteSpace: 'nowrap',
}

export const tableBodyRowHoverSx: SxProps<Theme> = {
  '&:hover': { bgcolor: '#f8faff' },
  '& .MuiTableCell-root': {
    borderBottom: '1px solid #f3f4f6',
    py: 1.25,
    px: 2,
    fontSize: '0.875rem',
    color: '#374151',
  },
}

export const treeNameCellBoxSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  gap: 1.5,
}

export const treeIconSx: SxProps<Theme> = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#16a34a',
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
