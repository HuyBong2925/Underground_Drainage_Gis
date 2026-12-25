'use client'
import React, { useEffect, useState, useMemo } from 'react'
import { useScopedUndergroundStore } from '@/lib/store/DrainageContext'
import { getInfrastructureConfig } from '@/config/infrastructure'
import DynamicForm from '@/components/DynamicForm'
import { drainageApi } from '@/lib/services/api'
import UploadPage from '@/components/UploadPage'
import { toast } from 'react-toastify'
import { exportAssetList } from '@/lib/utils/exportExcel'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'

import Grid from '@mui/material/Grid'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Skeleton from '@mui/material/Skeleton'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Menu from '@mui/material/Menu'
import ListItemIcon from '@mui/material/ListItemIcon'
import ListItemText from '@mui/material/ListItemText'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'

import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import DataTablePagination from '@/components/common/DataTablePagination'
import TextField from '@mui/material/TextField'
import { useRouter, usePathname } from 'next/navigation'
import { waterSupplyDirectoryApi, waterSupplyGisApi, waterSupplyAssetSpecApi } from '@/lib/services/waterSupplyApi'
import dynamic from 'next/dynamic'
import Collapse from '@mui/material/Collapse'

import SyncIcon from '@mui/icons-material/Sync'
import AddIcon from '@mui/icons-material/Add'
import UploadIcon from '@mui/icons-material/Upload'
import SearchIcon from '@mui/icons-material/Search'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import MapViewLayout from '@/components/MapViewLayout'
import Tooltip from '@mui/material/Tooltip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import {
  buildDrainagePropertiesGeojson,
  getDrainageGeometryType,
} from '@/config/drainageAssetConfig'
import {
  filterBarCardSx,
  filterBarContentSx,
  filterFormControlSx,
  resetFilterButtonSx,
  searchInputSx,
} from '@/styles/drainageManagement'
import {
  fullscreenDialogRootSx,
  fullscreenDialogBackdropSx,
  fullscreenDialogPaperSx,
  fullscreenDialogTitleSx,
  fullscreenDialogContentSx,
  fullscreenDialogActionsSx,
} from '@/styles/fullscreenDialog'
import { useUser } from '@/lib/store/UserContext'

