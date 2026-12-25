'use client'
import React, { useEffect, useState, useMemo } from 'react'
import { useTreeStore } from '../../../lib/store/TreeContext'
import DynamicForm from '../../../components/DynamicForm'
// Đã xóa import LocationPickerMap ở đây vì không cần dùng trực tiếp nữa
import { api } from '../../../lib/services/api'
import UploadPage from '../../../components/UploadPage'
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
import {
  fullscreenDialogActionsSx,
  fullscreenDialogBackdropSx,
  fullscreenDialogContentSx,
  fullscreenDialogPaperSx,
  fullscreenDialogRootSx,
  fullscreenDialogTitleSx,
} from '@/styles/fullscreenDialog'

import SyncIcon from '@mui/icons-material/Sync' // Thêm Icon
import AddIcon from '@mui/icons-material/Add'
import UploadIcon from '@mui/icons-material/Upload'
import MapIcon from '@mui/icons-material/Map'
import TableChartIcon from '@mui/icons-material/TableChart'
import EditIcon from '@mui/icons-material/Edit'
import DeleteIcon from '@mui/icons-material/Delete'
import VisibilityIcon from '@mui/icons-material/Visibility'
import SearchIcon from '@mui/icons-material/Search'
import FilterListIcon from '@mui/icons-material/FilterList'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import MapViewLayout from '@/components/MapViewLayout'
import Tooltip from '@mui/material/Tooltip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import {
  filterCardSx,
  filterCardHeaderBoxSx,
  filterTitleSx,
  clearFilterLinkSx,
  filterCardContentSx,
  filterFormControlSx,
  applyFilterBtnSx,
  pageTitleSx,
  headerActionsBoxSx,
  searchInputSx,
  actionBtnSquareSx,
  tableCardSx,
  tableCardHeaderBoxSx,
  tableHeadCellSx,
  tableBodyRowHoverSx,
  treeNameCellBoxSx,
  treeIconSx,
  projectBadgeSx,
  actionCellBoxSx,
  viewIconBtnSx,
  editIconBtnSx,
  delete3dIconBtnSx,
  deleteIconBtnSx,
} from '@/styles/treeManagement'

const TreeMap = dynamic(() => import('@/components/maps/TreeMap'), {
  ssr: false,
  loading: () => <p>Loading map...</p>
})

