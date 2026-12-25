'use client'
import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { toast } from 'react-toastify'
import { useUndergroundStore } from '@/lib/store/DrainageContext'
import DynamicForm from '@/components/DynamicForm'
import { drainageApi } from '@/lib/services/api'
import { drainageMapStyleApi } from '@/lib/services/drainageApi'
import { waterSupplyGisApi, waterSupplyDirectoryApi } from '@/lib/services/waterSupplyApi'
import { undergroundApi } from '@/lib/services/undergroundApi'
import MapViewLayout from '@/components/MapViewLayout'
import useVerticalNav from '@menu/hooks/useVerticalNav'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'

import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import GlobalStyles from '@mui/material/GlobalStyles';
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'

import {
    fullscreenDialogRootSx,
    fullscreenDialogBackdropSx,
    fullscreenDialogPaperSx,
    fullscreenDialogTitleSx,
    fullscreenDialogContentSx,
    fullscreenDialogActionsSx,
} from '@/styles/fullscreenDialog'

export default function DrainageMapOnlyPage() {
    // FIX: Dùng individual selectors thay việc useUndergroundStore() không có selector.
    const filters = useUndergroundStore(state => state.filters)
    const setFilter = useUndergroundStore(state => state.setFilter)
    const setSchemaMetadata = useUndergroundStore(state => state.setSchemaMetadata)
    const { isBreakpointReached, updateVerticalNavState } = useVerticalNav()
    const { defaultMapLat, defaultMapLng, loaded: settingsLoaded } = useSystemSettings()

    const dirTypeMapRef = useRef<Map<string, string>>(new Map())

    const [initialViewState] = useState(() => {
        if (typeof window === 'undefined') return null
        const params = new URLSearchParams(window.location.search)
        const lng = params.get('lng')
        const lat = params.get('lat')
        const h = params.get('h')
        if (!lng || !lat || !h) return null
        return {
            lng: parseFloat(lng),
            lat: parseFloat(lat),
            height: parseFloat(h),
            heading: parseFloat(params.get('heading') ?? '0'),
            pitch: parseFloat(params.get('pitch') ?? '-90'),
        }
    })
    const [initialIs3D] = useState(() => {
        if (typeof window === 'undefined') return false
        const params = new URLSearchParams(window.location.search)
        return params.get('mode') === '3d'
    })
    const [initialUnderground] = useState(() => {
        if (typeof window === 'undefined') return false
        const params = new URLSearchParams(window.location.search)
        return params.get('underground') === '1'
    })

    // Tự động thu nhỏ sidebar khi vào trang bản đồ (chỉ trên desktop để tránh mở drawer trên mobile), khôi phục khi rời đi
    useEffect(() => {
        updateVerticalNavState({ isToggled: !isBreakpointReached })
        return () => {
            updateVerticalNavState({ isToggled: false })
        }
    }, [isBreakpointReached, updateVerticalNavState])

    // State quản lý Form & Edit
    const [showForm, setShowForm] = useState(false)
    const [editingAssetId, setEditingAssetId] = useState<string | null>(null)
    const [initialFieldsData, setInitialFieldsData] = useState<any[] | undefined>(undefined)
    const [initialObject3D, setInitialObject3D] = useState<any>(undefined)
    const [newLocation, setNewLocation] = useState<[number, number]>([defaultMapLng, defaultMapLat])
    const [isSubmitting, setIsSubmitting] = useState(false)

    // State quản lý Data Map
    const [loading, setLoading] = useState(true)
    const [isMapLoading, setIsMapLoading] = useState(false)
    const [refreshTrigger, setRefreshTrigger] = useState(0)
    const [assetsForMap, setAssetsForMap] = useState<any[]>([])

    // State Context (chỉ lấy all để truyền vào MapViewLayout và Form)
    const [allProjects, setAllProjects] = useState<any[]>([])
    const [allRoads, setAllRoads] = useState<any[]>([])
    const [allRegions, setAllRegions] = useState<any[]>([])
    const [allDirectories, setAllDirectories] = useState<any[]>([])
    const [allCatchmentZones, setAllCatchmentZones] = useState<any[]>([])
    const [allDrainageSubzones, setAllDrainageSubzones] = useState<any[]>([])
    const [allManagementUnits, setAllManagementUnits] = useState<any[]>([])
    const [allExecutionUnits, setAllExecutionUnits] = useState<any[]>([])

    // Nếu muốn giữ chức năng search, có thể nối state này với một Textfield trôi nổi trên map
    const [searchQuery, setSearchQuery] = useState('')

    // ✅ Stabilize options passed to DynamicForm — object literal mới mỗi render sẽ làm
    // normalizedOptions trong DynamicForm đổi reference liên tục, khiến effect fetch schema
    // (deps có normalizedOptions.directories) chạy lại và gọi API lặp vô hạn.
    const dynamicFormOptions = useMemo(() => ({
        projects: allProjects,
        roads: allRoads,
        regions: allRegions,
        directories: allDirectories,
        catchmentZones: allCatchmentZones,
        drainageSubzones: allDrainageSubzones,
        managementUnits: allManagementUnits,
        executionUnits: allExecutionUnits,
    }), [
        allProjects,
        allRoads,
        allRegions,
        allDirectories,
        allCatchmentZones,
        allDrainageSubzones,
        allManagementUnits,
        allExecutionUnits,
    ])

    // ✅ Stabilize filters using useMemo — only changes when content actually changes
    // This prevents unnecessary re-computation and dependency chain breaks
    const stableFilters = useMemo(() => ({
        idDirectories: filters.idDirectories,
        projectId: filters.projectId,
        area_code: filters.area_code,
        roadId: filters.roadId,
        catchment_zone: filters.catchment_zone,
        drainage_subzone: filters.drainage_subzone,
    }), [
        filters.idDirectories,
        filters.projectId,
        filters.area_code,
        filters.roadId,
        filters.catchment_zone,
        filters.drainage_subzone
    ])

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
            catchment_zone: filts.catchment_zone,
            drainage_subzone: filts.drainage_subzone,
            search: search || ''
        })
    }, [])

    // 1. Initial Data Load — useCallback deps=[setFilter] ổn định (Zustand fn không đổi)
    // → function reference không thay đổi giữa các render → useEffect chỉ gọi 1 lần mount
    const initData = useCallback(async () => {
        setLoading(true)
        try {
            const [proj, rd, reg, dir, catchZones, subzones, mgmtUnits, execUnits, wsDir, ecDir, tcDir] = await Promise.all([
                drainageApi.getProjects(),
                drainageApi.getRoads(),
                drainageApi.getRegions(),
                drainageApi.getDirectories(),
                drainageApi.getCatchmentZones(),
                drainageApi.getDrainageSubzones(),
                drainageApi.getManagementUnits(),
                drainageApi.getExecutionUnits(),
                waterSupplyDirectoryApi.list().catch(err => {
                    console.error('Failed to fetch water supply directories, using empty array', err)
                    return []
                }),
                undergroundApi.getDirectories('ELECTRIC_CABLE').catch(err => {
                    console.error('Failed to fetch electric cable directories, using empty array', err)
                    return []
                }),
                undergroundApi.getDirectories('TELECOM_CABLE').catch(err => {
                    console.error('Failed to fetch telecom cable directories, using empty array', err)
                    return []
                }),
            ])

            const newDirTypeMap = new Map<string, string>()
            dir.forEach((d: any) => newDirTypeMap.set(d.id, 'DRAINAGE'))
            wsDir.forEach((d: any) => newDirTypeMap.set(d.id, 'WATER_SUPPLY'))
            ecDir.forEach((d: any) => newDirTypeMap.set(d.id, 'ELECTRIC_CABLE'))
            tcDir.forEach((d: any) => newDirTypeMap.set(d.id, 'TELECOM_CABLE'))
            dirTypeMapRef.current = newDirTypeMap

            setAllProjects(proj)
            setAllRoads(rd)
            setAllRegions(reg)

            const mergedDirs = [
                ...dir.map((d: any) => ({ ...d, system: 'drainage', name: `[Thoát nước] ${d.name}` })),
                ...wsDir.map((d: any) => ({ ...d, system: 'water_supply', name: `[Cấp nước] ${d.name}` })),
                ...ecDir.map((d: any) => ({ ...d, system: 'electric_cable', name: `[Cáp điện] ${d.name}` })),
                ...tcDir.map((d: any) => ({ ...d, system: 'telecom_cable', name: `[Viễn thông] ${d.name}` }))
            ]
            setAllDirectories(mergedDirs)

            setAllCatchmentZones(catchZones)
            setAllDrainageSubzones(subzones)
            setAllManagementUnits(mgmtUnits)
            setAllExecutionUnits(execUnits)

            if (mergedDirs.length > 0) {
                setFilter('idDirectories', mergedDirs.map((d: any) => d.id))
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
        if (!currentDirectory) return
        const infraType = dirTypeMapRef.current.get(currentDirectory) || 'DRAINAGE'
        try {
            const schema = await undergroundApi.getSchema(currentDirectory, infraType as any)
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

    // 3. Fetch assets for Map — useCallback deps=[stableFilters, searchQuery, filters.catchment_zone, filters.drainage_subzone]
    // → function reference chỉ đổi khi filter/search content thực sự thay đổi
    // ✅ Block duplicate concurrent requests using lastMapFetchKeyRef
    const fetchAllAssetsForMap = useCallback(async (signal: { cancelled: boolean }) => {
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
            const selectedDirs = stableFilters.idDirectories || []
            const dirsByType: Record<string, string[]> = {
                DRAINAGE: [],
                WATER_SUPPLY: [],
                ELECTRIC_CABLE: [],
                TELECOM_CABLE: [],
            }
            selectedDirs.forEach(id => {
                const type = dirTypeMapRef.current.get(id)
                if (type && dirsByType[type]) {
                    dirsByType[type].push(id)
                }
            })

            const fetchPromises: Promise<any>[] = []

            if (dirsByType.DRAINAGE.length > 0) {
                fetchPromises.push(
                    drainageMapStyleApi.getAssets({
                        id_directories: dirsByType.DRAINAGE,
                        area: stableFilters.area_code,
                        catchment_zone: stableFilters.catchment_zone,
                        subzone: stableFilters.drainage_subzone,
                    }).then(res => ({ type: 'DRAINAGE', data: res }))
                )
            }

            for (const type of ['WATER_SUPPLY', 'ELECTRIC_CABLE', 'TELECOM_CABLE'] as const) {
                const dirs = dirsByType[type];
                if (dirs.length > 0) {
                    fetchPromises.push(
                        undergroundApi.getAssets({
                            idDirectories: dirs,
                            projectId: stableFilters.projectId,
                            area_code: stableFilters.area_code,
                            limit: 5000,
                        }, type).then(res => ({ type, data: res?.data || [] }))
                    )
                }
            }

            const fetchResults = await Promise.all(fetchPromises)
            const mergedAssets: any[] = []

            const parse3DProps = (raw: any): { scale: number; bearing: number; elevation: number } => {
                const defaults = { scale: 1.0, bearing: 0.0, elevation: 0.0 };
                if (!raw) return defaults;
                try {
                    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
                    return {
                        scale: parsed.scale ?? 1.0,
                        bearing: parsed.bearing ?? 0.0,
                        elevation: parsed.elevation ?? parsed.height ?? 0.0
                    };
                } catch { return defaults; }
            };

            for (const result of fetchResults) {
                if (result.type === 'DRAINAGE') {
                    const mapped = (result.data || []).map((item: any) => ({
                        id: item.gis_id,
                        gis_id: item.gis_id,
                        frappe_name: item.frappe_name,
                        nameObject: item.asset_name || item.asset_code || item.gis_id,
                        asset_code: item.asset_code,
                        asset_name: item.asset_name,
                        asset_subtype: item.asset_subtype,
                        spec_id: item.spec_id,
                        geometry: item.geometry,
                        latest_condition_level: item.latest_condition_level,
                        is_pump_active: item.is_pump_active,
                        map_style: item.map_style,
                        infrastructure_type: 'DRAINAGE',
                        propertiesGeojson: item.map_style ? {
                            stroke: item.map_style.line_color || item.map_style.color || '#8b5b5b',
                            strokeWidth: String(item.map_style.line_width || 2),
                            strokeOpacity: 1,
                            fill: item.map_style.polygon_fill_color || '#8b5b5b',
                            fillOpacity: item.map_style.polygon_fill_opacity || 0.3
                        } : undefined,
                        object3D: item.model3d_properties
                            ? parse3DProps(item.model3d_properties)
                            : (item.map_style?.default_3d_properties
                                ? parse3DProps(item.map_style.default_3d_properties)
                                : undefined),
                        model3d_url: item.model3d_url || item.map_style?.default_model_3d_url,
                    }))
                    mergedAssets.push(...mapped)
                } else {
                    const defaultColor = result.type === 'WATER_SUPPLY' ? '#1e88e5' : result.type === 'ELECTRIC_CABLE' ? '#f59e0b' : '#10b981';
                    const mapped = (result.data || []).map((item: any) => {
                        const spec = item.spec_properties || item.properties || {}
                        const map_style = {
                            line_color: spec.line_color || defaultColor,
                            line_width: spec.line_width || 2,
                            line_dash: spec.line_dash || 'solid',
                            pipe_diameter_m: spec.pipe_diameter_m,
                            default_depth_m: spec.default_depth_m,
                            pipe_3d_color: spec.pipe_3d_color || defaultColor,
                            pipe_3d_opacity: spec.pipe_3d_opacity || 1,
                            polygon_fill_color: spec.polygon_fill_color || defaultColor,
                            polygon_stroke_color: spec.polygon_stroke_color || defaultColor,
                            polygon_fill_opacity: spec.polygon_fill_opacity || 0.3,
                            default_2d: spec.default_2d,
                            default_model_3d_url: spec.default_model_3d_url,
                            default_3d_properties: spec.default_3d_properties,
                        }

                        return {
                            id: item.id || item.gis_id,
                            gis_id: item.id || item.gis_id,
                            frappe_name: item.frappe_name || item.name,
                            nameObject: item.nameObject || item.asset_name || item.asset_code || item.id || item.gis_id,
                            asset_code: item.asset_code,
                            asset_name: item.asset_name,
                            asset_subtype: item.asset_subtype,
                            spec_id: item.spec_id,
                            geometry: item.geometry,
                            latest_condition_level: item.latest_condition_level,
                            map_style: map_style,
                            infrastructure_type: result.type,
                            propertiesGeojson: {
                                stroke: map_style.line_color || defaultColor,
                                strokeWidth: String(map_style.line_width || 2),
                                strokeOpacity: 1,
                                fill: map_style.polygon_fill_color || defaultColor,
                                fillOpacity: map_style.polygon_fill_opacity || 0.3
                            },
                            object3D: item.model3d_properties
                                ? parse3DProps(item.model3d_properties)
                                : (map_style.default_3d_properties
                                    ? parse3DProps(map_style.default_3d_properties)
                                    : undefined),
                            model3d_url: item.model3d_url || map_style.default_model_3d_url,
                        }
                    })
                    mergedAssets.push(...mapped)
                }
            }

            setAssetsForMap(mergedAssets)
            console.debug('[map] fetched merged assets with key:', currentFetchKey, 'result count:', mergedAssets.length)
        } catch (err) {
            // ✅ Reset key on error so next attempt can retry
            lastMapFetchKeyRef.current = ''
            if (!signal.cancelled) console.error('Failed to fetch full assets for map', err)
        } finally {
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
        fetchAllAssetsForMap(signal)
        return () => { signal.cancelled = true }
    }, [fetchAllAssetsForMap, loading, refreshTrigger])


    const handleCloseForm = () => {
        setShowForm(false)
        setEditingAssetId(null)
        setInitialFieldsData(undefined)
        setInitialObject3D(undefined)
        setNewLocation([defaultMapLng, defaultMapLat])
    }

    const handleEdit = async (id: string) => {
        try {
            const asset = assetsForMap.find(a => a.gis_id === id);
            const infraType = asset?.infrastructure_type || 'DRAINAGE';

            const res = await undergroundApi.getAsset(id, infraType as any);

            const assetDataFields = res.fields;
            const assetLocation = res.geometry;

            if (!assetDataFields) return;

            setInitialFieldsData(assetDataFields);
            setEditingAssetId(id);

            if (res.object3D) {
                setInitialObject3D(res.object3D);
            } else {
                setInitialObject3D(undefined);
            }

            if (assetLocation && assetLocation.coordinates) {
                setNewLocation(assetLocation.coordinates)
            }

            setShowForm(true);
        } catch (error) {
            console.error("Failed to fetch asset details for edit", error);
            toast.error("Không thể tải dữ liệu tài sản.");
        }
    }

    const handleAssetSubmit = async (data: any) => {
        setIsSubmitting(true)
        try {
            const idDir = data.idDirectory
            const infraType = dirTypeMapRef.current.get(idDir) || 'DRAINAGE';

            let payloadTemplate: any = {}
            let nameObject: string = ""
            let storeAssetData: any = {}

            const storageKeyPrefix = infraType.toLowerCase();
            const storedSchemaStr = localStorage.getItem(`${storageKeyPrefix}_schema_${idDir}`);

            if (editingAssetId) {
                storeAssetData = JSON.parse(
                    localStorage.getItem(`${storageKeyPrefix}_asset_${editingAssetId}`) || '{}'
                );
                payloadTemplate = storeAssetData.listProperties;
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

            const defaultColor = infraType === 'WATER_SUPPLY' ? '#1e88e5' : infraType === 'ELECTRIC_CABLE' ? '#f59e0b' : infraType === 'TELECOM_CABLE' ? '#10b981' : '#8b5b5b';

            const payload = {
                "id": editingAssetId || crypto.randomUUID(),
                "nameObject": nameObject,
                "idDirectory": idDir,
                "projectId": data.projectId || null,
                "roadId": data.roadId || null,
                "area_code": data.area_code || null,
                "species_id": data.SPECIESID || null,
                "management_units_id": data.management_units_id || data.MANAGEMENTUNITSID || data.DONVIQUANLY || null,
                "execution_units_id": data.execution_units_id || data.EXECUTIONUNITSID || data.DONVIVANHANH || null,
                "listProperties": updatedListProperties,
                "geometry": geometryData,
                "object3D": object3DData,
                "propertiesGeojson": {
                    "image2D": process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!,
                    "stroke": defaultColor,
                    "strokeWidth": "2",
                    "strokeOpacity": 1,
                    "styleStroke": null,
                    "fill": defaultColor,
                    "fillOpacity": 0.3
                }
            };

            if (editingAssetId) {
                await undergroundApi.updateAsset(payload, infraType as any)
                toast.success("Cập nhật tài sản thành công!")
            } else {
                await undergroundApi.createAsset(payload, infraType as any)
                toast.success("Tạo tài sản thành công!")
            }

            setRefreshTrigger(prev => prev + 1);
            handleCloseForm();

        } catch (err) {
            console.error(err)
            toast.error(editingAssetId ? "Lỗi khi cập nhật tài sản" : "Lỗi khi tạo tài sản")
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleMapViewSubmit = async (data: any, assetId: string) => {
        try {
            const idDir = data.idDirectory
            const infraType = dirTypeMapRef.current.get(idDir) || 'DRAINAGE';

            let payloadTemplate: any = {}
            let nameObject: string = ""
            let storeAssetData: any = {}

            const storageKeyPrefix = infraType.toLowerCase();
            storeAssetData = JSON.parse(
                localStorage.getItem(`${storageKeyPrefix}_asset_${assetId}`) || '{}'
            );
            payloadTemplate = storeAssetData.listProperties || [];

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
            const geometryData = data.geometry || { type: "Point", coordinates: [defaultMapLng, defaultMapLat] };

            const defaultColor = infraType === 'WATER_SUPPLY' ? '#1e88e5' : infraType === 'ELECTRIC_CABLE' ? '#f59e0b' : infraType === 'TELECOM_CABLE' ? '#10b981' : '#8b5b5b';

            const payload = {
                "id": assetId,
                "nameObject": nameObject,
                "idDirectory": idDir,
                "projectId": data.projectId || null,
                "roadId": data.roadId || null,
                "area_code": data.area_code || null,
                "management_units_id": data.management_units_id || data.MANAGEMENTUNITSID || data.DONVIQUANLY || null,
                "execution_units_id": data.execution_units_id || data.EXECUTIONUNITSID || data.DONVIVANHANH || null,
                "listProperties": updatedListProperties,
                "geometry": geometryData,
                "object3D": object3DData,
                "propertiesGeojson": {
                    "image2D": process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!,
                    "stroke": defaultColor,
                    "strokeWidth": "2",
                    "strokeOpacity": 1,
                    "styleStroke": null,
                    "fill": defaultColor,
                    "fillOpacity": 0.3
                }
            };

            await undergroundApi.updateAsset(payload, infraType as any)
            setRefreshTrigger(prev => prev + 1)
        } catch (err) {
            console.error(err)
            throw err
        }
    }

    if (loading || !settingsLoaded) return <Box p={4} display="flex" justifyContent="center"><CircularProgress /></Box>

    return (
        <>
            <GlobalStyles
                styles={{
                    '.ts-vertical-layout-content-wrapper': {
                        overflow: 'hidden !important',
                        display: 'flex !important',
                        flexDirection: 'column !important',
                        height: '100dvh !important',
                        blockSize: '100dvh !important',
                    },
                    '.ts-vertical-layout-content': {
                        flex: '1 !important',
                        overflow: 'hidden !important',
                        margin: '0 !important',
                        padding: '0 !important',
                        maxWidth: 'none !important',
                        display: 'flex !important',
                        flexDirection: 'column !important',
                    },
                    '.ts-vertical-layout-content > div': {
                        flexGrow: '1 !important',
                        display: 'flex !important',
                        flexDirection: 'column !important',
                        height: '100% !important',
                        width: '100% !important',
                    },
                    '.ts-vertical-layout-footer': {
                        display: 'none !important',
                    },
                }}
            />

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
                    assets={assetsForMap}
                    filterOptions={{
                        projects: allProjects,
                        roads: allRoads,
                        regions: allRegions,
                        directories: allDirectories,
                        catchmentZones: allCatchmentZones,
                        drainageSubzones: allDrainageSubzones,
                        managementUnits: allManagementUnits,
                        executionUnits: allExecutionUnits
                    }}
                    onEditAsset={handleEdit}
                    onSubmitAsset={handleMapViewSubmit}
                    isLoading={isMapLoading}
                    initialViewState={initialViewState}
                    initialIs3D={initialIs3D}
                    initialUnderground={initialUnderground}
                    defaultCenter={{ lat: defaultMapLat, lng: defaultMapLng }}
                    showSystemFilter={true}
                />

                <Dialog
                    open={showForm}
                    onClose={handleCloseForm}
                    sx={fullscreenDialogRootSx}
                    BackdropProps={{ sx: fullscreenDialogBackdropSx }}
                    PaperProps={{ sx: fullscreenDialogPaperSx }}
                >
                    <DialogTitle sx={fullscreenDialogTitleSx}>
                        {editingAssetId ? 'Chỉnh sửa tài sản' : 'Thêm tài sản mới'}
                    </DialogTitle>

                    <DialogContent dividers sx={fullscreenDialogContentSx}>
                        <DynamicForm
                            onSubmit={handleAssetSubmit}
                            onCancel={handleCloseForm}
                            initialValues={initialFieldsData}
                            initialObject3D={initialObject3D}
                            initialGeometry={{ type: "Point", coordinates: newLocation }}
                            options={dynamicFormOptions}
                            isMappingMode={false}
                            appMode="drainage"
                            variant="page"
                            isSubmitting={isSubmitting}
                            editingAssetId={editingAssetId || undefined}
                        />
                    </DialogContent>
                </Dialog>

            </Box>
        </>
    )
}