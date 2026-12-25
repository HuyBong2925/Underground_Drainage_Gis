'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Chip from '@mui/material/Chip'
import Skeleton from '@mui/material/Skeleton'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import CloseIcon from '@mui/icons-material/Close'
import EditIcon from '@mui/icons-material/Edit'
import AddIcon from '@mui/icons-material/Add'
import LocationOnIcon from '@mui/icons-material/LocationOn'
import ViewIn3dIcon from '@mui/icons-material/ViewInAr'
import { useRouter } from 'next/navigation'
import { inspectionApi, incidentApi } from '@/lib/services/greenTreeApi'
import {
  INSPECTION_TYPE_OPTIONS,
  SAFETY_LEVEL_OPTIONS,
  RECOMMENDED_ACTION_OPTIONS,
  INCIDENT_TYPE_OPTIONS,
  INCIDENT_STATUS_OPTIONS,
  getOptionLabel,
} from '@/utils/streetlightOptions'
import type { GreenTreeInspection, GreenTreeIncident } from '@/models/greenTree'

interface TreeDetailPanelProps {
  open: boolean
  onClose: () => void
  onEdit: () => void
  treeData: {
    id: string
    streetlightAssetName?: string | null
    streetlightCode?: string | null
    fields?: any[]
    object3D?: any
    geometry?: any
  } | null
}

function TabPanel({
  children,
  value,
  index,
}: {
  children: React.ReactNode
  value: number
  index: number
}) {
  return (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && <Box sx={{ pt: 1.5 }}>{children}</Box>}
    </div>
  )
}

function getFieldValue(fields: any[] | undefined, keys: string[]) {
  if (!fields?.length) return ''
  const normalizedKeys = keys.map(key => key.toLowerCase())
  const field = fields.find((item: any) => {
    const name = String(item?.name ?? '').toLowerCase()
    const label = String(item?.label ?? '').toLowerCase()
    return normalizedKeys.includes(name) || normalizedKeys.includes(label)
  })
  return String(field?.value ?? '').trim()
}

