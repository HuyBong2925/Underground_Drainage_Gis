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
import dynamic from 'next/dynamic'
import { useTreeStore } from '@/lib/store/TreeContext'
import TreeCardList from './TreeCardList'
import TreeDetailPanel from './TreeDetailPanel'
import { api } from '@/lib/services/api'
import { categoryApi } from '@/lib/services/greenTreeApi'

// Dynamic import TreeMap để tránh SSR issues với Cesium
const TreeMap = dynamic(() => import('./maps/TreeMap'), {
  ssr: false,
  loading: () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', bgcolor: '#f5f5f5' }}>
      <CircularProgress />
    </Box>
  ),
})

interface MapViewState {
  lng: number;
  lat: number;
  height: number;
  heading: number;
  pitch: number;
}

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
  initialTreeId?: string | null
  initialIs3D?: boolean
}

const SIDEBAR_WIDTH = 380

export default function MapViewLayout({
  trees,
  filterOptions,
  onEditTree,
  onSubmitTree,
  isLoading = false,
  initialViewState,
  initialTreeId,
  initialIs3D,
}: MapViewLayoutProps) {
  const { filters, setFilter, clearFilters } = useTreeStore()

  // Keep a ref so loadTreeDetails always sees latest filterOptions without re-creating the callback
  const filterOptionsRef = useRef(filterOptions)
  filterOptionsRef.current = filterOptions

  // State cho việc chọn tree và panel chi tiết
  const [selectedTreeId, setSelectedTreeId] = useState<string | null>(null)
  const [detailPanelOpen, setDetailPanelOpen] = useState(false)
  const [drawerTreeData, setDrawerTreeData] = useState<any>(null)
  const [isLoadingTreeData, setIsLoadingTreeData] = useState(false)

  // Auto-select tree from shared link
  const initialTreeHandled = useRef(false)
  useEffect(() => {
    if (!initialTreeId || initialTreeHandled.current || trees.length === 0) return
    const tree = trees.find(t => t.id === initialTreeId)
    if (!tree) return
    initialTreeHandled.current = true
    setSelectedTreeId(initialTreeId)
    loadTreeDetails(initialTreeId).then(() => setDetailPanelOpen(true))
  }, [initialTreeId, trees])

  // Helper để load chi tiết cây - resolve ID → display name giống trang tree_management/details
  const loadTreeDetails = useCallback(async (treeId: string) => {
    setIsLoadingTreeData(true)
    try {
      const res = await api.getTree(treeId)
      const rawFields: any[] = res.fields || []

      if (rawFields.length > 0) {
        const opts = filterOptionsRef.current

        // Extract IDs/codes from fields (base fields take precedence over listProperty duplicates)
        const projectCode =
          rawFields.find((f: any) => f.name === 'projectId' && f.value)?.value ||
          rawFields.find((f: any) => f.name === 'IDPROJECT' && f.value)?.value || null
        const routeCode =
          rawFields.find((f: any) => f.name === 'roadId' && f.value)?.value ||
          rawFields.find((f: any) => f.name === 'IDROAD' && f.value)?.value || null
        const areaCode =
          rawFields.find((f: any) => f.name === 'area_code' && f.value)?.value ||
          rawFields.find((f: any) => f.name === 'IDAREA' && f.value)?.value || null
        const directoryId =
          rawFields.find((f: any) => f.name === 'idDirectory' && f.value)?.value ||
          rawFields.find((f: any) => f.name === 'IDDIRECTORY' && f.value)?.value || null
        const speciesId =
          rawFields.find((f: any) => f.name === 'SPECIESID' && f.value)?.value || null
        const executionUnitId =
          rawFields.find((f: any) => f.name === 'EXECUTIONUNITSID' && f.value)?.value || null
        const managementUnitId =
          rawFields.find((f: any) => f.name === 'MANAGEMENTUNITSID' && f.value)?.value || null

        // Resolve display names — use loaded filterOptions first, fall back to API for Route/Area
        const resolvedProject = projectCode
          ? (opts.projects.find((p: any) => p.id === projectCode)?.name || projectCode)
          : null

        let resolvedRoute: string | null = routeCode
        if (routeCode) {
          const roadMatch = opts.roads.find((r: any) => r.id === routeCode)
          if (roadMatch) {
            resolvedRoute = roadMatch.name
          } else {
            try {
              const routes = await categoryApi.list('Route', {
                filters: { name: routeCode },
                fields: ['name', 'route_name'],
                limit_page_length: 1,
              })
              if (routes.length > 0) resolvedRoute = routes[0].route_name || routeCode
            } catch { /* ignore */ }
          }
        }

        let resolvedArea: string | null = areaCode
        if (areaCode) {
          const areaMatch = opts.regions.find((r: any) => r.id === areaCode)
          if (areaMatch) {
            resolvedArea = areaMatch.name
          } else {
            try {
              const areas = await categoryApi.list('Area', {
                filters: { name: areaCode },
                fields: ['name', 'area_name'],
                limit_page_length: 1,
              })
              if (areas.length > 0) resolvedArea = areas[0].area_name || areaCode
            } catch { /* ignore */ }
          }
        }

        const resolvedDirectory = directoryId
          ? (opts.directories.find((d: any) => d.id === directoryId)?.name || directoryId)
          : null
        const resolvedSpecies = speciesId && opts.species
          ? (opts.species.find((s: any) => s.id === speciesId)?.name || speciesId)
          : speciesId
        const resolvedExecutionUnit = executionUnitId && opts.executionUnits
          ? (opts.executionUnits.find((u: any) => u.id === executionUnitId)?.name || executionUnitId)
          : executionUnitId
        const resolvedManagementUnit = managementUnitId && opts.managementUnits
          ? (opts.managementUnits.find((u: any) => u.id === managementUnitId)?.name || managementUnitId)
          : managementUnitId

        // Remove duplicate listProperty fields whose base counterpart already covers them
        const DUPE_NAMES = new Set(['IDPROJECT', 'IDROAD', 'IDREGION', 'IDAREA', 'IDDIRECTORY'])
        const cleanFields = rawFields
          .filter((f: any) => {
            if (DUPE_NAMES.has(f.name)) return false
            if (f.name === 'projectId' && !f.value) return false
            if (f.name === 'roadId' && !f.value) return false
            if (f.name === 'area_code' && !f.value) return false
            if (f.name === 'idDirectory' && !f.value) return false
            return true
          })
          .map((f: any) => {
            if (f.name === 'projectId' && resolvedProject) return { ...f, value: resolvedProject }
            if (f.name === 'roadId' && resolvedRoute) return { ...f, value: resolvedRoute }
            if (f.name === 'area_code' && resolvedArea) return { ...f, value: resolvedArea }
            if (f.name === 'idDirectory' && resolvedDirectory) return { ...f, value: resolvedDirectory }
            if (f.name === 'SPECIESID' && resolvedSpecies) return { ...f, value: resolvedSpecies }
            if (f.name === 'EXECUTIONUNITSID' && resolvedExecutionUnit) return { ...f, value: resolvedExecutionUnit }
            if (f.name === 'MANAGEMENTUNITSID' && resolvedManagementUnit) return { ...f, value: resolvedManagementUnit }
            return f
          })

        setDrawerTreeData({
          id: treeId,
          fields: cleanFields,
          object3D: res.object3D,
          geometry: res.geometry,
        })
      } else {
        setDrawerTreeData({
          id: treeId,
          fields: [],
          object3D: res.object3D,
          geometry: res.geometry,
        })
      }
    } catch (error) {
      console.error('Failed to load tree details:', error)
      setDrawerTreeData(null)
    } finally {
      setIsLoadingTreeData(false)
    }
  }, [])

  // Handler khi click vào card trong sidebar
  const handleSelectTreeFromCard = useCallback(async (tree: any) => {
    setSelectedTreeId(tree.id)
    // Không mở drawer khi chỉ click card, chỉ flyTo trên map
  }, [])
  const handleInfoTreeFromCard = useCallback(async (tree: any) => {
    setSelectedTreeId(tree.id)
    await loadTreeDetails(tree.id)
    setDetailPanelOpen(true)
    // Không mở drawer khi chỉ click card, chỉ flyTo trên map
  }, [])

  // Handler khi click nút Edit trong card: dùng popup chỉnh sửa chung của trang quản lý cây
  const handleEditFromCard = useCallback((treeId: string) => {
    setDetailPanelOpen(false)
    setSelectedTreeId(treeId)
    onEditTree(treeId)
  }, [onEditTree])

  // Handler khi click marker/entity trên map: mở TreeDetailPanel tại chỗ
  const handleEntityClickOnMap = useCallback(async (tree: any) => {
    const isSameTree = selectedTreeId === tree.id
    if (isSameTree && detailPanelOpen) return
    setSelectedTreeId(tree.id)
    await loadTreeDetails(tree.id)
    setDetailPanelOpen(true)
  }, [selectedTreeId, detailPanelOpen, loadTreeDetails])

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
  }, [filterOptions.directories, clearFilters])

  const hasActiveFilter = useMemo(() => !!(
    filters.projectId ||
    filters.roadId ||
    filters.area_code ||
    (filters.idDirectories && filters.idDirectories.length > 0 && filters.idDirectories.length < filterOptions.directories.length)
  ), [filters, filterOptions.directories.length])

  return (
    <Box sx={{ display: 'flex', height: '100%', position: 'relative', overflow: 'hidden' }}>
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
            <FormControl fullWidth   margin="dense">
              <InputLabel>Dự án</InputLabel>
              <Select
                value={filters.projectId || ''}
                label="Project"
                onChange={(e) => setFilter('projectId', e.target.value as string || '')}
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
                onChange={(e) => setFilter('roadId', e.target.value as string || '')}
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
                onChange={(e) => setFilter('area_code', e.target.value as string || '')}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {filterOptions.regions.map((r) => (
                  <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth   margin="dense">
              <InputLabel>Lớp cây xanh</InputLabel>
              <Select
                value={
                  (!filters.idDirectories?.length || filters.idDirectories.length === filterOptions.directories.length)
                    ? 'All'
                    : filters.idDirectories[0]
                }
                label="Directory"
                onChange={(e) =>
                  setFilter(
                    'idDirectories',
                    e.target.value === 'All'
                      ? filterOptions.directories.map((d: any) => d.id)
                      : [e.target.value]
                  )
                }
              >
                <MenuItem value="All"><em>-- Tất cả --</em></MenuItem>
                {filterOptions.directories.map((d) => (
                  <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
                ))}
              </Select>
            </FormControl>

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
              Danh sách cây
            </Typography>
          </Box>
          <Box sx={{ flex: 1, overflow: 'auto', p: 1.5 }}>
            <TreeCardList
              trees={trees}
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
          treeData={isLoadingTreeData ? null : drawerTreeData}
        />
      </Box>

      {/* === RIGHT MAP AREA === */}
      <Box sx={{ flex: 1, position: 'relative' }}>
        <TreeMap
          trees={trees}
          filterOptions={filterOptions}
          selectedTreeId={selectedTreeId}
          onEntityClick={handleEntityClickOnMap}
          hideFiltersOverlay={true}
          enableActionPopup={true}
          initialViewState={initialViewState}
          initialIs3D={initialIs3D}
        />
      </Box>

    </Box>
  )
}