export default function AssetManagementPage() {
  const router = useRouter()
  const pathname = usePathname()
  const config = getInfrastructureConfig(pathname)
  const isWaterSupply = config.type === 'WATER_SUPPLY'
  const isDrainage = config.type === 'DRAINAGE'
  const { hasPerm } = useUser()
  // Khớp permission_prefix backend (drainage/water_supply/electric_cable/telecom_cable)
  // — trước đây chỉ có 2 nhánh DRAINAGE/WATER_SUPPLY nên ELECTRIC_CABLE/TELECOM_CABLE
  // sẽ luôn bị coi là DRAINAGE (sai quyền chỉnh sửa).
  const canEdit = hasPerm(`${config.type.toLowerCase()}:edit`)
  const basePath = config.basePath
  const { filters, setFilter, clearFilters, schemaMetadata, setSchemaMetadata } = useScopedUndergroundStore(config.type)
  const [isMapView, setIsMapView] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showFilters, setShowFilters] = useState(true)

  const [lookups, setLookups] = useState<{
    projects: any[];
    roads: any[];
    regions: any[];
    directories: any[];
    catchmentZones: any[];
    drainageSubzones: any[];
    managementUnits: any[];
    executionUnits: any[];
    drainageSpecs: any[];
  }>({
    projects: [],
    roads: [],
    regions: [],
    directories: [],
    catchmentZones: [],
    drainageSubzones: [],
    managementUnits: [],
    executionUnits: [],
    drainageSpecs: [],
  })

  const {
    projects,
    roads,
    regions,
    directories,
    catchmentZones: allCatchmentZones,
    drainageSubzones: allDrainageSubzones,
    managementUnits: allManagementUnits,
    executionUnits: allExecutionUnits,
    drainageSpecs: allDrainageSpecs,
  } = lookups

  const allProjects = projects
  const allRoads = roads
  const allRegions = regions
  const allDirectories = directories

  const [trees, setTrees] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalTrees, setTotalTrees] = useState(0)

  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const { defaultMapLat: DEFAULT_LAT, defaultMapLng: DEFAULT_LNG } = useSystemSettings()

  const [confirmDeleteDialog, setConfirmDeleteDialog] = useState<{
    open: boolean;
    type: 'object' | '3d' | null;
    treeId: string | null;
  }>({ open: false, type: null, treeId: null });

  const [isExporting, setIsExporting] = useState(false)
  const [exportMenuAnchor, setExportMenuAnchor] = useState<HTMLElement | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0) // State dùng để ép table fetch lại data
  const [isTableLoading, setIsTableLoading] = useState(false)
  const [treesForMap, setTreesForMap] = useState<any[]>([])

  // Initial Data Load
  useEffect(() => {
    const initData = async () => {
      setLoading(true)
      try {
        const [proj, rd, reg, dir, catchZones, subzones, mgmtUnits, execUnits, specs] = await Promise.all([
          config.api.getProjects(),
          config.api.getRoads(),
          config.api.getRegions(),
          config.api.getDirectories(),
          config.api.getCatchmentZones(),
          config.api.getDrainageSubzones(),
          config.api.getManagementUnits(),
          config.api.getExecutionUnits(),
          config.api.getAssetSpecs(),
        ])
        setLookups({
          projects: proj,
          roads: rd,
          regions: reg,
          directories: dir,
          catchmentZones: catchZones,
          drainageSubzones: subzones,
          managementUnits: mgmtUnits,
          executionUnits: execUnits,
          drainageSpecs: specs,
        })
      } catch (err) {
        console.error("Failed to fetch initial mock data", err)
      } finally {
        setLoading(false)
      }
    }
    initData()
  }, [config])

  useEffect(() => {
    // Auto-set to ALL directories on initial load or when idDirectories is empty
    if (directories.length > 0 && (!filters.idDirectories || filters.idDirectories.length === 0)) {
      setFilter('idDirectories', directories.map((d: any) => d.id));
    }
  }, [directories, filters.idDirectories, setFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput)
    }, 500)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    const fetchDynamicSchema = async () => {
      try {
        const currentDirectory = filters.idDirectories?.[0] || "";
        if (!currentDirectory) return;
        const schema = await config.api.getSchema(currentDirectory);
        setSchemaMetadata(schema);
      } catch (err) {
        console.error("Failed to fetch dynamic schema", err);
      }
    }
    fetchDynamicSchema();
  }, [filters.idDirectories, setSchemaMetadata, config]);

  useEffect(() => {
    setPage(0);
  }, [filters, searchQuery]);

  useEffect(() => {
    let cancelled = false
    const fetchTableData = async () => {
      setIsTableLoading(true)
      try {
        let response;
        if (isWaterSupply) {
          const body = {
            id_directories: filters.idDirectories ?? [],
            id_project: filters.projectId ?? null,
            id_area: filters.area_code ?? null,
            catchment_zone: filters.catchment_zone ?? null,
            drainage_subzone: filters.drainage_subzone ?? null,
            skip: page + 1,
            count: rowsPerPage,
            search: searchQuery || ''
          };
          const res = await config.api.getAssets(body);
          const cleanData = (res?.data || []).map((item: any) => ({
            id: item.id,
            projectId: item.projectId ?? null,
            area_code: item.area_code ?? null,
            idDirectory: item.idDirectory ?? null,
            geometry: item.geometry ?? null,
            properties: item.properties ?? null,
            nameObject: item.nameObject ?? null,
            object3D: item.model3d_properties ?? null,
            propertiesGeojson: item.propertiesGeojson ?? null,
            has3DModel: item.model3dId ? true : false,
            model3d_url: item.model3d_url,
            asset_code: item.asset_code ?? null,
            asset_name: item.asset_name ?? null,
            asset_subtype: item.asset_subtype ?? null,
            spec_id: item.spec_id ?? null,
            spec_properties: item.spec_properties ?? null,
            catchment_zone: item.catchment_zone ?? null,
            drainage_subzone: item.drainage_subzone ?? null,
            roadId: item.roadId ?? null,
            route_name: item.route_name ?? null,
          }));
          response = { data: cleanData, total: res?.total || 0 };
        } else {
          response = await config.api.getAssets({
            ...filters,
            page: page + 1,
            limit: rowsPerPage,
            search: searchQuery || ''
          } as any)
        }
        if (cancelled) return
        setTrees((response as any).data || [])
        setTotalTrees((response as any).total || 0)
      } catch (err) {
        if (cancelled) return
        console.error("Failed to fetch paginated tree data", err)
      } finally {
        if (!cancelled) setIsTableLoading(false)
      }
    }
    fetchTableData()
    return () => { cancelled = true }
  }, [filters, page, rowsPerPage, searchQuery, refreshTrigger, config])

  useEffect(() => {
    let cancelled = false
    const fetchAllTreesForMap = async () => {
      if (!isMapView) return

      try {
        let response;
        if (isWaterSupply) {
          const body = {
            id_directories: filters.idDirectories ?? [],
            id_project: filters.projectId ?? null,
            id_area: filters.area_code ?? null,
            catchment_zone: filters.catchment_zone ?? null,
            drainage_subzone: filters.drainage_subzone ?? null,
            skip: 0,
            count: 0,
            search: searchQuery || ''
          };
          const res = await config.api.getAssets(body);
          const cleanData = (res?.data || []).map((item: any) => ({
            id: item.id,
            projectId: item.projectId ?? null,
            area_code: item.area_code ?? null,
            idDirectory: item.idDirectory ?? null,
            geometry: item.geometry ?? null,
            properties: item.properties ?? null,
            nameObject: item.nameObject ?? null,
            object3D: item.model3d_properties ?? null,
            propertiesGeojson: item.propertiesGeojson ?? null,
            has3DModel: item.model3dId ? true : false,
            model3d_url: item.model3d_url,
            asset_code: item.asset_code ?? null,
            asset_name: item.asset_name ?? null,
            asset_subtype: item.asset_subtype ?? null,
            spec_id: item.spec_id ?? null,
            spec_properties: item.spec_properties ?? null,
            catchment_zone: item.catchment_zone ?? null,
            drainage_subzone: item.drainage_subzone ?? null,
            roadId: item.roadId ?? null,
            route_name: item.route_name ?? null,
          }));
          response = { data: cleanData, total: res?.total || 0 };
        } else {
          response = await config.api.getAssets({
            ...filters,
            page: 0,
            limit: 0,
            search: searchQuery || ''
          } as any)
        }

        if (cancelled) return
        setTreesForMap((response as any).data || [])
      } catch (err) {
        if (cancelled) return
        console.error("Failed to fetch full trees for map", err)
      }
    }

    fetchAllTreesForMap()
    return () => { cancelled = true }
  }, [isMapView, filters, searchQuery, config])

  const handleEdit = (id: string) => {
    router.push(`${basePath}/edit/${encodeURIComponent(id)}`)
  }

  const fetchAllForExport = async () => {
    let response: any
    if (isWaterSupply) {
      const body = {
        id_directories: filters.idDirectories ?? [],
        id_project: filters.projectId ?? null,
        id_area: filters.area_code ?? null,
        catchment_zone: filters.catchment_zone ?? null,
        drainage_subzone: filters.drainage_subzone ?? null,
        skip: 0,
        count: 0,
        search: searchQuery || ''
      }
      response = await config.api.getAssets(body)
    } else {
      response = await config.api.getAssets({
        ...filters,
        page: 0,
        limit: 0,
        search: searchQuery || ''
      } as any)
    }
    return (response as any).data || []
  }

  // Xuất Excel đầy đủ thông tin (tên đã resolve từ mã) — dùng để xem/báo cáo,
  // KHÔNG dùng để nhập lại vì đã mất geometry và đổi tên cột.
  const handleExportExcel = async () => {
    setIsExporting(true)
    try {
      const assets = await fetchAllForExport()
      const rows = assets.map((t: any) => ({
        name: t.nameObject || '',
        project: t.projectId ? (projectNameMap[t.projectId] || t.projectId) : '',
        road: t.roadId ? (roadNameMap[t.roadId] || t.roadId) : '',
        area: t.area_code ? (regionNameMap[t.area_code] || t.area_code) : '',
        catchment_zone: t.catchment_zone ? (catchmentZoneNameMap[t.catchment_zone] || t.catchment_zone) : '',
        drainage_subzone: t.drainage_subzone ? (subzoneNameMap[t.drainage_subzone] || t.drainage_subzone) : '',
      }))

      if (rows.length === 0) {
        toast.info('Không có dữ liệu để xuất.')
        return
      }

      await exportAssetList(
        rows,
        `Danh sách ${config.title}`,
        isDrainage,
        `${config.title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`,
      )
    } catch (err) {
      console.error('Lỗi xuất Excel:', err)
      toast.error('Lỗi khi xuất dữ liệu ra Excel.')
    } finally {
      setIsExporting(false)
    }
  }

  // Xuất GeoJSON giữ nguyên geometry + properties gốc — dùng để nhập lại
  // (qua chức năng Import) ở dự án/lớp thoát nước khác.
  const handleExportGeoJson = async () => {
    setIsExporting(true)
    try {
      const assets = await fetchAllForExport()
      if (assets.length === 0) {
        toast.info('Không có dữ liệu để xuất.')
        return
      }

      const featureCollection = {
        type: 'FeatureCollection',
        features: assets.map((t: any) => ({
          type: 'Feature',
          geometry: t.geometry || null,
          properties: {
            nameObject: t.nameObject || '',
            ...(t.propertiesGeojson || t.properties || {}),
          },
        })),
      }

      const blob = new Blob([JSON.stringify(featureCollection, null, 2)], { type: 'application/geo+json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${config.title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.geojson`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.error('Lỗi xuất GeoJSON:', err)
      toast.error('Lỗi khi xuất dữ liệu ra GeoJSON.')
    } finally {
      setIsExporting(false)
    }
  }

  const openConfirmDelete = (id: string, type: 'object' | '3d') => {
    setConfirmDeleteDialog({ open: true, type, treeId: id });
  };

  const closeConfirmDelete = () => {
    setConfirmDeleteDialog({ open: false, type: null, treeId: null });
  };

  const handleExecuteDelete = async () => {
    const { type, treeId } = confirmDeleteDialog;
    if (!treeId) return;

    setIsSubmitting(true);
    try {
      if (type === 'object') {
        await config.api.deleteAsset(treeId);
        setRefreshTrigger(prev => prev + 1);
        toast.success("Xóa đối tượng thành công!");
      } else if (type === '3d') {
        await config.api.deleteAsset3DOnly(treeId);
        setTrees((prev) => prev.map((t) => t.id === treeId ? { ...t, object3D: null, model3dId: null } : t));
        toast.success("Đã xóa mô hình 3D của đối tượng này!");
      }
    } catch (err: any) {
      console.error(`Failed to delete ${type}`, err);
      toast.error(err?.message || `Lỗi khi xóa ${type === 'object' ? 'đối tượng' : 'mô hình 3D'}`);
    } finally {
      setIsSubmitting(false);
      closeConfirmDelete();
    }
  };

  // Handler submit từ MapViewLayout drawer (reuse logic của handleTreeSubmit)
  const handleMapViewSubmit = async (data: any, treeId: string) => {
    try {
      const idDir = data.idDirectory
      let payloadTemplate: any = {}
      let nameObject: string = ""
      let storeTreeData: any = {}

      storeTreeData = JSON.parse(localStorage.getItem(`${config.type.toLowerCase()}_asset_${treeId}`) || '{}');
      payloadTemplate = storeTreeData.listProperties || [];

      let updatedListProperties = payloadTemplate;

      updatedListProperties = updatedListProperties.map((prop: any) => {
        if (prop.codeProperties === "IDPROJECT" && data.projectId) {
          return { ...prop, defalutValue: String(data.projectId) };
        }
        if (prop.codeProperties === "IDROAD" && data.roadId) {
          return { ...prop, defalutValue: String(data.roadId) };
        }
        if (prop.codeProperties === "IDAREA" && data.area_code) {
          return { ...prop, defalutValue: String(data.area_code) };
        }

        const formValue = data[prop.codeProperties];
        if (prop.nameProperties === "Tên") {
          nameObject = formValue;
        }

        if (formValue !== undefined && formValue !== "" && formValue !== prop.defalutValue) {
          return { ...prop, defalutValue: String(formValue) };
        }

        return prop;
      });

      const object3DData = data.object3D || null;
      const geometryData = data.geometry || { type: "Point", coordinates: [DEFAULT_LNG, DEFAULT_LAT] };
      const assetSubtype = data.asset_subtype || null;
      const selectedSpec = data.drainage_spec || null;
      const geometryType = geometryData?.type || getDrainageGeometryType(assetSubtype);
      const propertiesGeojson = data.propertiesGeojson || buildDrainagePropertiesGeojson(geometryType, selectedSpec);
      const managementUnit = data.management_units_id || data.MANAGEMENTUNITSID || data.DONVIQUANLY || null;
      const executionUnit = data.execution_units_id || data.EXECUTIONUNITSID || data.DONVIVANHANH || null;

      const payload = {
        "id": treeId,
        "nameObject": nameObject,
        "idDirectory": idDir,
        "projectId": data.projectId || null,
        "roadId": data.roadId || null,
        "area_code": data.area_code || null,
        "asset_subtype": assetSubtype,
        "spec_id": data.spec_id || null,
        "catchment_zone": data.catchment_zone || data.CATCHMENTZONE || null,
        "drainage_subzone": data.drainage_subzone || data.DRAINAGESUBZONE || null,
        "management_units_id": managementUnit,
        "execution_units_id": executionUnit,
        "listProperties": updatedListProperties,
        "geometry": geometryData,
        "object3D": object3DData,
        "propertiesGeojson": propertiesGeojson
      };

      await config.api.updateAsset(payload)
      setRefreshTrigger(prev => prev + 1) // Refresh data
    } catch (err) {
      console.error(err)
      throw err // Re-throw để MapViewLayout có thể handle
    }
  }

  const handleClearContext = () => {
    // Map the directories to an array of just their IDs
    const allIds = allDirectories.map((d: any) => d.id);
    clearFilters(allIds);
  };

  const hasActiveFilter = !!(
    filters.projectId ||
    filters.roadId ||
    filters.area_code ||
    filters.catchment_zone ||
    filters.drainage_subzone ||
    (filters.idDirectories && filters.idDirectories.length > 0 && filters.idDirectories.length < allDirectories.length)
  );

  const handleSync = async () => {
    setIsSyncing(true)
    try {
      const res = await config.api.syncAllModels()
      if (res?.message?.success) {
        toast.success(`Đã sync thành công ${res.message.synced_count} models 3D!`)
        setRefreshTrigger(prev => prev + 1) // Kích hoạt fetch lại table data
      } else {
        toast.error("Có lỗi xảy ra trong quá trình sync.")
      }
    } catch (error) {
      console.error("Failed to sync 3D models:", error)
      toast.error("Lỗi khi kết nối đến server để sync.")
    } finally {
      setIsSyncing(false)
    }
  }

  const filteredCatchmentZones = useMemo(() => {
    if (!filters.area_code) return []
    return allCatchmentZones.filter(cz => cz.area_code === filters.area_code)
  }, [allCatchmentZones, filters.area_code])

  const filteredDrainageSubzones = useMemo(() => {
    if (!filters.catchment_zone) return []
    return allDrainageSubzones.filter(sz => sz.catchment_zone === filters.catchment_zone)
  }, [allDrainageSubzones, filters.catchment_zone])

  // Synchronize cascading filters when parents are cleared or changed
  useEffect(() => {
    if (!filters.area_code) {
      if (filters.catchment_zone) setFilter('catchment_zone', '');
      if (filters.drainage_subzone) setFilter('drainage_subzone', '');
    } else {
      const isMatched = allCatchmentZones.some(cz => cz.id === filters.catchment_zone && cz.area_code === filters.area_code);
      if (!isMatched && filters.catchment_zone) {
        setFilter('catchment_zone', '');
        setFilter('drainage_subzone', '');
      }
    }
  }, [filters.area_code, filters.catchment_zone, allCatchmentZones, setFilter]);

  useEffect(() => {
    if (!filters.catchment_zone) {
      if (filters.drainage_subzone) setFilter('drainage_subzone', '');
    } else {
      const isMatched = allDrainageSubzones.some(sz => sz.id === filters.drainage_subzone && sz.catchment_zone === filters.catchment_zone);
      if (!isMatched && filters.drainage_subzone) {
        setFilter('drainage_subzone', '');
      }
    }
  }, [filters.catchment_zone, filters.drainage_subzone, allDrainageSubzones, setFilter]);

  // Lookup maps: mã → tên
  const projectNameMap = useMemo(() => Object.fromEntries(allProjects.map((p: any) => [p.id, p.name])), [allProjects])
  const roadNameMap = useMemo(() => Object.fromEntries(allRoads.map((r: any) => [r.id, r.name])), [allRoads])
  const regionNameMap = useMemo(() => Object.fromEntries(allRegions.map((r: any) => [r.id, r.name])), [allRegions])
  const catchmentZoneNameMap = useMemo(() => Object.fromEntries(allCatchmentZones.map((c: any) => [c.id, c.name])), [allCatchmentZones])
  const subzoneNameMap = useMemo(() => Object.fromEntries(allDrainageSubzones.map((s: any) => [s.id, s.name])), [allDrainageSubzones])

  if (loading) {
    return (
      <Box p={3}>
        <Skeleton variant="text" width={220} height={32} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={72} sx={{ mb: 2, borderRadius: 1 }} />
        <Skeleton variant="rectangular" height={360} sx={{ borderRadius: 1 }} />
      </Box>
    );
  }

  return (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          gap={2}
          mb={2.5}
          flexWrap="wrap"
        >
          <Typography variant="h5" fontWeight="600" sx={{ color: 'text.primary' }}>
            {config.title}
          </Typography>

          <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">

            <Tooltip title="Bộ lọc nâng cao">
              <Button
                variant="outlined"
                color={hasActiveFilter ? "primary" : "inherit"}
                startIcon={<i className="ri-filter-3-line" />}
                onClick={() => setShowFilters(!showFilters)}
                size="small"
                sx={{ height: 32, textTransform: 'none', fontWeight: 600 }}
              >
                Bộ lọc
              </Button>
            </Tooltip>

            {canEdit && (
              <Tooltip title="Đồng bộ 3D" arrow>
                <span>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={handleSync}
                    disabled={isSyncing || trees.length === 0}
                    size="small"
                    sx={{ height: 32, textTransform: 'none', fontWeight: 600, gap: 0.5 }}
                  >
                    {isSyncing ? <CircularProgress size={16} color="inherit" /> : <SyncIcon fontSize="small" />}
                    Đồng bộ 3D
                  </Button>
                </span>
              </Tooltip>
            )}

            <Tooltip title="Xuất dữ liệu" arrow>
              <span>
                <Button
                  variant="outlined"
                  color="success"
                  onClick={(e) => setExportMenuAnchor(e.currentTarget)}
                  disabled={isExporting}
                  size="small"
                  sx={{ height: 32, textTransform: 'none', fontWeight: 600, gap: 0.5 }}
                >
                  {isExporting ? <CircularProgress size={16} color="inherit" /> : <i className="ri-download-2-line" style={{ fontSize: 16 }} />}
                  Xuất dữ liệu
                </Button>
              </span>
            </Tooltip>
            <Menu
              anchorEl={exportMenuAnchor}
              open={Boolean(exportMenuAnchor)}
              onClose={() => setExportMenuAnchor(null)}
            >
              <MenuItem onClick={() => { setExportMenuAnchor(null); handleExportExcel(); }}>
                <ListItemIcon><i className="ri-file-excel-2-line" style={{ fontSize: 16 }} /></ListItemIcon>
                <ListItemText
                  primary="Xuất Excel"
                  secondary="Đầy đủ thông tin (đã resolve tên) — để xem/báo cáo"
                />
              </MenuItem>
              <MenuItem onClick={() => { setExportMenuAnchor(null); handleExportGeoJson(); }}>
                <ListItemIcon><i className="ri-map-2-line" style={{ fontSize: 16 }} /></ListItemIcon>
                <ListItemText
                  primary="Xuất GeoJSON"
                  secondary="Giữ nguyên geometry — để nhập lại (Import) nơi khác"
                />
              </MenuItem>
            </Menu>

            {canEdit && (
              <Tooltip title="Nhập dữ liệu (Import)" arrow>
                <span>
                  <Button
                    variant="contained"
                    onClick={() => setShowImport(true)}
                    size="small"
                    sx={{
                      height: 32,
                      textTransform: 'none',
                      fontWeight: 600,
                      bgcolor: '#10b981',
                      '&:hover': { bgcolor: '#059669' },
                      gap: 0.5
                    }}
                  >
                    <UploadIcon fontSize="small" />
                    Import
                  </Button>
                </span>
              </Tooltip>
            )}

            {canEdit && (
              <Tooltip title="Thêm tài sản mới" arrow>
                <Button
                  variant="contained"
                  onClick={() => router.push(`${basePath}/create`)}
                  size="small"
                  sx={{ height: 32, textTransform: 'none', fontWeight: 600, gap: 0.5 }}
                >
                  <AddIcon fontSize="small" />
                  Thêm tài sản
                </Button>
              </Tooltip>
            )}
          </Box>
        </Box>

        <Collapse in={showFilters}>
          <Card sx={filterBarCardSx}>
            <CardContent sx={filterBarContentSx}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} sm={4} md={2}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Dự án</InputLabel>
                    <Select
                      value={filters.projectId || ''}
                      label="Dự án"
                      onChange={(e) => setFilter('projectId', (e.target.value as string) || '')}
                    >
                      <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                      {projects.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={4} md={2}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Tuyến đường</InputLabel>
                    <Select
                      value={filters.roadId || ''}
                      label="Tuyến đường"
                      onChange={(e) => setFilter('roadId', (e.target.value as string) || '')}
                    >
                      <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                      {roads.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={4} md={2}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Khu vực</InputLabel>
                    <Select
                      value={filters.area_code || ''}
                      label="Khu vực"
                      onChange={(e) => {
                        const val = (e.target.value as string) || ''
                        setFilter('area_code', val)
                        setFilter('catchment_zone', '')
                        setFilter('drainage_subzone', '')
                      }}
                    >
                      <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                      {regions.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={4} md={2}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Lưu vực</InputLabel>
                    <Select
                      value={filters.catchment_zone || ''}
                      label="Lưu vực"
                      disabled={!filters.area_code}
                      onChange={(e) => {
                        const val = (e.target.value as string) || ''
                        setFilter('catchment_zone', val)
                        setFilter('drainage_subzone', '')
                      }}
                    >
                      <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                      {filteredCatchmentZones.map(cz => <MenuItem key={cz.id} value={cz.id}>{cz.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={4} md={2}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Tiểu vùng</InputLabel>
                    <Select
                      value={filters.drainage_subzone || ''}
                      label="Tiểu vùng"
                      disabled={!filters.catchment_zone}
                      onChange={(e) => setFilter('drainage_subzone', (e.target.value as string) || '')}
                    >
                      <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                      {filteredDrainageSubzones.map(sz => <MenuItem key={sz.id} value={sz.id}>{sz.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>



                <Grid item xs={12} sm={11} md={11.5}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Tìm kiếm..."
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    sx={searchInputSx}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Grid>

                <Grid item xs={12} sm={1} md={0.5}>
                  <Tooltip title="Xóa tất cả bộ lọc" arrow>
                    <span>
                      <IconButton
                        onClick={handleClearContext}
                        disabled={!hasActiveFilter}
                        sx={resetFilterButtonSx(hasActiveFilter)}
                      >
                        <RestartAltIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Collapse>
      </Grid>

      <Grid item xs={12}>
        <Card>
          <CardContent>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Tên</strong></TableCell>
                    <TableCell><strong>Dự án</strong></TableCell>
                    <TableCell><strong>Tuyến đường</strong></TableCell>
                    <TableCell><strong>Khu vực</strong></TableCell>
                    {isDrainage && <TableCell><strong>Lưu vực</strong></TableCell>}
                    <TableCell align="center"><strong>Thao tác</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {isTableLoading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        {Array.from({ length: isDrainage ? 6 : 5 }).map((_, j) => (
                          <TableCell key={j}><Skeleton variant="text" /></TableCell>
                        ))}
                      </TableRow>
                    ))
                  ) : trees.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={isDrainage ? 6 : 5} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                        Không tìm thấy tài sản {config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase()} nào phù hợp.
                      </TableCell>
                    </TableRow>
                  ) : (
                    trees.map((t) => (
                      <TableRow
                        key={t.id}
                        hover
                        sx={{ cursor: 'pointer' }}
                        onClick={() => router.push(`${basePath}/details/${t.id}`)}
                      >
                        <TableCell sx={{ py: 0.75 }}>{t.nameObject || 'N/A'}</TableCell>
                        <TableCell sx={{ py: 0.75 }}>{t.projectId ? (projectNameMap[t.projectId] || t.projectId) : '—'}</TableCell>
                        <TableCell sx={{ py: 0.75 }}>{t.roadId ? (roadNameMap[t.roadId] || t.roadId) : '—'}</TableCell>
                        <TableCell sx={{ py: 0.75 }}>{t.area_code ? (regionNameMap[t.area_code] || t.area_code) : '—'}</TableCell>
                        {isDrainage && <TableCell sx={{ py: 0.75 }}>{t.catchment_zone ? (catchmentZoneNameMap[t.catchment_zone] || t.catchment_zone) : '—'}</TableCell>}
                        <TableCell align="center" sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                          {canEdit && (
                            <Tooltip title="Chỉnh sửa">
                              <IconButton size="small" color="primary" onClick={() => handleEdit(t.id)}>
                                <i className="ri-edit-line" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canEdit && (
                            <Tooltip title="Xóa đối tượng 3D">
                              <IconButton size="small" color="warning" onClick={() => openConfirmDelete(t.id, '3d')}>
                                <i className="ri-box-3-line" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canEdit && (
                            <Tooltip title="Xóa">
                              <IconButton size="small" color="error" onClick={() => openConfirmDelete(t.id, 'object')}>
                                <i className="ri-delete-bin-line" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
            <DataTablePagination
              count={totalTrees}
              page={page}
              onPageChange={setPage}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={n => { setRowsPerPage(n); setPage(0) }}
              rowsPerPageOptions={[10, 20, 50]}
            />
          </CardContent>
        </Card>

        {/* IMPORT DIALOG */}
        <Dialog
          open={showImport}
          onClose={() => setShowImport(false)}
          maxWidth="lg" // Dùng lg cho gọn, hoặc xl tùy ý
          fullWidth data-bs-backdrop="static"
        >
          {/* Nút X trên góc để đóng nhanh */}
          <Box display="flex" justifyContent="flex-end" p={1}>
            <Button onClick={() => setShowImport(false)} color="inherit" size="small">
              ✖ Đóng
            </Button>
          </Box>

          <DialogContent sx={{ p: 0, backgroundColor: 'background.default' }}>
            {/* GỌI COMPONENT SYNC VÀO ĐÂY */}
            <UploadPage
              onClose={() => {
                setShowImport(false)
                setRefreshTrigger(prev => prev + 1) // Kích hoạt fetch lại data sau khi import xong
              }}
              isDrainage={isDrainage}
              infrastructureType={config.type}
              options={{
                projects: allProjects,
                roads: allRoads,
                regions: allRegions,
                directories: allDirectories,
                catchmentZones: allCatchmentZones,
                drainageSubzones: allDrainageSubzones,
                managementUnits: allManagementUnits,
                executionUnits: allExecutionUnits,
                specs: allDrainageSpecs,
              }}
            />
          </DialogContent>
        </Dialog>

        <Dialog open={confirmDeleteDialog.open} onClose={closeConfirmDelete} maxWidth="sm" data-bs-backdrop="static" fullWidth>
          <DialogTitle sx={{ color: confirmDeleteDialog.type === 'object' ? 'error.main' : 'warning.main', fontWeight: 'bold' }}>
            {confirmDeleteDialog.type === 'object' ? '⚠️ Xác nhận xóa đối tượng' : '⚠️ Xác nhận xóa mô hình 3D'}
          </DialogTitle>
          <DialogContent dividers>
            <Typography>
              {confirmDeleteDialog.type === 'object'
                ? 'Bạn có chắc chắn muốn xóa hoàn toàn đối tượng này khỏi hệ thống không? Hành động này không thể hoàn tác.'
                : 'Bạn có chắc chắn muốn gỡ bỏ mô hình 3D của đối tượng này không? (Các thông tin 2D và thuộc tính khác vẫn sẽ được giữ nguyên).'}
            </Typography>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={closeConfirmDelete} color="inherit" disabled={isSubmitting}>
              Hủy bỏ
            </Button>
            <Button
              onClick={handleExecuteDelete}
              variant="contained"
              color={confirmDeleteDialog.type === 'object' ? 'error' : 'warning'}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Đang xử lý...' : 'Xác nhận Xóa'}
            </Button>
          </DialogActions>
        </Dialog>
      </Grid>
    </Grid>
  )
}
