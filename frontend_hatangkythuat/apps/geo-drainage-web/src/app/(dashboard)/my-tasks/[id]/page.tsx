'use client'

import { useEffect, useState } from 'react'

import { useRouter, useParams } from 'next/navigation'
import { toast } from 'react-toastify'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Grid from '@mui/material/Grid'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Button from '@mui/material/Button'
import TextField from '@mui/material/TextField'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import MapPickerDialog from '@/components/maps/MapPickerDialog'
import Slider from '@mui/material/Slider'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import LinearProgress from '@mui/material/LinearProgress'
import Checkbox from '@mui/material/Checkbox'

import {
  myTasksApi,
  WO_STATUS_COLOR,
  WO_STATUS_LABEL,
  type MyWorkOrderDetail,
} from '@/lib/services/myTasksApi'
import { useUser } from '@/lib/store/UserContext'
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap'
import DrainageCategorySelect from '@/components/DrainageCategorySelect'
import { MediaPickerMulti } from '@/components/media'
import type { InspectionImageRow } from '@/components/media'
import { drainageAssetApi } from '@/lib/services/drainageApi'
import { waterSupplyAssetApi, waterSupplyGisApi } from '@/lib/services/waterSupplyApi'
import { electricCableAssetApi, electricCableGisApi } from '@/lib/services/electricCableApi'
import { telecomCableAssetApi, telecomCableGisApi } from '@/lib/services/telecomCableApi'
import { drainageApi } from '@/lib/services/api'

const assetApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetApi
    case 'ELECTRIC_CABLE': return electricCableAssetApi
    case 'TELECOM_CABLE': return telecomCableAssetApi
    default: return drainageAssetApi
  }
}

const gisAssetByInfraType = (infraType: string | undefined, gisId: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyGisApi.getAsset(gisId)
    case 'ELECTRIC_CABLE': return electricCableGisApi.getAsset(gisId)
    case 'TELECOM_CABLE': return telecomCableGisApi.getAsset(gisId)
    default: return drainageApi.getDrainageAsset(gisId)
  }
}
import { DRAIN_PLAN_ITEM_STATUS_OPTIONS, DRAIN_ASSET_SUBTYPE_OPTIONS } from '@/utils/undergroundOptions'
import { WO_TERMINAL_STATUSES } from '@/utils/statusLock'
import { DetailPageHeader, DetailField } from '@/components/detail'
import dynamic from 'next/dynamic'
import { formatDateVN } from '@/utils/datetime'

