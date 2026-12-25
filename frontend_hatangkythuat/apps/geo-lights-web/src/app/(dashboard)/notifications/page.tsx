'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Stack from '@mui/material/Stack'
import IconButton from '@mui/material/IconButton'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import CircularProgress from '@mui/material/CircularProgress'
import Pagination from '@mui/material/Pagination'
import Avatar from '@mui/material/Avatar'

import {
  notificationApi,
  NOTIFICATION_TYPE_LABEL,
  PRIORITY_COLOR,
  type StreetlightNotification,
} from '@/lib/services/notificationApi'

const TYPES = Object.keys(NOTIFICATION_TYPE_LABEL)

function timeAgo(iso?: string) {
  if (!iso) return ''
  const t = new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'))
  const diff = (Date.now() - t.getTime()) / 1000
  if (diff < 60) return 'vừa xong'
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`
  return t.toLocaleString('vi-VN')
}

const PAGE_SIZE = 20

const NotificationsPage = () => {
  const router = useRouter()
  const [items, setItems] = useState<StreetlightNotification[]>([])
  const [total, setTotal] = useState(0)
  const [unread, setUnread] = useState(0)
  const [page, setPage] = useState(1)
  const [filterType, setFilterType] = useState('')
  const [onlyUnread, setOnlyUnread] = useState<0 | 1>(0)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const res = await notificationApi.list({
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
        only_unread: onlyUnread,
        notification_type: filterType || undefined,
      })
      setItems(res.data || [])
      setTotal(res.total || 0)
      setUnread(res.unread_count || 0)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [page, filterType, onlyUnread])

  const handleClick = async (n: StreetlightNotification) => {
    if (!n.is_read) {
      try {
        await notificationApi.markRead(n.name)
        setItems(prev => prev.map(x => (x.name === n.name ? { ...x, is_read: 1 } : x)))
        setUnread(c => Math.max(0, c - 1))
      } catch {
        /* ignore */
      }
    }
    if (n.link_url) router.push(n.link_url)
  }

  const handleMarkAll = async () => {
    await notificationApi.markAllRead()
    setItems(prev => prev.map(x => ({ ...x, is_read: 1 })))
    setUnread(0)
  }

  const handleDelete = async (name: string) => {
    if (!confirm('Xóa thông báo này?')) return
    await notificationApi.delete(name)
    load()
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Card>
        <CardHeader
          title={
            <Stack direction='row' alignItems='center' gap={1.5}>
              <i className='ri-notification-2-line' style={{ fontSize: 22 }} />
              <Typography variant='h6'>Thông báo</Typography>
              <Chip size='small' label={`${unread} chưa đọc`} color={unread ? 'error' : 'default'} />
            </Stack>
          }
          action={
            <Button variant='outlined' size='small' onClick={handleMarkAll} disabled={unread === 0}>
              Đánh dấu tất cả đã đọc
            </Button>
          }
        />
        <CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} sx={{ mb: 2 }}>
            <TextField
              select
              size='small'
              label='Loại thông báo'
              value={filterType}
              onChange={e => {
                setFilterType(e.target.value)
                setPage(1)
              }}
              sx={{ minWidth: 220 }}
            >
              <MenuItem value=''>Tất cả</MenuItem>
              {TYPES.map(t => (
                <MenuItem key={t} value={t}>
                  {NOTIFICATION_TYPE_LABEL[t]}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              size='small'
              label='Trạng thái'
              value={onlyUnread}
              onChange={e => {
                setOnlyUnread(Number(e.target.value) as 0 | 1)
                setPage(1)
              }}
              sx={{ minWidth: 180 }}
            >
              <MenuItem value={0}>Tất cả</MenuItem>
              <MenuItem value={1}>Chỉ chưa đọc</MenuItem>
            </TextField>
          </Stack>

          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : items.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
              <i className='ri-notification-off-line' style={{ fontSize: 48 }} />
              <Typography sx={{ mt: 1 }}>Không có thông báo nào</Typography>
            </Box>
          ) : (
            <Stack divider={<Box sx={{ borderBottom: '1px solid', borderColor: 'divider' }} />}>
              {items.map(n => (
                <Stack
                  key={n.name}
                  direction='row'
                  gap={2}
                  sx={{
                    py: 1.5,
                    px: 1,
                    cursor: 'pointer',
                    alignItems: 'flex-start',
                    bgcolor: n.is_read ? 'transparent' : 'action.hover',
                    borderLeft: '3px solid',
                    borderLeftColor: n.is_read ? 'transparent' : 'primary.main',
                    '&:hover': { bgcolor: 'action.selected' },
                    transition: 'background 120ms',
                  }}
                  onClick={() => handleClick(n)}
                >
                  <Avatar sx={{ bgcolor: 'primary.lighter', color: 'primary.main' }}>
                    <i className={n.icon || 'ri-notification-line'} />
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction='row' alignItems='center' gap={1} sx={{ mb: 0.25 }}>
                      <Typography variant='body1' fontWeight={n.is_read ? 400 : 600}>
                        {n.title}
                      </Typography>
                      {n.priority && n.priority !== 'Normal' && (
                        <Chip
                          size='small'
                          label={n.priority}
                          color={PRIORITY_COLOR[n.priority] || 'default'}
                          sx={{ height: 20 }}
                        />
                      )}
                    </Stack>
                    {n.message && (
                      <Typography variant='body2' color='text.secondary' sx={{ mb: 0.5 }}>
                        {n.message}
                      </Typography>
                    )}
                    <Stack direction='row' alignItems='center' gap={1}>
                      <Chip
                        size='small'
                        variant='outlined'
                        label={NOTIFICATION_TYPE_LABEL[n.notification_type] || n.notification_type}
                        sx={{ height: 20 }}
                      />
                      <Typography variant='caption' color='text.secondary'>
                        {timeAgo(n.creation)}
                      </Typography>
                    </Stack>
                  </Box>
                  <Tooltip title='Xóa'>
                    <IconButton
                      size='small'
                      onClick={e => {
                        e.stopPropagation()
                        handleDelete(n.name)
                      }}
                    >
                      <i className='ri-close-line' />
                    </IconButton>
                  </Tooltip>
                </Stack>
              ))}
            </Stack>
          )}

          {total > PAGE_SIZE && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
              <Pagination
                count={Math.ceil(total / PAGE_SIZE)}
                page={page}
                onChange={(_, v) => setPage(v)}
                color='primary'
              />
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}

export default NotificationsPage
