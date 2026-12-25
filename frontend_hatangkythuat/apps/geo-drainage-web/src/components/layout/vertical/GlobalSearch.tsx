'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import Popper from '@mui/material/Popper'
import Paper from '@mui/material/Paper'
import ClickAwayListener from '@mui/material/ClickAwayListener'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import ListSubheader from '@mui/material/ListSubheader'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'

import { searchApi, type SearchResultGroup, type SearchResultItem } from '@/lib/services/searchApi'

const GROUP_ICON: Record<string, string> = {
  incidents: 'ri-alarm-warning-line',
  inspections: 'ri-search-eye-line',
  plans: 'ri-calendar-check-line',
  work_orders: 'ri-hammer-line',
  acceptances: 'ri-checkbox-circle-line',
  drainage_assets: 'ri-water-flash-line',
  water_supply_assets: 'ri-drop-line',
}

const itemPrimaryText = (item: SearchResultItem) =>
  item.incident_code || item.inspection_code || item.plan_name || item.plan_code ||
  item.work_order_code || item.acceptance_code || item.asset_name || item.asset_code || item.name

const itemSecondaryText = (item: SearchResultItem) => {
  const parts: string[] = []
  if (item.status) parts.push(item.status)
  if (item.plan_status) parts.push(item.plan_status)
  if (item.acceptance_result) parts.push(item.acceptance_result)
  if (item.asset_subtype) parts.push(item.asset_subtype)
  return parts.join(' • ')
}

