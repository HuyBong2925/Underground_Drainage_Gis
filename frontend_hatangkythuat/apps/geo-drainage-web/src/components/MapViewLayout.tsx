'use client'

import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react'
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
import Collapse from '@mui/material/Collapse'
import IconButton from '@mui/material/IconButton'
import dynamic from 'next/dynamic'
import { useUndergroundStore } from '@/lib/store/DrainageContext'
import AssetCardList from './AssetCardList'
import AssetDetailPanel from './AssetDetailPanel'
import { drainageApi } from '@/lib/services/api'
import { waterSupplyGisApi } from '@/lib/services/waterSupplyApi'
import { undergroundApi } from '@/lib/services/undergroundApi'

// Dynamic import DrainageMap để tránh SSR issues với Cesium
const DrainageMap = dynamic(
  () => import('./maps/DrainageMap').then((mod) => mod.default || mod),
  {
    ssr: false,
    loading: () => (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', bgcolor: 'background.default' }}>
        <CircularProgress />
      </Box>
    ),
  })

interface MapViewLayoutProps {
  assets: any[]
  filterOptions: {
    projects: any[]
    roads: any[]
    regions: any[]
    directories: any[]
    species?: any[]
    catchmentZones?: any[]
    drainageSubzones?: any[]
    managementUnits?: any[]
    executionUnits?: any[]
  }
  onEditAsset: (id: string) => void
  onSubmitAsset?: (data: any, assetId: string) => Promise<void>
  isLoading?: boolean
  initialViewState?: { lng: number; lat: number; height: number; heading: number; pitch: number } | null
  initialIs3D?: boolean
  initialUnderground?: boolean
  defaultCenter?: { lat: number; lng: number }
  showSystemFilter?: boolean
}

const SIDEBAR_WIDTH = 330

