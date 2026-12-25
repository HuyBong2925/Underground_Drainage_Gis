'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

import Badge from '@mui/material/Badge'
import IconButton from '@mui/material/IconButton'
import Popover from '@mui/material/Popover'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Divider from '@mui/material/Divider'
import List from '@mui/material/List'
import ListItemButton from '@mui/material/ListItemButton'
import ListItemAvatar from '@mui/material/ListItemAvatar'
import ListItemText from '@mui/material/ListItemText'
import Avatar from '@mui/material/Avatar'
import Chip from '@mui/material/Chip'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import CircularProgress from '@mui/material/CircularProgress'

import {
  notificationApi,
  NOTIFICATION_TYPE_LABEL,
  PRIORITY_COLOR,
  type StreetlightNotification,
} from '@/lib/services/notificationApi'

function timeAgo(iso?: string) {
  if (!iso) return ''
  const t = new Date(iso.replace(' ', 'T') + (iso.endsWith('Z') ? '' : 'Z'))
  const diff = (Date.now() - t.getTime()) / 1000
  if (diff < 60) return 'vừa xong'
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`
  if (diff < 604800) return `${Math.floor(diff / 86400)} ngày trước`
  return t.toLocaleDateString('vi-VN')
}

const POLL_INTERVAL_MS = 30_000

const NotificationDropdown = () => {
  const router = useRouter()
  const anchorRef = useRef<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [items, setItems] = useState<StreetlightNotification[]>([])
  const [loading, setLoading] = useState(false)

  const fetchCount = async () => {
    try {
      const { unread_count } = await notificationApi.getUnreadCount()
      setUnread(unread_count ?? 0)
    } catch {
      /* ignore - keep last count */
    }
  }

  const fetchList = async () => {
    setLoading(true)
    try {
      const res = await notificationApi.list({ limit: 8 })
      setItems(res.data || [])
      setUnread(res.unread_count ?? 0)
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchCount()
    const id = setInterval(fetchCount, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  const handleOpen = () => {
    setOpen(true)
    fetchList()
  }

  const handleClose = () => setOpen(false)

  const handleItemClick = async (n: StreetlightNotification) => {
    if (!n.is_read) {
      try {
        await notificationApi.markRead(n.name)
        setItems(prev => prev.map(x => (x.name === n.name ? { ...x, is_read: 1 } : x)))
        setUnread(c => Math.max(0, c - 1))
      } catch {
        /* ignore */
      }
    }
    handleClose()
    if (n.link_url) {
      router.push(n.link_url)
    } else if (n.link_doctype && n.link_name) {
      router.push(`/${n.link_doctype.toLowerCase().replace(/ /g, '-')}/${n.link_name}`)
    }
  }

  const handleMarkAll = async () => {
    try {
      await notificationApi.markAllRead()
      setItems(prev => prev.map(x => ({ ...x, is_read: 1 })))
      setUnread(0)
    } catch {
      /* ignore */
    }
  }

  return (
    <>
      <Tooltip title='Thông báo'>
        <IconButton ref={anchorRef} onClick={handleOpen} className='text-textPrimary'>
          <Badge color='error' badgeContent={unread} max={99} invisible={unread === 0}>
            <i className='ri-notification-2-line' />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorRef.current}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 380, maxHeight: 520, overflow: 'hidden' } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2, py: 1.5 }}>
          <Box>
            <Typography variant='subtitle1' fontWeight={600}>
              Thông báo
            </Typography>
            <Typography variant='caption' color='text.secondary'>
              {unread} chưa đọc
            </Typography>
          </Box>
          <Button size='small' onClick={handleMarkAll} disabled={unread === 0}>
            Đánh dấu đã đọc
          </Button>
        </Box>
        <Divider />
        {loading ? (
          <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}>
            <CircularProgress size={24} />
          </Box>
        ) : items.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
            <i className='ri-notification-off-line' style={{ fontSize: 32 }} />
            <Typography variant='body2' sx={{ mt: 1 }}>
              Không có thông báo
            </Typography>
          </Box>
        ) : (
          <List sx={{ maxHeight: 380, overflow: 'auto', p: 0 }}>
            {items.map(n => (
              <ListItemButton
                key={n.name}
                onClick={() => handleItemClick(n)}
                sx={{
                  alignItems: 'flex-start',
                  bgcolor: n.is_read ? 'transparent' : 'action.hover',
                  borderLeft: n.is_read ? 'none' : '3px solid',
                  borderLeftColor: 'primary.main',
                  py: 1.2,
                }}
              >
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: 'primary.lighter', color: 'primary.main', width: 36, height: 36 }}>
                    <i className={n.icon || 'ri-notification-line'} />
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                      <Typography variant='body2' fontWeight={n.is_read ? 400 : 600} sx={{ flex: 1, lineHeight: 1.3 }}>
                        {n.title}
                      </Typography>
                      <Typography variant='caption' color='text.secondary' sx={{ whiteSpace: 'nowrap' }}>
                        {timeAgo(n.creation)}
                      </Typography>
                    </Box>
                  }
                  secondary={
                    <Box sx={{ mt: 0.5, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      {n.message && (
                        <Typography variant='caption' color='text.secondary' sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {n.message}
                        </Typography>
                      )}
                      <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <Chip
                          size='small'
                          label={NOTIFICATION_TYPE_LABEL[n.notification_type] || n.notification_type}
                          variant='outlined'
                          sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                        {n.priority && n.priority !== 'Normal' && (
                          <Chip
                            size='small'
                            label={n.priority}
                            color={PRIORITY_COLOR[n.priority] || 'default'}
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        )}
                      </Box>
                    </Box>
                  }
                />
              </ListItemButton>
            ))}
          </List>
        )}
        <Divider />
        <Box sx={{ p: 1, textAlign: 'center' }}>
          <Button
            fullWidth
            size='small'
            onClick={() => {
              handleClose()
              router.push('/notifications')
            }}
          >
            Xem tất cả thông báo
          </Button>
        </Box>
      </Popover>
    </>
  )
}

export default NotificationDropdown
