'use client'
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useTreeStore } from '../../../lib/store/TreeContext'
import DynamicForm from '../../../components/DynamicForm'
import { api } from '../../../lib/services/api'
import MapViewLayout from '@/components/MapViewLayout'
import useVerticalNav from '@menu/hooks/useVerticalNav'
import { useSearchParams } from 'next/navigation'
import { buildElectricalInfrastructureFromStreetlights } from '@/lib/mock/electricalInfrastructureMock'

import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import GlobalStyles from '@mui/material/GlobalStyles';
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Button from '@mui/material/Button'

export default function TreeMapOnlyPage() {
    // FIX: Dùng individual selectors thay vì useTreeStore() không có selector.
    // Nếu không dùng selector, component subscribe toàn bộ store → khi setSchemaMetadata()
    // được gọi, store thay đổi → `filters` nhận reference mới dù nội dung không đổi
    // → useEffect 3 trigger → get_trees bị gọi lần 2.
    // Với selector riêng: chỉ re-render khi đúng slice đó thay đổi.
    const filters = useTreeStore(state => state.filters)
    const setFilter = useTreeStore(state => state.setFilter)
    const setSchemaMetadata = useTreeStore(state => state.setSchemaMetadata)
    const { updateVerticalNavState } = useVerticalNav()

    const searchParams = useSearchParams()
    const initialViewState = useMemo(() => {
        const lng = searchParams.get('lng')
        const lat = searchParams.get('lat')
        const h = searchParams.get('h')
        if (!lng || !lat || !h) return null
        return {
            lng: parseFloat(lng),
            lat: parseFloat(lat),
            height: parseFloat(h),
            heading: parseFloat(searchParams.get('heading') ?? '0'),
            pitch: parseFloat(searchParams.get('pitch') ?? '-90'),
        }
    }, [searchParams])
    const initialIs3D = searchParams.get('mode') === '3d'

    // Tự động thu nhỏ sidebar khi vào trang bản đồ, khôi phục khi rời đi
    useEffect(() => {
        updateVerticalNavState({ isToggled: true })
        return () => {
            updateVerticalNavState({ isToggled: false })
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // State quản lý Form & Edit
    const [showForm, setShowForm] = useState(false)
    const [editingTreeId, setEditingTreeId] = useState<string | null>(null)
    const [initialFieldsData, setInitialFieldsData] = useState<any[] | undefined>(undefined)
    const [initialObject3D, setInitialObject3D] = useState<any>(undefined)
    const DEFAULT_LNG = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068')
    const DEFAULT_LAT = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471')
    const [newLocation, setNewLocation] = useState<[number, number]>([DEFAULT_LNG, DEFAULT_LAT])
    const [isSubmitting, setIsSubmitting] = useState(false)

    // State quản lý Data Map
    const [loading, setLoading] = useState(true)
    const [isMapLoading, setIsMapLoading] = useState(false)
    const [refreshTrigger, setRefreshTrigger] = useState(0)
    const [treesForMap, setTreesForMap] = useState<any[]>([])
    const [layerVisibility, setLayerVisibility] = useState({
        streetlights: true,
        electricalLines: true,
        cabinets: true,
        incidents: false,
    })

    // State Context (chỉ lấy all để truyền vào MapViewLayout và Form)
    const [allProjects, setAllProjects] = useState<any[]>([])
    const [allRoads, setAllRoads] = useState<any[]>([])
    const [allRegions, setAllRegions] = useState<any[]>([])
    const [allDirectories, setAllDirectories] = useState<any[]>([])
    const [allSpecies, setAllSpecies] = useState<any[]>([])
    const [allManagementUnits, setAllManagementUnits] = useState<any[]>([])
    const [allExecutionUnits, setAllExecutionUnits] = useState<any[]>([])

    // Nếu muốn giữ chức năng search, có thể nối state này với một Textfield trôi nổi trên map
    const [searchQuery, setSearchQuery] = useState('')

    const electricalInfrastructure = useMemo(
        () => buildElectricalInfrastructureFromStreetlights(treesForMap),
        [treesForMap],
    )

    // ✅ Stabilize filters using useMemo — only changes when content actually changes
    // This prevents unnecessary re-computation and dependency chain breaks
    const stableFilters = useMemo(() => ({
        idDirectories: filters.idDirectories,
        projectId: filters.projectId,
        area_code: filters.area_code,
        roadId: filters.roadId,
    }), [filters.idDirectories, filters.projectId, filters.area_code, filters.roadId])

    // ✅ Track last fetch request to prevent duplicate API calls
    // Create a fetch key from stable filters + search query
    const lastMapFetchKeyRef = useRef<string>('')
    // Track refreshTrigger separately to detect forced refreshes (bypasses key dedup)
    const lastRefreshTriggerRef = useRef<number>(0)
    const createMapFetchKey = useCallback((filts: any, search: string) => {
        return JSON.stringify({
            idDirectories: filts.idDirectories,
            projectId: filts.projectId,
            area_code: filts.area_code,
            roadId: filts.roadId,
            search: search || ''
        })
    }, [])

    // 1. Initial Data Load — useCallback deps=[setFilter] ổn định (Zustand fn không đổi)
    // → function reference không thay đổi giữa các render → useEffect chỉ gọi 1 lần mount
    const initData = useCallback(async () => {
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
            setAllProjects(proj)
            setAllRoads(rd)
            setAllRegions(reg)
            setAllDirectories(dir)
            setAllSpecies(species)
            setAllManagementUnits(mgmtUnits)
            setAllExecutionUnits(execUnits)

            if (dir.length > 0) {
                setFilter('idDirectories', dir.map((d: any) => d.id))
            }
        } catch (err) {
            console.error('Failed to fetch initial context data', err)
        } finally {
            setLoading(false)
        }
    }, [setFilter])

    useEffect(() => {
        initData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // 2. Fetch Schema — useCallback deps=[filters.idDirectories, setSchemaMetadata]
    // → function reference chỉ đổi khi idDirectories thực sự thay đổi
    const fetchDynamicSchema = useCallback(async (signal: { cancelled: boolean }) => {
        const currentDirectory = filters.idDirectories?.[0] || ''
        try {
            const schema = await api.getSchema(currentDirectory)
            if (!signal.cancelled) setSchemaMetadata(schema)
        } catch (err) {
            if (!signal.cancelled) console.error('Failed to fetch dynamic schema', err)
        }
    }, [filters.idDirectories, setSchemaMetadata])

    useEffect(() => {
        if (loading) return  // Chờ initData xong, tránh gọi với idDirectory rỗng
        const signal = { cancelled: false }
        fetchDynamicSchema(signal)
        return () => { signal.cancelled = true }
    }, [fetchDynamicSchema, loading])

    // 3. Fetch trees for Map — useCallback deps=[stableFilters, searchQuery]
    // → function reference chỉ đổi khi filter/search content thực sự thay đổi
    // ✅ Block duplicate concurrent requests using lastMapFetchKeyRef
    const fetchAllTreesForMap = useCallback(async (signal: { cancelled: boolean }) => {
        const currentFetchKey = createMapFetchKey(stableFilters, searchQuery)
        
        // Skip if this exact request is already in-flight or was just completed
        if (lastMapFetchKeyRef.current === currentFetchKey) {
            console.debug('[map] skip duplicate fetch:', currentFetchKey)
            return
        }

        // ✅ Set key BEFORE the async call — blocks concurrent duplicate invocations
        // (If set only after success, StrictMode double-invoke or rapid re-renders both pass)
        lastMapFetchKeyRef.current = currentFetchKey

        setIsMapLoading(true)
        try {
            const res = await api.getTrees_v1({
                ...stableFilters,
                page: 1,
                limit: 0,
                search: searchQuery || ''
            } as any)
            // ✅ Always update list, even if this effect was cancelled by StrictMode's
            // double-invoke cleanup. The re-run is skipped by the dedup ref, so if we
            // gated this on !signal.cancelled, treesForMap would stay empty.
            setTreesForMap((res as any).data || [])
            console.debug('[map] fetched trees with key:', currentFetchKey, 'result count:', (res as any).data?.length || 0)
        } catch (err) {
            // ✅ Reset key on error so next attempt can retry
            lastMapFetchKeyRef.current = ''
            if (!signal.cancelled) console.error('Failed to fetch full trees for map', err)
        }
        finally {
            // ✅ Always reset loading: under StrictMode the first effect's cleanup sets
            // signal.cancelled=true, then the re-run is skipped by the dedup ref → if we
            // gated this on !signal.cancelled, isMapLoading would never flip back to false.
            setIsMapLoading(false)
        }
    }, [stableFilters, searchQuery, createMapFetchKey])

    useEffect(() => {
        if (loading) return  // Chỉ fetch sau khi đã lấy xong filters khởi tạo
        // ✅ Reset key when refreshTrigger changes — force re-fetch even if filters are the same
        // Without this, the key check would block forced refreshes after create/update
        if (refreshTrigger !== lastRefreshTriggerRef.current) {
            lastMapFetchKeyRef.current = ''
            lastRefreshTriggerRef.current = refreshTrigger
        }
        const signal = { cancelled: false }
        fetchAllTreesForMap(signal)
        return () => { signal.cancelled = true }
    }, [fetchAllTreesForMap, loading, refreshTrigger])

    // Frontend safety net: for lights backend couldn't enrich (no species_id, unknown GIS type),
    // try matching species_name / gis_type_name against allSpecies and set species_default_2d.
    useEffect(() => {
        if (allSpecies.length === 0 || treesForMap.length === 0) return
        const speciesByName: Record<string, any> = {}
        allSpecies.forEach((s: any) => {
            if (s.name) speciesByName[s.name] = s
            if (s.type_name) speciesByName[s.type_name] = s
            if (s.type_code) speciesByName[s.type_code] = s
        })
        let changed = false
        const enriched = treesForMap.map((tree: any) => {
            if (tree.species_default_2d?.default_2d) return tree
            const lookupKey = tree.species_name || tree.gis_type_name
            if (lookupKey) {
                const sp = speciesByName[lookupKey]
                if (sp?.default_2d) {
                    changed = true
                    return { ...tree, species_default_2d: sp }
                }
            }
            return tree
        })
        if (changed) setTreesForMap(enriched)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [allSpecies, treesForMap.length])

    // --- HANDLERS (Giữ nguyên logic của bạn) ---

    const handleLayerVisibilityChange = useCallback((key: 'streetlights' | 'electricalLines' | 'cabinets' | 'incidents', value: boolean) => {
        setLayerVisibility(prev => ({ ...prev, [key]: value }))
    }, [])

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

            setInitialFieldsData(treeDataFields);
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
            console.error("Failed to fetch streetlight details for edit", error);
            alert("Không tải được dữ liệu đèn đường.");
        }
    }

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
            const geometryData = data.geometry || { type: "Point", coordinates: newLocation };

            const speciesId = ['SPECIESID','LOAICOT','LOAICAY','LOAIDEN','LOAIDENDUONG']
                .map((c: string) => data[c]).find(Boolean) || null;
            const mgmtUnitsId = ['MANAGEMENTUNITSID','DONVIQUANLY'].map((c: string) => data[c]).find(Boolean) || null;
            const execUnitsId = ['EXECUTIONUNITSID','DONVIVANHANH'].map((c: string) => data[c]).find(Boolean) || null;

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
                    "stroke": "#8b5b5b",
                    "strokeWidth": "2",
                    "strokeOpacity": 1,
                    "styleStroke": null,
                    "fill": "#8b5b5b",
                    "fillOpacity": 0.3
                }
            };

            if (editingTreeId) {
                await api.updateTree(payload)
                alert("Cập nhật đèn đường thành công!")
            } else {
                await api.createTree(payload)
                alert("Thêm đèn đường thành công!")
            }

            setRefreshTrigger(prev => prev + 1); // Thay cho setTrees cũ để map tự lấy data mới
            handleCloseForm();

        } catch (err) {
            console.error(err)
            alert(editingTreeId ? "Không cập nhật được đèn đường" : "Không thêm được đèn đường")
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

            const speciesId2 = ['SPECIESID','LOAICOT','LOAICAY','LOAIDEN','LOAIDENDUONG']
                .map((c: string) => data[c]).find(Boolean) || null;
            const mgmtUnitsId2 = ['MANAGEMENTUNITSID','DONVIQUANLY'].map((c: string) => data[c]).find(Boolean) || null;
            const execUnitsId2 = ['EXECUTIONUNITSID','DONVIVANHANH'].map((c: string) => data[c]).find(Boolean) || null;

            const payload = {
                "id": treeId,
                "nameObject": nameObject,
                "idDirectory": idDir,
                "projectId": data.projectId || null,
                "roadId": data.roadId || null,
                "area_code": data.area_code || null,
                "species_id": speciesId2,
                "image_2d_url": data.image2DUrl || null,
                "management_units_id": mgmtUnitsId2,
                "execution_units_id": execUnitsId2,
                "listProperties": updatedListProperties,
                "geometry": geometryData,
                "object3D": object3DData,
                "propertiesGeojson": {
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
            throw err
        }
    }

    // --- RENDER ---
    if (loading) return <Box p={4} display="flex" justifyContent="center"><CircularProgress /></Box>

    return (
        // Thiết lập cho Map chiếm full chiều cao (trừ đi thanh Navbar nếu dự án của bạn có Navbar)
        // <Box sx={{ width: '100%', height: 'calc(100vh - 80px)', position: 'relative' }}> 
        <>
            <GlobalStyles
                styles={{
                    // 1. Xóa lề cam và xanh lá của thẻ main như cũ
                    '.ts-vertical-layout-content': {
                        margin: '0 !important',
                        padding: '0 !important',
                        maxWidth: 'none !important',
                        display: 'flex !important',
                        flexDirection: 'column !important',
                        overflow: 'hidden !important',
                        minHeight: '0 !important',
                    },
                    // 2. Chỉ ép div CUỐI (page wrapper) giãn, không áp lên PageHeader.
                    //    Dùng :last-child để header giữ chiều cao tự nhiên.
                    '.ts-vertical-layout-content > div:last-child': {
                        flex: '1 1 0 !important',
                        display: 'flex !important',
                        flexDirection: 'column !important',
                        minHeight: '0 !important',
                        width: '100% !important',
                    }
                }}
            />

            {/* Box cha bọc ngoài MapViewLayout (Giữ nguyên cấu hình flexGrow như mình nói ở trước) */}
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    flex: 1,
                    height: '100%',
                    width: '100%',
                    overflow: 'hidden',
                    position: 'relative'
                }}
            >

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
                    isLoading={isMapLoading}
                    initialViewState={initialViewState}
                    initialIs3D={initialIs3D}
                    electricalLines={electricalInfrastructure.electricalLines}
                    cabinets={electricalInfrastructure.cabinets}
                    layerVisibility={layerVisibility}
                    onLayerVisibilityChange={handleLayerVisibilityChange}
                />

                {/* DIALOG CHỨA DYNAMIC FORM ĐỂ TẠO/SỬA ĐÈN ĐƯỜNG */}
                <Dialog open={showForm} onClose={handleCloseForm} maxWidth="xl" fullWidth>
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

            </Box>
        </>
    )
}
