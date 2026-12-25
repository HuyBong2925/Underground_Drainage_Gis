'use client'
import React, { useState } from 'react'
import { ChevronDown, Layers } from 'lucide-react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Check from '@mui/icons-material/Check'
import STYLES, { type StyleId } from '@/lib/map/default_styles'

interface BaseMapDropdownProps {
  activeStyle: StyleId
  onChange: (id: StyleId) => void
  /** Render as inline pill (no fixed position). Use when placed inside an existing toolbar group. */
  inline?: boolean
}

export default function BaseMapDropdown({ activeStyle, onChange, inline = true }: BaseMapDropdownProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
  const open = Boolean(anchorEl)
  const current = STYLES[activeStyle] || STYLES.GOOGLE

  return (
    <Box sx={inline ? {} : { position: 'absolute', top: 12, right: 12, zIndex: 20 }}>
      <Button
        onClick={e => setAnchorEl(e.currentTarget)}
        startIcon={<Layers size={14} />}
        endIcon={<ChevronDown size={14} />}
        sx={{
          bgcolor: 'white', color: '#374151', textTransform: 'none', fontWeight: 500, fontSize: '0.875rem',
          border: '1px solid #e5e7eb', borderRadius: '8px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
          px: 1.5, py: 1, minWidth: 0, height: 36,
          '&:hover': { bgcolor: '#f9fafb' },
        }}
      >
        {current.name}
      </Button>
      <Menu
        anchorEl={anchorEl} open={open} onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 0.5, minWidth: 200, boxShadow: '0 10px 25px rgba(0,0,0,0.15)', border: '1px solid #e5e7eb' } } }}
      >
        {(Object.keys(STYLES) as StyleId[]).map(id => (
          <MenuItem
            key={id} selected={id === activeStyle}
            onClick={() => { onChange(id); setAnchorEl(null) }}
            sx={{
              fontSize: '0.875rem', display: 'flex', justifyContent: 'space-between',
              '&.Mui-selected': { color: '#2563eb', fontWeight: 600, bgcolor: 'transparent' },
              '&.Mui-selected:hover': { bgcolor: '#eff6ff' },
            }}
          >
            <span>{STYLES[id].name}</span>
            {id === activeStyle && <Check sx={{ fontSize: 16, color: '#2563eb' }} />}
          </MenuItem>
        ))}
      </Menu>
    </Box>
  )
}
