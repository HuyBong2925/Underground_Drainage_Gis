'use client'
import React, { useEffect, useState, useMemo } from 'react'
import { useTreeStore } from '../../../lib/store/TreeContext'
import DynamicForm from '../../../components/DynamicForm'
import { api } from '../../../lib/services/api'
import { toast } from 'react-toastify'

import Grid from '@mui/material/Grid'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Paper from '@mui/material/Paper'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import TablePagination from '@mui/material/TablePagination'
import TextField from '@mui/material/TextField'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'

import SyncIcon from '@mui/icons-material/Sync'
import AddIcon from '@mui/icons-material/Add'
import UploadIcon from '@mui/icons-material/Upload'
import MapIcon from '@mui/icons-material/Map'
import TableChartIcon from '@mui/icons-material/TableChart'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import VisibilityIcon from '@mui/icons-material/Visibility'
import MapViewLayout from '@/components/MapViewLayout'
import Tooltip from '@mui/material/Tooltip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';

const TreeMap = dynamic(() => import('@/components/maps/TreeMap'), {
  ssr: false,
  loading: () => <p>Loading map...</p>
})

const UNASSIGNED = <span style={{ color: '#9ca3af', fontStyle: 'italic' }}>Chưa gán</span>

function getStreetlightDisplayName(item: any) {
  return item?.light_code || item?.tree_code || item?.light_name || item?.nameObject || item?.name || item?.id || ''
}

function getLinkedDisplayValue(primary: any, label: any, map: Record<string, string>) {
  const labelText = label ? String(label).trim() : ''
  if (labelText) return labelText

  const value = primary ? String(primary).trim() : ''
  if (!value) return UNASSIGNED

  return map[value] || value
}