export default function MapViewLayout({
  assets,
  filterOptions,
  onEditAsset,
  onSubmitAsset,
  isLoading = false,
  initialViewState,
  initialIs3D,
  initialUnderground,
  defaultCenter,
  showSystemFilter = false,
}: MapViewLayoutProps) {
  const { filters, setFilter, clearFilters } = useUndergroundStore()

  // State cho việc chọn asset và panel chi tiết
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null)
  const [detailPanelOpen, setDetailPanelOpen] = useState(false)
  const [drawerAssetData, setDrawerAssetData] = useState<any>(null)
  const [isLoadingAssetData, setIsLoadingAssetData] = useState(false)
  const [showFilters, setShowFilters] = useState(true)
  const [mobileViewMode, setMobileViewMode] = useState<'map' | 'list'>('list')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const initialSelectDoneRef = useRef(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'))
    }, 150)
    return () => clearTimeout(timer)
  }, [isFullscreen])

  // State lọc theo hệ thống (Thoát nước / Cấp nước / Cả hai)
  const [systemType, setSystemType] = useState<'all' | 'drainage' | 'water_supply' | 'electric_cable' | 'telecom_cable'>('all')

  const displayedDirectories = useMemo(() => {
    if (systemType === 'drainage') {
      return filterOptions.directories.filter((d: any) => d.system === 'drainage')
    } else if (systemType === 'water_supply') {
      return filterOptions.directories.filter((d: any) => d.system === 'water_supply')
    } else if (systemType === 'electric_cable') {
      return filterOptions.directories.filter((d: any) => d.system === 'electric_cable')
    } else if (systemType === 'telecom_cable') {
      return filterOptions.directories.filter((d: any) => d.system === 'telecom_cable')
    }
    return filterOptions.directories
  }, [filterOptions.directories, systemType])

  const isAllSelected = useMemo(() => {
    if (!filters.idDirectories?.length) return true
    return displayedDirectories.every((d: any) => filters.idDirectories?.includes(d.id))
  }, [displayedDirectories, filters.idDirectories])

  const directorySelectLabel = useMemo(() => {
    if (systemType === 'drainage') return 'Lớp thoát nước'
    if (systemType === 'water_supply') return 'Lớp cấp nước'
    if (systemType === 'electric_cable') return 'Lớp cáp điện ngầm'
    if (systemType === 'telecom_cable') return 'Lớp cáp viễn thông'
    return 'Lớp dữ liệu'
  }, [systemType])

  const handleSystemTypeChange = useCallback((newType: 'all' | 'drainage' | 'water_supply' | 'electric_cable' | 'telecom_cable') => {
    setSystemType(newType)

    let filteredIds: string[] = []
    if (newType === 'all') {
      filteredIds = filterOptions.directories.map((d: any) => d.id)
    } else {
      filteredIds = filterOptions.directories.filter((d: any) => d.system === newType).map((d: any) => d.id)
    }
    setFilter('idDirectories', filteredIds)
  }, [filterOptions.directories, setFilter])

  // Helper để load chi tiết tài sản
  const loadAssetDetails = useCallback(async (assetId: string) => {
    setIsLoadingAssetData(true)
    try {
      const asset = assets.find(a => a.id === assetId || a.gis_id === assetId)
      if (!asset) throw new Error('Asset not found in map list')

      const infraType = asset.infrastructure_type || 'DRAINAGE'
      const res = await undergroundApi.getAsset(assetId, infraType)

      setDrawerAssetData({
        id: assetId,
        infrastructure_type: asset?.infrastructure_type || 'DRAINAGE',
        fields: res.fields,
        object3D: res.object3D,
        geometry: res.geometry,
      })
    } catch (error) {
      console.error('Failed to load asset details:', error)
      setDrawerAssetData(null)
    } finally {
      setIsLoadingAssetData(false)
    }
  }, [assets])

  // Tự động chọn tài sản và mở chi tiết từ tham số assetId trên URL
  useEffect(() => {
    if (typeof window === 'undefined' || assets.length === 0 || initialSelectDoneRef.current) return
    const params = new URLSearchParams(window.location.search)
    const assetId = params.get('assetId')
    if (assetId) {
      const asset = assets.find(a => a.id === assetId || a.gis_id === assetId)
      if (asset) {
        initialSelectDoneRef.current = true
        setSelectedAssetId(asset.id)
        loadAssetDetails(asset.id)
        setDetailPanelOpen(true)
      }
    }
  }, [assets, loadAssetDetails])

  // Đồng bộ selectedAssetId lên URL search params
  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    const currentAssetId = url.searchParams.get('assetId')
    if (selectedAssetId) {
      if (currentAssetId !== selectedAssetId) {
        url.searchParams.set('assetId', selectedAssetId)
        window.history.replaceState(null, '', url.toString())
      }
    } else {
      if (currentAssetId) {
        url.searchParams.delete('assetId')
        window.history.replaceState(null, '', url.toString())
      }
    }
  }, [selectedAssetId])

  // Handler chuyển đổi tài sản qua lại trong DetailPanel
  const handleNavigateToAsset = useCallback(async (asset: any) => {
    setSelectedAssetId(asset.id)
    await loadAssetDetails(asset.id)
    setDetailPanelOpen(true)
  }, [loadAssetDetails])

  // Handler khi click vào card trong sidebar
  const handleSelectAssetFromCard = useCallback(async (asset: any) => {
    setSelectedAssetId(asset.id)
    setMobileViewMode('map') // Tự động chuyển đổi sang MapView trên Mobile
  }, [])

  const handleInfoAssetFromCard = useCallback(async (asset: any) => {
    setSelectedAssetId(asset.id)
    await loadAssetDetails(asset.id)
    setDetailPanelOpen(true)
  }, [loadAssetDetails])

  // Handler khi click nút Edit trong card
  const handleEditFromCard = useCallback((assetId: string) => {
    setDetailPanelOpen(false)
    setSelectedAssetId(assetId)
    onEditAsset(assetId)
  }, [onEditAsset])

  // Handler khi click marker/entity trên map: mở AssetDetailPanel tại chỗ
  const handleEntityClickOnMap = useCallback(async (asset: any) => {
    const isSameAsset = selectedAssetId === asset.id
    if (isSameAsset && detailPanelOpen) return
    setSelectedAssetId(asset.id)
    await loadAssetDetails(asset.id)
    setDetailPanelOpen(true)
  }, [selectedAssetId, detailPanelOpen, loadAssetDetails])

  // Handler khi bấm Chỉnh sửa trong AssetDetailPanel
  const handleEditFromDetail = useCallback(() => {
    if (!selectedAssetId) return
    setDetailPanelOpen(false)
    onEditAsset(selectedAssetId)
  }, [onEditAsset, selectedAssetId])

  // Handler đóng panel chi tiết
  const handleCloseDetailPanel = useCallback(() => {
    setDetailPanelOpen(false)
  }, [])

  // Handler clear filters
  const handleClearFilters = useCallback(() => {
    const allIds = filterOptions.directories.map((d: any) => d.id)
    clearFilters(allIds)
    setSystemType('all')
  }, [filterOptions.directories, clearFilters])

  const hasActiveFilter = useMemo(() => !!(
    filters.projectId ||
    filters.roadId ||
    filters.area_code ||
    filters.catchment_zone ||
    filters.drainage_subzone ||
    (filters.idDirectories && filters.idDirectories.length > 0 && filters.idDirectories.length < filterOptions.directories.length)
  ), [filters, filterOptions.directories.length])

  const filteredCatchmentZones = useMemo(() => {
    if (!filters.area_code) return []
    return (filterOptions.catchmentZones || []).filter(
      (cz) => cz.area_code === filters.area_code
    )
  }, [filterOptions.catchmentZones, filters.area_code])

  const filteredDrainageSubzones = useMemo(() => {
    if (!filters.catchment_zone) return []
    return (filterOptions.drainageSubzones || []).filter(
      (sz) => sz.catchment_zone === filters.catchment_zone
    )
  }, [filterOptions.drainageSubzones, filters.catchment_zone])

  return (
    <Box sx={{ display: 'flex', height: '100%', minHeight: 600, position: 'relative', overflow: 'hidden' }}>
      <Box
        sx={{
          width: { xs: '100%', md: SIDEBAR_WIDTH },
          display: { xs: mobileViewMode === 'list' ? 'flex' : 'none', md: 'flex' },
          flexShrink: 0,
          flexDirection: 'column',
          borderRight: '1px solid',
          borderColor: 'divider',
          backgroundColor: 'background.paper',
          zIndex: 10,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Filters Section */}
        <Card
          sx={{
            borderRadius: 0,
            boxShadow: 'none',
            borderBottom: '1px solid',
            borderColor: 'divider',
            backgroundColor: 'transparent'
          }}
        >
          <CardHeader
            title="Bộ lọc"
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 600 }}
            action={
              <IconButton size="small" onClick={() => setShowFilters(!showFilters)}>
                <i className={showFilters ? "ri-arrow-up-s-line" : "ri-arrow-down-s-line"} />
              </IconButton>
            }
            sx={{ py: 1, px: 2 }}
          />
          <Collapse in={showFilters}>
            <CardContent sx={{ pt: 0, pb: 1.5, px: 1.5 }}>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 1,
                  mt: 0.5,
                }}
              >
                {showSystemFilter && (
                  <FormControl fullWidth size="small">
                    <InputLabel>Hệ thống hạ tầng</InputLabel>
                    <Select
                      value={systemType}
                      label="Hệ thống hạ tầng"
                      onChange={(e) => handleSystemTypeChange(e.target.value as any)}
                    >
                      <MenuItem value="all">Tất cả hệ thống</MenuItem>
                      <MenuItem value="drainage">Hệ thống thoát nước</MenuItem>
                      <MenuItem value="water_supply">Hệ thống cấp nước</MenuItem>
                      <MenuItem value="electric_cable">Hệ thống cáp điện ngầm</MenuItem>
                      <MenuItem value="telecom_cable">Hệ thống cáp viễn thông</MenuItem>
                    </Select>
                  </FormControl>
                )}

                <FormControl fullWidth size="small">
                  <InputLabel>Dự án</InputLabel>
                  <Select
                    value={filters.projectId || ''}
                    label="Dự án"
                    onChange={(e) => setFilter('projectId', e.target.value as string || '')}
                  >
                    <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                    {filterOptions.projects.map((p) => (
                      <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel>Tuyến đường</InputLabel>
                  <Select
                    value={filters.roadId || ''}
                    label="Tuyến đường"
                    onChange={(e) => setFilter('roadId', e.target.value as string || '')}
                  >
                    <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                    {filterOptions.roads.map((r) => (
                      <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel>Khu vực</InputLabel>
                  <Select
                    value={filters.area_code || ''}
                    label="Khu vực"
                    onChange={(e) => {
                      setFilter('area_code', e.target.value as string || '')
                      setFilter('catchment_zone', '')
                      setFilter('drainage_subzone', '')
                    }}
                  >
                    <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                    {filterOptions.regions.map((r) => (
                      <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel>Lưu vực</InputLabel>
                  <Select
                    value={filters.catchment_zone || ''}
                    label="Lưu vực"
                    disabled={!filters.area_code}
                    onChange={(e) => {
                      setFilter('catchment_zone', e.target.value as string || '')
                      setFilter('drainage_subzone', '')
                    }}
                  >
                    <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                    {filteredCatchmentZones.map((cz) => (
                      <MenuItem key={cz.id} value={cz.id}>{cz.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel>Tiểu vùng</InputLabel>
                  <Select
                    value={filters.drainage_subzone || ''}
                    label="Tiểu vùng"
                    disabled={!filters.catchment_zone}
                    onChange={(e) => setFilter('drainage_subzone', e.target.value as string || '')}
                  >
                    <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                    {filteredDrainageSubzones.map((sz) => (
                      <MenuItem key={sz.id} value={sz.id}>{sz.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl
                  fullWidth
                  size="small"
                  sx={{
                    gridColumn: showSystemFilter ? 'span 2' : 'span 2'
                  }}
                >
                  <InputLabel>{directorySelectLabel}</InputLabel>
                  <Select
                    value={
                      isAllSelected
                        ? 'All'
                        : (filters.idDirectories?.length === 1 ? filters.idDirectories[0] : 'All')
                    }
                    label={directorySelectLabel}
                    onChange={(e) =>
                      setFilter(
                        'idDirectories',
                        e.target.value === 'All'
                          ? displayedDirectories.map((d: any) => d.id)
                          : [e.target.value]
                      )
                    }
                  >
                    <MenuItem value="All"><em>-- Tất cả --</em></MenuItem>
                    {displayedDirectories.map((d) => (
                      <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>

              {hasActiveFilter && (
                <Button
                  variant="outlined"
                  size="small"
                  color="error"
                  onClick={handleClearFilters}
                  sx={{ mt: 1.5 }}
                  fullWidth
                >
                  Xóa bộ lọc
                </Button>
              )}
            </CardContent>
          </Collapse>
        </Card>

        <Divider />

        {/* Asset Cards List Section */}
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <Box sx={{ px: 2, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="subtitle1" fontWeight={600}>
              Danh sách tài sản
            </Typography>
          </Box>
          <Box sx={{ flex: 1, overflow: 'auto', p: 1 }}>
            <AssetCardList
              assets={assets}
              selectedAssetId={selectedAssetId}
              onSelectAsset={handleSelectAssetFromCard}
              onInfoAsset={handleInfoAssetFromCard}
              onEditAsset={handleEditFromCard}
              isLoading={isLoadingAssetData}
              filterOptions={filterOptions}
            />
          </Box>
        </Box>

        {/* DETAIL PANEL overlay */}
        <AssetDetailPanel
          open={detailPanelOpen}
          onClose={handleCloseDetailPanel}
          onEdit={handleEditFromDetail}
          assetData={isLoadingAssetData ? null : drawerAssetData}
          assets={assets}
          onNavigate={handleNavigateToAsset}
        />
      </Box>

      <Box
        sx={{
          flex: 1,
          height: '100%',
          position: isFullscreen ? 'fixed' : { xs: mobileViewMode === 'map' ? 'relative' : 'absolute', md: 'relative' },
          visibility: { xs: mobileViewMode === 'map' ? 'visible' : 'hidden', md: 'visible' },
          zIndex: isFullscreen ? 99999 : { xs: mobileViewMode === 'map' ? 1 : -1, md: 1 },
          width: isFullscreen ? '100vw' : { xs: '100%', md: 'auto' },
          left: isFullscreen ? 0 : 0,
          top: isFullscreen ? 0 : 0,
          ...(isFullscreen && {
            height: '100vh',
          })
        }}
      >
        <DrainageMap
          assets={assets}
          filterOptions={filterOptions}
          selectedAssetId={selectedAssetId}
          onEntityClick={handleEntityClickOnMap}
          hideFiltersOverlay={true}
          enableActionPopup={true}
          initialViewState={initialViewState}
          initialIs3D={initialIs3D}
          initialUnderground={initialUnderground}
          defaultCenter={defaultCenter}
        />

        <IconButton
          onClick={() => setIsFullscreen(prev => !prev)}
          sx={{
            position: 'absolute',
            bottom: 110,
            right: 12,
            zIndex: 100,
            width: 36,
            height: 36,
            borderRadius: '8px',
            bgcolor: 'white',
            color: '#374151',
            boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
            border: '1px solid #e5e7eb',
            '&:hover': { bgcolor: '#f9fafb' },
          }}
        >
          <i className={isFullscreen ? "ri-fullscreen-exit-line" : "ri-fullscreen-line"} style={{ fontSize: 18 }} />
        </IconButton>
      </Box>

      {/* Floating Toggle Button on Mobile */}
      <Button
        variant="contained"
        color="primary"
        onClick={() => setMobileViewMode(prev => prev === 'map' ? 'list' : 'map')}
        startIcon={mobileViewMode === 'map' ? <i className="ri-list-check" /> : <i className="ri-map-2-line" />}
        sx={{
          display: { xs: 'inline-flex', md: 'none' },
          position: 'absolute',
          bottom: 24,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 100,
          borderRadius: '30px',
          boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
          px: 3,
          py: 1,
          fontWeight: 600,
          textTransform: 'none',
        }}
      >
        {mobileViewMode === 'map' ? 'Danh sách' : 'Bản đồ'}
      </Button>

    </Box>
  )
}