export default function TreeDetailPanel({
  open,
  onClose,
  onEdit,
  treeData,
}: TreeDetailPanelProps) {
  const [tabValue, setTabValue] = useState(0)
  const router = useRouter()

  // Dialog iframe embed
  const [embeddedDialog, setEmbeddedDialog] = useState<{ open: boolean; url: string; title: string; key: string } | null>(null)

  // Inspections
  const [inspections, setInspections] = useState<GreenTreeInspection[]>([])
  const [inspLoading, setInspLoading] = useState(false)
  const [inspFetched, setInspFetched] = useState(false)

  // Incidents
  const [incidents, setIncidents] = useState<GreenTreeIncident[]>([])
  const [incLoading, setIncLoading] = useState(false)
  const [incFetched, setIncFetched] = useState(false)

  // Reset state khi đèn đang chọn thay đổi
  useEffect(() => {
    if (treeData?.id) {
      setTabValue(0)
      setInspections([])
      setIncidents([])
      setInspFetched(false)
      setIncFetched(false)
      setEmbeddedDialog(null)
    }
  }, [treeData?.id, treeData?.streetlightAssetName, treeData?.streetlightCode])

  const fetchInspections = useCallback(async () => {
    if (!treeData?.id || inspFetched) return
    setInspLoading(true)
    try {
      const result = await inspectionApi.list({
        filters: [['Streetlight Inspection Light', 'streetlight_asset', '=', treeData.id]],
        fields: [
          'name',
          'inspection_code',
          'inspection_date',
          'inspection_type',
          'safety_level',
          'inspector_name',
          'recommended_action',
        ],
        order_by: 'inspection_date desc',
        limit_page_length: 100,
      })
      setInspections(result)
    } catch (err) {
      console.error('Failed to fetch inspections', err)
    } finally {
      setInspLoading(false)
      setInspFetched(true)
    }
  }, [treeData?.id, inspFetched])

  const fetchIncidents = useCallback(async () => {
    if (!treeData?.id || incFetched) return
    setIncLoading(true)
    try {
      const result = await incidentApi.list({
        filters: [['Streetlight Incident Light', 'streetlight_asset', '=', treeData.id]],
        fields: [
          'name',
          'incident_code',
          'incident_datetime',
          'incident_type',
          'incident_level',
          'status',
          'assigned_unit',
        ],
        order_by: 'incident_datetime desc',
        limit_page_length: 100,
      })
      setIncidents(result)
    } catch (err) {
      console.error('Failed to fetch incidents', err)
    } finally {
      setIncLoading(false)
      setIncFetched(true)
    }
  }, [treeData?.id, incFetched])

  // Lazy-load tab data
  useEffect(() => {
    if (tabValue === 1) fetchInspections()
    if (tabValue === 2) fetchIncidents()
  }, [tabValue, fetchInspections, fetchIncidents])

  // Lắng nghe postMessage từ iframe khi lưu xong
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const { type } = e.data || {}
      if (type === 'inspection-saved') {
        setEmbeddedDialog(null)
        setInspFetched(false)   // force re-fetch
        setTabValue(1)
      } else if (type === 'inspection-cancelled') {
        setEmbeddedDialog(null)
      } else if (type === 'incident-saved') {
        setEmbeddedDialog(null)
        setIncFetched(false)    // force re-fetch
        setTabValue(2)
      } else if (type === 'incident-cancelled') {
        setEmbeddedDialog(null)
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  if (!open) return null

  const treeName =
    treeData?.fields?.find((f: any) => f.name === 'Name' || f.label === 'Tên')?.value ||
    (treeData?.id ? `#${treeData.id.slice(0, 8)}` : '')
  const rawAssetName =
    treeData?.streetlightAssetName ||
    getFieldValue(treeData?.fields, [
      'streetlight_asset',
      'asset_name',
      'streetlight_mapping',
      'mã tài sản',
    ])
  const rawStreetlightLookupId =
    treeData?.streetlightCode ||
    getFieldValue(treeData?.fields, [
      'light_code',
      'mã đèn',
      'mã đèn chiếu sáng',
      'mã đèn trang trí',
    ]) || treeName || treeData?.id || ''
  const streetlightLookupId =
    rawStreetlightLookupId &&
    rawStreetlightLookupId !== treeData?.id &&
    !rawStreetlightLookupId.startsWith('#')
      ? rawStreetlightLookupId
      : ''
  const assetName =
    rawAssetName &&
    rawAssetName !== treeData?.id &&
    !rawAssetName.startsWith('#')
      ? rawAssetName
      : ''
  const createParams = treeData?.id
    ? [
        assetName ? `asset_name=${encodeURIComponent(assetName)}` : '',
        streetlightLookupId ? `light_code=${encodeURIComponent(streetlightLookupId)}` : '',
        'embedded=1',
      ].filter(Boolean).join('&')
    : ''

  const skeletonCards = (count = 3) =>
    Array.from({ length: count }).map((_, i) => (
      <Box
        key={i}
        sx={{ p: 1.5, mb: 1, borderRadius: 1.5, bgcolor: '#fafafa', border: '1px solid #f0f0f0' }}
      >
        <Skeleton variant="text" width="40%" sx={{ mb: 0.5 }} />
        <Skeleton variant="text" width="70%" />
        <Skeleton variant="text" width="55%" />
      </Box>
    ))

  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'white',
        boxShadow: '4px 0 16px rgba(0,0,0,0.18)',
        zIndex: 30,
        animation: 'slideInLeft 0.2s ease-out',
        '@keyframes slideInLeft': {
          '0%': { transform: 'translateX(-100%)', opacity: 0 },
          '100%': { transform: 'translateX(0)', opacity: 1 },
        },
      }}
    >
      {/* ─── Header ─── */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          borderBottom: '1px solid #e0e0e0',
          backgroundColor: '#f0f4ff',
          gap: 1,
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">
            Chi tiết đèn đường
          </Typography>
          <Typography variant="subtitle2" fontWeight={700} noWrap>
            {treeName}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
          <Button
            size="small"
            variant="contained"
            color="primary"
            startIcon={<EditIcon sx={{ fontSize: '0.8rem' }} />}
            onClick={onEdit}
            sx={{ textTransform: 'none', fontSize: '0.72rem', py: 0.4, px: 1.2 }}
          >
            Chỉnh sửa
          </Button>
          <IconButton onClick={onClose} size="small">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
      </Box>

      {/* ─── Tabs ─── */}
      <Tabs
        value={tabValue}
        onChange={(_, v) => setTabValue(v)}
        variant="fullWidth"
        sx={{
          borderBottom: '1px solid #e0e0e0',
          minHeight: 38,
          '& .MuiTab-root': { textTransform: 'none', fontSize: '0.75rem', minHeight: 38 },
        }}
      >
        <Tab label="Thông tin" />
        <Tab label="Kiểm tra" />
        <Tab label="Sự cố" />
      </Tabs>

      {/* ─── Action bar: Thêm mới theo tab ─── */}
      {(tabValue === 1 || tabValue === 2) && (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            px: 2,
            py: 0.75,
            borderBottom: '1px solid #f0f0f0',
            bgcolor: '#fafafa',
          }}
        >
          <Button
            size="small"
            variant="outlined"
            color={tabValue === 1 ? 'primary' : 'error'}
            startIcon={<AddIcon sx={{ fontSize: '0.85rem' }} />}
            disabled={!treeData?.id}
            onClick={() => {
              if (!treeData?.id) return
              const isInsp = tabValue === 1
              const dialogType = isInsp ? 'inspection' : 'incident'
              const dialogUrl = isInsp
                ? `/inspections/create?${createParams}`
                : `/incidents/create?${createParams}`
              const dialogKey = `${dialogType}-${assetName || 'no-asset'}-${streetlightLookupId || 'no-code'}-${treeData.id}`
              console.log(`open ${dialogType} form`, assetName, streetlightLookupId)
              setEmbeddedDialog({
                open: true,
                url: dialogUrl,
                title: isInsp ? 'Tạo phiếu kiểm tra' : 'Báo sự cố mới',
                key: dialogKey,
              })
            }}
            sx={{ textTransform: 'none', fontSize: '0.72rem', py: 0.3, px: 1.2 }}
          >
            {tabValue === 1 ? 'Thêm kiểm tra' : 'Thêm sự cố'}
          </Button>
        </Box>
      )}

      {/* ─── Content ─── */}
      <Box
        sx={{
          flex: 1,
          overflowY: 'auto',
          px: 2,
          py: 1.5,
          '&::-webkit-scrollbar': { width: '5px' },
          '&::-webkit-scrollbar-track': { background: '#f5f5f5' },
          '&::-webkit-scrollbar-thumb': { background: '#d0d0d0', borderRadius: '4px' },
        }}
      >
        {!treeData ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', pt: 6 }}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          <>
            {/* ══ TAB 1: Thông tin ══ */}
            <TabPanel value={tabValue} index={0}>
              {!treeData.fields || treeData.fields.length === 0 ? (
                <Typography
                  color="text.secondary"
                  fontStyle="italic"
                  variant="body2"
                  textAlign="center"
                  pt={4}
                >
                  Không có dữ liệu thuộc tính.
                </Typography>
              ) : (
                <Box>
                  {treeData.fields.map((field: any, i: number) => (
                    <Box
                      key={i}
                      sx={{
                        display: 'flex',
                        alignItems: field.type === 'image' || field.type === 'text' ? 'flex-start' : 'center',
                        py: 0.75,
                        borderBottom: i < treeData.fields!.length - 1 ? '1px solid #f5f5f5' : 'none',
                        gap: 1,
                      }}
                    >
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ width: '35%'}}
                      >
                        {field.label}
                      </Typography>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        {field.type === 'image' ? (
                          field.value ? (
                            <img
                              src={field.value}
                              alt={field.label}
                              style={{
                                maxHeight: 140,
                                maxWidth: '100%',
                                borderRadius: 4,
                                objectFit: 'contain',
                                display: 'block',
                              }}
                            />
                          ) : (
                            <Typography variant="body2" color="text.disabled">—</Typography>
                          )
                        ) : field.type === 'text' ? (
                          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                            {field.value || '—'}
                          </Typography>
                        ) : (
                          <Typography variant="body2" fontWeight={500}>
                            {field.value !== null && field.value !== undefined && field.value !== ''
                              ? String(field.value)
                              : '—'}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  ))}
                </Box>
              )}

              {/* Vị trí */}
              {/* {treeData.geometry && (
                <Box
                  mt={2}
                  p={1.5}
                  sx={{ borderRadius: 1, border: '1px solid #e8f5e9', bgcolor: '#f1f8e9' }}
                >
                  <Box display="flex" alignItems="center" gap={0.5} mb={0.5}>
                    <LocationOnIcon fontSize="small" color="success" />
                    <Typography variant="caption" color="text.secondary" fontWeight={600}>
                      Vị trí (Tọa độ)
                    </Typography>
                  </Box>
                  <Typography variant="body2">
                    {treeData.geometry.type === 'Point'
                      ? `Lng: ${treeData.geometry.coordinates?.[0]?.toFixed(6)}, Lat: ${treeData.geometry.coordinates?.[1]?.toFixed(6)}`
                      : JSON.stringify(treeData.geometry.coordinates)}
                  </Typography>
                </Box>
              )} */}

              {/* Mô hình 3D */}
              {/* {treeData.object3D && (
                <Box
                  mt={1.5}
                  p={1.5}
                  sx={{ borderRadius: 1, border: '1px solid #e3f2fd', bgcolor: '#f0f8ff' }}
                >
                  <Box display="flex" alignItems="center" gap={0.5} mb={0.5}>
                    <ViewIn3dIcon fontSize="small" color="primary" />
                    <Typography variant="caption" color="text.secondary" fontWeight={600}>
                      Mô hình 3D
                    </Typography>
                  </Box>
                  <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
                    {treeData.object3D.model_3d_file || treeData.object3D.model_url || '—'}
                  </Typography>
                  {(treeData.object3D.scale || treeData.object3D.bearing) && (
                    <Box mt={0.5} display="flex" gap={2}>
                      {treeData.object3D.scale != null && (
                        <Typography variant="caption" color="text.secondary">
                          Scale: {treeData.object3D.scale}
                        </Typography>
                      )}
                      {treeData.object3D.bearing != null && (
                        <Typography variant="caption" color="text.secondary">
                          Góc: {treeData.object3D.bearing}°
                        </Typography>
                      )}
                      {treeData.object3D.elevation != null && (
                        <Typography variant="caption" color="text.secondary">
                          Cao: {treeData.object3D.elevation}m
                        </Typography>
                      )}
                    </Box>
                  )}
                </Box>
              )} */}
            </TabPanel>

            {/* ══ TAB 2: Lịch sử kiểm tra ══ */}
            <TabPanel value={tabValue} index={1}>
              {inspLoading ? (
                skeletonCards(3)
              ) : inspections.length === 0 ? (
                <Typography
                  color="text.secondary"
                  fontStyle="italic"
                  variant="body2"
                  textAlign="center"
                  pt={4}
                >
                  Chưa có lịch sử kiểm tra.
                </Typography>
              ) : (
                inspections.map((row) => {
                  const safetyOpt = SAFETY_LEVEL_OPTIONS.find((o) => o.value === row.safety_level)
                  return (
                    <Box
                      key={row.name || row.inspection_code}
                      sx={{
                        p: 1.5,
                        mb: 1,
                        borderRadius: 1.5,
                        bgcolor: '#fafafa',
                        border: '1px solid #eeeeee',
                        '&:hover': { bgcolor: '#f0f4ff', borderColor: '#c5cae9' },
                        transition: 'background 0.15s',
                      }}
                    >
                      {/* Row 1: mã + chip */}
                      <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                        <Typography variant="body2" fontWeight={600}>
                          {row.inspection_code || row.name}
                        </Typography>
                        {safetyOpt ? (
                          <Chip
                            size="small"
                            label={safetyOpt.label}
                            color={safetyOpt.color}
                            sx={{ fontSize: '0.65rem', height: 20 }}
                          />
                        ) : null}
                      </Box>
                      {/* Row 2: ngày + loại */}
                      <Box display="flex" gap={2}>
                        <Typography variant="caption" color="text.secondary">
                          {row.inspection_date
                            ? new Date(row.inspection_date).toLocaleDateString('vi-VN')
                            : '—'}
                        </Typography>
                        {row.inspection_type && (
                          <Typography variant="caption" color="text.secondary">
                            {getOptionLabel(INSPECTION_TYPE_OPTIONS, row.inspection_type)}
                          </Typography>
                        )}
                      </Box>
                      {/* Row 3: đề xuất */}
                      {row.recommended_action && (
                        <Typography variant="caption" color="text.secondary" display="block" mt={0.25}>
                          Đề xuất: {getOptionLabel(RECOMMENDED_ACTION_OPTIONS, row.recommended_action)}
                        </Typography>
                      )}
                    </Box>
                  )
                })
              )}
            </TabPanel>

            {/* ══ TAB 3: Lịch sử sự cố ══ */}
            <TabPanel value={tabValue} index={2}>
              {incLoading ? (
                skeletonCards(3)
              ) : incidents.length === 0 ? (
                <Typography
                  color="text.secondary"
                  fontStyle="italic"
                  variant="body2"
                  textAlign="center"
                  pt={4}
                >
                  Chưa có lịch sử sự cố.
                </Typography>
              ) : (
                incidents.map((row) => {
                  const statusOpt = INCIDENT_STATUS_OPTIONS.find((o) => o.value === row.status)
                  return (
                    <Box
                      key={row.name || row.incident_code}
                      sx={{
                        p: 1.5,
                        mb: 1,
                        borderRadius: 1.5,
                        bgcolor: '#fafafa',
                        border: '1px solid #eeeeee',
                        '&:hover': { bgcolor: '#fff8f0', borderColor: '#ffccbc' },
                        transition: 'background 0.15s',
                      }}
                    >
                      {/* Row 1: mã + chip trạng thái */}
                      <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                        <Typography variant="body2" fontWeight={600}>
                          {row.incident_code || row.name}
                        </Typography>
                        {statusOpt ? (
                          <Chip
                            size="small"
                            label={statusOpt.label}
                            color={statusOpt.color}
                            sx={{ fontSize: '0.65rem', height: 20 }}
                          />
                        ) : row.status ? (
                          <Typography variant="caption">{row.status}</Typography>
                        ) : null}
                      </Box>
                      {/* Row 2: thời gian + loại */}
                      <Box display="flex" gap={2}>
                        <Typography variant="caption" color="text.secondary">
                          {row.incident_datetime
                            ? new Date(row.incident_datetime).toLocaleDateString('vi-VN')
                            : '—'}
                        </Typography>
                        {row.incident_type && (
                          <Typography variant="caption" color="text.secondary">
                            {getOptionLabel(INCIDENT_TYPE_OPTIONS, row.incident_type)}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  )
                })
              )}
            </TabPanel>
          </>
        )}
      </Box>

      {/* ─── Embedded create dialog ─── */}
      {embeddedDialog && (
        <Dialog
          open={embeddedDialog.open}
          onClose={() => setEmbeddedDialog(null)}
          maxWidth="lg"
          fullWidth
          PaperProps={{ sx: { height: '90vh', maxHeight: '90vh', display: 'flex', flexDirection: 'column' } }}
        >
          <DialogTitle
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              py: 1.5,
              px: 2,
              borderBottom: '1px solid #e0e0e0',
              fontSize: '1rem',
              fontWeight: 600,
            }}
          >
            {embeddedDialog.title}
            <IconButton size="small" onClick={() => setEmbeddedDialog(null)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent sx={{ p: 0, flex: 1, overflow: 'hidden' }}>
            <iframe
              key={embeddedDialog.key}
              src={embeddedDialog.url}
              style={{ width: '100%', height: '100%', border: 'none' }}
              title={embeddedDialog.title}
            />
          </DialogContent>
        </Dialog>
      )}
    </Box>
  )
}