const AssetViewMap = dynamic(
  () => import('@/components/maps/AssetViewMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
)

const PRIORITY_COLOR: Record<string, 'default' | 'info' | 'warning' | 'error'> = {
  Low: 'default',
  Normal: 'info',
  Medium: 'info',
  High: 'warning',
  Urgent: 'error',
}

const ImageThumbnails = ({ images }: { images?: Array<{ file_url: string; image_label?: string }> }) => {
  if (!images?.length) return <>—</>
  return (
    <Box display='flex' gap={0.5} flexWrap='wrap'>
      {images.map((img, idx) => (
        <a key={idx} href={img.file_url} target='_blank' rel='noopener noreferrer' title={img.image_label || ''}>
          <Box
            component='img'
            src={img.file_url}
            alt={img.image_label || ''}
            sx={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}
          />
        </a>
      ))}
    </Box>
  )
}

const DONE_STATUSES = ['Completed', 'Accepted']
const TERMINAL_STATUSES = [...WO_TERMINAL_STATUSES, 'Cancelled']
const ACCEPTABLE_WO_STATUSES = ['New', 'Assigned']

const formatDate = (d?: string) => {
  if (!d) return '—'
  try {
    return formatDateVN(d)
  } catch {
    return d
  }
}

const MyTaskDetailPage = () => {
  const router = useRouter()
  const params = useParams()
  const id = decodeURIComponent((params?.id as string) || '')

  const { full_name, user } = useUser()
  const workTypeMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name')
  const priorityMap = useDrainageCategoryMap('Drain Priority Level', 'priority_level_name')

  const [detailData, setDetailData] = useState<MyWorkOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState(0)

  const [planAssetNameMap, setPlanAssetNameMap] = useState<Record<string, string>>({})

  const [submitOpen, setSubmitOpen] = useState(false)
  const [form, setForm] = useState({
    action_type: '',
    work_result: '',
    progress_percent: 0,
    issue_found: '',
    component_replaced: '',
    component_replaced_type: '',
    sediment_volume_m3: '',
    material_used: '',
  })
  const [beforeImages, setBeforeImages] = useState<InspectionImageRow[]>([])
  const [afterImages, setAfterImages] = useState<InspectionImageRow[]>([])
  const [selectedAssets, setSelectedAssets] = useState<Set<string>>(new Set())
  const [submitting, setSubmitting] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [resolvedAssets, setResolvedAssets] = useState<any[]>([])
  const [mapOpen, setMapOpen] = useState(false)
  const [logDetail, setLogDetail] = useState<MyWorkOrderDetail['logs'][number] | null>(null)
  const [acceptanceDetail, setAcceptanceDetail] = useState<MyWorkOrderDetail['acceptances'][number] | null>(null)

  const loadDetail = async () => {
    setLoading(true)
    try {
      const data = await myTasksApi.getDetail(id)
      setDetailData(data)
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!id) return
    loadDetail()
  }, [id])

  useEffect(() => {
    const assetNames: string[] = []

    if (detailData?.drainage_assets) {
      detailData.drainage_assets.forEach((item) => {
        const id = item.asset || item.drainage_asset || item.water_supply_asset
        if (id) assetNames.push(id)
      })
    }

    if (assetNames.length === 0) return
    const missing = Array.from(new Set(assetNames.filter((n) => !planAssetNameMap[n])))
    if (missing.length === 0) return
    const api = assetApiByInfraType(detailData?.infrastructure_type)
    api.list({
      fields: ['name', 'asset_name', 'asset_code'],
      filters: [['name', 'in', missing]],
      limit_page_length: 500,
    }).then((assets) => {
      const m: Record<string, string> = {}
      assets.forEach((a: any) => {
        if (a.name) m[a.name] = a.asset_name || a.asset_code || a.name
      })
      setPlanAssetNameMap((prev) => ({ ...prev, ...m }))
    }).catch((err) => {
      console.error('Lỗi khi tải danh sách tên tài sản:', err)
    })
  }, [detailData?.drainage_assets, detailData?.infrastructure_type])

  useEffect(() => {
    if (!detailData?.drainage_assets || detailData.drainage_assets.length === 0) {
      setResolvedAssets([])
      return
    }

    const infraType = detailData.infrastructure_type
    const api = assetApiByInfraType(infraType)

    const fetchAssets = async () => {
      try {
        const promises = detailData.drainage_assets.map(async (a: any) => {
          const name = a.asset || a.water_supply_asset || a.drainage_asset
          if (!name) return null
          const doc = await api.get(name).catch(() => null)
          if (doc && doc.gis_id) {
            const gisDoc = await gisAssetByInfraType(infraType, doc.gis_id).catch(() => null)
            if (gisDoc && gisDoc.geometry) {
              return { ...doc, geometry: gisDoc.geometry }
            }
          }
          return doc
        })
        const results = await Promise.all(promises)
        setResolvedAssets(results.filter(Boolean))
      } catch (err) {
        console.error('Lỗi khi tải chi tiết tài sản cho bản đồ:', err)
      }
    }

    fetchAssets()
  }, [detailData?.drainage_assets, detailData?.infrastructure_type])

  const openSubmit = () => {
    setForm({
      action_type: '',
      work_result: '',
      progress_percent: 0,
      issue_found: '',
      component_replaced: '',
      component_replaced_type: '',
      sediment_volume_m3: '',
      material_used: '',
    })
    const preselected = new Set(
      (detailData?.drainage_assets || [])
        .filter((it) => DONE_STATUSES.includes(it.work_status || ''))
        .map((it) => it.asset || '')
    )
    setSelectedAssets(preselected)
    setBeforeImages([])
    setAfterImages([])
    setSubmitOpen(true)
  }

  const toggleAsset = (asset: string) => {
    setSelectedAssets((prev) => {
      const next = new Set(prev)
      if (next.has(asset)) next.delete(asset)
      else next.add(asset)
      return next
    })
  }

  const previewProgress = detailData?.drainage_assets?.length
    ? Math.round((selectedAssets.size / detailData.drainage_assets.length) * 100)
    : form.progress_percent

  const handleSubmit = async () => {
    if (!detailData) return
    setSubmitting(true)
    try {
      const assetsCount = detailData.drainage_assets?.length || 0
      await myTasksApi.submitResult({
        work_order: detailData.name,
        action_type: form.action_type || undefined,
        executor_name: user,
        execution_team: full_name || undefined,
        work_result: form.work_result,
        progress_percent: assetsCount ? undefined : form.progress_percent,
        issue_found: form.issue_found || undefined,
        completed_assets: assetsCount ? Array.from(selectedAssets) : undefined,
        component_replaced: form.component_replaced || undefined,
        component_replaced_type: form.component_replaced_type || undefined,
        sediment_volume_m3: form.sediment_volume_m3 ? parseFloat(form.sediment_volume_m3) : undefined,
        material_used: form.material_used || undefined,
        before_images: beforeImages.length ? beforeImages : undefined,
        after_images: afterImages.length ? afterImages : undefined,
      })
      setSubmitOpen(false)
      setBeforeImages([])
      setAfterImages([])
      await loadDetail()
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleAccept = async () => {
    if (!detailData) return
    setAccepting(true)
    try {
      await myTasksApi.acceptWorkOrder(detailData.name)
      await loadDetail()
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
    } finally {
      setAccepting(false)
    }
  }

  const isTerminal = detailData ? TERMINAL_STATUSES.includes(detailData.status || '') : false
  const canAccept = detailData ? ACCEPTABLE_WO_STATUSES.includes(detailData.status || '') : false

  if (loading || !detailData) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    )
  }

  return (
    <div>
      <DetailPageHeader
        title={detailData.work_order_code}
        subtitle={detailData.work_type || undefined}
        icon="ri-task-line"
        onBack={() => router.push('/my-tasks')}
        statusChips={
          <>
            <Chip
              size='small'
              label={WO_STATUS_LABEL[detailData.status || ''] || detailData.status}
              color={WO_STATUS_COLOR[detailData.status || ''] || 'default'}
            />
            {detailData.priority_level && (
              <Chip size='small' variant='outlined' label={detailData.priority_level} color={PRIORITY_COLOR[detailData.priority_level] || 'default'} />
            )}
          </>
        }
        actions={
          <>
            <Button size='small' variant='outlined' startIcon={<i className='ri-refresh-line' />} onClick={() => { loadDetail() }}>
              Làm mới
            </Button>
            {canAccept && (
              <Button
                size='small'
                variant='contained'
                color='info'
                startIcon={<i className='ri-hand-coin-line' />}
                onClick={handleAccept}
                disabled={accepting}
              >
                {accepting ? 'Đang xử lý...' : 'Tiếp nhận công việc'}
              </Button>
            )}
            <Button
              size='small'
              variant='contained'
              startIcon={<i className='ri-check-line' />}
              onClick={openSubmit}
              disabled={isTerminal}
            >
              Nộp kết quả
            </Button>
          </>
        }
      />

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab label='Thông tin phiếu CV' />
          <Tab label={`Nhật ký thi công (${detailData.logs?.length || 0})`} />
          <Tab label={`Biên bản nghiệm thu (${detailData.acceptances?.length || 0})`} />
        </Tabs>

        <CardContent>
          {tab === 0 && (
            <Stack spacing={2.5}>
              <Grid container spacing={3}>
                {([
                  ['Mã phiếu CV', detailData.work_order_code],
                  ['Loại CV', workTypeMap[detailData.work_type || ''] || detailData.work_type],
                  ['Khu vực', detailData.area],
                  ['Đơn vị thi công', detailData.assigned_unit],
                  ['Người phụ trách', detailData.assigned_person],
                  ['Người phát lệnh', detailData.issued_by],
                  ['Ngày phát hành', formatDate(detailData.issue_date)],
                  ['Bắt đầu dự kiến', formatDate(detailData.expected_start_date)],
                  ['Kết thúc dự kiến', formatDate(detailData.expected_end_date)],
                  ['Ngày hoàn thành', formatDate(detailData.completion_date)],
                ] as [string, any][]).map(([label, value]) => (
                  <DetailField key={label} label={label} value={value === '—' ? undefined : value} />
                ))}
                {detailData.description && <DetailField fullWidth label="Mô tả / Hướng dẫn" value={detailData.description} />}
              </Grid>

              <Box>
                <Box display='flex' alignItems='center' justifyContent='space-between' sx={{ mb: 1.5 }}>
                  <Typography variant='subtitle2'>
                    Danh sách công việc chi tiết ({detailData.drainage_assets?.length || 0})
                  </Typography>
                  {resolvedAssets.length > 0 && (
                    <Button
                      variant='outlined'
                      size='small'
                      startIcon={<i className='ri-map-2-line' />}
                      onClick={() => setMapOpen(true)}
                    >
                      Xem trên bản đồ
                    </Button>
                  )}
                </Box>
                {!detailData.drainage_assets?.length ? (
                  <Typography variant='caption' color='text.secondary'>Chưa có công việc chi tiết nào trong phiếu này</Typography>
                ) : (
                  <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                    <Table size='small'>
                      <TableHead>
                        <TableRow sx={{ bgcolor: 'action.hover' }}>
                          <TableCell><strong>Mã tài sản</strong></TableCell>
                          <TableCell><strong>Nguồn</strong></TableCell>
                          <TableCell><strong>Thành phần</strong></TableCell>
                          <TableCell><strong>Hành động</strong></TableCell>
                          <TableCell><strong>Trạng thái</strong></TableCell>
                          <TableCell><strong>Ghi chú</strong></TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {detailData.drainage_assets.map((item, idx) => {
                          const assetName = item.asset
                          return (
                            <TableRow key={idx} hover>
                              <TableCell>{item.asset_code || (assetName ? (planAssetNameMap[assetName] || assetName) : '—')}</TableCell>
                              <TableCell>
                                {item.source_incident ? (
                                  <Chip
                                    size='small'
                                    clickable
                                    color='error'
                                    variant='outlined'
                                    onClick={() => router.push(`/incidents/${encodeURIComponent(item.source_incident || '')}`)}
                                    label={`Sự cố: ${item.source_incident}`}
                                  />
                                ) : item.source_inspection ? (
                                  <Chip
                                    size='small'
                                    clickable
                                    color='info'
                                    variant='outlined'
                                    onClick={() => router.push(`/inspections/${encodeURIComponent(item.source_inspection || '')}`)}
                                    label={`Kiểm tra: ${item.source_inspection}`}
                                  />
                                ) : (
                                  '—'
                                )}
                              </TableCell>
                              <TableCell>{item.target_component || '—'}</TableCell>
                              <TableCell>
                                {item.planned_action ? (
                                  <Chip
                                    size='small'
                                    label={workTypeMap[item.planned_action] || item.planned_action}
                                    variant='outlined'
                                  />
                                ) : '—'}
                              </TableCell>
                              <TableCell>
                                <Chip
                                  size='small'
                                  label={DRAIN_PLAN_ITEM_STATUS_OPTIONS.find((o) => o.value === item.work_status)?.label || item.work_status || '—'}
                                  color={
                                    item.work_status === 'Accepted' ? 'success' :
                                    item.work_status === 'Completed' ? 'success' :
                                    item.work_status === 'In Progress' ? 'primary' :
                                    item.work_status === 'Assigned' ? 'info' : 'default'
                                  }
                                />
                              </TableCell>
                              <TableCell>{item.note || '—'}</TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </Box>
            </Stack>
          )}

          {tab === 1 && (
            <TableContainer>
              <Table size='small'>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Mã NKT</strong></TableCell>
                    <TableCell><strong>Ngày ghi</strong></TableCell>
                    <TableCell><strong>Người TH</strong></TableCell>
                    <TableCell sx={{ minWidth: 120 }}><strong>Tiến độ</strong></TableCell>
                    <TableCell><strong>Linh kiện thay thế</strong></TableCell>
                    <TableCell align='right'><strong>Thể tích bùn (m³)</strong></TableCell>
                    <TableCell><strong>Vật tư</strong></TableCell>
                    <TableCell><strong>Kết quả</strong></TableCell>
                    <TableCell><strong>Vấn đề</strong></TableCell>
                    <TableCell><strong>Ảnh</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!detailData.logs?.length ? (
                    <TableRow>
                      <TableCell colSpan={10} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                        Chưa có nhật ký thi công.
                      </TableCell>
                    </TableRow>
                  ) : (
                    detailData.logs.map((l) => (
                      <TableRow key={l.name} hover onClick={() => setLogDetail(l)} sx={{ cursor: 'pointer' }}>
                        <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{l.work_log_code || '—'}</TableCell>
                        <TableCell>{formatDate(l.log_datetime)}</TableCell>
                        <TableCell>{l.executor_name || '—'}</TableCell>
                        <TableCell>
                          <Box display='flex' alignItems='center' gap={1}>
                            <LinearProgress variant='determinate' value={Math.round(l.progress_percent ?? 0)} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                            <Typography variant='caption'>{Math.round(l.progress_percent ?? 0)}%</Typography>
                          </Box>
                        </TableCell>
                        <TableCell>{l.component_replaced || '—'}</TableCell>
                        <TableCell align='right'>{l.sediment_volume_m3 != null ? l.sediment_volume_m3.toLocaleString('vi-VN') : '—'}</TableCell>
                        <TableCell>{l.material_used || '—'}</TableCell>
                        <TableCell>
                          <Typography variant='body2' sx={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {l.work_result || '—'}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {l.issue_found ? <Typography variant='caption' color='error.main'>{l.issue_found}</Typography> : '—'}
                        </TableCell>
                        <TableCell>
                          <ImageThumbnails images={[...(l.before_images || []), ...(l.after_images || [])]} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {tab === 2 && (
            <TableContainer>
              <Table size='small'>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Mã NT</strong></TableCell>
                    <TableCell><strong>Ngày NT</strong></TableCell>
                    <TableCell><strong>Người NT</strong></TableCell>
                    <TableCell><strong>Đơn vị NT</strong></TableCell>
                    <TableCell align='center'><strong>Kết quả</strong></TableCell>
                    <TableCell align='center'><strong>Làm lại</strong></TableCell>
                    <TableCell><strong>Ghi chú</strong></TableCell>
                    <TableCell><strong>Ảnh</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!detailData.acceptances?.length ? (
                    <TableRow>
                      <TableCell colSpan={8} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                        Chưa có biên bản nghiệm thu.
                      </TableCell>
                    </TableRow>
                  ) : (
                    detailData.acceptances.map((acc) => (
                      <TableRow key={acc.name} hover onClick={() => setAcceptanceDetail(acc)} sx={{ cursor: 'pointer' }}>
                        <TableCell sx={{ color: 'primary.main', fontWeight: 600 }}>{acc.acceptance_code || '—'}</TableCell>
                        <TableCell>{formatDate(acc.acceptance_date)}</TableCell>
                        <TableCell>{acc.accepted_by || '—'}</TableCell>
                        <TableCell>{acc.acceptance_unit || '—'}</TableCell>
                        <TableCell align='center'>
                          {acc.acceptance_result ? <Chip size='small' label={acc.acceptance_result} /> : '—'}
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
                        <TableCell>
                          <ImageThumbnails images={acc.acceptance_images} />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Submit Result Dialog */}
      <Dialog open={submitOpen} onClose={() => !submitting && setSubmitOpen(false)} maxWidth='sm' fullWidth>
        <DialogTitle>
          Nộp kết quả thi công
          <Typography variant='caption' display='block' color='text.secondary'>
            {detailData.work_order_code}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              label='Loại hành động'
              size='small'
              value={form.action_type}
              onChange={(e) => setForm({ ...form, action_type: e.target.value })}
              placeholder='VD: Nạo vét cống, Sửa chữa trạm bơm, ...'
            />
            <DrainageCategorySelect
              size='small'
              doctype={'Underground Replaced Component'}
              labelField='component_name'
              label='Phụ kiện thay thế'
              value={form.component_replaced}
              onChange={(v) => setForm({ ...form, component_replaced: v })}
            />
            <TextField
              label='Loại phụ kiện thay thế'
              size='small'
              value={form.component_replaced_type}
              onChange={(e) => setForm({ ...form, component_replaced_type: e.target.value })}
              placeholder='VD: Van xả, Nắp hố ga, ...'
            />
            <TextField
              label='Thể tích bùn nạo vét (m³)'
              size='small'
              type='number'
              value={form.sediment_volume_m3}
              onChange={(e) => setForm({ ...form, sediment_volume_m3: e.target.value })}
              inputProps={{ min: 0, step: 0.1 }}
              placeholder='VD: 1.5'
            />
            <TextField
              label='Vật tư sử dụng'
              size='small'
              value={form.material_used}
              onChange={(e) => setForm({ ...form, material_used: e.target.value })}
              placeholder='Nhập các vật tư đã sử dụng (nếu có)...'
            />
            <TextField
              label='Kết quả thực hiện'
              multiline
              rows={3}
              required
              value={form.work_result}
              onChange={(e) => setForm({ ...form, work_result: e.target.value })}
              placeholder='Mô tả chi tiết công việc đã làm...'
            />

            {detailData.drainage_assets && detailData.drainage_assets.length > 0 ? (
              <Box>
                <Typography variant='body2' sx={{ mb: 1 }}>
                  Chọn các công việc nhỏ đã làm xong ({selectedAssets.size}/{detailData.drainage_assets.length} — tiến độ {previewProgress}%)
                </Typography>
                <LinearProgress variant='determinate' value={previewProgress} sx={{ mb: 1, height: 6, borderRadius: 3 }} />
                <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, maxHeight: 280 }}>
                  <Table size='small' stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell padding='checkbox' />
                        <TableCell><strong>Công trình</strong></TableCell>
                        <TableCell><strong>Hành động</strong></TableCell>
                        <TableCell><strong>Trạng thái</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {detailData.drainage_assets.map((item) => {
                        const asset = item.asset || ''
                        const alreadyDone = DONE_STATUSES.includes(item.work_status || '')
                        return (
                          <TableRow key={asset} hover>
                            <TableCell padding='checkbox'>
                              <Checkbox
                                size='small'
                                checked={selectedAssets.has(asset)}
                                disabled={alreadyDone}
                                onChange={() => toggleAsset(asset)}
                              />
                            </TableCell>
                            <TableCell>{item.asset_code || (asset ? (planAssetNameMap[asset] || asset) : '—')}</TableCell>
                            <TableCell>{item.planned_action ? (workTypeMap[item.planned_action] || item.planned_action) : '—'}</TableCell>
                            <TableCell>
                              <Chip
                                size='small'
                                label={DRAIN_PLAN_ITEM_STATUS_OPTIONS.find((o) => o.value === item.work_status)?.label || item.work_status || '—'}
                                color={alreadyDone ? 'success' : item.work_status === 'In Progress' ? 'primary' : 'default'}
                              />
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            ) : (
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
            )}

            <TextField
              label='Vấn đề phát sinh (nếu có)'
              multiline
              rows={2}
              value={form.issue_found}
              onChange={(e) => setForm({ ...form, issue_found: e.target.value })}
            />

            <Box>
              <Typography variant='body2' sx={{ mb: 1 }}>
                Ảnh trước thi công
              </Typography>
              <MediaPickerMulti
                label='Ảnh trước thi công'
                value={beforeImages}
                onChange={setBeforeImages}
                accept={['image']}
                sourceDoctype='Drainage Work Log'
              />
            </Box>
            <Box>
              <Typography variant='body2' sx={{ mb: 1 }}>
                Ảnh sau thi công
              </Typography>
              <MediaPickerMulti
                label='Ảnh sau thi công'
                value={afterImages}
                onChange={setAfterImages}
                accept={['image']}
                sourceDoctype='Drainage Work Log'
              />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSubmitOpen(false)} disabled={submitting}>
            Hủy
          </Button>
          <Button onClick={handleSubmit} variant='contained' disabled={submitting || !form.work_result.trim()}>
            {submitting ? 'Đang gửi...' : 'Gửi kết quả'}
          </Button>
        </DialogActions>
      </Dialog>

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title="Bản đồ tài sản liên quan"
        count={resolvedAssets.length}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Đóng</Button>
        }
      >
        <AssetViewMap assets={resolvedAssets} height="100%" />
      </MapPickerDialog>

      {/* Work Log Detail Dialog */}
      <Dialog open={!!logDetail} onClose={() => setLogDetail(null)} maxWidth='sm' fullWidth>
        <DialogTitle>
          Chi tiết nhật ký thi công
          <Typography variant='caption' display='block' color='text.secondary'>
            {logDetail?.work_log_code}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {logDetail && (
            <Grid container spacing={2}>
              <DetailField label='Ngày ghi' value={formatDate(logDetail.log_datetime)} />
              <DetailField label='Người thực hiện' value={logDetail.executor_name} />
              <DetailField label='Loại hành động' value={workTypeMap[logDetail.action_type || ''] || logDetail.action_type} />
              <DetailField label='Tiến độ' value={`${Math.round(logDetail.progress_percent ?? 0)}%`} />
              <DetailField label='Linh kiện thay thế' value={logDetail.component_replaced} />
              <DetailField label='Thể tích bùn (m³)' value={logDetail.sediment_volume_m3 != null ? logDetail.sediment_volume_m3.toLocaleString('vi-VN') : undefined} />
              <DetailField label='Vật tư sử dụng' value={logDetail.material_used} />
              <DetailField fullWidth label='Kết quả thực hiện' value={logDetail.work_result} />
              <DetailField fullWidth label='Vấn đề phát sinh' value={logDetail.issue_found} />
              <Grid item xs={12}>
                <Typography variant='caption' color='text.secondary' display='block' sx={{ mb: 0.5 }}>Ảnh trước thi công</Typography>
                <ImageThumbnails images={logDetail.before_images} />
              </Grid>
              <Grid item xs={12}>
                <Typography variant='caption' color='text.secondary' display='block' sx={{ mb: 0.5 }}>Ảnh sau thi công</Typography>
                <ImageThumbnails images={logDetail.after_images} />
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLogDetail(null)} size='small'>Đóng</Button>
          <Button 
            onClick={() => {
              if (logDetail?.name) {
                router.push('/work-logs/' + encodeURIComponent(logDetail.name))
              }
            }} 
            variant='contained' 
            color='primary'
            size='small'
            startIcon={<i className="ri-external-link-line" />}
          >
            Xem chi tiết
          </Button>
        </DialogActions>
      </Dialog>

      {/* Acceptance Detail Dialog */}
      <Dialog open={!!acceptanceDetail} onClose={() => setAcceptanceDetail(null)} maxWidth='sm' fullWidth>
        <DialogTitle>
          Chi tiết biên bản nghiệm thu
          <Typography variant='caption' display='block' color='text.secondary'>
            {acceptanceDetail?.acceptance_code}
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {acceptanceDetail && (
            <Grid container spacing={2}>
              <DetailField label='Ngày nghiệm thu' value={formatDate(acceptanceDetail.acceptance_date)} />
              <DetailField label='Người nghiệm thu' value={acceptanceDetail.accepted_by} />
              <DetailField label='Đơn vị nghiệm thu' value={acceptanceDetail.acceptance_unit} />
              <DetailField label='Kết quả' value={acceptanceDetail.acceptance_result} />
              <DetailField label='Yêu cầu làm lại' value={acceptanceDetail.rework_required ? 'Có' : 'Không'} />
              <DetailField fullWidth label='Ghi chú' value={acceptanceDetail.acceptance_note} />
              {!!acceptanceDetail.rework_required && (
                <DetailField fullWidth label='Ghi chú làm lại' value={acceptanceDetail.rework_note} />
              )}
              <Grid item xs={12}>
                <Typography variant='caption' color='text.secondary' display='block' sx={{ mb: 0.5 }}>Ảnh nghiệm thu</Typography>
                <ImageThumbnails images={acceptanceDetail.acceptance_images} />
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAcceptanceDetail(null)} size='small'>Đóng</Button>
          <Button 
            onClick={() => {
              if (acceptanceDetail?.name) {
                router.push('/acceptances/' + encodeURIComponent(acceptanceDetail.name))
              }
            }} 
            variant='contained' 
            color='primary'
            size='small'
            startIcon={<i className="ri-external-link-line" />}
          >
            Xem chi tiết
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  )
}

export default MyTaskDetailPage
