'use client'

import { useEffect, useMemo, useState } from 'react'

import { useRouter } from 'next/navigation'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import Grid from '@mui/material/Grid'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import MuiMenuItem from '@mui/material/MenuItem'
import CircularProgress from '@mui/material/CircularProgress'
import TablePagination from '@mui/material/TablePagination'
import Tooltip from '@mui/material/Tooltip'
import IconButton from '@mui/material/IconButton'
import { useTheme } from '@mui/material/styles'
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap'

import ReportKpiCard from '@/components/reports/ReportKpiCard'
import {
  myTasksApi,
  WO_STATUS_COLOR,
  WO_STATUS_LABEL,
  type MyWorkOrder,
  type MyTasksSummary,
} from '@/lib/services/myTasksApi'
import { useUser } from '@/lib/store/UserContext'
import { formatDateVN, parseFrappeDatetime } from '@/utils/datetime'
import { pageTitleSx, searchInputSx, filterFormControlSx } from '@/styles/drainageManagement'

const PRIORITY_COLOR: Record<string, 'default' | 'info' | 'warning' | 'error'> = {
  Low: 'default',
  Normal: 'info',
  Medium: 'info',
  High: 'warning',
  Urgent: 'error',
}

const PRIORITY_BAR_COLOR: Record<string, string> = {
  Low: '#8a94a6',
  Normal: '#28c76f',
  Medium: '#28c76f',
  High: '#ff9f43',
  Urgent: '#ea5455',
}

const TERMINAL_STATUSES = ['Accepted Completed', 'Closed', 'Cancelled', 'Failed']

const formatDate = (d?: string) => {
  if (!d) return '—'
  try {
    return formatDateVN(d)
  } catch {
    return d
  }
}

const isOverdue = (wo: MyWorkOrder) => {
  if ('_isOverdue' in wo) {
    return (wo as any)._isOverdue
  }
  return !!wo.expected_end_date &&
    parseFrappeDatetime(wo.expected_end_date)! < new Date() &&
    !TERMINAL_STATUSES.includes(wo.status || '')
}