export default function StreetlightManagementPage() {
  const router = useRouter()
  const { filters, setFilter, clearFilters, schemaMetadata, setSchemaMetadata } = useTreeStore()
  const [showForm, setShowForm] = useState(false)
  const [isMapView, setIsMapView] = useState(false)

  const [editingTreeId, setEditingTreeId] = useState<string | null>(null)
  const [initialFieldsData, setInitialFieldsData] = useState<any[] | undefined>(undefined)
  const [initialObject3D, setInitialObject3D] = useState<any>(undefined)

  const [projects, setProjects] = useState<any[]>([])
  const [roads, setRoads] = useState<any[]>([])
  const [directories, setDirectories] = useState<any[]>([])
  const [regions, setRegions] = useState<any[]>([])
  const [trees, setTrees] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalTrees, setTotalTrees] = useState(0)

  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  const [allProjects, setAllProjects] = useState<any[]>([])
  const [allRoads, setAllRoads] = useState<any[]>([])
  const [allRegions, setAllRegions] = useState<any[]>([])
  const [allDirectories, setAllDirectories] = useState<any[]>([])
  const [allSpecies, setAllSpecies] = useState<any[]>([])
  const [allManagementUnits, setAllManagementUnits] = useState<any[]>([])
  const [allExecutionUnits, setAllExecutionUnits] = useState<any[]>([])

  const DEFAULT_LNG = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068')
  const DEFAULT_LAT = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471')

  const [newLocation, setNewLocation] = useState<[number, number]>([DEFAULT_LNG, DEFAULT_LAT])
  const [confirmDeleteDialog, setConfirmDeleteDialog] = useState<{
    open: boolean;
    type: 'object' | '3d' | null;
    treeId: string | null;
  }>({ open: false, type: null, treeId: null });

  const [isSyncing, setIsSyncing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [isTableLoading, setIsTableLoading] = useState(false)
  const [treesForMap, setTreesForMap] = useState<any[]>([])

  // Initial Data Load
  useEffect(() => {
    const initData = async () => {
      setLoading(true)
      try {
        const results = await Promise.allSettled([
          api.getProjects(),
          api.getRoads(),
          api.getRegions(),
          api.getDirectories(),
          api.getSpecies(),
          api.getManagementUnits(),
          api.getExecutionUnits(),
        ])
        const getValue = (r: PromiseSettledResult<any>) => r.status === 'fulfilled' ? r.value : []
        const [proj, rd, reg, dir, species, mgmtUnits, execUnits] = results.map(getValue)
        setProjects(proj)
        setRoads(rd)
        setRegions(reg)
        setDirectories(dir)

        setAllProjects(proj)
        setAllRoads(rd)
        setAllRegions(reg)
        setAllDirectories(dir)
        setAllSpecies(species)
        setAllManagementUnits(mgmtUnits)
        setAllExecutionUnits(execUnits)
      } catch (err) {
        console.error("Failed to fetch initial data", err)
      } finally {
        setLoading(false)
      }
    }
    initData()
  }, [])

  useEffect(() => {
    if (directories.length > 0 && filters.idDirectories === undefined) {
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
        const schema = await api.getSchema(currentDirectory);
        setSchemaMetadata(schema);
      } catch (err) {
        console.error("Failed to fetch dynamic schema", err);
      }
    }
    fetchDynamicSchema();
  }, [filters.idDirectories, setSchemaMetadata]);

  useEffect(() => {
    setPage(0);
  }, [filters, searchQuery]);

  useEffect(() => {
    const fetchTableData = async () => {
      setIsTableLoading(true)
      try {
        const response = await api.getTrees({
          ...filters,
          page: page + 1,
          limit: rowsPerPage,
          search: searchQuery || ''
        } as any)
        const rows = (response as any).data || []
        if (rows[0]) console.log("streetlight list item sample", rows[0])
        setTrees(rows)
        setTotalTrees((response as any).total || 0)
      } catch (err) {
        console.error("Failed to fetch paginated data", err)
      } finally {
        setIsTableLoading(false)
      }
    }
    fetchTableData()
  }, [filters, page, rowsPerPage, searchQuery, refreshTrigger])

  useEffect(() => {
    const fetchAllForMap = async () => {
      if (!isMapView) return
      try {
        const res = await api.getTrees({
          ...filters,
          page: 0,
          limit: 0,
          search: searchQuery || ''
        } as any)
        setTreesForMap((res as any).data || [])
      } catch (err) {
        console.error("Failed to fetch data for map", err)
      }
    }
    fetchAllForMap()
  }, [isMapView, filters, searchQuery])

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  const handleCloseForm = () => {
    setShowForm(false)
    setEditingTreeId(null)
    setInitialFieldsData(undefined)
    setInitialObject3D(undefined)
    setNewLocation([DEFAULT_LNG, DEFAULT_LAT])
  }

  const handleEdit = async (id: string) => {
    try {
      const res = await api.getTree(id);
      const treeDataFields = res.fields;
      const treeLocation = res.geometry;

      if (!treeDataFields) return;

      const idDir = res.idDirectory || res.directoryId || null;
      const schemaResponse = idDir ? await api.getSchema(idDir) : { fields: [] };
      const schemaTemplate = Array.isArray(schemaResponse?.fields) ? schemaResponse.fields : [];

      const fieldValueMap = new Map(
        treeDataFields.map((f: any) => [
          f.name?.toUpperCase() || f.codeProperties?.toUpperCase() || '',
          f
        ])
      );

      // Merge: use the live schema from create mode, but fill in saved values
      const mergedFields = schemaTemplate.map((templateField: any) => {
        const key = templateField.name?.toUpperCase() || templateField.codeProperties?.toUpperCase() || '';
        const savedField = fieldValueMap.get(key);
        if (savedField) {
          return { ...templateField, ...(savedField as any) };
        }
        return templateField;
      });

      // Add any saved fields not in template
      treeDataFields.forEach((savedField: any) => {
        const key = savedField.name?.toUpperCase() || savedField.codeProperties?.toUpperCase() || '';
        if (!mergedFields.some((f: any) => (f.name?.toUpperCase() || f.codeProperties?.toUpperCase() || '') === key)) {
          mergedFields.push(savedField);
        }
      });

      if (mergedFields.length === 0) {
        setInitialFieldsData(treeDataFields);
      } else {
        setInitialFieldsData(mergedFields);
      }

      setEditingTreeId(id);

      if (res.object3D) {
        setInitialObject3D(res.object3D);
      } else {
        setInitialObject3D(undefined);
      }

      if (treeLocation && treeLocation.coordinates) {
        setNewLocation(treeLocation.coordinates)
      }

      setShowForm(true);
    } catch (error) {
      console.error("Failed to fetch details for edit", error);
      toast.error("Không thể tải dữ liệu đèn đường.");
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
        await api.deleteTree(treeId);
        setRefreshTrigger(prev => prev + 1);
        toast.success("Xóa đối tượng thành công!");
      } else if (type === '3d') {
        await api.deleteTree(treeId, true);
        setTrees((prev) => prev.map((t) => t.id === treeId ? { ...t, object3D: null, model3dId: null } : t));
        toast.success("Đã xóa mô hình 3D của đối tượng này!");
      }
    } catch (err) {
      console.error(`Failed to delete ${type}`, err);
      toast.error(`Lỗi khi xóa ${type === 'object' ? 'đối tượng' : 'mô hình 3D'}`);
    } finally {
      setIsSubmitting(false);
      closeConfirmDelete();
    }
  };

  const handleTreeSubmit = async (data: any) => {
    setIsSubmitting(true)
    try {
      const idDir = data.idDirectory
      let payloadTemplate: any = {}
      let nameObject: string = ""
      let storeTreeData: any = {}
      const storedSchemaStr = localStorage.getItem(`schema_${idDir}`);

      if (editingTreeId) {
        storeTreeData = JSON.parse(localStorage.getItem(`tree_${editingTreeId}`) || '{}');
        payloadTemplate = storeTreeData.listProperties;
      } else {
        payloadTemplate = storedSchemaStr ? JSON.parse(storedSchemaStr) : [];
      }

      let updatedListProperties = payloadTemplate || [];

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
      const isPolygon = newLocation && Array.isArray(newLocation[0]);
      const geometryData = data.geometry || { type: isPolygon ? "Polygon" : "Point", coordinates: newLocation };

      // species_id: check all possible field codes used by different directory schemas
      const speciesId = ['SPECIESID','LOAICOT','LOAICAY','LOAIDEN','LOAIDENDUONG']
        .map(c => data[c]).find(Boolean) || null;
      const mgmtUnitsId = ['MANAGEMENTUNITSID','DONVIQUANLY'].map(c => data[c]).find(Boolean) || null;
      const execUnitsId = ['EXECUTIONUNITSID','DONVIVANHANH'].map(c => data[c]).find(Boolean) || null;

      const payload = {
        "id": editingTreeId || crypto.randomUUID(),
        "nameObject": nameObject,
        "idDirectory": idDir,
        "projectId": data.projectId || null,
        "roadId": data.roadId || null,
        "area_code": data.area_code || null,
        "species_id": speciesId,
        "image_2d_url": data.image2DUrl || null,
        "management_units_id": mgmtUnitsId,
        "execution_units_id": execUnitsId,
        "listProperties": updatedListProperties,
        "geometry": geometryData,
        "object3D": object3DData,
        "propertiesGeojson": {
          "image2D": data.image2DUrl || "https://gismap.dthub.cloud/dataapp/image/a081b060-ceeb-47d3-afda-70e3a4b481d9.png",
          "stroke": "#8b5b5b",
          "strokeWidth": "2",
          "strokeOpacity": 1,
          "styleStroke": null,
          "fill": "#8b5b5b",
          "fillOpacity": 0.3
        }
      };

      const optimisticRow = {
        id: payload.id,
        nameObject: payload.nameObject,
        idDirectory: payload.idDirectory,
        projectId: payload.projectId,
        roadId: payload.roadId,
        area_code: payload.area_code,
        geometry: payload.geometry,
        object3D: payload.object3D,
        propertiesGeojson: payload.propertiesGeojson,
        has3DModel: Boolean(payload.object3D),
      };

      if (editingTreeId) {
        await api.updateTree(payload)
        setTrees((prev) => prev.map((t) => (
          t.id === editingTreeId
            ? { ...t, ...optimisticRow, has3DModel: Boolean(payload.object3D || t.object3D) }
            : t
        )));
        setTreesForMap((prev) => prev.map((t) => (
          t.id === editingTreeId
            ? { ...t, ...optimisticRow, has3DModel: Boolean(payload.object3D || t.object3D) }
            : t
        )));
        setRefreshTrigger(prev => prev + 1);
        toast.success("Đèn đường đã được cập nhật thành công!");
      } else {
        const newTree = await api.createTree(payload)
        const createdRow = { ...optimisticRow, ...newTree, has3DModel: Boolean(payload.object3D || newTree?.object3D) };
        setTrees(prev => [createdRow, ...prev]);
        setTreesForMap(prev => [createdRow, ...prev]);
        setTotalTrees(prev => prev + 1);
        setRefreshTrigger(prev => prev + 1);
        toast.success("Đèn đường đã được tạo thành công!")
      }

      handleCloseForm()

    } catch (err) {
      console.error(err)
      toast.error(editingTreeId ? "Lỗi khi cập nhật đèn đường" : "Lỗi khi tạo đèn đường")
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleMapViewSubmit = async (data: any, treeId: string) => {
    try {
      const idDir = data.idDirectory
      let payloadTemplate: any = {}
      let nameObject: string = ""
      let storeTreeData: any = {}

      storeTreeData = JSON.parse(localStorage.getItem(`tree_${treeId}`) || '{}');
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

      const payload = {
        "id": treeId,
        "nameObject": nameObject,
        "idDirectory": idDir,
        "projectId": data.projectId || null,
        "roadId": data.roadId || null,
        "area_code": data.area_code || null,
        "listProperties": updatedListProperties,
        "geometry": geometryData,
        "object3D": object3DData,
        "propertiesGeojson": {
          "image2D": data.image2DUrl || "https://gismap.dthub.cloud/dataapp/image/a081b060-ceeb-47d3-afda-70e3a4b481d9.png",
          "stroke": "#8b5b5b",
          "strokeWidth": "2",
          "strokeOpacity": 1,
          "styleStroke": null,
          "fill": "#8b5b5b",
          "fillOpacity": 0.3
        }
      };

      await api.updateTree(payload)
      setRefreshTrigger(prev => prev + 1)
    } catch (err) {
      console.error(err)
      throw err
    }
  }

  const handleClearContext = () => {
    const allIds = allDirectories.map((d: any) => d.id);
    clearFilters(allIds);
  };

  const hasActiveFilter = !!(
    filters.projectId ||
    filters.roadId ||
    filters.area_code ||
    (filters.idDirectories && filters.idDirectories.length > 0 && filters.idDirectories.length < allDirectories.length)
  );

  const handleSync = async () => {
    setIsSyncing(true)
    try {
      const res = await api.syncAllModels()
      if (res?.message?.success) {
        toast.success(`Đã sync thành công ${res.message.synced_count} models 3D!`)
        setRefreshTrigger(prev => prev + 1)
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

  const projectNameMap = useMemo(() => Object.fromEntries(allProjects.map((p: any) => [p.id, p.name])), [allProjects])
  const roadNameMap = useMemo(() => Object.fromEntries(allRoads.map((r: any) => [r.id, r.name])), [allRoads])
  const regionNameMap = useMemo(() => Object.fromEntries(allRegions.map((r: any) => [r.id, r.name])), [allRegions])

  if (loading) return <Box p={4}><Typography color="text.secondary">Loading application data...</Typography></Box>

  return (
    <Grid container spacing={6}>
      {/* --- Main Content (full width) --- */}
      <Grid item xs={12}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={3} flexWrap="wrap" gap={2}>
          <Typography variant="h4" className="font-bold">Quản lý thiết bị điện & chiếu sáng</Typography>

          <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
            <TextField
              placeholder="Tìm kiếm..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              size="small"
              sx={{ backgroundColor: 'white', borderRadius: 1, minWidth: 220 }}
            />

            <Tooltip title={isMapView ? 'Xem dạng bảng' : 'Xem trên bản đồ'} arrow>
              <Button
                variant="outlined"
                size="medium"
                onClick={() => setIsMapView(v => !v)}
                sx={{ minWidth: 0, px: 1.5 }}
              >
                {isMapView ? <TableChartIcon /> : <MapIcon />}
              </Button>
            </Tooltip>

            <Tooltip title="Đồng bộ 3D" arrow>
              <span>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleSync}
                  disabled={isSyncing || trees.length === 0}
                  sx={{ minWidth: 0, px: 1.5 }}
                >
                  {isSyncing ? <CircularProgress size={20} color="inherit" /> : <SyncIcon />}
                </Button>
              </span>
            </Tooltip>

            <Tooltip title="Nhập dữ liệu (Import)" arrow>
              <span>
                <Button
                  variant="contained"
                  onClick={() => router.push('/streetlight_management/import')}
                  sx={{ bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' }, minWidth: 0, px: 1.5 }}
                >
                  <UploadIcon />
                </Button>
              </span>
            </Tooltip>

            <Tooltip title="Thêm đèn mới" arrow>
              <Button
                variant="contained"
                onClick={() => setShowForm(!showForm)}
                startIcon={<AddIcon />}
              >
                Thêm
              </Button>
            </Tooltip>
          </Box>
        </Box>

        {/* --- Inline filter bar (only in table view) --- */}
        {!isMapView && (
          <Box
            display="flex"
            flexWrap="wrap"
            alignItems="center"
            gap={1.5}
            mb={3}
            sx={{
              p: 2,
              backgroundColor: 'background.paper',
              borderRadius: 2,
              border: 1,
              borderColor: 'divider',
              boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
            }}
          >
            <Typography
              variant="subtitle2"
              sx={{ fontWeight: 600, mr: 0.5, color: 'text.secondary', display: { xs: 'none', md: 'block' } }}
            >
              Bộ lọc
            </Typography>

            <FormControl size="small" sx={{ minWidth: 180, flex: '1 1 180px' }}>
              <InputLabel>Dự án</InputLabel>
              <Select
                value={filters.projectId || ''}
                label="Dự án"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter('projectId', value || undefined);
                }}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {projects.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 180, flex: '1 1 180px' }}>
              <InputLabel>Tuyến đường</InputLabel>
              <Select
                value={filters.roadId || ''}
                label="Tuyến đường"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter('roadId', value || undefined);
                }}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {roads.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 180, flex: '1 1 180px' }}>
              <InputLabel>Khu vực</InputLabel>
              <Select
                value={filters.area_code || ''}
                label="Khu vực"
                onChange={(e) => {
                  const value = e.target.value as string;
                  setFilter('area_code', value || undefined);
                }}
              >
                <MenuItem value=""><em>-- Tất cả --</em></MenuItem>
                {regions.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 180, flex: '1 1 180px' }}>
              <InputLabel>Lớp đèn đường</InputLabel>
              <Select
                value={
                  (!filters.idDirectories?.length || filters.idDirectories.length === allDirectories.length)
                    ? 'All'
                    : filters.idDirectories[0]
                }
                label="Lớp đèn đường"
                onChange={(e) => setFilter(
                  "idDirectories",
                  e.target.value === "All" ? allDirectories.map((d: any) => d.id) : [e.target.value]
                )}
              >
                <MenuItem value="All"><em>-- Tất cả --</em></MenuItem>
                {directories.map(d => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
              </Select>
            </FormControl>

            {hasActiveFilter && (
              <Button variant="outlined" size="small" onClick={handleClearContext}>
                Xóa bộ lọc
              </Button>
            )}
          </Box>
        )}

        {/* CREATE/EDIT DIALOG */}
        <Dialog open={showForm} onClose={handleCloseForm} maxWidth="xl" fullWidth data-bs-backdrop="static">
          <DialogTitle>{editingTreeId ? 'Chỉnh sửa đèn đường' : 'Thêm đèn đường mới'}</DialogTitle>

          <DialogContent dividers sx={{ p: 3, backgroundColor: '#f8f9fa' }}>
            <DynamicForm
              onSubmit={handleTreeSubmit}
              initialValues={initialFieldsData}
              initialObject3D={initialObject3D}
              initialGeometry={{ type: "Point", coordinates: newLocation }}
              options={{
                projects: allProjects,
                roads: allRoads,
                regions: allRegions,
                directories: allDirectories,
                species: allSpecies,
                managementUnits: allManagementUnits,
                executionUnits: allExecutionUnits
              }}
              isMappingMode={false}
            />
          </DialogContent>

          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={handleCloseForm} color="inherit" disabled={isSubmitting}>Hủy</Button>
            <Button
              type="submit"
              form="tree-form"
              variant="contained"
              disabled={isSubmitting}
              startIcon={isSubmitting ? <CircularProgress size={16} color="inherit" /> : null}
            >
              {isSubmitting
                ? (editingTreeId ? 'Đang cập nhật...' : 'Đang lưu...')
                : (editingTreeId ? 'Cập nhật' : 'Lưu')
              }
            </Button>
          </DialogActions>
        </Dialog>

        {/* DELETE CONFIRM DIALOG */}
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

        <Card sx={{ borderRadius: 2, boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          {!isMapView && (
            <CardHeader
              title="Bảng đèn đường"
              titleTypographyProps={{ variant: 'subtitle1', fontWeight: 600 }}
              sx={{ py: 1.5, px: 3, borderBottom: 1, borderColor: 'divider' }}
            />
          )}
          <CardContent sx={{ p: isMapView ? 0 : 2 }}>
            {isMapView ? (
              <MapViewLayout
                trees={treesForMap}
                filterOptions={{
                  projects: allProjects,
                  roads: allRoads,
                  regions: allRegions,
                  directories: allDirectories,
                  species: allSpecies,
                  managementUnits: allManagementUnits,
                  executionUnits: allExecutionUnits
                }}
                onEditTree={handleEdit}
                onSubmitTree={handleMapViewSubmit}
                isLoading={isTableLoading}
              />
            ) : (
              <Paper elevation={0} sx={{ border: 0 }}>
                <TableContainer sx={{ borderRadius: 1 }}>
                  <Table size="small" aria-label="streetlight data table">
                    <TableHead sx={{
                      '& .MuiTableCell-head': {
                        backgroundColor: 'grey.50',
                        fontWeight: 600,
                        fontSize: '0.8125rem',
                        textTransform: 'uppercase',
                        letterSpacing: '0.03em',
                        color: 'text.secondary',
                        borderBottom: 2,
                        borderColor: 'divider',
                      }
                    }}>
                      <TableRow>
                        <TableCell>Tên</TableCell>
                        <TableCell>Dự án</TableCell>
                        <TableCell>Tuyến đường</TableCell>
                        <TableCell>Khu vực</TableCell>
                        <TableCell align="right">Hành động</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {isTableLoading ? (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 5 }}>
                            <CircularProgress size={30} />
                            <Typography color="text.secondary" sx={{ mt: 1 }}>Đang tải dữ liệu...</Typography>
                          </TableCell>
                        </TableRow>
                      ) : trees.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                            <Typography color="text.secondary" fontStyle="italic">Không tìm thấy đèn đường nào phù hợp với tiêu chí.</Typography>
                          </TableCell>
                        </TableRow>
                      ) : (
                        trees.map((t) => (
                          <TableRow
                            key={t.id}
                            hover
                            sx={{
                              '& .MuiTableCell-body': { py: 1.25, fontSize: '0.875rem' },
                              '&:last-of-type .MuiTableCell-body': { borderBottom: 0 }
                            }}
                          >
                            <TableCell sx={{ fontWeight: 500 }}>{getStreetlightDisplayName(t) || UNASSIGNED}</TableCell>
                            <TableCell>{getLinkedDisplayValue(t.projectId, t.project_name, projectNameMap)}</TableCell>
                            <TableCell>{getLinkedDisplayValue(t.roadId, t.route_name || t.road_name, roadNameMap)}</TableCell>
                            <TableCell>{getLinkedDisplayValue(t.area_code, t.area_name, regionNameMap)}</TableCell>
                            <TableCell align="right">
                              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.5 }}>
                                <Tooltip title='Xem chi tiết'>
                                  <IconButton size='small' color='info' onClick={() => router.push(`/streetlight_management/details/${t.id}`)}>
                                    <i className='ri-eye-line' />
                                  </IconButton>
                                </Tooltip>

                                <Tooltip title='Chỉnh sửa'>
                                  <IconButton size='small' color='primary' onClick={() => handleEdit(t.id)}>
                                    <i className='ri-edit-line' />
                                  </IconButton>
                                </Tooltip>

                                <Tooltip title='Xóa đối tượng 3D'>
                                  <IconButton size='small' color='warning' onClick={() => openConfirmDelete(t.id, '3d')}>
                                    <i className='ri-delete-bin-line' />
                                  </IconButton>
                                </Tooltip>

                                <Tooltip title='Xóa'>
                                  <IconButton size='small' color='error' onClick={() => openConfirmDelete(t.id, 'object')}>
                                    <i className='ri-delete-bin-line' />
                                  </IconButton>
                                </Tooltip>
                              </Box>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TablePagination
                  component="div"
                  count={totalTrees}
                  page={page}
                  onPageChange={handleChangePage}
                  rowsPerPage={rowsPerPage}
                  onRowsPerPageChange={handleChangeRowsPerPage}
                  rowsPerPageOptions={[10, 20, 50]}
                />
              </Paper>
            )}
          </CardContent>
        </Card>
      </Grid>
    </Grid>
  )
}