const GlobalSearch = () => {
  const router = useRouter()
  const anchorRef = useRef<HTMLDivElement>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [groups, setGroups] = useState<SearchResultGroup[]>([])
  const [searched, setSearched] = useState(false)

  // Responsive state for mobile search Dialog
  const theme = useTheme()
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'))
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false)

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    const q = query.trim()
    if (q.length < 2) {
      setGroups([])
      setSearched(false)
      setLoading(false)
      return
    }
    setLoading(true)
    debounceRef.current = setTimeout(() => {
      searchApi
        .global(q)
        .then(res => {
          setGroups(res.groups || [])
          setSearched(true)
        })
        .catch(() => {
          setGroups([])
          setSearched(true)
        })
        .finally(() => setLoading(false))
    }, 300)
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [query])

  const handleSelect = (route: string) => {
    setOpen(false)
    setIsMobileSearchOpen(false)
    setQuery('')
    setGroups([])
    router.push(route)
  }

  const totalResults = groups.reduce((sum, g) => sum + g.items.length, 0)
  const showDropdown = open && query.trim().length >= 2

  if (isMobile) {
    return (
      <>
        <IconButton onClick={() => setIsMobileSearchOpen(true)} sx={{ color: 'text.secondary', p: 1 }}>
          <i className='ri-search-line' style={{ fontSize: 20 }} />
        </IconButton>
        <Dialog
          open={isMobileSearchOpen}
          onClose={() => {
            setIsMobileSearchOpen(false)
            setQuery('')
          }}
          fullWidth
          maxWidth='sm'
          scroll='paper'
          PaperProps={{
            sx: {
              position: 'fixed',
              top: 50,
              m: 2,
              width: 'calc(100% - 32px)',
            }
          }}
        >
          <DialogContent sx={{ p: 2 }}>
            <TextField
              autoFocus
              size='small'
              fullWidth
              placeholder='Tìm sự cố, phiếu CV, kế hoạch...'
              value={query}
              onChange={e => setQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position='start'>
                    <i className='ri-search-line' style={{ fontSize: 16 }} />
                  </InputAdornment>
                ),
                endAdornment: loading ? (
                  <InputAdornment position='end'>
                    <CircularProgress size={14} />
                  </InputAdornment>
                ) : null,
              }}
            />
            <Box sx={{ mt: 1, maxHeight: 300, overflowY: 'auto' }}>
              {loading && groups.length === 0 ? (
                <Box sx={{ p: 2, display: 'flex', justifyContent: 'center' }}>
                  <CircularProgress size={20} />
                </Box>
              ) : totalResults === 0 ? (
                query.trim().length >= 2 && (
                  <Box sx={{ p: 2 }}>
                    <Typography variant='body2' color='text.secondary'>
                      Không tìm thấy kết quả phù hợp.
                    </Typography>
                  </Box>
                )
              ) : (
                <List dense disablePadding>
                  {groups.map(group => (
                    <React.Fragment key={group.group}>
                      <ListSubheader sx={{ lineHeight: '32px', bgcolor: 'action.hover' }}>{group.label}</ListSubheader>
                      {group.items.map(item => (
                        <ListItemButton key={item.name} onClick={() => handleSelect(item.route)}>
                          <ListItemIcon sx={{ minWidth: 32 }}>
                            <i className={GROUP_ICON[group.group] || 'ri-file-list-line'} style={{ fontSize: 18 }} />
                          </ListItemIcon>
                          <ListItemText
                            primary={itemPrimaryText(item)}
                            secondary={itemSecondaryText(item) || undefined}
                            primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                            secondaryTypographyProps={{ variant: 'caption' }}
                          />
                        </ListItemButton>
                      ))}
                    </React.Fragment>
                  ))}
                </List>
              )}
            </Box>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  return (
    <Box ref={anchorRef} sx={{ position: 'relative', width: { xs: 160, sm: 220, md: 300 } }}>
      <TextField
        size='small'
        fullWidth
        placeholder='Tìm sự cố, phiếu CV, kế hoạch...'
        value={query}
        onChange={e => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false)
        }}
        InputProps={{
          startAdornment: (
            <InputAdornment position='start'>
              <i className='ri-search-line' style={{ fontSize: 16 }} />
            </InputAdornment>
          ),
          endAdornment: loading ? (
            <InputAdornment position='end'>
              <CircularProgress size={14} />
            </InputAdornment>
          ) : null,
        }}
      />
      <Popper
        open={showDropdown}
        anchorEl={anchorRef.current}
        placement='bottom-start'
        style={{ zIndex: 1300, width: Math.max(anchorRef.current?.offsetWidth || 0, 320) }}
      >
        <ClickAwayListener onClickAway={() => setOpen(false)}>
          <Paper elevation={6} sx={{ mt: 1, maxHeight: 420, overflowY: 'auto' }}>
            {loading && groups.length === 0 ? (
              <Box sx={{ p: 2, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={20} />
              </Box>
            ) : totalResults === 0 ? (
              <Box sx={{ p: 2 }}>
                <Typography variant='body2' color='text.secondary'>
                  {searched ? 'Không tìm thấy kết quả phù hợp.' : 'Nhập ít nhất 2 ký tự để tìm kiếm.'}
                </Typography>
              </Box>
            ) : (
              <List dense disablePadding>
                {groups.map(group => (
                  <React.Fragment key={group.group}>
                    <ListSubheader sx={{ lineHeight: '32px', bgcolor: 'action.hover' }}>{group.label}</ListSubheader>
                    {group.items.map(item => (
                      <ListItemButton key={item.name} onClick={() => handleSelect(item.route)}>
                        <ListItemIcon sx={{ minWidth: 32 }}>
                          <i className={GROUP_ICON[group.group] || 'ri-file-list-line'} style={{ fontSize: 18 }} />
                        </ListItemIcon>
                        <ListItemText
                          primary={itemPrimaryText(item)}
                          secondary={itemSecondaryText(item) || undefined}
                          primaryTypographyProps={{ variant: 'body2', fontWeight: 500 }}
                          secondaryTypographyProps={{ variant: 'caption' }}
                        />
                      </ListItemButton>
                    ))}
                  </React.Fragment>
                ))}
              </List>
            )}
          </Paper>
        </ClickAwayListener>
      </Popper>
    </Box>
  )
}

export default GlobalSearch
