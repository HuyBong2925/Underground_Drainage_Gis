'use client'

import { useEffect, useMemo, useState } from 'react'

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
import MuiMenuItem from '@mui/material/MenuItem'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Slider from '@mui/material/Slider'
import Divider from '@mui/material/Divider'
import Tooltip from '@mui/material/Tooltip'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import LinearProgress from '@mui/material/LinearProgress'
import { useTheme } from '@mui/material/styles'

import {
  myTasksApi,
  WO_STATUS_COLOR,
  WO_STATUS_LABEL,
  type MyWorkOrder,
  type MyTasksSummary,
  type MyWorkOrderDetail,
} from '@/lib/services/myTasksApi'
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

const MyTasksPage = () => {
  const { full_name, user } = useUser()
  const [items, setItems] = useState<MyWorkOrder[]>([])
  const [summary, setSummary] = useState<MyTasksSummary>({ total: 0, in_progress: 0, completed: 0, overdue: 0 })
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState('')

  const [detailFor, setDetailFor] = useState<MyWorkOrder | null>(null)
  const [detailData, setDetailData] = useState<MyWorkOrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailTab, setDetailTab] = useState(0)

  const [submitFor, setSubmitFor] = useState<MyWorkOrder | null>(null)
  const [form, setForm] = useState({
    action_type: '',
    work_result: '',
    progress_percent: 50,
    issue_found: '',
  })
  const [submitting, setSubmitting] = useState(false)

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
  }, [statusFilter])

  const visibleStatuses = useMemo(() => {
    const set = new Set(items.map(i => i.status).filter(Boolean))
    return Array.from(set) as string[]
  }, [items])

  const openSubmit = async (wo: MyWorkOrder, existingDetail?: MyWorkOrderDetail | null) => {
    setSubmitFor(wo)
    setForm({ action_type: '', work_result: '', progress_percent: 0, issue_found: '' })

    try {
      const detail = existingDetail ?? await myTasksApi.getDetail(wo.name)
      const latestLog = detail.logs?.length
        ? detail.logs.reduce((a, b) => ((a.creation || '') >= (b.creation || '') ? a : b))
        : null

      if (latestLog) {
        setForm({
          action_type: latestLog.action_type || '',
          work_result: latestLog.work_result || '',
          progress_percent: latestLog.progress_percent ?? 0,
          issue_found: latestLog.issue_found || '',
        })
      }
    } catch {
      // nếu không lấy được detail, giữ form mặc định với tiến độ 0%
    }
  }

  const openDetail = async (wo: MyWorkOrder) => {
    setDetailFor(wo)
    setDetailData(null)
    setDetailLoading(true)
    setDetailTab(0)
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
        executor_name: user,
        execution_team: full_name || undefined,
        work_result: form.work_result,
        progress_percent: form.progress_percent,
        issue_found: form.issue_found || undefined,
      })
      setSubmitFor(null)
      await load()
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction='row' alignItems='center' justifyContent='space-between' sx={{ mb: 2 }}>
        <Box>
          <Typography variant='h5' fontWeight={600}>
            Công việc của tôi
          </Typography>
          <Typography variant='body2' color='text.secondary'>
            Phiếu công việc đang được giao cho {full_name || user}
          </Typography>
        </Box>
        <Button variant='outlined' startIcon={<i className='ri-refresh-line' />} onClick={load}>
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

      <Card>
        <CardHeader
          title={
            <Stack direction='row' alignItems='center' gap={2}>
              <Typography variant='h6'>Danh sách công việc</Typography>
              <TextField
                select
                size='small'
                label='Trạng thái'
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                sx={{ minWidth: 200 }}
              >
                <MuiMenuItem value=''>Tất cả</MuiMenuItem>
                {visibleStatuses.map(s => (
                  <MuiMenuItem key={s} value={s}>
                    {WO_STATUS_LABEL[s] || s}
                  </MuiMenuItem>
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
                  !['Accepted Completed', 'Closed', 'Cancelled', 'Failed'].includes(wo.status || '')
                return (
                  <Grid item xs={12} md={6} lg={4} key={wo.name}>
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
                            disabled={['Accepted Completed', 'Closed', 'Cancelled'].includes(wo.status || '')}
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

      {/* Detail Dialog - Tabs giống trang quản lý phiếu công việc */}
      <Dialog open={!!detailFor} onClose={() => setDetailFor(null)} maxWidth='md' fullWidth>
        <DialogTitle>
          <Stack direction='row' alignItems='center' justifyContent='space-between'>
            <Box>
              Chi tiết phiếu công việc
              <Typography variant='caption' display='block' color='text.secondary'>
                {detailFor?.work_order_code} — {detailFor?.plan_name || 'Không gắn kế hoạch'}
              </Typography>
            </Box>
            {detailData && (
              <Stack direction='row' gap={1}>
                <Chip
                  size='small'
                  label={WO_STATUS_LABEL[detailData.status || ''] || detailData.status}
                  color={WO_STATUS_COLOR[detailData.status || ''] || 'default'}
                />
                {detailData.priority_level && (
                  <Chip size='small' label={detailData.priority_level} variant='outlined' />
                )}
              </Stack>
            )}
          </Stack>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          {detailLoading || !detailData ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          ) : (
            <>
              <Tabs value={detailTab} onChange={(_, v) => setDetailTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
                <Tab label='Thông tin phiếu CV' />
                <Tab label={`Nhật ký thi công (${detailData.logs?.length || 0})`} />
                <Tab label={`Biên bản nghiệm thu (${detailData.acceptances?.length || 0})`} />
              </Tabs>

              <Box sx={{ p: 2 }}>
                {/* Tab 0 - Thông tin phiếu CV */}
                {detailTab === 0 && (
                  <Stack spacing={2.5}>
                    <Grid container spacing={2}>
                      {([
                        ['Mã phiếu CV', detailData.work_order_code],
                        ['Kế hoạch', detailData.plan_name || detailData.plan],
                        ['Loại CV', detailData.work_type],
                        ['Khu vực', detailData.area],
                        ['Đơn vị thi công', detailData.assigned_unit],
                        ['Người phụ trách', detailData.assigned_person],
                        ['Người phát lệnh', detailData.issued_by],
                        ['Ngày phát hành', formatDate(detailData.issue_date)],
                        ['Bắt đầu dự kiến', formatDate(detailData.expected_start_date)],
                        ['Kết thúc dự kiến', formatDate(detailData.expected_end_date)],
                        ['Ngày hoàn thành', formatDate(detailData.completion_date)],
                      ] as [string, any][]).map(([label, value]) => (
                        <Grid item xs={12} sm={4} key={label}>
                          <Typography variant='caption' color='text.secondary'>{label}</Typography>
                          <Typography variant='body2' fontWeight={value && value !== '—' ? 500 : 400} color={value && value !== '—' ? 'text.primary' : 'text.disabled'}>
                            {value || '—'}
                          </Typography>
                        </Grid>
                      ))}
                    </Grid>

                    {detailData.description && (
                      <Box>
                        <Typography variant='caption' color='text.secondary' display='block'>Mô tả / Hướng dẫn</Typography>
                        <Typography variant='body2' sx={{ whiteSpace: 'pre-wrap' }}>{detailData.description}</Typography>
                      </Box>
                    )}

                    <Box>
                      <Typography variant='subtitle2' sx={{ mb: 1 }}>
                        Cây xanh ({detailData.trees?.length || 0})
                      </Typography>
                      {!detailData.trees?.length ? (
                        <Typography variant='caption' color='text.secondary'>Chưa có cây nào trong phiếu này</Typography>
                      ) : (
                        <TableContainer>
                          <Table size='small'>
                            <TableHead>
                              <TableRow sx={{ bgcolor: 'grey.50' }}>
                                <TableCell><strong>Mã cây</strong></TableCell>
                                <TableCell><strong>Hành động</strong></TableCell>
                                <TableCell><strong>Ghi chú</strong></TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {detailData.trees.map((t, idx) => (
                                <TableRow key={idx}>
                                  <TableCell>{t.tree_code || t.tree_mapping || '—'}</TableCell>
                                  <TableCell>{t.planned_action ? <Chip size='small' label={t.planned_action} variant='outlined' /> : '—'}</TableCell>
                                  <TableCell>{t.note || '—'}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      )}
                    </Box>
                  </Stack>
                )}

                {/* Tab 1 - Nhật ký thi công */}
                {detailTab === 1 && (
                  <TableContainer>
                    <Table size='small'>
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'grey.50' }}>
                          <TableCell><strong>Mã NKT</strong></TableCell>
                          <TableCell><strong>Ngày ghi</strong></TableCell>
                          <TableCell><strong>Người TH</strong></TableCell>
                          <TableCell sx={{ minWidth: 120 }}><strong>Tiến độ</strong></TableCell>
                          <TableCell><strong>Kết quả</strong></TableCell>
                          <TableCell><strong>Vấn đề</strong></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {!detailData.logs?.length ? (
                          <TableRow>
                            <TableCell colSpan={6} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                              Chưa có nhật ký thi công.
                            </TableCell>
                          </TableRow>
                        ) : (
                          detailData.logs.map(l => (
                            <TableRow key={l.name} hover>
                              <TableCell>{l.work_log_code || '—'}</TableCell>
                              <TableCell>{formatDate(l.log_datetime)}</TableCell>
                              <TableCell>{l.executor_name || '—'}</TableCell>
                              <TableCell>
                                <Box display='flex' alignItems='center' gap={1}>
                                  <LinearProgress variant='determinate' value={l.progress_percent ?? 0} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                                  <Typography variant='caption'>{l.progress_percent ?? 0}%</Typography>
                                </Box>
                              </TableCell>
                              <TableCell>
                                <Typography variant='body2' sx={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {l.work_result || '—'}
                                </Typography>
                              </TableCell>
                              <TableCell>
                                {l.issue_found ? (
                                  <Typography variant='caption' color='error.main'>{l.issue_found}</Typography>
                                ) : '—'}
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}

                {/* Tab 2 - Biên bản nghiệm thu */}
                {detailTab === 2 && (
                  <TableContainer>
                    <Table size='small'>
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'grey.50' }}>
                          <TableCell><strong>Mã NT</strong></TableCell>
                          <TableCell><strong>Ngày NT</strong></TableCell>
                          <TableCell><strong>Người NT</strong></TableCell>
                          <TableCell><strong>Đơn vị NT</strong></TableCell>
                          <TableCell align='center'><strong>Kết quả</strong></TableCell>
                          <TableCell align='center'><strong>Làm lại</strong></TableCell>
                          <TableCell><strong>Ghi chú</strong></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {!detailData.acceptances?.length ? (
                          <TableRow>
                            <TableCell colSpan={7} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                              Chưa có biên bản nghiệm thu.
                            </TableCell>
                          </TableRow>
                        ) : (
                          detailData.acceptances.map(acc => (
                            <TableRow key={acc.name} hover>
                              <TableCell>{acc.acceptance_code || '—'}</TableCell>
                              <TableCell>{formatDate(acc.acceptance_date)}</TableCell>
                              <TableCell>{acc.accepted_by || '—'}</TableCell>
                              <TableCell>{acc.acceptance_unit || '—'}</TableCell>
                              <TableCell align='center'>
                                {acc.acceptance_result
                                  ? <Chip size='small' label={acc.acceptance_result} />
                                  : '—'}
                              </TableCell>
                              <TableCell align='center'>
                                {acc.rework_required
                                  ? <Chip size='small' label='Có' color='warning' />
                                  : <Chip size='small' label='Không' variant='outlined' />}
                              </TableCell>
                              <TableCell>
                                <Typography variant='body2' sx={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {acc.acceptance_note || '—'}
                                </Typography>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </Box>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailFor(null)}>Đóng</Button>
          {detailFor && !['Accepted Completed', 'Closed', 'Cancelled'].includes(detailFor.status || '') && (
            <Button
              variant='contained'
              startIcon={<i className='ri-check-line' />}
              onClick={() => {
                const wo = detailFor
                setDetailFor(null)
                openSubmit(wo, detailData)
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
              placeholder='VD: Cắt tỉa, Chặt hạ, Trồng mới, ...'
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
