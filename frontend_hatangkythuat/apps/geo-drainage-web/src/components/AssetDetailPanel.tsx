'use client'

import React, { useState, useEffect, useCallback } from 'react'
import Box from '@mui/material/Box'
import Grid from '@mui/material/Grid'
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
import NavigateBeforeIcon from '@mui/icons-material/NavigateBefore'
import NavigateNextIcon from '@mui/icons-material/NavigateNext'
import { useRouter } from 'next/navigation'
import { drainageApi } from '@/lib/services/api'
import { drainageAssetApi, undergroundInspectionApi, undergroundIncidentApi } from '@/lib/services/drainageApi'
import { waterSupplyAssetApi, waterSupplyAssetSpecApi, waterSupplyDirectoryApi } from '@/lib/services/waterSupplyApi'
import { electricCableAssetApi, electricCableAssetSpecApi } from '@/lib/services/electricCableApi'
import { telecomCableAssetApi, telecomCableAssetSpecApi } from '@/lib/services/telecomCableApi'
import {
  DRAIN_CONDITION_LEVEL_OPTIONS,
  DRAIN_INCIDENT_STATUS_OPTIONS,
  DRAIN_INSPECTION_TYPE_OPTIONS,
  DRAIN_INCIDENT_TYPE_OPTIONS,
  DRAIN_INCIDENT_LEVEL_OPTIONS,
  getOptionLabel,
} from '@/utils/undergroundOptions'
import type { UndergroundInspection } from '@/models/drainage-inspection'
import type { UndergroundIncident } from '@/models/drainage-incident'
import { DetailField } from '@/components/detail'

const assetApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetApi
    case 'ELECTRIC_CABLE': return electricCableAssetApi
    case 'TELECOM_CABLE': return telecomCableAssetApi
    default: return drainageAssetApi
  }
}

const assetSpecApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetSpecApi
    case 'ELECTRIC_CABLE': return electricCableAssetSpecApi
    case 'TELECOM_CABLE': return telecomCableAssetSpecApi
    default: return null
  }
}