export default function TreeManagementPage() {
  const router = useRouter()
  const { filters, setFilter, clearFilters, schemaMetadata, setSchemaMetadata } = useTreeStore()
  const [showForm, setShowForm] = useState(false)
  const [isMapView, setIsMapView] = useState(false)
  const [showImport, setShowImport] = useState(false)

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

  // State này giờ chỉ dùng để set vị trí MẶC ĐỊNH hoặc vị trí BAN ĐẦU khi Edit
  const [newLocation, setNewLocation] = useState<[number, number]>([DEFAULT_LNG, DEFAULT_LAT])
  const [confirmDeleteDialog, setConfirmDeleteDialog] = useState<{
    open: boolean;
    type: 'object' | '3d' | null;
    treeId: string | null;
  }>({ open: false, type: null, treeId: null });

  const [isSyncing, setIsSyncing] = useState(false)
  const [refreshTrigger, setRefreshTrigger] = useState(0) // State dùng để ép table fetch lại data
  const [isTableLoading, setIsTableLoading] = useState(false)
  const [treesForMap, setTreesForMap] = useState<any[]>([])

  // Initial Data Load
  useEffect(() => {
    const initData = async () => {
      setLoading(true)
      try {
        const [proj, rd, reg, dir, species, mgmtUnits, execUnits] = await Promise.all([
          api.getProjects(),
          api.getRoads(),
          api.getRegions(),
          api.getDirectories(),
          api.getSpecies(),
          api.getManagementUnits(),
          api.getExecutionUnits(),
        ])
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
        console.error("Failed to fetch initial mock data", err)
      } finally {
        setLoading(false)
      }
    }
    initData()
  }, [])

  useEffect(() => {
    // Auto-set to ALL directories on initial load
    if (directories.length > 0 && filters.idDirectories === undefined) {
      setFilter('idDirectories', directories.map((d: any) => d.id));
    }
  }, [directories, filters.idDirectories, setFilter]);

  // Set default filters to "Tất cả" (empty values) on initial load
  useEffect(() => {
    if (projects.length > 0 && filters.projectId === undefined) {
      setFilter('projectId', '');
    }
    if (roads.length > 0 && filters.roadId === undefined) {
      setFilter('roadId', '');
    }
    if (regions.length > 0 && filters.area_code === undefined) {
      setFilter('area_code', '');
    }
  }, [projects, roads, regions, filters.projectId, filters.roadId, filters.area_code, setFilter]);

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
        setTrees((response as any).data || [])
        setTotalTrees((response as any).total || 0)
      } catch (err) {
        console.error("Failed to fetch paginated tree data", err)
      } finally {
        setIsTableLoading(false)
      }
    }
    fetchTableData()
  }, [filters, page, rowsPerPage, searchQuery, refreshTrigger])

  useEffect(() => {
    const fetchAllTreesForMap = async () => {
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
        console.error("Failed to fetch full trees for map", err)
      }
    }

    fetchAllTreesForMap()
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
    setNewLocation([DEFAULT_LNG, DEFAULT_LAT]) // Reset lại vị trí default khi đóng form
  }

  const handleEdit = async (id: string) => {
    try {
      const res = await api.getTree(id);
      const treeDataFields = res.fields;
      const treeLocation = res.geometry;

      if (!treeDataFields) return;

      setInitialFieldsData(treeDataFields);
      setEditingTreeId(id);

      if (res.object3D) {
        setInitialObject3D(res.object3D);
      } else {
        setInitialObject3D(undefined);
      }

      // Truyền vị trí hiện tại của cây vào state để DynamicForm khởi tạo
      if (treeLocation && treeLocation.coordinates) {
        setNewLocation(treeLocation.coordinates)
      }

      setShowForm(true);
    } catch (error) {
      console.error("Failed to fetch tree details for edit", error);
      toast.error("Không thể tải dữ liệu cây.");
    }
  }

  // const handleDelete = async (id: string) => {
  //   if (!window.confirm("Are you sure you want to delete this tree?")) return;
  //   try {
  //     await api.deleteTree(id);
  //     setTrees((prev) => prev.filter((t) => t.id !== id));
  //     alert("Tree deleted successfully!");
  //   } catch (err) {
  //     console.error("Failed to delete tree", err);
  //     alert("Failed to delete tree");
  //   }
  // }

  const openConfirmDelete = (id: string, type: 'object' | '3d') => {
    setConfirmDeleteDialog({ open: true, type, treeId: id });
  };

  // 2. Đóng pop-up
  const closeConfirmDelete = () => {
    setConfirmDeleteDialog({ open: false, type: null, treeId: null });
  };

  // 3. Thực thi hành động Xóa (sau khi user bấm Xác nhận)
  const handleExecuteDelete = async () => {
    const { type, treeId } = confirmDeleteDialog;
    if (!treeId) return;

    setIsSubmitting(true);
    try {
      if (type === 'object') {
        // XÓA HOÀN TOÀN OBJECT
        await api.deleteTree(treeId);
        setRefreshTrigger(prev => prev + 1); // Kích hoạt fetch lại data sau khi xóa
        toast.success("Xóa đối tượng thành công!");

      } else if (type === '3d') {
        // XÓA MÔ HÌNH 3D
        // Bước 1: Gọi API lấy chi tiết cây hiện tại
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
      console.log("Data received from DynamicForm on submit:", data) // Debug: log toàn bộ data nhận được từ form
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
        // 1. Intercept the special base fields FIRST
        if (prop.codeProperties === "IDPROJECT" && data.projectId) {
          return { ...prop, defalutValue: String(data.projectId) };
        }
        if (prop.codeProperties === "IDROAD" && data.roadId) {
          return { ...prop, defalutValue: String(data.roadId) };
        }
        if (prop.codeProperties === "IDAREA" && data.area_code) {
          return { ...prop, defalutValue: String(data.area_code) };
        }

        // 2. Handle standard dynamic fields
        const formValue = data[prop.codeProperties];

        if (prop.nameProperties === "Tên") {
          nameObject = formValue;
        }

        if (formValue !== undefined && formValue !== "" && formValue !== prop.defalutValue) {
          return { ...prop, defalutValue: String(formValue) };
        }

        return prop;
      });

      // LẤY DỮ LIỆU TỪ DYNAMIC FORM ĐÃ GÓI SẴN: object3D và geometry
      const object3DData = data.object3D || null;
      // data.geometry chính là tọa độ mới nhất do DynamicForm lấy từ Map
      const isPolygon = newLocation && Array.isArray(newLocation[0]);
      const geometryData = data.geometry || { type: isPolygon ? "Polygon" : "Point", coordinates: newLocation };

      const payload = {
        "id": editingTreeId || crypto.randomUUID(),
        "nameObject": nameObject,
        "idDirectory": idDir,
        "projectId": data.projectId || null,
        "roadId": data.roadId || null,
        "area_code": data.area_code || null,
        "species_id": data.SPECIESID || null,
        "management_units_id":data.MANAGEMENTUNITSID || null,
        "execution_units_id": data.EXECUTIONUNITSID || null,
        "listProperties": updatedListProperties,
        "geometry": geometryData, // SỬ DỤNG TỌA ĐỘ MỚI NHẤT TỪ FORM
        "object3D": object3DData,
        "propertiesGeojson": {
          "image2D": process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!,
          "stroke": "#8b5b5b",
          "strokeWidth": "2",
          "strokeOpacity": 1,
          "styleStroke": null,
          "fill": "#8b5b5b",
          "fillOpacity": 0.3
        }
      };

      if (editingTreeId) {
        const updatedTree = await api.updateTree(payload)
        setTrees((prev) => prev.map((t) => t.id === editingTreeId ? { ...t, has3DModel: !!t.object3D } : t));
        toast.success("Cây đã được cập nhật thành công!");
      } else {
        const newTree = await api.createTree(payload)
        setTrees(prev => [...prev, { ...newTree, has3DModel: !!payload.object3D.model_3d_file }]);
        toast.success("Cây đã được tạo thành công!")
      }

      handleCloseForm()

    } catch (err) {
      console.error(err)
      toast.error(editingTreeId ? "Lỗi khi cập nhật cây" : "Lỗi khi tạo cây")
    } finally {
      setIsSubmitting(false)
    }
  }

  // Handler submit từ MapViewLayout drawer (reuse logic của handleTreeSubmit)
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
          "image2D": process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!,
          "stroke": "#8b5b5b",
          "strokeWidth": "2",
          "strokeOpacity": 1,
          "styleStroke": null,
          "fill": "#8b5b5b",
          "fillOpacity": 0.3
        }
      };

      await api.updateTree(payload)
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
    (filters.idDirectories && filters.idDirectories.length > 0 && filters.idDirectories.length < allDirectories.length)
  );

  const handleSync = async () => {
    setIsSyncing(true)
    try {
      const res = await api.syncAllModels()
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

  // Lookup maps: mã → tên
  const projectNameMap = useMemo(() => Object.fromEntries(allProjects.map((p: any) => [p.id, p.name])), [allProjects])
  const roadNameMap = useMemo(() => Object.fromEntries(allRoads.map((r: any) => [r.id, r.name])), [allRoads])
  const regionNameMap = useMemo(() => Object.fromEntries(allRegions.map((r: any) => [r.id, r.name])), [allRegions])

  if (loading) return <Box p={4}><Typography color="text.secondary">Loading application data...</Typography></Box>

  return (
    <Grid container spacing={3}>
      {/* --- Main Content: full width --- */}
      <Grid item xs={12}>
        {/* Page Title */}
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
          <Typography variant="h4" sx={pageTitleSx}>Quản lý cây xanh</Typography>

          <Box sx={headerActionsBoxSx}>
            <Tooltip title="Đồng bộ 3D" arrow>
              <span>
                <Button
                  variant="contained"
                  color="primary"
                  onClick={handleSync}
                  disabled={isSyncing || trees.length === 0}
                  sx={actionBtnSquareSx}
                >
                  {isSyncing ? <CircularProgress size={20} color="inherit" /> : <SyncIcon fontSize="small" />}
                  Đồng bộ 3D
                </Button>
              </span>
            </Tooltip>
            
            <Tooltip title="Nhập dữ liệu (Import)" arrow>
              <span>
                 <Button
                  variant="contained"
                  onClick={() => setShowImport(true)}
                  sx={{ ...actionBtnSquareSx, bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' } }}
                >
                  <UploadIcon fontSize="small" />
                  Import
                </Button>
              </span>
            </Tooltip>
           
            <Tooltip title="Thêm cây mới" arrow>
              <Button variant="contained" sx={actionBtnSquareSx} onClick={() => setShowForm(!showForm)}>
                <AddIcon fontSize="small" />
                {showForm ? 'Đóng form' : 'Thêm cây'}
              </Button>
            </Tooltip>
          </Box>
        </Box>

        {/* Horizontal Filters Bar */}
        <Card sx={{ mb: 3, boxShadow: 1 }}>
          <CardContent sx={{ py: 2 }}>
            <Grid container spacing={2} alignItems="center">
              {/* Dự án */}
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small">
                  <InputLabel>Dự án</InputLabel>
                  <Select 
                    value={filters.projectId || ''} 
                    label="Dự án" 
                    onChange={(e) => setFilter('projectId', e.target.value as string || "")}
                  >
                    <MenuItem value="" selected><em>-- Tất cả --</em></MenuItem>
                    {projects.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>

              {/* Tuyến đường */}
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small">
                  <InputLabel>Tuyến đường</InputLabel>
                  <Select 
                    value={filters.roadId || ''} 
                    label="Tuyến đường" 
                    onChange={(e) => setFilter('roadId', e.target.value as string || "")}
                  >
                    <MenuItem value="" selected><em>-- Tất cả --</em></MenuItem>
                    {roads.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>

              {/* Khu vực */}
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small">
                  <InputLabel>Khu vực</InputLabel>
                  <Select 
                    value={filters.area_code || ''} 
                    label="Khu vực" 
                    onChange={(e) => setFilter('area_code', e.target.value as string || "")}
                  >
                    <MenuItem value="" selected><em>-- Tất cả --</em></MenuItem>
                    {regions.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              {/* Lớp cây xanh */}
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small">
                  <InputLabel>Lớp cây xanh</InputLabel>
                  <Select
                    value={
                      (!filters.idDirectories?.length || filters.idDirectories.length === allDirectories.length)
                        ? 'All'
                        : filters.idDirectories[0]
                    }
                    label="Lớp cây xanh"
                    onChange={(e) => setFilter(
                      "idDirectories",
                      e.target.value === "All" ? allDirectories.map((d: any) => d.id) : [e.target.value]
                    )}
                  >
                    <MenuItem value="All"><em>-- Tất cả --</em></MenuItem>
                    {directories.map(d => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>

              {/* Tìm kiếm */}
              <Grid item xs={12} sm={6} md={2}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Tìm kiếm..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>

              {/* Nút Xóa lọc */}
              <Grid item xs={12} sm={4} md={0.4}>
                <Tooltip title="Xóa tất cả bộ lọc" arrow>
                  <IconButton
                    color="error"
                    onClick={handleClearContext}
                    disabled={!hasActiveFilter}
                    size="small"
                    sx={{ 
                      border: '1px solid',
                      borderColor: hasActiveFilter ? 'error.main' : 'grey.300',
                      borderRadius: 1,
                      width: '100%',
                      height: '40px'
                    }}
                  >
                    <RestartAltIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* DIALOG CHỈ GỌI DUY NHẤT DYNAMIC FORM, KHÔNG CHIA LAYOUT Ở ĐÂY NỮA */}
        <Dialog
          open={showForm}
          onClose={handleCloseForm}
          maxWidth="xl"
          fullWidth
          data-bs-backdrop="static"
          sx={fullscreenDialogRootSx}
          BackdropProps={{ sx: fullscreenDialogBackdropSx }}
          PaperProps={{ sx: fullscreenDialogPaperSx }}
        >
          <DialogTitle sx={fullscreenDialogTitleSx}>{editingTreeId ? 'Chỉnh sửa cây' : 'Thêm cây mới'}</DialogTitle>

          <DialogContent dividers sx={fullscreenDialogContentSx}>
            {/* CHỈ CẦN GỌI DYNAMIC FORM - NÓ SẼ TỰ HIỂN THỊ CẢ 2 CỘT */}
            <Box sx={{ height: '100%', minHeight: 0 }}>
              <DynamicForm
                onSubmit={handleTreeSubmit}
                initialValues={initialFieldsData}
                initialObject3D={initialObject3D}
                initialGeometry={{ type: "Point", coordinates: newLocation }} // Truyền tọa độ khởi tạo
                options={{
                  projects: allProjects,
                  roads: allRoads,
                  regions: allRegions,
                  directories: allDirectories,
                  species: allSpecies,
                  managementUnits: allManagementUnits,
                  executionUnits: allExecutionUnits
                }}
                isMappingMode={false} // Luôn bật chế độ form đầy đủ khi tạo/sửa cây, không phải chỉ mapping nữa
              />
            </Box>
          </DialogContent>

          <DialogActions sx={fullscreenDialogActionsSx}>
            <Button onClick={handleCloseForm} color="inherit" disabled={isSubmitting}>Hủy</Button>
            {/* Nút Save/Update kích hoạt thẻ <form id="tree-form"> bên trong DynamicForm */}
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

          <DialogContent sx={{ p: 0, backgroundColor: '#f8f9fa' }}>
            {/* GỌI COMPONENT SYNC VÀO ĐÂY */}
            <UploadPage
              onClose={() => {
                setShowImport(false)
                setRefreshTrigger(prev => prev + 1) // Kích hoạt fetch lại data sau khi import xong
              }}
              options={{
                projects: allProjects,
                roads: allRoads,
                regions: allRegions,
                directories: allDirectories,
                species: allSpecies,
                managementUnits: allManagementUnits,
                executionUnits: allExecutionUnits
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

        <Card sx={tableCardSx}>
          {!isMapView && (
            <Box sx={tableCardHeaderBoxSx}>
              <Box component="span" sx={{ color: '#16a34a', display: 'flex', alignItems: 'center' }}>
                <i className="ri-tree-fill" style={{ fontSize: '1.1rem' }} />
              </Box>
              Bảng cây xanh
            </Box>
          )}
          <CardContent>
            {/* ... (Phần Table và Map View) ... */}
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
              <Paper elevation={0} variant="outlined">
                <TableContainer component={Paper} elevation={0} variant="outlined">
                  <Table size="small" aria-label="tree data table">
                    <TableHead>
                      <TableRow>
                        <TableCell className="font-bold">Tên</TableCell>
                        <TableCell className="font-bold">Dự án</TableCell>
                        <TableCell className="font-bold">Tuyến đường</TableCell>
                        <TableCell className="font-bold">Khu vực</TableCell>
                        <TableCell className="font-bold">Hành động</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {isTableLoading ? (
                        /* Đang tải dữ liệu -> Hiện vòng tròn */
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 5 }}>
                            <CircularProgress size={30} />
                            <Typography color="text.secondary" sx={{ mt: 1 }}>Đang tải dữ liệu...</Typography>
                          </TableCell>
                        </TableRow>
                      ) : trees.length === 0 ? (
                        /* Xong tải dữ liệu nhưng không có kết quả -> Hiện No trees found */
                        <TableRow>
                          <TableCell colSpan={5} align="center" sx={{ py: 3 }}>
                            <Typography color="text.secondary" fontStyle="italic">Không tìm thấy cây xanh nào phù hợp với tiêu chí.</Typography>
                          </TableCell>
                        </TableRow>
                      ) : (
                        trees.map((t) => (
                          // <TableRow key={t.id} hover>
                          <TableRow key={t.id} sx={tableBodyRowHoverSx}>
                            <TableCell>
                              <Box sx={treeNameCellBoxSx}>
                                <Box sx={treeIconSx}>
                                  <i className="ri-tree-fill" />
                                </Box>
                                {t.nameObject || 'N/A'}
                              </Box>
                            </TableCell>
                            <TableCell>
                              {t.projectId ? (
                                <Box component="span" sx={projectBadgeSx}>
                                  {projectNameMap[t.projectId] || t.projectId}
                                </Box>
                              ) : 'N/A'}
                            </TableCell>
                            <TableCell>{t.roadId ? (roadNameMap[t.roadId] || t.roadId) : 'N/A'}</TableCell>
                            <TableCell>{t.area_code ? (regionNameMap[t.area_code] || t.area_code) : 'N/A'}</TableCell>
                            <TableCell>
                              {/* <Button size="small" color="primary" onClick={() => handleEdit(t.id)}>
                                <EditIcon fontSize="small" />
                              </Button>
                              <Button disabled={!t.has3DModel} size="small" color="warning" onClick={() => openConfirmDelete(t.id, '3d')} sx={{ mx: 1 }}>
                                <DeleteIcon fontSize="small" /> 3D
                              </Button>
                              <Button size="small" color="error" onClick={() => openConfirmDelete(t.id, 'object')}>
                                <DeleteIcon fontSize="small" />
                              </Button> */}
                              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start' }}>
                                {/* <Tooltip title="Xem chi tiết" arrow>
                                  <IconButton
                                    size="small"
                                    color="info"
                                    onClick={() => router.push(`/tree_management/details/${t.id}`)}
                                    sx={{ minWidth: 'auto', p: 0.5 }}
                                  >
                                    <VisibilityIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip> */}
                                {/* <IconButton size="small" color="info" onClick={() => router.push('/inspections/' + encodeURIComponent(row.name || ''))}>
                                  <i className="ri-eye-line" />
                                </IconButton> */}
                                <Tooltip title='Xem chi tiết'>
                                  <IconButton size='small' color='info' onClick={() => router.push(`/tree_management/details/${t.id}`)}>
                                    <i className='ri-eye-line' />
                                  </IconButton>
                                </Tooltip>
                                
                                {/* <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} /> */}

                                {/* <Button
                                  size="small"
                                  color="primary"
                                  onClick={() => handleEdit(t.id)}
                                  sx={{ minWidth: 'auto', p: 0.5 }}
                                >
                                  <EditIcon fontSize="small" />
                                </Button> */}

                                <Tooltip title='Chỉnh sửa'>
                                  <IconButton size='small' color='primary' onClick={() => handleEdit(t.id)}>
                                    <i className='ri-edit-line' />
                                  </IconButton>
                                </Tooltip>

                                {/* Dấu gạch ngăn cách */}
                                {/* <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} /> */}

                                <Tooltip title='Xóa đối tượng 3D'>
                                  <IconButton size='small' color='warning' onClick={() => openConfirmDelete(t.id, '3d')}>
                                    <i className='ri-delete-bin-line' /> 
                                  </IconButton>
                                </Tooltip>

                                {/* <Button 
                                  disabled={!t.has3DModel} 
                                  size="small" 
                                  color="warning" 
                                  onClick={() => openConfirmDelete(t.id, '3d')} 
                                  sx={{ minWidth: 'auto', p: 0.5 }}
                                >
                                  <DeleteIcon fontSize="small" /> 3D
                                </Button> */}

                                {/* Dấu gạch ngăn cách */}
                                {/* <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />

                                <Button 
                                  size="small" 
                                  color="error" 
                                  onClick={() => openConfirmDelete(t.id, 'object')} 
                                  sx={{ minWidth: 'auto', p: 0.5 }}
                                >
                                  <DeleteIcon fontSize="small" />
                                </Button> */}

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