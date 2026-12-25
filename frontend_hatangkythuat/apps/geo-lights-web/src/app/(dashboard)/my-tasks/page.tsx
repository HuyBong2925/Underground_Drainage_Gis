'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Grid from '@mui/material/Grid'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import LinearProgress from '@mui/material/LinearProgress'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Slider from '@mui/material/Slider'
import Divider from '@mui/material/Divider'
import Tooltip from '@mui/material/Tooltip'
import Avatar from '@mui/material/Avatar'
import { useTheme } from '@mui/material/styles'

import {
  myTasksApi,
  WO_STATUS_COLOR,
  WO_STATUS_LABEL,
  type MyWorkOrder,
  type MyTasksSummary,
  type MyWorkOrderDetail,
} from '@/lib/services/myTasksApi'
import {
  notificationApi,
  NOTIFICATION_TYPE_LABEL,
  PRIORITY_COLOR as NOTIFICATION_PRIORITY_COLOR,
  type StreetlightNotification,
} from '@/lib/services/notificationApi'
import { useUser } from '@/lib/store/UserContext'

const PRIORITY_COLOR: Record<string, 'default' | 'info' | 'warning' | 'error'> = {
  Low: 'default',
  Normal: 'info',
  Medium: 'info',
  High: 'warning',
  Urgent: 'error',
}

const KpiCard = ({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) => {
  const theme = useTheme()
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction='row' alignItems='center' justifyContent='space-between'>
          <Box>
            <Typography variant='caption' color='text.secondary'>
              {label}
            </Typography>
            <Typography variant='h4' fontWeight={600}>
              {value}
            </Typography>
          </Box>
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: (theme.palette[color as 'primary'] as any)?.lighter || theme.palette.action.hover,
              color: (theme.palette[color as 'primary'] as any)?.main || theme.palette.text.primary,
              fontSize: 24,
            }}
          >
            <i className={icon} />
          </Box>
        </Stack>
      </CardContent>
    </Card>
  )
}

const formatDate = (d?: string) => {
  if (!d) return '—'
  try {
    return new Date(d).toLocaleDateString('vi-VN')
  } catch {
    return d
  }
}

const timeAgo = (iso?: string) => {
  if (!iso) return ''
  const normalized = iso.includes('T') ? iso : iso.replace(' ', 'T')
  const time = new Date(normalized.endsWith('Z') ? normalized : `${normalized}Z`).getTime()
  if (Number.isNaN(time)) return iso

  const diff = Math.max(0, Math.floor((Date.now() - time) / 1000))
  if (diff < 60) return 'vừa xong'
  if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`
  if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`

  return new Date(time).toLocaleDateString('vi-VN')
}