interface AssetDetailPanelProps {
  open: boolean
  onClose: () => void
  onEdit: () => void
  assetData: {
    id: string
    infrastructure_type?: string
    fields?: any[]
    object3D?: any
    geometry?: any
  } | null
  assets?: any[]
  onNavigate?: (asset: any) => void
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

export default function AssetDetailPanel({
  open,
  onClose,
  onEdit,
  assetData,
  assets,
  onNavigate,
}: AssetDetailPanelProps) {
  const [tabValue, setTabValue] = useState(0)
  const router = useRouter()

  const [embeddedDialog, setEmbeddedDialog] = useState<{ open: boolean; url: string; title: string } | null>(null)
  const [frappeAssetName, setFrappeAssetName] = useState<string | null>(null)

  const [lookupProjects, setLookupProjects] = useState<any[]>([])
  const [lookupRoads, setLookupRoads] = useState<any[]>([])
  const [lookupRegions, setLookupRegions] = useState<any[]>([])
  const [lookupDirectories, setLookupDirectories] = useState<any[]>([])
  const [lookupSpecs, setLookupSpecs] = useState<any[]>([])
  const [lookupMgmtUnits, setLookupMgmtUnits] = useState<any[]>([])
  const [lookupCatchmentZones, setLookupCatchmentZones] = useState<any[]>([])
  const [lookupDrainageSubzones, setLookupDrainageSubzones] = useState<any[]>([])

  const [inspections, setInspections] = useState<UndergroundInspection[]>([])
  const [inspLoading, setInspLoading] = useState(false)
  const [inspFetched, setInspFetched] = useState(false)

  const [incidents, setIncidents] = useState<UndergroundIncident[]>([])
  const [incLoading, setIncLoading] = useState(false)
  const [incFetched, setIncFetched] = useState(false)

  const isWaterSupply = assetData?.infrastructure_type === 'WATER_SUPPLY'

  useEffect(() => {
    if (assetData?.id) {
      setTabValue(0)
      setInspections([])
      setIncidents([])
      setInspFetched(false)
      setIncFetched(false)
      setFrappeAssetName(null)

      const infraType = assetData?.infrastructure_type
      const specApi = assetSpecApiByInfraType(infraType)

      Promise.all([
        assetApiByInfraType(infraType).list({
          filters: { gis_id: assetData.id } as any,
          fields: ['name', 'asset_name', 'gis_id'],
          limit_page_length: 1,
        }).catch(() => []),
        drainageApi.getProjects().catch(() => []),
        drainageApi.getRoads().catch(() => []),
        drainageApi.getRegions().catch(() => []),
        Promise.all([
          drainageApi.getDirectories().catch(() => []),
          waterSupplyDirectoryApi.list().catch(() => []),
        ]).then(([drainDirs, waterDirs]) => [
          ...drainDirs.map((d: any) => ({ ...d, name: `[Thoát nước] ${d.name}` })),
          ...waterDirs.map((d: any) => ({ ...d, name: `[Cấp nước] ${d.name}` }))
        ]).catch(() => []),
        specApi
          ? specApi.list({
              fields: [
                'name',
                'spec_code',
                'spec_name',
                'asset_subtype',
                'default_2d',
                'default_model_3d_url',
                'default_3d_properties',
                'render_geometry_type',
                'cesium_render_type',
                'line_color',
                'line_width',
                'line_dash',
                'pipe_diameter_m',
                'default_depth_m',
                'pipe_3d_color',
                'pipe_3d_opacity',
                'polygon_fill_color',
                'polygon_stroke_color',
                'polygon_fill_opacity',
                'is_active',
              ],
              limit_page_length: 1000,
            }).catch(() => [])
          : drainageApi.getAssetSpecs().catch(() => []),
        drainageApi.getManagementUnits().catch(() => []),
        drainageApi.getCatchmentZones().catch(() => []),
        drainageApi.getDrainageSubzones().catch(() => []),
      ]).then(([assetsList, projs, rds, regs, dirs, specList, mgmtUnits, catchmentZones, drainageSubzones]) => {
        if ((assetsList as any[]).length > 0) setFrappeAssetName((assetsList as any[])[0]?.name || null)
        setLookupProjects(projs as any[])
        setLookupRoads(rds as any[])
        setLookupRegions(regs as any[])
        setLookupDirectories(dirs as any[])
        setLookupSpecs(specList as any[])
        setLookupMgmtUnits(mgmtUnits as any[])
        setLookupCatchmentZones(catchmentZones as any[])
        setLookupDrainageSubzones(drainageSubzones as any[])
      }).catch(() => { })
    }
  }, [assetData?.id, assetData?.infrastructure_type])

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const { type } = e.data || {}
      if (type === 'inspection-saved') {
        setEmbeddedDialog(null)
        setInspFetched(false)
        setTabValue(1)
      } else if (type === 'inspection-cancelled') {
        setEmbeddedDialog(null)
      } else if (type === 'incident-saved') {
        setEmbeddedDialog(null)
        setIncFetched(false)
        setTabValue(2)
      } else if (type === 'incident-cancelled') {
        setEmbeddedDialog(null)
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [])

  const fetchInspections = useCallback(async () => {
    if (!assetData?.id || inspFetched) return
    setInspLoading(true)
    try {
      const filters: any = frappeAssetName
        ? [['Underground Inspection Asset', 'asset', '=', frappeAssetName]]
        : []
      const result = await undergroundInspectionApi.list({
        filters,
        fields: [
          'name',
          'inspection_code',
          'inspection_date',
          'inspection_type',
          'condition_level',
          'inspector_name',
          'urgency_level',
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
  }, [assetData?.id, inspFetched, frappeAssetName, isWaterSupply])

  const fetchIncidents = useCallback(async () => {
    if (!assetData?.id || incFetched) return
    setIncLoading(true)
    try {
      const filters: any = frappeAssetName
        ? [['Underground Incident Asset', 'asset', '=', frappeAssetName]]
        : []
      const result = await undergroundIncidentApi.list({
        filters,
        fields: [
          'name',
          'incident_code',
          'incident_datetime',
          'incident_type',
          'incident_level',
          'status',
          'reporter_name',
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
  }, [assetData?.id, incFetched, frappeAssetName, isWaterSupply])

  useEffect(() => {
    if (tabValue === 1) fetchInspections()
    if (tabValue === 2) fetchIncidents()
  }, [tabValue, fetchInspections, fetchIncidents])

  if (!open) return null

  // Navigation index calculation
  const currentIndex = assets && assetData ? assets.findIndex((a) => a.id === assetData.id) : -1
  const hasPrevious = currentIndex > 0
  const hasNext = assets && currentIndex !== -1 && currentIndex < assets.length - 1

  const handlePrevious = () => {
    if (hasPrevious && onNavigate && assets) {
      onNavigate(assets[currentIndex - 1])
    }
  }

  const handleNext = () => {
    if (hasNext && onNavigate && assets) {
      onNavigate(assets[currentIndex + 1])
    }
  }

  const assetName =
    assetData?.fields?.find((f: any) => f.name === 'Name' || f.label === 'Tên')?.value ||
    (assetData?.id ? `#${assetData.id.slice(0, 8)}` : '')

  const resolveFieldValue = (field: any): string => {
    const raw = field.value
    if (raw === null || raw === undefined || raw === '') return '—'
    const key = (field.name ?? '').toUpperCase()
    switch (key) {
      case 'PROJECTID':
      case 'IDPROJECT':
        return lookupProjects.find((p: any) => p.id === raw)?.name || String(raw)
      case 'ROADID':
      case 'IDROAD':
        return lookupRoads.find((r: any) => r.id === raw)?.name || String(raw)
      case 'AREA_CODE':
      case 'IDAREA':
        return lookupRegions.find((r: any) => r.id === raw)?.name || String(raw)
      case 'CATCHMENT_ZONE':
        return lookupCatchmentZones.find((z: any) => z.id === raw)?.name || String(raw)
      case 'DRAINAGE_SUBZONE':
        return lookupDrainageSubzones.find((z: any) => z.id === raw)?.name || String(raw)
      case 'IDDIRECTORY':
        return lookupDirectories.find((d: any) => d.id === raw)?.name || String(raw)
      case 'SPEC_ID':
      case 'IDSPEC': {
        const spec = lookupSpecs.find((s: any) => s.name === raw)
        return spec ? (spec.spec_name || spec.spec_code || String(raw)) : String(raw)
      }
      case 'MANAGEMENT_UNITS_ID':
      case 'MANAGEMENTUNITSID':
        return lookupMgmtUnits.find((u: any) => u.id === raw)?.name || String(raw)
      default:
        return String(raw)
    }
  }

  const skeletonCards = (count = 3) =>
    Array.from({ length: count }).map((_, i) => (
      <Box
        key={i}
        sx={{ p: 1.5, mb: 1, borderRadius: 1.5, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider' }}
      >
        <Skeleton variant="text" width="45%" sx={{ mb: 0.5 }} />
        <Skeleton variant="text" width="65%" />
        <Skeleton variant="text" width="50%" />
      </Box>
    ))

  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'background.paper',
        boxShadow: '4px 0 16px rgba(0,0,0,0.18)',
        zIndex: 30,
        animation: 'slideInLeft 0.2s ease-out',
        '@keyframes slideInLeft': {
          '0%': { transform: 'translateX(-100%)', opacity: 0 },
          '100%': { transform: 'translateX(0)', opacity: 1 },
        },
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          backgroundColor: (theme) => theme.palette.mode === 'dark' ? 'rgba(26, 115, 232, 0.16)' : '#e8f4fd',
          gap: 1,
          flexShrink: 0,
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">
            {assetData?.infrastructure_type === 'WATER_SUPPLY'
              ? 'Chi tiết tài sản cấp nước'
              : assetData?.infrastructure_type === 'ELECTRIC_CABLE'
              ? 'Chi tiết tài sản cáp điện ngầm'
              : assetData?.infrastructure_type === 'TELECOM_CABLE'
              ? 'Chi tiết tài sản cáp viễn thông'
              : 'Chi tiết tài sản thoát nước'}
          </Typography>
          <Typography variant="subtitle2" fontWeight={700} noWrap>
            {assetName}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', flexShrink: 0 }}>
          {assets && assets.length > 1 && (
            <Box sx={{ display: 'flex', alignItems: 'center', mr: 1, bgcolor: 'action.selected', borderRadius: 1 }}>
              <IconButton onClick={handlePrevious} disabled={!hasPrevious} size="small" title="Tài sản trước">
                <NavigateBeforeIcon fontSize="small" />
              </IconButton>
              <Typography variant="caption" sx={{ px: 0.5, userSelect: 'none', color: 'text.secondary', fontWeight: 600 }}>
                {currentIndex + 1}/{assets.length}
              </Typography>
              <IconButton onClick={handleNext} disabled={!hasNext} size="small" title="Tài sản sau">
                <NavigateNextIcon fontSize="small" />
              </IconButton>
            </Box>
          )}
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

      <Tabs
        value={tabValue}
        onChange={(_, v) => setTabValue(v)}
        variant="fullWidth"
        sx={{
          borderBottom: '1px solid',
          borderColor: 'divider',
          minHeight: 38,
          flexShrink: 0,
          '& .MuiTab-root': { textTransform: 'none', fontSize: '0.75rem', minHeight: 38 },
        }}
      >
        <Tab label="Thông tin" />
        <Tab label="Kiểm tra" />
        <Tab label="Sự cố" />
      </Tabs>

      {(tabValue === 1 || tabValue === 2) && (
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'flex-end',
            px: 2,
            py: 0.75,
            borderBottom: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.default',
            flexShrink: 0,
          }}
        >
          <Button
            size="small"
            variant="outlined"
            color={tabValue === 1 ? 'primary' : 'error'}
            startIcon={<AddIcon sx={{ fontSize: '0.85rem' }} />}
            disabled={!frappeAssetName}
            onClick={() => {
              if (!frappeAssetName) return
              const isInsp = tabValue === 1
              setEmbeddedDialog({
                open: true,
                url: isInsp
                  ? `/inspections/create?asset=${encodeURIComponent(frappeAssetName)}&embedded=1`
                  : `/incidents/create?asset=${encodeURIComponent(frappeAssetName)}&embedded=1`,
                title: isInsp ? 'Tạo phiếu kiểm tra' : 'Báo sự cố mới',
              })
            }}
            sx={{ textTransform: 'none', fontSize: '0.72rem', py: 0.3, px: 1.2 }}
          >
            {tabValue === 1 ? 'Thêm kiểm tra' : 'Thêm sự cố'}
          </Button>
        </Box>
      )}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          px: 2,
          py: 1.5,
          '&::-webkit-scrollbar': { width: '5px' },
          '&::-webkit-scrollbar-track': { background: 'transparent' },
          '&::-webkit-scrollbar-thumb': { background: (theme) => theme.palette.mode === 'dark' ? '#555' : '#d0d0d0', borderRadius: '4px' },
        }}
      >
        {!assetData ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', pt: 6 }}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          <>
            <TabPanel value={tabValue} index={0}>
              {!assetData.fields || assetData.fields.length === 0 ? (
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
                <Grid container spacing={3}>
                  {(() => {
                    const COMMON_FIELDS = new Set([
                      'projectid',
                      'roadid',
                      'area_code',
                      'catchment_zone',
                      'drainage_subzone',
                      'iddirectory',
                      'spec_id',
                      'management_units_id',
                      'execution_units_id'
                    ])
                    const visibleFields = assetData.fields.filter(
                      (field: any) => COMMON_FIELDS.has((field.name ?? '').toLowerCase())
                    )
                    return visibleFields.map((field: any, index: number) => (
                      <DetailField
                        key={index}
                        fullWidth={field.type === 'text' || field.type === 'image'}
                        label={field.label}
                        value={
                          field.type === 'image' ? (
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
                            ) : undefined
                          ) : field.type === 'text' ? (
                            field.value || undefined
                          ) : (
                            resolveFieldValue(field)
                          )
                        }
                      />
                    ))
                  })()}
                </Grid>
              )}
            </TabPanel>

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
                  const condOpt = DRAIN_CONDITION_LEVEL_OPTIONS.find((o) => o.value === (row as any).condition_level)
                  return (
                    <Box
                      key={(row as any).name || (row as any).inspection_code}
                      sx={{
                        p: 1.5,
                        mb: 1,
                        borderRadius: 1.5,
                        bgcolor: 'background.default',
                        border: '1px solid',
                        borderColor: 'divider',
                        cursor: 'pointer',
                        '&:hover': {
                          bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(26, 115, 232, 0.08)' : '#f0f4ff',
                          borderColor: (theme) => theme.palette.mode === 'dark' ? 'primary.main' : '#c5cae9'
                        },
                        transition: 'background 0.15s',
                      }}
                      onClick={() => router.push('/inspections/' + encodeURIComponent((row as any).name || ''))}
                    >
                      <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                        <Typography variant="body2" fontWeight={600}>
                          {(row as any).inspection_code || (row as any).name}
                        </Typography>
                        {condOpt ? (
                          <Chip
                            size="small"
                            label={condOpt.label}
                            color={(condOpt as any).color}
                            sx={{ fontSize: '0.65rem', height: 20 }}
                          />
                        ) : null}
                      </Box>
                      <Box display="flex" gap={2}>
                        <Typography variant="caption" color="text.secondary">
                          {(row as any).inspection_date
                            ? new Date((row as any).inspection_date).toLocaleDateString('vi-VN')
                            : '—'}
                        </Typography>
                        {(row as any).inspection_type && (
                          <Typography variant="caption" color="text.secondary">
                            {getOptionLabel(DRAIN_INSPECTION_TYPE_OPTIONS, (row as any).inspection_type)}
                          </Typography>
                        )}
                      </Box>
                      {(row as any).recommended_action && (
                        <Typography variant="caption" color="text.secondary" display="block" mt={0.25}>
                          Đề xuất: {(row as any).recommended_action}
                        </Typography>
                      )}
                    </Box>
                  )
                })
              )}
            </TabPanel>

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
                  const levelOpt = DRAIN_INCIDENT_LEVEL_OPTIONS.find((o) => o.value === (row as any).incident_level)
                  const statusOpt = DRAIN_INCIDENT_STATUS_OPTIONS.find((o) => o.value === (row as any).status)
                  return (
                    <Box
                      key={(row as any).name || (row as any).incident_code}
                      sx={{
                        p: 1.5,
                        mb: 1,
                        borderRadius: 1.5,
                        bgcolor: 'background.default',
                        border: '1px solid',
                        borderColor: 'divider',
                        cursor: 'pointer',
                        '&:hover': {
                          bgcolor: (theme) => theme.palette.mode === 'dark' ? 'rgba(255, 152, 0, 0.08)' : '#fff8f0',
                          borderColor: (theme) => theme.palette.mode === 'dark' ? 'warning.main' : '#ffccbc'
                        },
                        transition: 'background 0.15s',
                      }}
                      onClick={() => router.push('/incidents/' + encodeURIComponent((row as any).name || ''))}
                    >
                      <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                        <Typography variant="body2" fontWeight={600}>
                          {(row as any).incident_code || (row as any).name}
                        </Typography>
                        {levelOpt ? (
                          <Chip
                            size="small"
                            label={levelOpt.label}
                            color={(levelOpt as any).color}
                            sx={{ fontSize: '0.65rem', height: 20 }}
                          />
                        ) : null}
                      </Box>
                      <Box display="flex" gap={2}>
                        <Typography variant="caption" color="text.secondary">
                          {(row as any).incident_datetime
                            ? new Date((row as any).incident_datetime).toLocaleDateString('vi-VN')
                            : '—'}
                        </Typography>
                        {(row as any).incident_type && (
                          <Typography variant="caption" color="text.secondary">
                            {getOptionLabel(DRAIN_INCIDENT_TYPE_OPTIONS, (row as any).incident_type)}
                          </Typography>
                        )}
                      </Box>
                      {statusOpt && (
                        <Box mt={0.5}>
                          <Chip
                            size="small"
                            label={statusOpt.label}
                            color={(statusOpt as any).color}
                            variant="outlined"
                            sx={{ fontSize: '0.6rem', height: 18 }}
                          />
                        </Box>
                      )}
                    </Box>
                  )
                })
              )}
            </TabPanel>
          </>
        )}
      </Box>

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