const MyTasksPage = () => {
  const router = useRouter()
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'
  const { full_name, user } = useUser()

  const workTypeMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name')

  const [items, setItems] = useState<MyWorkOrder[]>([])
  const [summary, setSummary] = useState<MyTasksSummary>({ total: 0, in_progress: 0, completed: 0, overdue: 0 })
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const [calendarDate, setCalendarDate] = useState(() => new Date())

  const calendarCells = useMemo(() => {
    const year = calendarDate.getFullYear()
    const month = calendarDate.getMonth()
    
    // First day of current month
    const firstDay = new Date(year, month, 1)
    // startDayOfWeek: 0 = Mon, ..., 6 = Sun
    const startDayOfWeek = (firstDay.getDay() + 6) % 7
    
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const daysInPrevMonth = new Date(year, month, 0).getDate()
    
    const cells: Array<{
      date: Date
      isCurrentMonth: boolean
      key: string
    }> = []
    
    // Prev month padding days
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, daysInPrevMonth - i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      cells.push({ date: d, isCurrentMonth: false, key })
    }
    
    // Current month days
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i)
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`
      cells.push({ date: d, isCurrentMonth: true, key })
    }
    
    // Next month padding days
    const remaining = 42 - cells.length
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      cells.push({ date: d, isCurrentMonth: false, key })
    }
    
    return cells
  }, [calendarDate])

  // Tiền xử lý chuyển đổi chuỗi ngày của công việc thành timestamp và Date object để tối ưu hóa hiệu năng render lịch
  const itemsWithParsedDates = useMemo(() => {
    const now = new Date()
    return items.map(wo => {
      let startMs: number | null = null
      let endMs: number | null = null
      let startDateObj: Date | null = null
      let endDateObj: Date | null = null
      let issueDateObj: Date | null = null
      let isOverdueFlag = false

      if (wo.expected_start_date) {
        try {
          startDateObj = parseFrappeDatetime(wo.expected_start_date)!
          startMs = startDateObj.getTime()
        } catch {}
      }
      if (wo.expected_end_date) {
        try {
          endDateObj = parseFrappeDatetime(wo.expected_end_date)!
          endMs = endDateObj.getTime()
          isOverdueFlag = endDateObj < now && !TERMINAL_STATUSES.includes(wo.status || '')
        } catch {}
      }
      if (wo.issue_date) {
        try {
          issueDateObj = parseFrappeDatetime(wo.issue_date)!
        } catch {}
      }

      return {
        ...wo,
        _startMs: startMs,
        _endMs: endMs,
        _startDateObj: startDateObj,
        _endDateObj: endDateObj,
        _issueDateObj: issueDateObj,
        _isOverdue: isOverdueFlag,
      }
    })
  }, [items])

  // Lọc các công việc diễn ra trong ngày thuộc ô lịch (chồng lấp khoảng [expected_start_date, expected_end_date] hoặc khớp các ngày mốc đơn lẻ)
  const calendarCellsWithTasks = useMemo(() => {
    return calendarCells.map(cell => {
      const cellTimeStart = new Date(cell.date).setHours(0, 0, 0, 0)
      const cellTimeEnd = new Date(cell.date).setHours(23, 59, 59, 999)
      
      const dayTasks = itemsWithParsedDates.filter(wo => {
        // Trường hợp 1: Có cả ngày bắt đầu và kết thúc (khoảng thời gian)
        if (wo._startMs !== null && wo._endMs !== null) {
          return cellTimeEnd >= wo._startMs && cellTimeStart <= wo._endMs
        }
        
        // Trường hợp 2: Chỉ có ngày kết thúc
        if (wo._endDateObj) {
          return wo._endDateObj.getFullYear() === cell.date.getFullYear() &&
                 wo._endDateObj.getMonth() === cell.date.getMonth() &&
                 wo._endDateObj.getDate() === cell.date.getDate()
        }

        // Trường hợp 3: Chỉ có ngày bắt đầu
        if (wo._startDateObj) {
          return wo._startDateObj.getFullYear() === cell.date.getFullYear() &&
                 wo._startDateObj.getMonth() === cell.date.getMonth() &&
                 wo._startDateObj.getDate() === cell.date.getDate()
        }

        // Trường hợp 4: Ngày phát hành công việc làm mốc
        if (wo._issueDateObj) {
          return wo._issueDateObj.getFullYear() === cell.date.getFullYear() &&
                 wo._issueDateObj.getMonth() === cell.date.getMonth() &&
                 wo._issueDateObj.getDate() === cell.date.getDate()
        }
        
        return false
      })

      return {
        ...cell,
        tasks: dayTasks
      }
    })
  }, [calendarCells, itemsWithParsedDates])

  const load = async () => {
    setLoading(true)
    try {
      const res = await myTasksApi.list({ status: statusFilter || undefined, limit: 200 })
      setItems(res.work_orders || [])
      setSummary(res.summary || { total: 0, in_progress: 0, completed: 0, overdue: 0 })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter])

  useEffect(() => {
    setPage(0)
  }, [search, statusFilter])

  const visibleStatuses = useMemo(() => {
    const set = new Set(items.map(i => i.status).filter(Boolean))
    return Array.from(set) as string[]
  }, [items])

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = !q
      ? items
      : items.filter(wo =>
          [wo.work_order_code, wo.work_type, wo.area, wo.description]
            .filter(Boolean)
            .some(v => String(v).toLowerCase().includes(q))
        )
    // Quá hạn lên đầu để dễ xử lý trước
    return [...list].sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)))
  }, [items, search])

  const pagedItems = useMemo(
    () => filteredItems.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [filteredItems, page, rowsPerPage]
  )

  const goToDetail = (wo: MyWorkOrder) => {
    router.push(`/my-tasks/${wo.name}`)
  }

  const cardSx = {
    borderRadius: '12px',
    border: '1px solid',
    borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
    boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 18px rgba(0,0,0,0.02)',
    overflow: 'hidden',
  }

  return (
    <div>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        justifyContent='space-between'
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant='h5' sx={{ ...pageTitleSx, letterSpacing: '-0.3px' }}>
            Công việc của tôi
          </Typography>
          <Typography variant='body2' color='text.secondary'>
            Phiếu công việc đang được giao cho {full_name || user}
          </Typography>
        </Box>
        <Button
          size='small'
          variant='outlined'
          startIcon={<i className='ri-refresh-line' />}
          onClick={load}
          sx={{ width: { xs: '100%', sm: 'auto' }, borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
        >
          Làm mới
        </Button>
      </Stack>

      <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
        <Grid item xs={6} sm={3}>
          <ReportKpiCard dense title='Tổng công việc' value={summary.total} color='info' icon='ri-task-line' />
        </Grid>
        <Grid item xs={6} sm={3}>
          <ReportKpiCard dense title='Đang thực hiện' value={summary.in_progress} color='warning' icon='ri-tools-line' />
        </Grid>
        <Grid item xs={6} sm={3}>
          <ReportKpiCard dense title='Hoàn thành' value={summary.completed} color='success' icon='ri-checkbox-circle-line' />
        </Grid>
        <Grid item xs={6} sm={3}>
          <ReportKpiCard dense title='Quá hạn' value={summary.overdue} color='danger' icon='ri-alarm-warning-line' />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Card sx={cardSx}>
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: { xs: 'stretch', sm: 'center' },
                justifyContent: 'space-between',
                gap: 1.5,
                px: 3,
                py: 2.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <i className='ri-list-check-3' style={{ fontSize: '1.25rem', color: '#28c76f' }} />
                <Typography variant='subtitle1' fontWeight={650} color='text.primary' sx={{ letterSpacing: '-0.1px' }}>
                  Danh sách công việc
                </Typography>
              </Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField
                  size='small'
                  placeholder='Tìm mã CV, khu vực'
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  sx={{ ...searchInputSx, minWidth: { sm: 260 } }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position='start'>
                        <i className='ri-search-line' style={{ fontSize: '1rem', opacity: 0.6 }} />
                      </InputAdornment>
                    ),
                  }}
                />
                <TextField
                  select
                  size='small'
                  label='Trạng thái'
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  sx={{ ...filterFormControlSx, minWidth: 180 }}
                >
                  <MuiMenuItem value=''>Tất cả</MuiMenuItem>
                  {visibleStatuses.map(s => (
                    <MuiMenuItem key={s} value={s}>
                      {WO_STATUS_LABEL[s] || s}
                    </MuiMenuItem>
                  ))}
                </TextField>
              </Stack>
            </Box>

            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                <CircularProgress size={32} />
              </Box>
            ) : filteredItems.length === 0 ? (
              <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
                <i className='ri-inbox-line' style={{ fontSize: 48, opacity: 0.5 }} />
                <Typography sx={{ mt: 1 }}>Không có công việc nào phù hợp.</Typography>
              </Box>
            ) : (
              <>
                <Stack sx={{ px: 2, py: 2, gap: 1.5 }}>
                  {pagedItems.map(wo => {
                    const overdue = isOverdue(wo)
                    const barColor = overdue ? '#ea5455' : (PRIORITY_BAR_COLOR[wo.priority_level || ''] || '#8a94a6')
                    return (
                      <Box
                        key={wo.name}
                        onClick={() => goToDetail(wo)}
                        sx={{
                          display: 'flex',
                          alignItems: 'stretch',
                          gap: 0,
                          borderRadius: '10px',
                          border: '1px solid',
                          borderColor: 'divider',
                          overflow: 'hidden',
                          cursor: 'pointer',
                          bgcolor: overdue ? (isDark ? 'rgba(234, 84, 85, 0.06)' : '#FFF8F8') : 'background.paper',
                          transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease',
                          '&:hover': {
                            borderColor: barColor,
                            boxShadow: isDark ? '0 6px 18px rgba(0,0,0,0.35)' : '0 6px 18px rgba(0,0,0,0.06)',
                            transform: 'translateY(-1px)',
                          },
                        }}
                      >
                        <Box sx={{ width: 4, flexShrink: 0, bgcolor: barColor }} />
                        <Box sx={{ flex: 1, minWidth: 0, p: 2 }}>
                          <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            alignItems={{ xs: 'flex-start', sm: 'center' }}
                            justifyContent='space-between'
                            gap={1}
                          >
                            <Stack direction='row' alignItems='center' gap={1} sx={{ minWidth: 0 }}>
                              <Typography variant='body1' fontWeight={700} noWrap>
                                {wo.work_order_code}
                              </Typography>
                              {overdue && (
                                <Chip
                                  size='small'
                                  icon={<i className='ri-alarm-warning-line' style={{ fontSize: '0.85rem' }} />}
                                  label='Quá hạn'
                                  color='error'
                                  sx={{ fontWeight: 600, borderRadius: '6px', height: 22 }}
                                />
                              )}
                            </Stack>
                            <Chip
                              size='small'
                              label={WO_STATUS_LABEL[wo.status || ''] || wo.status}
                              color={WO_STATUS_COLOR[wo.status || ''] || 'default'}
                              sx={{ fontWeight: 600, borderRadius: '6px', flexShrink: 0 }}
                            />
                          </Stack>

                          <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            flexWrap='wrap'
                            alignItems={{ xs: 'flex-start', sm: 'center' }}
                            gap={{ xs: 0.5, sm: 2.5 }}
                            sx={{ mt: 1, color: 'text.secondary' }}
                          >
                            <Stack direction='row' alignItems='center' gap={0.75}>
                              <i className='ri-tools-line' style={{ fontSize: '0.95rem' }} />
                              <Typography variant='body2'>{workTypeMap[wo.work_type || ''] || wo.work_type || '—'}</Typography>
                            </Stack>
                            {wo.area && (
                              <Stack direction='row' alignItems='center' gap={0.75}>
                                <i className='ri-map-pin-line' style={{ fontSize: '0.95rem' }} />
                                <Typography variant='body2' noWrap>{wo.area}</Typography>
                              </Stack>
                            )}
                            <Stack direction='row' alignItems='center' gap={0.75} sx={{ ml: { sm: 'auto' } }}>
                              <i
                                className='ri-calendar-event-line'
                                style={{ fontSize: '0.95rem', color: overdue ? theme.palette.error.main : undefined }}
                              />
                              <Typography
                                variant='body2'
                                color={overdue ? 'error.main' : 'text.secondary'}
                                fontWeight={overdue ? 700 : 400}
                              >
                                {formatDate(wo.expected_end_date)}
                              </Typography>
                            </Stack>
                          </Stack>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', pr: 2, color: 'text.disabled' }}>
                          <i className='ri-arrow-right-s-line' style={{ fontSize: '1.25rem' }} />
                        </Box>
                      </Box>
                    )
                  })}
                </Stack>
                <TablePagination
                  component='div'
                  count={filteredItems.length}
                  page={page}
                  onPageChange={(_, p) => setPage(p)}
                  rowsPerPage={rowsPerPage}
                  onRowsPerPageChange={e => {
                    setRowsPerPage(parseInt(e.target.value, 10))
                    setPage(0)
                  }}
                  rowsPerPageOptions={[10, 25, 50]}
                  labelRowsPerPage='Số dòng/trang'
                  sx={{ borderTop: '1px solid', borderColor: 'divider' }}
                />
              </>
            )}
          </Card>
        </Grid>

        {/* Right Side: Task Calendar Widget */}
        <Grid item xs={12} lg={4}>
          {(() => {
            const daysOfWeek = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
            const monthNames = [
              'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
              'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'
            ]
            const year = calendarDate.getFullYear()
            const month = calendarDate.getMonth()

            const handlePrevMonth = () => {
              setCalendarDate(new Date(year, month - 1, 1))
            }
            const handleNextMonth = () => {
              setCalendarDate(new Date(year, month + 1, 1))
            }
            const todayStr = (() => {
              const t = new Date()
              return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
            })()

            return (
              <Card sx={cardSx}>
                {/* Calendar Header */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    px: 2.5,
                    py: 2,
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                  }}
                >
                  <Typography variant='subtitle1' fontWeight={700}>
                    {monthNames[month]} - {year}
                  </Typography>
                  <Stack direction='row' spacing={0.5}>
                    <IconButton size='small' onClick={handlePrevMonth} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px' }}>
                      <i className='ri-arrow-left-s-line' />
                    </IconButton>
                    <IconButton size='small' onClick={handleNextMonth} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px' }}>
                      <i className='ri-arrow-right-s-line' />
                    </IconButton>
                  </Stack>
                </Box>

                <Box p={2.5}>
                  {/* Days of Week */}
                  <Grid container spacing={0} columns={7} sx={{ mb: 1, textAlign: 'center' }}>
                    {daysOfWeek.map(day => (
                      <Grid item xs={1} key={day}>
                        <Typography variant='caption' fontWeight={600} color='text.secondary'>
                          {day}
                        </Typography>
                      </Grid>
                    ))}
                  </Grid>

                  {/* Days Grid */}
                  <Grid container spacing={0.5} columns={7}>
                    {calendarCellsWithTasks.map(cell => {
                      const dayTasks = cell.tasks || []
                      const hasTasks = dayTasks.length > 0
                      const isToday = cell.key === todayStr

                      let bg = 'transparent'
                      let textColor = cell.isCurrentMonth ? 'text.primary' : 'text.disabled'
                      let fontWeight = 400

                      if (hasTasks) {
                        fontWeight = 650
                        const hasOverdue = dayTasks.some(isOverdue)
                        const hasInProgress = dayTasks.some(t => !TERMINAL_STATUSES.includes(t.status || ''))
                        if (hasOverdue) {
                          bg = isDark ? 'rgba(234, 84, 85, 0.16)' : 'rgba(234, 84, 85, 0.08)'
                          textColor = '#ea5455'
                        } else if (hasInProgress) {
                          bg = isDark ? 'rgba(255, 159, 67, 0.16)' : 'rgba(255, 159, 67, 0.08)'
                          textColor = '#ff9f43'
                        } else {
                          bg = isDark ? 'rgba(40, 199, 111, 0.16)' : 'rgba(40, 199, 111, 0.08)'
                          textColor = '#28c76f'
                        }
                      }

                      const cellEl = (
                        <Box
                          sx={{
                            aspectRatio: '1',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '8px',
                            cursor: hasTasks ? 'pointer' : 'default',
                            bgcolor: bg,
                            position: 'relative',
                            border: isToday ? '1.5px solid' : '1px solid transparent',
                            borderColor: isToday ? 'primary.main' : 'transparent',
                            '&:hover': {
                              bgcolor: hasTasks ? bg : 'action.hover',
                            },
                          }}
                        >
                          <Typography variant='body2' fontWeight={fontWeight} sx={{ color: textColor }}>
                            {cell.date.getDate()}
                          </Typography>
                          {hasTasks && (
                            <Box
                              sx={{
                                width: 4,
                                height: 4,
                                borderRadius: '50%',
                                bgcolor: textColor,
                                position: 'absolute',
                                bottom: 4,
                              }}
                            />
                          )}
                        </Box>
                      )

                      if (!hasTasks) {
                        return (
                          <Grid item xs={1} key={cell.key}>
                            {cellEl}
                          </Grid>
                        )
                      }

                      return (
                        <Grid item xs={1} key={cell.key}>
                          <Tooltip
                            arrow
                            title={
                              <Box sx={{ p: 1, maxWidth: 260 }}>
                                <Typography variant='caption' fontWeight={700} color='inherit' sx={{ display: 'block', mb: 1, borderBottom: '1px solid rgba(255,255,255,0.2)', pb: 0.5 }}>
                                  Lịch công việc: {cell.date.toLocaleDateString('vi-VN')}
                                </Typography>
                                <Stack spacing={0.75}>
                                  {dayTasks.map(t => {
                                    const done = TERMINAL_STATUSES.includes(t.status || '')
                                    const overdue = isOverdue(t)
                                    let taskColor = '#28c76f' // Đã xong (xanh)
                                    if (overdue) {
                                      taskColor = '#ff4d4f' // Quá hạn (đỏ)
                                    } else if (!done) {
                                      taskColor = '#ffa940' // Đang làm (vàng/cam)
                                    }

                                    return (
                                      <Box
                                        key={t.name}
                                        onClick={() => goToDetail(t)}
                                        sx={{
                                          cursor: 'pointer',
                                          fontSize: '0.75rem',
                                          lineHeight: 1.3,
                                          color: taskColor,
                                          '&:hover': {
                                            textDecoration: 'underline',
                                            filter: 'brightness(1.2)'
                                          },
                                        }}
                                      >
                                        • <strong>{t.work_order_code}</strong>: {workTypeMap[t.work_type || ''] || t.work_type || 'Kiểm tra'}
                                      </Box>
                                    )
                                  })}
                                </Stack>
                              </Box>
                            }
                          >
                            {cellEl}
                          </Tooltip>
                        </Grid>
                      )
                    })}
                  </Grid>
                </Box>
              </Card>
            )
          })()}
        </Grid>
      </Grid>
    </div>
  )
}

export default MyTasksPage