const toDateKey = (date: Date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

const parseDateOnly = (value?: string) => {
  if (!value) return null
  const [year, month, day] = value.split('T')[0].split('-').map(Number)
  if (!year || !month || !day) return null

  return new Date(year, month - 1, day)
}

const isWorkOrderDone = (status?: string) => ['Đã nghiệm thu đạt', 'Nghiệm thu không đạt', 'Đã đóng'].includes(status || '')

const WorkCalendar = ({ workOrders }: { workOrders: MyWorkOrder[] }) => {
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date()

    return new Date(now.getFullYear(), now.getMonth(), 1)
  })

  const todayKey = toDateKey(new Date())
  const monthLabel = `Tháng ${monthCursor.getMonth() + 1} - ${monthCursor.getFullYear()}`

  const eventsByDate = useMemo(() => {
    return workOrders.reduce<Record<string, MyWorkOrder[]>>((acc, workOrder) => {
      const date = parseDateOnly(workOrder.expected_end_date || workOrder.expected_start_date)
      if (!date) return acc

      const key = toDateKey(date)
      acc[key] = [...(acc[key] || []), workOrder]

      return acc
    }, {})
  }, [workOrders])

  const calendarDays = useMemo(() => {
    const firstDay = new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1)
    const startOffset = (firstDay.getDay() + 6) % 7
    const startDate = new Date(firstDay)
    startDate.setDate(firstDay.getDate() - startOffset)

    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(startDate)
      date.setDate(startDate.getDate() + index)
      const key = toDateKey(date)

      return {
        date,
        key,
        inCurrentMonth: date.getMonth() === monthCursor.getMonth(),
        events: eventsByDate[key] || [],
      }
    })
  }, [eventsByDate, monthCursor])

  const changeMonth = (delta: number) => {
    setMonthCursor(current => new Date(current.getFullYear(), current.getMonth() + delta, 1))
  }

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={<Typography variant='h6'>{monthLabel}</Typography>}
        action={
          <Stack direction='row' gap={1}>
            <IconButton size='small' onClick={() => changeMonth(-1)}>
              <i className='ri-arrow-left-s-line' />
            </IconButton>
            <IconButton size='small' onClick={() => changeMonth(1)}>
              <i className='ri-arrow-right-s-line' />
            </IconButton>
          </Stack>
        }
      />
      <CardContent sx={{ pt: 0 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: 0.75,
            mb: 1,
            textAlign: 'center',
          }}
        >
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(day => (
            <Typography key={day} variant='caption' fontWeight={700} color='text.secondary'>
              {day}
            </Typography>
          ))}
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 0.75 }}>
          {calendarDays.map(day => {
            const hasEvents = day.events.length > 0
            const overdueEvents = day.events.filter(
              item => item.expected_end_date && day.key < todayKey && !isWorkOrderDone(item.status),
            )

            return (
              <Tooltip
                key={day.key}
                arrow
                placement='top'
                disableHoverListener={!hasEvents}
                title={
                  hasEvents ? (
                    <Box sx={{ maxWidth: 260 }}>
                      <Typography variant='subtitle2' sx={{ mb: 0.75 }}>
                        Lịch công việc: {day.date.toLocaleDateString('vi-VN')}
                      </Typography>
                      <Stack spacing={0.75}>
                        {day.events.slice(0, 5).map(event => (
                          <Box key={event.name}>
                            <Typography variant='caption' fontWeight={700} color={isWorkOrderDone(event.status) ? 'success.light' : overdueEvents.includes(event) ? 'error.light' : 'warning.light'}>
                              • {event.work_order_code}
                            </Typography>
                            <Typography variant='caption' display='block'>
                              {event.work_type || event.description || 'Công việc đèn đường'}
                            </Typography>
                          </Box>
                        ))}
                        {day.events.length > 5 && (
                          <Typography variant='caption'>+{day.events.length - 5} công việc khác</Typography>
                        )}
                      </Stack>
                    </Box>
                  ) : (
                    ''
                  )
                }
              >
                <Box
                  sx={{
                    minHeight: 70,
                    p: 0.75,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: day.key === todayKey ? 'primary.main' : 'transparent',
                    bgcolor: hasEvents ? 'warning.lighter' : 'background.paper',
                    color: day.inCurrentMonth ? 'text.primary' : 'text.disabled',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Typography variant='body2' fontWeight={day.key === todayKey ? 700 : 500}>
                    {day.date.getDate()}
                  </Typography>
                  <Stack direction='row' gap={0.25} sx={{ minHeight: 12 }}>
                    {day.events.slice(0, 3).map(event => (
                      <Box
                        key={event.name}
                        sx={{
                          width: 5,
                          height: 5,
                          borderRadius: '50%',
                          bgcolor: isWorkOrderDone(event.status)
                            ? 'success.main'
                            : overdueEvents.includes(event)
                              ? 'error.main'
                              : 'warning.main',
                        }}
                      />
                    ))}
                  </Stack>
                </Box>
              </Tooltip>
            )
          })}
        </Box>
      </CardContent>
    </Card>
  )
}

