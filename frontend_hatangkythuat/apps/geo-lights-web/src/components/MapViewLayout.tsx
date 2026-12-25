'use client'

import React, { useState, useCallback, useMemo, useRef } from 'react'
import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Divider from '@mui/material/Divider'
import CircularProgress from '@mui/material/CircularProgress'
import TextField from '@mui/material/TextField'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Chip from '@mui/material/Chip'
import Paper from '@mui/material/Paper'
import dynamic from 'next/dynamic'
import { useTreeStore } from '@/lib/store/TreeContext'
import TreeCardList from './TreeCardList'
import TreeDetailPanel from './TreeDetailPanel'
import { api } from '@/lib/services/api'
import type { ElectricalLineMock, CabinetMock } from '@/lib/mock/electricalInfrastructureMock'

// Dynamic import — tránh SSR issues với Mapbox GL + Cesium
const StreetlightMap = dynamic(() => import('./maps/StreetlightMap'), {
  ssr: false,
  loading: () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', bgcolor: '#f5f5f5' }}>
      <CircularProgress />
    </Box>
  ),
})

function getStreetlightSearchText(tree: any) {
  return [
    tree?.id,
    tree?.name,
    tree?.nameObject,
    tree?.light_code,
    tree?.tree_code,
    tree?.streetlightCode,
    tree?.properties?.nameObject,
    tree?.propertiesGeojson?.DCS,
    tree?.propertiesGeojson?.MADEN,
    tree?.propertiesGeojson?.ma_den,
    tree?.raw?.nameObject,
    tree?.raw?.light_code,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

interface MapViewState {
  lng: number
  lat: number
  height: number
  heading: number
  pitch: number
}

type InfrastructureLayerKey = 'streetlights' | 'electricalLines' | 'cabinets' | 'incidents'

interface MapViewLayoutProps {
  trees: any[]
  filterOptions: {
    projects: any[]
    roads: any[]
    regions: any[]
    directories: any[]
    species?: any[]
    managementUnits?: any[]
    executionUnits?: any[]
  }
  onEditTree: (id: string) => void
  onSubmitTree?: (data: any, treeId: string) => Promise<void>
  isLoading?: boolean
  initialViewState?: MapViewState | null
  initialIs3D?: boolean
  electricalLines?: ElectricalLineMock[]
  cabinets?: CabinetMock[]
  layerVisibility?: Record<InfrastructureLayerKey, boolean>
  onLayerVisibilityChange?: (key: InfrastructureLayerKey, value: boolean) => void
}

const SIDEBAR_WIDTH = 380

function getPropertyValue(source: any, keys: string[]) {
  const lowerKeys = keys.map(key => key.toLowerCase())
  const directSources = [
    source,
    source?.properties,
    source?.propertiesGeojson,
  ]

  for (const item of directSources) {
    if (!item || typeof item !== 'object') continue
    for (const key of keys) {
      const value = item[key]
      if (value !== undefined && value !== null && String(value).trim()) {
        return String(value).trim()
      }
    }
  }

  const propertyRows = [
    ...(Array.isArray(source?.listProperties) ? source.listProperties : []),
    ...(Array.isArray(source?.properties?.listProperties) ? source.properties.listProperties : []),
    ...(Array.isArray(source?.propertiesGeojson?.listProperties) ? source.propertiesGeojson.listProperties : []),
  ]

  for (const row of propertyRows) {
    const rowKeys = [
      String(row?.codeProperties ?? '').toLowerCase(),
      String(row?.nameProperties ?? '').toLowerCase(),
      String(row?.name ?? '').toLowerCase(),
      String(row?.label ?? '').toLowerCase(),
    ]
    if (rowKeys.some(key => lowerKeys.includes(key))) {
      const value = row?.defalutValue ?? row?.defaultValue ?? row?.value
      if (value !== undefined && value !== null && String(value).trim()) {
        return String(value).trim()
      }
    }
  }

  return ''
}

function buildSelectedStreetlightPayload(treeId: string, sourceTree?: any) {
  const assetName = getPropertyValue(sourceTree, [
    'treeMappingName',
    'streetlightAssetName',
    'asset_name',
    'streetlight_asset',
    'streetlight_mapping',
    'name',
  ])
  const lightCode = getPropertyValue(sourceTree, [
    'tree_code',
    'light_code',
    'ma_den',
    'mã đèn',
    'mã đèn chiếu sáng',
    'mã đèn trang trí',
  ])

  return {
    id: treeId,
    streetlightAssetName: assetName && assetName !== treeId ? assetName : null,
    streetlightCode: lightCode && lightCode !== treeId ? lightCode : null,
  }
}

export default function MapViewLayout({
  trees,
  filterOptions,
  onEditTree,
  onSubmitTree,
  isLoading = false,
  initialViewState = null,
  initialIs3D = false,
  electricalLines = [],
  cabinets = [],
  layerVisibility = { streetlights: true, electricalLines: true, cabinets: true, incidents: false },
  onLayerVisibilityChange,
}: MapViewLayoutProps) {
  const { filters, setFilter, clearFilters } = useTreeStore()

  // State cho việc chọn tree và panel chi tiết
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null)
  const [detailPanelOpen, setDetailPanelOpen] = useState(false)
  const [drawerTreeData, setDrawerTreeData] = useState<any>(null)
  const [isLoadingTreeData, setIsLoadingTreeData] = useState(false)
  const [lightSearchText, setLightSearchText] = useState('')
  const [selectedInfrastructure, setSelectedInfrastructure] = useState<
    | { type: 'line'; data: ElectricalLineMock }
    | { type: 'cabinet'; data: CabinetMock }
    | null
  >(null)
  const loadTreeDetailsSeq = useRef(0)

  // Helper để load chi tiết cây - dùng useCallback để các handler có thể reference ổn định
  const loadTreeDetails = useCallback(async (treeId: string, sourceTree?: any) => {
    const requestSeq = ++loadTreeDetailsSeq.current
    const selectedPayload = buildSelectedStreetlightPayload(treeId, sourceTree)
    console.log('selected streetlight', selectedPayload.streetlightAssetName, selectedPayload.streetlightCode)
    setDrawerTreeData(selectedPayload)
    setIsLoadingTreeData(true)
    try {
      const res = await api.getTree(treeId)
      if (requestSeq !== loadTreeDetailsSeq.current) return
      setDrawerTreeData({
        ...selectedPayload,
        fields: res.fields,
        object3D: res.object3D,
        geometry: res.geometry,
      })
    } catch (error) {
      if (requestSeq !== loadTreeDetailsSeq.current) return
      console.error('Failed to load tree details:', error)
      setDrawerTreeData(selectedPayload)
    } finally {
      if (requestSeq === loadTreeDetailsSeq.current) setIsLoadingTreeData(false)
    }
  }, [])

  // Handler khi click vào card trong sidebar
  const handleSelectTreeFromCard = useCallback(async (tree: any) => {
    setSelectedInfrastructure(null)
    setSelectedTreeId(tree.id)
    // Không mở drawer khi chỉ click card, chỉ flyTo trên map
  }, [])
  const handleInfoTreeFromCard = useCallback(async (tree: any) => {
    setSelectedInfrastructure(null)
    setSelectedTreeId(tree.id)
    setDetailPanelOpen(true)
    await loadTreeDetails(tree.id, tree)
    // Không mở drawer khi chỉ click card, chỉ flyTo trên map
  }, [loadTreeDetails])

  // Handler khi click nút Edit trong card: dùng popup chỉnh sửa chung của trang quản lý cây
  const handleEditFromCard = useCallback((treeId: string) => {
    setSelectedInfrastructure(null)
    setDetailPanelOpen(false)
    setSelectedTreeId(treeId)
    onEditTree(treeId)
  }, [onEditTree])

  // Handler khi click marker/entity trên map: mở TreeDetailPanel tại chỗ
  const handleEntityClickOnMap = useCallback(async (tree: any) => {
    setSelectedInfrastructure(null)
    setSelectedTreeId(tree.id)
    setDetailPanelOpen(true)
    await loadTreeDetails(tree.id, tree)
  }, [loadTreeDetails])

  // Handler khi bấm Chỉnh sửa trong TreeDetailPanel
  const handleEditFromDetail = useCallback(() => {
    if (!selectedTreeId) return
    setDetailPanelOpen(false)
    onEditTree(selectedTreeId)
  }, [onEditTree, selectedTreeId])

  // Handler đóng panel chi tiết
  const handleCloseDetailPanel = useCallback(() => {
    setDetailPanelOpen(false)
  }, [])

  // Handler clear filters
  const handleClearFilters = useCallback(() => {
    const allIds = filterOptions.directories.map((d: any) => d.id)
    clearFilters(allIds)
    setLightSearchText('')
  }, [filterOptions.directories, clearFilters])

  const hasActiveFilter = useMemo(() => !!(
    filters.projectId ||
    filters.roadId ||
    filters.area_code ||
    lightSearchText.trim() ||
    (filters.idDirectories && filters.idDirectories.length > 0 && filters.idDirectories.length < filterOptions.directories.length)
  ), [filters, lightSearchText, filterOptions.directories.length])

  const visibleTrees = useMemo(() => {
    const keyword = lightSearchText.trim().toLowerCase()
    if (!keyword) return trees
    return trees.filter((tree: any) => getStreetlightSearchText(tree).includes(keyword))
  }, [trees, lightSearchText])

  return (
    <Box sx={{ display: 'flex', flex: 1, height: '100%', minHeight: 0, width: '100%', overflow: 'hidden', position: 'relative' }}>
      {/* === LEFT SIDEBAR === */}
      <Box
        sx={{
          width: SIDEBAR_WIDTH,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid #e0e0e0',
          backgroundColor: 'white',
          zIndex: 10,
          position: 'relative', // Để TreeFormDrawer có thể position absolute bên trong
          overflow: 'hidden', // Ngăn drawer overflow ra ngoài
        }}
      >
        {/* Filters Section */}
        <Card sx={{ borderRadius: 0, boxShadow: 'none', borderBottom: '1px solid #e0e0e0' }}>
          <CardHeader
            title="Bộ lọc"
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 600 }}
            sx={{ py: 1.5, px: 2 }}
          />
          <CardContent sx={{ pt: 0, pb: 2, px: 2 }}>
            <TextField
              fullWidth
              margin="dense"
              size="small"
              label="Tìm kiếm đèn"
              placeholder="Nhập mã DCS, ID, tên đèn..."
              value={lightSearchText}
              onChange={(e) => setLightSearchText(e.target.value)}
            />

            <FormControl fullWidth   margin="dense">
              <InputLabel>Dự án</InputLabel>
              <Select
                value={filters.projectId || ''}
                label="Project"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter('projectId', value || undefined);
                }}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {filterOptions.projects.map((p) => (
                  <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth   margin="dense">
              <InputLabel>Tuyến đường</InputLabel>
              <Select
                value={filters.roadId || ''}
                label="Road"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter('roadId', value || undefined);
                }}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {filterOptions.roads.map((r) => (
                  <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth   margin="dense">
              <InputLabel>Khu vực</InputLabel>
              <Select
                value={filters.area_code || ''}
                label="Region"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter('area_code', value || undefined);
                }}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {filterOptions.regions.map((r) => (
                  <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth   margin="dense">
              <InputLabel>Lớp đèn đường</InputLabel>
              <Select
                value={
                  (!filters.idDirectories?.length || filters.idDirectories.length === filterOptions.directories.length)
                    ? 'All'
                    : filters.idDirectories[0]
                }
                label="Directory"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter(
                    'idDirectories',
                    value === 'All'
                      ? filterOptions.directories.map((d: any) => d.id)
                      : [value]
                  );
                }}
              >
                <MenuItem value="All"><em>-- Tất cả --</em></MenuItem>
                {filterOptions.directories.map((d) => (
                  <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                ))}
              </Select>
            </FormControl>


            <Divider sx={{ my: 1.5 }} />

            <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>
              Lớp hạ tầng điện
            </Typography>
            <Box sx={{ display: 'grid', gap: 0.25 }}>
              <FormControlLabel
                control={(
                  <Checkbox
                    size="small"
                    checked={layerVisibility.streetlights}
                    onChange={(event) => onLayerVisibilityChange?.('streetlights', event.target.checked)}
                  />
                )}
                label="Đèn chiếu sáng"
              />
              <FormControlLabel
                control={(
                  <Checkbox
                    size="small"
                    checked={layerVisibility.electricalLines}
                    onChange={(event) => onLayerVisibilityChange?.('electricalLines', event.target.checked)}
                  />
                )}
                label="Tuyến dây điện"
              />
              <FormControlLabel
                control={(
                  <Checkbox
                    size="small"
                    checked={layerVisibility.cabinets}
                    onChange={(event) => onLayerVisibilityChange?.('cabinets', event.target.checked)}
                  />
                )}
                label="Tủ điều khiển"
              />
            </Box>

            {hasActiveFilter && (
              <Button
                variant="outlined"
                size="small"
                color="error"
                onClick={handleClearFilters}
                sx={{ mt: 1 }}
                fullWidth
              >
                Xóa bộ lọc
              </Button>
            )}
          </CardContent>
        </Card>

        <Divider />

        {/* Tree Cards List Section */}
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid #f0f0f0' }}>
            <Typography variant="subtitle1" fontWeight={600}>
              Danh sách đèn
            </Typography>
          </Box>
          <Box sx={{ flex: 1, overflow: 'auto', p: 1.5 }}>
            <TreeCardList
              trees={visibleTrees}
              selectedTreeId={selectedTreeId}
              onSelectTree={handleSelectTreeFromCard}
              onInfoTree={handleInfoTreeFromCard}
              onEditTree={handleEditFromCard}
              isLoading={isLoadingTreeData ? true : false}
              filterOptions={filterOptions}
            />
          </Box>
        </Box>
        
        {/* DETAIL PANEL overlay toàn bộ sidebar khi click marker */}
        <TreeDetailPanel
          open={detailPanelOpen}
          onClose={handleCloseDetailPanel}
          onEdit={handleEditFromDetail}
          treeData={drawerTreeData}
        />
      </Box>

      {/* === RIGHT MAP AREA === */}
      <Box sx={{ flex: 1, position: 'relative' }}>
        <StreetlightMap
          trees={visibleTrees}
          selectedTreeId={selectedTreeId}
          onEntityClick={handleEntityClickOnMap}
          isLoading={isLoading}
          initialViewState={initialViewState}
          initialIs3D={initialIs3D}
          electricalLines={electricalLines}
          cabinets={cabinets}
          showStreetlights={layerVisibility.streetlights}
          showElectricalLines={layerVisibility.electricalLines}
          showCabinets={layerVisibility.cabinets}
          onElectricalLineClick={(line) => {
            setDetailPanelOpen(false)
            setSelectedInfrastructure({ type: 'line', data: line })
          }}
          onCabinetClick={(cabinet) => {
            setDetailPanelOpen(false)
            setSelectedInfrastructure({ type: 'cabinet', data: cabinet })
          }}
        />

        {selectedInfrastructure && (
          <Paper
            elevation={6}
            sx={{
              position: 'absolute',
              right: 16,
              bottom: 16,
              zIndex: 30,
              width: 340,
              maxWidth: 'calc(100% - 32px)',
              borderRadius: 2,
              overflow: 'hidden',
            }}
          >
            <Box sx={{ p: 2, borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', gap: 1 }}>
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  {selectedInfrastructure.type === 'line' ? selectedInfrastructure.data.line_name : selectedInfrastructure.data.cabinet_name}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {selectedInfrastructure.type === 'line' ? 'Tuyến dây điện' : 'Tủ điều khiển'}
                </Typography>
              </Box>
              <Chip
                size="small"
                label={selectedInfrastructure.data.status}
                color={selectedInfrastructure.data.status.includes('sự cố') || selectedInfrastructure.data.status.includes('Mất') ? 'error' : 'primary'}
                variant="outlined"
              />
            </Box>
            <Box sx={{ p: 2, display: 'grid', gap: 0.75 }}>
              {selectedInfrastructure.type === 'line' ? (
                <>
                  <InfoRow label="Mã tuyến" value={selectedInfrastructure.data.line_code} />
                  <InfoRow label="Tủ liên kết" value={selectedInfrastructure.data.cabinet_code} />
                  <InfoRow label="Tuyến đường" value={selectedInfrastructure.data.route_name} />
                  <InfoRow label="Khu vực" value={selectedInfrastructure.data.area_name} />
                  <InfoRow label="Chiều dài" value={`${selectedInfrastructure.data.total_length} m`} />
                  <InfoRow label="Số đèn" value={String(selectedInfrastructure.data.light_count)} />
                  <InfoRow label="Tình trạng" value={selectedInfrastructure.data.condition} />
                </>
              ) : (
                <>
                  <InfoRow label="Mã tủ" value={selectedInfrastructure.data.cabinet_code} />
                  <InfoRow label="Tuyến đường" value={selectedInfrastructure.data.route_name} />
                  <InfoRow label="Khu vực" value={selectedInfrastructure.data.area_name} />
                  <InfoRow label="Đơn vị quản lý" value={selectedInfrastructure.data.management_unit} />
                  <InfoRow label="Số tuyến dây" value={String(selectedInfrastructure.data.line_count)} />
                  <InfoRow label="Số đèn" value={String(selectedInfrastructure.data.light_count)} />
                  <InfoRow label="Nguồn cấp" value={selectedInfrastructure.data.power_source} />
                  <InfoRow label="Công suất" value={selectedInfrastructure.data.capacity} />
                  <InfoRow label="Tình trạng" value={selectedInfrastructure.data.condition} />
                </>
              )}
              <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                <Button size="small" variant="outlined" disabled>Chi tiết</Button>
                <Button size="small" variant="contained" disabled>Cập nhật</Button>
                <Button size="small" onClick={() => setSelectedInfrastructure(null)}>Đóng</Button>
              </Box>
            </Box>
          </Paper>
        )}
      </Box>

    </Box>
  )
}


function InfoRow({ label, value }: { label: string; value?: string }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
      <Typography variant="caption" color="text.secondary">{label}</Typography>
      <Typography variant="caption" fontWeight={600} sx={{ textAlign: 'right' }}>{value || '\u2014'}</Typography>
    </Box>
  )
}