const MyTasksPage = () => {
  const router = useRouter()
  const { full_name, user } = useUser()
  const [items, setItems] = useState<MyWorkOrder[]>([])
  const [summary, setSummary] = useState<MyTasksSummary>({ total: 0, in_progress: 0, completed: 0, overdue: 0 })
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [notifications, setNotifications] = useState<StreetlightNotification[]>([])
  const [notificationUnread, setNotificationUnread] = useState(0)
  const [notificationsLoading, setNotificationsLoading] = useState(true)

  // Detail dialog
  const [detailFor, setDetailFor] = useState<MyWorkOrder | null>(null)
  const [detailData, setDetailData] = useState<MyWorkOrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // Result submission dialog
  const [submitFor, setSubmitFor] = useState<MyWorkOrder | null>(null)
  const [form, setForm] = useState({
    action_type: '',
    work_result: '',
    progress_percent: 50,
    issue_found: '',
  })
  const [submitting, setSubmitting] = useState(false)

  const loadTasks = async () => {
    setLoading(true)
    try {
      const res = await myTasksApi.list({ status: statusFilter || undefined, limit: 200 })
      setItems(res.work_orders || [])
      setSummary(res.summary || { total: 0, in_progress: 0, completed: 0, overdue: 0 })
    } catch {
      setItems([])
      setSummary({ total: 0, in_progress: 0, completed: 0, overdue: 0 })
    } finally {
      setLoading(false)
    }
  }

  const loadNotifications = async () => {
    setNotificationsLoading(true)
    try {
      const res = await notificationApi.list({ limit: 8, offset: 0, only_unread: 0 })
      setNotifications(res.data || [])
      setNotificationUnread(res.unread_count || 0)
    } catch {
      setNotifications([])
      setNotificationUnread(0)
    } finally {
      setNotificationsLoading(false)
    }
  }

  const refreshAll = async () => {
    await Promise.all([loadTasks(), loadNotifications()])
  }

  useEffect(() => {
    loadTasks()
  }, [statusFilter])

  useEffect(() => {
    loadNotifications()
  }, [])

  const visibleStatuses = useMemo(() => {
    const set = new Set(items.map(i => i.status).filter(Boolean))
    return Array.from(set) as string[]
  }, [items])

  const openSubmit = (wo: MyWorkOrder) => {
    setSubmitFor(wo)
    setForm({ action_type: '', work_result: '', progress_percent: 50, issue_found: '' })
  }

  const openDetail = async (wo: MyWorkOrder) => {
    setDetailFor(wo)
    setDetailData(null)
    setDetailLoading(true)
    try {
      const data = await myTasksApi.getDetail(wo.name)
      setDetailData(data)
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
      setDetailFor(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (!submitFor) return
    setSubmitting(true)
    try {
      await myTasksApi.submitResult({
        work_order: submitFor.name,
        action_type: form.action_type || undefined,
        executor_name: user,    // Link → User cần email (User.name), KHÔNG dùng full_name
        execution_team: full_name || undefined,
        work_result: form.work_result,
        progress_percent: form.progress_percent,
        issue_found: form.issue_found || undefined,
      })
      setSubmitFor(null)
      await loadTasks()
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleNotificationClick = async (notification: StreetlightNotification) => {
    if (!notification.is_read) {
      try {
        await notificationApi.markRead(notification.name)
        setNotifications(prev => prev.map(item => (item.name === notification.name ? { ...item, is_read: 1 } : item)))
        setNotificationUnread(count => Math.max(0, count - 1))
      } catch {
        /* ignore */
      }
    }

    if (notification.link_url) router.push(notification.link_url)
  }

  const handleMarkAllNotificationsRead = async () => {
    if (!notificationUnread) return
    await notificationApi.markAllRead()
    setNotifications(prev => prev.map(item => ({ ...item, is_read: 1 })))
    setNotificationUnread(0)
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction='row' alignItems='center' justifyContent='space-between' sx={{ mb: 2 }}>
        <Box>
          <Typography variant='h5' fontWeight={600}>
            Công việc của tôi
          </Typography>
          <Typography variant='body2' color='text.secondary'>
            Phiếu công việc và thông báo đang được giao cho {full_name || user}
          </Typography>
        </Box>
        <Button variant='outlined' startIcon={<i className='ri-refresh-line' />} onClick={refreshAll}>
          Làm mới
        </Button>
      </Stack>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <KpiCard label='Tổng công việc' value={summary.total} color='primary' icon='ri-task-line' />
        </Grid>
        <Grid item xs={6} md={3}>
          <KpiCard label='Đang thực hiện' value={summary.in_progress} color='info' icon='ri-tools-line' />
        </Grid>
        <Grid item xs={6} md={3}>
          <KpiCard label='Hoàn thành' value={summary.completed} color='success' icon='ri-checkbox-circle-line' />
        </Grid>
        <Grid item xs={6} md={3}>
          <KpiCard label='Quá hạn' value={summary.overdue} color='error' icon='ri-alarm-warning-line' />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        <Grid item xs={12} lg={8}>
          <Stack spacing={2.5}>
            <Card>
              <CardHeader
                title={
                  <Stack direction='row' alignItems='center' gap={2} flexWrap='wrap'>
                    <Typography variant='h6'>Danh sách công việc</Typography>
                    <TextField
                      select
                      size='small'
                      label='Trạng thái'
                      value={statusFilter}
                      onChange={e => setStatusFilter(e.target.value)}
                      sx={{ minWidth: 200 }}
                    >
                      <MenuItem value=''>Tất cả</MenuItem>
                      {visibleStatuses.map(s => (
                        <MenuItem key={s} value={s}>
                          {WO_STATUS_LABEL[s] || s}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Stack>
                }
              />
              <CardContent sx={{ pt: 0 }}>
                {loading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                    <CircularProgress />
                  </Box>
                ) : items.length === 0 ? (
                  <Box sx={{ textAlign: 'center', py: 5, color: 'text.secondary' }}>
                    <i className='ri-inbox-line' style={{ fontSize: 48 }} />
                    <Typography sx={{ mt: 1 }}>Hiện tại bạn không có công việc nào.</Typography>
                  </Box>
                ) : (
                  <Grid container spacing={2}>
                    {items.map(wo => {
                      const overdue =
                        wo.expected_end_date &&
                        new Date(wo.expected_end_date) < new Date() &&
                        !['Đã nghiệm thu đạt', 'Nghiệm thu không đạt'].includes(wo.status || '')
                      return (
                        <Grid item xs={12} md={6} key={wo.name}>
                          <Card
                            variant='outlined'
                            sx={{
                              height: '100%',
                              display: 'flex',
                              flexDirection: 'column',
                              borderLeft: '4px solid',
                              borderLeftColor: overdue ? 'error.main' : 'primary.main',
                            }}
                          >
                            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                              <Stack direction='row' justifyContent='space-between' alignItems='flex-start' sx={{ mb: 1 }}>
                                <Box>
                                  <Typography variant='subtitle1' fontWeight={600}>
                                    {wo.work_order_code}
                                  </Typography>
                                  <Typography variant='caption' color='text.secondary'>
                                    {wo.plan_name || 'Không gắn KH'}
                                  </Typography>
                                </Box>
                                <Stack spacing={0.5} alignItems='flex-end'>
                                  <Chip
                                    size='small'
                                    label={WO_STATUS_LABEL[wo.status || ''] || wo.status}
                                    color={WO_STATUS_COLOR[wo.status || ''] || 'default'}
                                  />
                                  {wo.priority_level && (
                                    <Chip
                                      size='small'
                                      variant='outlined'
                                      label={wo.priority_level}
                                      color={PRIORITY_COLOR[wo.priority_level] || 'default'}
                                    />
                                  )}
                                </Stack>
                              </Stack>

                              <Divider sx={{ my: 1 }} />

                              <Stack spacing={0.5} sx={{ mb: 1.5 }}>
                                <Stack direction='row' gap={1} alignItems='center'>
                                  <i className='ri-tools-line' style={{ color: '#888' }} />
                                  <Typography variant='body2'>{wo.work_type || '—'}</Typography>
                                </Stack>
                                <Stack direction='row' gap={1} alignItems='center'>
                                  <i className='ri-map-pin-line' style={{ color: '#888' }} />
                                  <Typography variant='body2'>{wo.area || '—'}</Typography>
                                </Stack>
                                <Stack direction='row' gap={1} alignItems='center'>
                                  <i className='ri-calendar-line' style={{ color: '#888' }} />
                                  <Typography variant='body2' color={overdue ? 'error.main' : undefined}>
                                    {formatDate(wo.expected_start_date)} → {formatDate(wo.expected_end_date)}
                                    {overdue && ' (quá hạn)'}
                                  </Typography>
                                </Stack>
                              </Stack>

                              {wo.description && (
                                <Typography
                                  variant='body2'
                                  color='text.secondary'
                                  sx={{
                                    mb: 1.5,
                                    display: '-webkit-box',
                                    WebkitLineClamp: 3,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    flex: 1,
                                  }}
                                >
                                  {wo.description}
                                </Typography>
                              )}

                              <Stack direction='row' gap={1} sx={{ mt: 'auto' }}>
                                <Tooltip title='Xem chi tiết'>
                                  <IconButton size='small' onClick={() => openDetail(wo)}>
                                    <i className='ri-eye-line' />
                                  </IconButton>
                                </Tooltip>
                                <Button
                                  size='small'
                                  variant='contained'
                                  fullWidth
                                  startIcon={<i className='ri-check-line' />}
                                  onClick={() => openSubmit(wo)}
                                  disabled={['Đã nghiệm thu đạt'].includes(wo.status || '')}
                                >
                                  Nộp kết quả
                                </Button>
                              </Stack>
                            </CardContent>
                          </Card>
                        </Grid>
                      )
                    })}
                  </Grid>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader
                title={
                  <Stack direction='row' alignItems='center' gap={1} flexWrap='wrap'>
                    <i className='ri-notification-2-line' />
                    <Typography variant='h6'>Thông báo gần đây</Typography>
                    <Chip
                      size='small'
                      label={`${notificationUnread} chưa đọc`}
                      color={notificationUnread ? 'error' : 'default'}
                    />
                  </Stack>
                }
                action={
                  <Button
                    size='small'
                    variant='text'
                    onClick={handleMarkAllNotificationsRead}
                    disabled={!notificationUnread}
                  >
                    Đã đọc
                  </Button>
                }
              />
              <CardContent sx={{ pt: 0 }}>
                {notificationsLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                    <CircularProgress size={28} />
                  </Box>
                ) : notifications.length === 0 ? (
                  <Box sx={{ textAlign: 'center', py: 5, color: 'text.secondary' }}>
                    <i className='ri-notification-off-line' style={{ fontSize: 42 }} />
                    <Typography sx={{ mt: 1 }}>Không có thông báo mới.</Typography>
                  </Box>
                ) : (
                  <Stack divider={<Divider flexItem />} sx={{ mx: -1 }}>
                    {notifications.map(notification => (
                      <Stack
                        key={notification.name}
                        direction='row'
                        gap={1.5}
                        onClick={() => handleNotificationClick(notification)}
                        sx={{
                          p: 1,
                          borderRadius: 1,
                          cursor: notification.link_url ? 'pointer' : 'default',
                          bgcolor: notification.is_read ? 'transparent' : 'action.hover',
                          '&:hover': { bgcolor: 'action.selected' },
                        }}
                      >
                        <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.lighter', color: 'primary.main' }}>
                          <i className={notification.icon || 'ri-notification-line'} />
                        </Avatar>
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Stack direction='row' alignItems='center' gap={0.75} sx={{ mb: 0.25 }}>
                            <Typography
                              variant='body2'
                              fontWeight={notification.is_read ? 500 : 700}
                              sx={{
                                flex: 1,
                                minWidth: 0,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {notification.title}
                            </Typography>
                            {!notification.is_read && (
                              <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'error.main' }} />
                            )}
                          </Stack>
                          {notification.message && (
                            <Typography
                              variant='caption'
                              color='text.secondary'
                              sx={{
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                              }}
                            >
                              {notification.message}
                            </Typography>
                          )}
                          <Stack direction='row' alignItems='center' gap={1} sx={{ mt: 0.75 }}>
                            <Chip
                              size='small'
                              variant='outlined'
                              label={NOTIFICATION_TYPE_LABEL[notification.notification_type] || notification.notification_type}
                              sx={{ height: 20 }}
                            />
                            {notification.priority && notification.priority !== 'Normal' && (
                              <Chip
                                size='small'
                                label={notification.priority}
                                color={NOTIFICATION_PRIORITY_COLOR[notification.priority] || 'default'}
                                sx={{ height: 20 }}
                              />
                            )}
                            <Typography variant='caption' color='text.secondary' sx={{ ml: 'auto' }}>
                              {timeAgo(notification.creation)}
                            </Typography>
                          </Stack>
                        </Box>
                      </Stack>
                    ))}
                  </Stack>
                )}

                <Button
                  fullWidth
                  variant='outlined'
                  size='small'
                  sx={{ mt: 2 }}
                  onClick={() => router.push('/notifications')}
                >
                  Xem tất cả thông báo
                </Button>
              </CardContent>
            </Card>
          </Stack>
        </Grid>

        <Grid item xs={12} lg={4}>
          <WorkCalendar workOrders={items} />
        </Grid>
      </Grid>

      {/* Detail Dialog */}
      <Dialog open={!!detailFor} onClose={() => setDetailFor(null)} maxWidth='md' fullWidth>
        <DialogTitle>
          Chi tiết phiếu công việc
          <Typography variant='caption' display='block' color='text.secondary'>
            {detailFor?.work_order_code} — {detailFor?.plan_name || 'Không gắn kế hoạch'}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {detailLoading || !detailData ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Stack spacing={2.5}>
              <Stack direction='row' gap={2} flexWrap='wrap'>
                <Chip
                  label={WO_STATUS_LABEL[detailData.status || ''] || detailData.status}
                  color={WO_STATUS_COLOR[detailData.status || ''] || 'default'}
                />
                {detailData.priority_level && (
                  <Chip label={`Ưu tiên: ${detailData.priority_level}`} variant='outlined' />
                )}
                {detailData.work_type && <Chip label={detailData.work_type} variant='outlined' />}
              </Stack>

              <Grid container spacing={2}>
                <Grid item xs={6}><Typography variant='caption' color='text.secondary'>Khu vực</Typography><Typography variant='body2'>{detailData.area || '—'}</Typography></Grid>
                <Grid item xs={6}><Typography variant='caption' color='text.secondary'>Đơn vị thi công</Typography><Typography variant='body2'>{detailData.assigned_unit || '—'}</Typography></Grid>
                <Grid item xs={6}><Typography variant='caption' color='text.secondary'>Người phụ trách</Typography><Typography variant='body2'>{detailData.assigned_person || '—'}</Typography></Grid>
                <Grid item xs={6}><Typography variant='caption' color='text.secondary'>Người phát lệnh</Typography><Typography variant='body2'>{detailData.issued_by || '—'}</Typography></Grid>
                <Grid item xs={6}><Typography variant='caption' color='text.secondary'>Bắt đầu dự kiến</Typography><Typography variant='body2'>{formatDate(detailData.expected_start_date)}</Typography></Grid>
                <Grid item xs={6}><Typography variant='caption' color='text.secondary'>Kết thúc dự kiến</Typography><Typography variant='body2'>{formatDate(detailData.expected_end_date)}</Typography></Grid>
              </Grid>

              {detailData.description && (
                <Box>
                  <Typography variant='caption' color='text.secondary' display='block'>Mô tả phạm vi</Typography>
                  <Typography variant='body2' sx={{ whiteSpace: 'pre-wrap' }}>{detailData.description}</Typography>
                </Box>
              )}

              <Box>
                <Typography variant='subtitle2' sx={{ mb: 1 }}>
                  Danh sách đèn ({detailData.lights.length})
                </Typography>
                {detailData.lights.length === 0 ? (
                  <Typography variant='caption' color='text.secondary'>Chưa có đèn nào trong phiếu này</Typography>
                ) : (
                  <Stack spacing={0.5}>
                    {detailData.lights.map((l, idx) => (
                      <Box key={idx} sx={{ p: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1, display: 'flex', justifyContent: 'space-between' }}>
                        <Box>
                          <Typography variant='body2' fontWeight={500}>{l.light_code || l.streetlight_mapping}</Typography>
                          {l.note && <Typography variant='caption' color='text.secondary'>{l.note}</Typography>}
                        </Box>
                        {l.planned_action && <Chip size='small' label={l.planned_action} variant='outlined' />}
                      </Box>
                    ))}
                  </Stack>
                )}
              </Box>

              <Box>
                <Typography variant='subtitle2' sx={{ mb: 1 }}>
                  Nhật ký thi công ({detailData.logs.length})
                </Typography>
                {detailData.logs.length === 0 ? (
                  <Typography variant='caption' color='text.secondary'>Chưa có nhật ký nào</Typography>
                ) : (
                  <Stack spacing={1}>
                    {detailData.logs.map(l => (
                      <Box key={l.name} sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 1, bgcolor: 'action.hover' }}>
                        <Stack direction='row' justifyContent='space-between' alignItems='flex-start'>
                          <Typography variant='caption' color='text.secondary'>
                            {formatDate(l.log_date)} · {l.executor_name}
                          </Typography>
                          {l.progress_percent != null && (
                            <Chip size='small' label={`${l.progress_percent}%`} color='primary' />
                          )}
                        </Stack>
                        {l.work_result && (
                          <Typography variant='body2' sx={{ mt: 0.5, whiteSpace: 'pre-wrap' }}>{l.work_result}</Typography>
                        )}
                        {l.issue_found && (
                          <Typography variant='caption' color='error.main' sx={{ mt: 0.5, display: 'block' }}>
                            ⚠ {l.issue_found}
                          </Typography>
                        )}
                      </Box>
                    ))}
                  </Stack>
                )}
              </Box>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailFor(null)}>Đóng</Button>
          {detailFor && !['Đã nghiệm thu đạt'].includes(detailFor.status || '') && (
            <Button
              variant='contained'
              startIcon={<i className='ri-check-line' />}
              onClick={() => {
                openSubmit(detailFor)
                setDetailFor(null)
              }}
            >
              Nộp kết quả
            </Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Submit Result Dialog */}
      <Dialog open={!!submitFor} onClose={() => !submitting && setSubmitFor(null)} maxWidth='sm' fullWidth>
        <DialogTitle>
          Nộp kết quả công việc
          <Typography variant='caption' display='block' color='text.secondary'>
            {submitFor?.work_order_code} — {submitFor?.plan_name}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              label='Loại hành động'
              size='small'
              value={form.action_type}
              onChange={e => setForm({ ...form, action_type: e.target.value })}
              placeholder='VD: Thay bóng đèn, Sửa cột, ...'
            />
            <TextField
              label='Kết quả thực hiện'
              multiline
              rows={3}
              required
              value={form.work_result}
              onChange={e => setForm({ ...form, work_result: e.target.value })}
              placeholder='Mô tả chi tiết công việc đã làm...'
            />
            <Box>
              <Typography variant='body2' sx={{ mb: 1 }}>
                Tiến độ: {form.progress_percent}%
              </Typography>
              <Slider
                value={form.progress_percent}
                onChange={(_, v) => setForm({ ...form, progress_percent: v as number })}
                step={5}
                marks={[
                  { value: 0, label: '0%' },
                  { value: 50, label: '50%' },
                  { value: 100, label: '100%' },
                ]}
              />
              <LinearProgress variant='determinate' value={form.progress_percent} sx={{ mt: 1 }} />
            </Box>
            <TextField
              label='Vấn đề phát sinh (nếu có)'
              multiline
              rows={2}
              value={form.issue_found}
              onChange={e => setForm({ ...form, issue_found: e.target.value })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSubmitFor(null)} disabled={submitting}>
            Hủy
          </Button>
          <Button onClick={handleSubmit} variant='contained' disabled={submitting || !form.work_result.trim()}>
            {submitting ? 'Đang gửi...' : 'Gửi kết quả'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default MyTasksPage
