'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ButtonGroup from '@mui/material/ButtonGroup'
import Tooltip from '@mui/material/Tooltip'
import IconButton from '@mui/material/IconButton'
import Typography from '@mui/material/Typography'
import LocationOnIcon from '@mui/icons-material/LocationOn'
import PolylineIcon from '@mui/icons-material/Polyline'
import DeleteIcon from '@mui/icons-material/Delete'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import LayersIcon from '@mui/icons-material/Layers'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import CheckIcon from '@mui/icons-material/Check'
import { DEFAULT_OBJECT_3D } from '@/lib/mocks/treeMock'
import {
    locationPickerMapRootSx,
    locationPickerModeButtonSx,
    locationPickerModeToggleSx,
    locationPickerZoomButtonSx,
    locationPickerZoomGroupSx,
} from '@/styles/locationPickerMapUi'
import {
    CESIUM_BASEMAPS,
    BASEMAP_ORDER,
    DEFAULT_BASEMAP,
    type BasemapKey,
} from '@/lib/cesiumBasemaps'

const DEFAULT_2D_IMAGE = 'https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png';

interface LocationPickerMapProps {
    location: any;
    onLocationChange: (loc: any) => void;
    activeTabIdx?: number;
    modelUrl?: string;
    bearing?: number;
    scale?: number;
    height?: number;
    defaultLocation?: [number, number];
    image2DUrl?: string;
}

export default function LocationPickerMap({ 
    location, 
    onLocationChange, 
    activeTabIdx = 0,
    modelUrl,
    bearing = 0,
    scale = 1,
    height = 0,
    defaultLocation = [108.2068, 16.0471],
    image2DUrl,
}: LocationPickerMapProps) {
    const ref = useRef<HTMLDivElement>(null)
    const viewerRef = useRef<Cesium.Viewer | null>(null)
    
    // --- Quản lý các Entity chính bằng Ref ---
    const point2DEntityRef = useRef<Cesium.Entity | null>(null)
    const point3DEntityRef = useRef<Cesium.Entity | null>(null)
    const drawnEntitiesRef = useRef<Cesium.Entity[]>([]) // Polygon entities
    
    // States
    const [is3D, setIs3D] = useState(false)
    const [drawMode, setDrawMode] = useState<'point' | 'polygon'>('point')
    const [contextMenu, setContextMenu] = useState<{
        x: number; y: number;
        subType: 'vertex' | 'edge' | 'polygon';
        vertexIdx: number;       // index in polygon coords (for delete)
        insertAfterIdx: number;  // edge index to insert after (for add)
        insertPos: Cesium.Cartesian3 | null;
    } | null>(null)
    const [currentBasemap, setCurrentBasemap] = useState<BasemapKey>(DEFAULT_BASEMAP)
    const [basemapMenuOpen, setBasemapMenuOpen] = useState(false)
    const basemapMenuRef = useRef<HTMLDivElement>(null)
    // Keep a ref to current location so Cesium event handlers can read it
    const locationRef = useRef<any>(location)
    locationRef.current = location
    const vertexEntitiesRef = useRef<Cesium.Entity[]>([])   // vertex dot entities for polygon
    const prevBasemapRef = useRef<BasemapKey>(DEFAULT_BASEMAP) // for 2D↔3D auto-switch

    // Refs
    const is3DRef = useRef(is3D)
    is3DRef.current = is3D

    const drawModeRef = useRef(drawMode)
    drawModeRef.current = drawMode

    const onLocationChangeRef = useRef(onLocationChange)
    onLocationChangeRef.current = onLocationChange

    const bearingRef = useRef(bearing)
    bearingRef.current = bearing

    // Phân loại dữ liệu location
    const isPolygonData = Array.isArray(location[0]);
    const isPolygonDataRef = useRef(isPolygonData)
    isPolygonDataRef.current = isPolygonData
    
    const pointLon = isPolygonData ? location[0][0] : location[0];
    const pointLat = isPolygonData ? location[0][1] : location[1];

    const force3DMode = activeTabIdx === 1
    const effectiveIs3D = force3DMode || is3D

    // ==========================================
    // EFFECT 1: KHỞI TẠO VIEWER & SỰ KIỆN CHUỘT
    // ==========================================
    useEffect(() => {
        if (!ref.current || viewerRef.current) return

        ;(window as any).CESIUM_BASE_URL = '/cesium'
        Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN!

        const viewer = new Cesium.Viewer(ref.current, {
            animation: false, timeline: false, infoBox: false, selectionIndicator: false,
            baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false,
            navigationHelpButton: false, fullscreenButton: false, vrButton: false,
        })
        viewerRef.current = viewer

        // Replace default Cesium imagery with Google Maps
        const defaultLayer = viewer.imageryLayers.get(0)
        if (defaultLayer) viewer.imageryLayers.remove(defaultLayer)
        viewer.imageryLayers.addImageryProvider(
            CESIUM_BASEMAPS.GOOGLE.createProvider(),
            0,
        )

        viewer.camera.setView({
            destination: Cesium.Cartesian3.fromDegrees(pointLon, pointLat, 1000)
        })

        // KHỞI TẠO LUÔN 2 ENTITY 2D VÀ 3D (ẨN/HIỆN SAU)
        const initialPosition = Cesium.Cartesian3.fromDegrees(pointLon, pointLat, height)
        
        point2DEntityRef.current = viewer.entities.add({
            position: initialPosition,
            billboard: {
                image: image2DUrl || DEFAULT_2D_IMAGE,
                width: 32, height: 32, verticalOrigin: Cesium.VerticalOrigin.BOTTOM, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND
            },
            show: !isPolygonData && !effectiveIs3D && drawMode === 'point' // Hiện nếu là 2D, Point mode, ko phải Polygon
        })

        const resolvedModelUrl = modelUrl || DEFAULT_OBJECT_3D.modelUrl;
        const initialHeading = Cesium.Math.toRadians(bearing);
        
        point3DEntityRef.current = viewer.entities.add({
            position: initialPosition,
            orientation: Cesium.Transforms.headingPitchRollQuaternion(initialPosition, new Cesium.HeadingPitchRoll(initialHeading, 0, 0)) as any,
            model: { uri: resolvedModelUrl, scale: scale, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND },
            show: !isPolygonData && effectiveIs3D && drawMode === 'point' // Hiện nếu là 3D, Point mode, ko phải Polygon
        })

        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
        let isDragging = false       // dragging the point entity
        let mouseMoveSinceDown = 0   // tracks total mouse movement since last LEFT_DOWN

        // Biến tạm để vẽ Polygon
        let activeShapePoints: Cesium.Cartesian3[] = []
        let activeShape: Cesium.Entity | undefined
        let floatingPoint: Cesium.Entity | undefined

        // ── 1. LEFT_DOWN ───────────────────────────────────────────────
        handler.setInputAction((event: any) => {
            mouseMoveSinceDown = 0
            if (drawModeRef.current === 'point') {
                isDragging = false
                const pickedObject = viewer.scene.pick(event.position)
                const activeEntity = is3DRef.current ? point3DEntityRef.current : point2DEntityRef.current
                if (Cesium.defined(pickedObject) && activeEntity && pickedObject.id === activeEntity) {
                    isDragging = true
                    viewer.scene.screenSpaceCameraController.enableInputs = false
                }
            } else if (drawModeRef.current === 'polygon') {
                setContextMenu(null)
                // Block new drawing if polygon already exists and NOT currently mid-draw
                if (activeShapePoints.length === 0 && (isPolygonDataRef.current || drawnEntitiesRef.current.length > 0)) {
                    return
                }
                const ray = viewer.camera.getPickRay(event.position)
                if (!ray) return
                const earthPosition = viewer.scene.globe.pick(ray, viewer.scene)
                if (Cesium.defined(earthPosition)) {
                    if (activeShapePoints.length === 0) {
                        floatingPoint = viewer.entities.add({
                            position: earthPosition,
                            point: { color: Cesium.Color.RED, pixelSize: 5, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND },
                        })
                        activeShapePoints.push(earthPosition)
                        activeShape = viewer.entities.add({
                            polygon: {
                                hierarchy: new Cesium.CallbackProperty(() => new Cesium.PolygonHierarchy(activeShapePoints), false),
                                material: Cesium.Color.RED.withAlpha(0.3),
                                heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                            },
                            polyline: {
                                positions: new Cesium.CallbackProperty(() => activeShapePoints, false),
                                width: 2, material: Cesium.Color.RED, clampToGround: true,
                            },
                        })
                    }
                    activeShapePoints.push(earthPosition)
                    const pt = viewer.entities.add({
                        position: earthPosition,
                        point: { color: Cesium.Color.RED, pixelSize: 8, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND },
                    })
                    drawnEntitiesRef.current.push(pt)
                }
            }
        }, Cesium.ScreenSpaceEventType.LEFT_DOWN)

        // ── 2. LEFT_CLICK — click-to-place in point mode ───────────────
        handler.setInputAction((event: any) => {
            if (drawModeRef.current !== 'point') return
            // Suppress if significant movement occurred since last DOWN (drag or camera pan)
            if (mouseMoveSinceDown > 6) { mouseMoveSinceDown = 0; return }
            mouseMoveSinceDown = 0
            setContextMenu(null)
            const ray = viewer.camera.getPickRay(event.position)
            if (!ray) return
            const cartesian = viewer.scene.globe.pick(ray, viewer.scene)
            if (!Cesium.defined(cartesian)) return
            if (point2DEntityRef.current) point2DEntityRef.current.position = cartesian as any
            if (point3DEntityRef.current) {
                point3DEntityRef.current.position = cartesian as any
                const heading = Cesium.Math.toRadians(bearingRef.current)
                point3DEntityRef.current.orientation = Cesium.Transforms.headingPitchRollQuaternion(
                    cartesian as Cesium.Cartesian3, new Cesium.HeadingPitchRoll(heading, 0, 0),
                ) as any
            }
            const carto = Cesium.Cartographic.fromCartesian(cartesian as Cesium.Cartesian3)
            onLocationChangeRef.current([Cesium.Math.toDegrees(carto.longitude), Cesium.Math.toDegrees(carto.latitude)])
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

        // ── 3. MOUSE_MOVE ──────────────────────────────────────────────
        handler.setInputAction((movement: any) => {
            // Track total movement for click vs drag detection
            const delta = Cesium.Cartesian2.distance(movement.startPosition, movement.endPosition)
            mouseMoveSinceDown += delta

            if (drawModeRef.current === 'point' && isDragging) {
                const ray = viewer.camera.getPickRay(movement.endPosition)
                const cartesian = viewer.scene.globe.pick(ray, viewer.scene)
                if (cartesian) {
                    if (point2DEntityRef.current) point2DEntityRef.current.position = cartesian as any
                    if (point3DEntityRef.current) {
                        point3DEntityRef.current.position = cartesian as any
                        const heading = Cesium.Math.toRadians(bearingRef.current)
                        point3DEntityRef.current.orientation = Cesium.Transforms.headingPitchRollQuaternion(
                            cartesian, new Cesium.HeadingPitchRoll(heading, 0, 0),
                        ) as any
                    }
                    const carto = Cesium.Cartographic.fromCartesian(cartesian)
                    onLocationChangeRef.current([Cesium.Math.toDegrees(carto.longitude), Cesium.Math.toDegrees(carto.latitude)])
                }
            } else if (drawModeRef.current === 'polygon' && activeShapePoints.length > 0) {
                const ray = viewer.camera.getPickRay(movement.endPosition)
                if (ray) {
                    const newPosition = viewer.scene.globe.pick(ray, viewer.scene)
                    if (Cesium.defined(newPosition)) {
                        if (floatingPoint) floatingPoint.position = newPosition as any
                        activeShapePoints.pop()
                        activeShapePoints.push(newPosition)
                    }
                }
            }
        }, Cesium.ScreenSpaceEventType.MOUSE_MOVE)

        // ── 4. LEFT_UP ─────────────────────────────────────────────────
        handler.setInputAction(() => {
            isDragging = false
            viewer.scene.screenSpaceCameraController.enableInputs = true
        }, Cesium.ScreenSpaceEventType.LEFT_UP)

        // ── 5. LEFT_DOUBLE_CLICK — finish polygon ──────────────────────
        handler.setInputAction((_event: any) => {
            if (drawModeRef.current === 'polygon' && activeShapePoints.length > 0) {
                // Double-click fires LEFT_DOWN twice before, so remove the 2 phantom tail points
                activeShapePoints.pop()
                activeShapePoints.pop()
                if (activeShapePoints.length >= 3) {
                    const coords = activeShapePoints.map(cart => {
                        const cg = Cesium.Cartographic.fromCartesian(cart)
                        return [Cesium.Math.toDegrees(cg.longitude), Cesium.Math.toDegrees(cg.latitude)]
                    })
                    coords.push([...coords[0]]) // close ring
                    onLocationChangeRef.current(coords)
                } else {
                    drawnEntitiesRef.current.forEach(e => viewer.entities.remove(e))
                    drawnEntitiesRef.current = []
                }
                if (activeShape) viewer.entities.remove(activeShape)
                if (floatingPoint) viewer.entities.remove(floatingPoint)
                activeShapePoints = []; activeShape = undefined; floatingPoint = undefined
            }
        }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK)

        // ── 6. RIGHT_CLICK — polygon vertex editing context menu ───────
        handler.setInputAction((event: any) => {
            if (drawModeRef.current !== 'polygon') return
            // Only for a completed polygon
            if (!isPolygonDataRef.current && drawnEntitiesRef.current.length === 0) return
            const loc = locationRef.current
            if (!Array.isArray(loc) || !Array.isArray(loc[0])) return
            const coords: number[][] = (loc as number[][]).slice(0, -1) // remove closing dup
            if (coords.length === 0) return

            // Check if click is near a vertex (screen-space distance)
            const VERT_PX = 16
            let nearestVertIdx = -1
            let minDist = Infinity
            coords.forEach((c: number[], idx: number) => {
                const cart = Cesium.Cartesian3.fromDegrees(c[0], c[1])
                const screen = viewer.scene.cartesianToCanvasCoordinates(cart, new Cesium.Cartesian2())
                if (screen) {
                    const d = Math.hypot(screen.x - event.position.x, screen.y - event.position.y)
                    if (d < VERT_PX && d < minDist) { minDist = d; nearestVertIdx = idx }
                }
            })

            if (nearestVertIdx >= 0) {
                setContextMenu({ x: event.position.x, y: event.position.y, subType: 'vertex', vertexIdx: nearestVertIdx, insertAfterIdx: -1, insertPos: null })
                return
            }

            // Not near a vertex — check if on the polygon face/edge for "add vertex"
            const picked = viewer.scene.pick(event.position)
            const isOnPoly = Cesium.defined(picked) && picked.id &&
                (drawnEntitiesRef.current.includes(picked.id as Cesium.Entity) || isPolygonDataRef.current)
            if (!isOnPoly) return

            const ray = viewer.camera.getPickRay(event.position)
            const clickCart = ray ? viewer.scene.globe.pick(ray, viewer.scene) : null
            let nearestEdgeIdx = 0
            if (clickCart && Cesium.defined(clickCart)) {
                const verts3D = coords.map((c: number[]) => Cesium.Cartesian3.fromDegrees(c[0], c[1]))
                let minEdgeDist = Infinity
                for (let i = 0; i < verts3D.length; i++) {
                    const j = (i + 1) % verts3D.length
                    const mid = Cesium.Cartesian3.midpoint(verts3D[i], verts3D[j], new Cesium.Cartesian3())
                    const d = Cesium.Cartesian3.distance(mid, clickCart as Cesium.Cartesian3)
                    if (d < minEdgeDist) { minEdgeDist = d; nearestEdgeIdx = i }
                }
            }
            setContextMenu({
                x: event.position.x, y: event.position.y, subType: 'edge', vertexIdx: -1,
                insertAfterIdx: nearestEdgeIdx,
                insertPos: (clickCart && Cesium.defined(clickCart)) ? (clickCart as Cesium.Cartesian3) : null,
            })
        }, Cesium.ScreenSpaceEventType.RIGHT_CLICK)

        return () => {
            handler.destroy()
            if (viewerRef.current) {
                viewerRef.current.destroy()
                viewerRef.current = null
            }
        }
    }, [])

    // ==========================================
    // EFFECT 2: RENDER / UPDATE POLYGON & POINT DỰA THEO LOCATION
    // ==========================================
    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;

        if (isPolygonData) {
            // -- 1. NẾU LÀ POLYGON --
            if (point2DEntityRef.current) point2DEntityRef.current.show = false; 
            if (point3DEntityRef.current) point3DEntityRef.current.show = false;

            // Xóa entities cũ
            drawnEntitiesRef.current.forEach(e => viewer.entities.remove(e))
            drawnEntitiesRef.current = []
            vertexEntitiesRef.current = []

            const positions = location.map((coord: number[]) => Cesium.Cartesian3.fromDegrees(coord[0], coord[1]))
            // Bỏ điểm cuối nếu trùng điểm đầu (closing point)
            const uniquePositions = positions.slice(0, -1)

            // Vẽ lại Polygon tĩnh (Static) đổ màu chuẩn xác
            const staticPolygon = viewer.entities.add({
                polygon: {
                    hierarchy: new Cesium.PolygonHierarchy(uniquePositions),
                    material: Cesium.Color.RED.withAlpha(0.3),
                    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                },
                polyline: {
                    positions: [...uniquePositions, uniquePositions[0]], // close
                    width: 2,
                    material: Cesium.Color.RED,
                    clampToGround: true,
                },
            })
            drawnEntitiesRef.current.push(staticPolygon)

            // Vẽ nút tròn các góc và track vào vertexEntitiesRef
            uniquePositions.forEach((pos: any) => {
                const pt = viewer.entities.add({
                    position: pos,
                    point: { color: Cesium.Color.RED, pixelSize: 8, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND },
                })
                drawnEntitiesRef.current.push(pt)
                vertexEntitiesRef.current.push(pt)
            })

        } else {
            // -- 2. NẾU LÀ POINT --
            // Ẩn/Hiện đúng Entity theo Mode 2D/3D
            if (point2DEntityRef.current) point2DEntityRef.current.show = !effectiveIs3D && drawMode === 'point';
            if (point3DEntityRef.current) point3DEntityRef.current.show = effectiveIs3D && drawMode === 'point';

            const position = Cesium.Cartesian3.fromDegrees(pointLon, pointLat, height);
            
            if (point2DEntityRef.current) point2DEntityRef.current.position = position as any;
            if (point3DEntityRef.current) {
                point3DEntityRef.current.position = position as any;
                const heading = Cesium.Math.toRadians(bearing);
                point3DEntityRef.current.orientation = Cesium.Transforms.headingPitchRollQuaternion(position, new Cesium.HeadingPitchRoll(heading, 0, 0)) as any;
            }

            // Dọn dẹp Polygon nếu chuyển về chế độ Point hoàn toàn
            if (drawMode === 'point') {
                drawnEntitiesRef.current.forEach(e => viewer.entities.remove(e));
                drawnEntitiesRef.current = [];
            }
        }
    }, [location, isPolygonData, effectiveIs3D, height, bearing, drawMode]);

    // ==========================================
    // EFFECT 3: CẬP NHẬT PARAMETERS CỦA 3D MODEL
    // ==========================================
    useEffect(() => {
        if (!point3DEntityRef.current || !effectiveIs3D || isPolygonData) return;
        
        const entity = point3DEntityRef.current;
        if (entity.model) {
            entity.model.uri = new Cesium.ConstantProperty(modelUrl || DEFAULT_OBJECT_3D.modelUrl) as any;
            entity.model.scale = new Cesium.ConstantProperty(scale) as any;
        }
    }, [modelUrl, scale, effectiveIs3D, isPolygonData]);

    // ==========================================
    // EFFECT 4: CẬP NHẬT ICON 2D KHI image2DUrl THAY ĐỔI
    // ==========================================
    useEffect(() => {
        if (!point2DEntityRef.current || isPolygonData) return;
        const entity = point2DEntityRef.current;
        if (entity.billboard) {
            entity.billboard.image = new Cesium.ConstantProperty(image2DUrl || DEFAULT_2D_IMAGE) as any;
        }
    }, [image2DUrl, isPolygonData]);

    // ==========================================
    // HANDLERS
    // ==========================================
    const handleDeletePolygon = useCallback(() => {
        const viewer = viewerRef.current
        if (viewer) {
            drawnEntitiesRef.current.forEach(e => viewer.entities.remove(e))
            drawnEntitiesRef.current = []
            vertexEntitiesRef.current = []
        }
        setContextMenu(null)
        setDrawMode('point')
        if (point2DEntityRef.current) point2DEntityRef.current.show = !is3DRef.current
        if (point3DEntityRef.current) point3DEntityRef.current.show = is3DRef.current
        onLocationChangeRef.current(defaultLocation)
    }, [defaultLocation])

    // Switch draw mode and clear the opposite-mode markers
    const handleSetDrawMode = useCallback((mode: 'point' | 'polygon') => {
        const viewer = viewerRef.current
        setContextMenu(null)
        if (mode === 'polygon') {
            // Hide point markers when entering polygon mode
            if (point2DEntityRef.current) point2DEntityRef.current.show = false
            if (point3DEntityRef.current) point3DEntityRef.current.show = false
        } else {
            // Clear polygon when entering point mode
            if (viewer) {
                drawnEntitiesRef.current.forEach(e => viewer.entities.remove(e))
                drawnEntitiesRef.current = []
                vertexEntitiesRef.current = []
            }
            onLocationChangeRef.current(defaultLocation)
            if (point2DEntityRef.current) point2DEntityRef.current.show = !is3DRef.current
            if (point3DEntityRef.current) point3DEntityRef.current.show = is3DRef.current
        }
        setDrawMode(mode)
    }, [defaultLocation])

    const handleDeleteVertex = useCallback((vertexIdx: number) => {
        const viewer = viewerRef.current
        const loc = locationRef.current
        if (!Array.isArray(loc) || !Array.isArray(loc[0])) return
        const coordsNoClose = (loc as number[][]).slice(0, -1)
        if (coordsNoClose.length <= 3) {
            // 3 vertices is the minimum for a polygon — delete whole polygon
            if (viewer) {
                drawnEntitiesRef.current.forEach(e => viewer.entities.remove(e))
                drawnEntitiesRef.current = []
                vertexEntitiesRef.current = []
            }
            setDrawMode('point')
            if (point2DEntityRef.current) point2DEntityRef.current.show = !is3DRef.current
            if (point3DEntityRef.current) point3DEntityRef.current.show = is3DRef.current
            onLocationChangeRef.current(defaultLocation)
        } else {
            const newCoords = coordsNoClose.filter((_: number[], i: number) => i !== vertexIdx)
            newCoords.push([...newCoords[0]])
            onLocationChangeRef.current(newCoords)
        }
        setContextMenu(null)
    }, [defaultLocation])

    const handleAddVertex = useCallback((insertAfterIdx: number, insertPos: Cesium.Cartesian3 | null) => {
        if (!insertPos) return
        const loc = locationRef.current
        if (!Array.isArray(loc) || !Array.isArray(loc[0])) return
        const coordsNoClose = (loc as number[][]).slice(0, -1)
        const carto = Cesium.Cartographic.fromCartesian(insertPos)
        const newCoord = [Cesium.Math.toDegrees(carto.longitude), Cesium.Math.toDegrees(carto.latitude)]
        const newCoords = [
            ...coordsNoClose.slice(0, insertAfterIdx + 1),
            newCoord,
            ...coordsNoClose.slice(insertAfterIdx + 1),
        ]
        newCoords.push([...newCoords[0]])
        onLocationChangeRef.current(newCoords)
        setContextMenu(null)
    }, [])

    const handleZoomIn = useCallback(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        viewer.camera.zoomIn(300)
    }, [])

    const handleZoomOut = useCallback(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        viewer.camera.zoomOut(300)
    }, [])

    const switchBasemap = useCallback((key: BasemapKey) => {
        const viewer = viewerRef.current
        if (!viewer) return
        const base = viewer.imageryLayers.get(0)
        if (base) viewer.imageryLayers.remove(base)
        viewer.imageryLayers.addImageryProvider(CESIUM_BASEMAPS[key].createProvider(), 0)
        setCurrentBasemap(key)
        setBasemapMenuOpen(false)
    }, [])

    // Close basemap dropdown when clicking outside
    useEffect(() => {
        const handleOutsideClick = (e: MouseEvent) => {
            if (basemapMenuRef.current && !basemapMenuRef.current.contains(e.target as Node)) {
                setBasemapMenuOpen(false)
            }
        }
        document.addEventListener('mousedown', handleOutsideClick)
        return () => document.removeEventListener('mousedown', handleOutsideClick)
    }, [])

    return (
        <Box sx={locationPickerMapRootSx}>
            <div ref={ref} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />

            <Box sx={{ position: 'absolute', top: 14, left: 16, zIndex: 10, bgcolor: 'white', borderRadius: '10px', boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)', border: '1px solid #d7dbe1' }}>
                <ButtonGroup variant="outlined" size="small">
                    <Tooltip title="Vẽ điểm" arrow placement="right">
                        <Button variant={drawMode === 'point' ? 'contained' : 'outlined'} onClick={() => handleSetDrawMode('point')}>
                            <LocationOnIcon fontSize="small" />
                        </Button>
                    </Tooltip>
                    <Tooltip title="Vẽ đa giác" arrow placement="right">
                        <Button variant={drawMode === 'polygon' ? 'contained' : 'outlined'} onClick={() => handleSetDrawMode('polygon')}>
                            <PolylineIcon fontSize="small" />
                        </Button>
                    </Tooltip>
                </ButtonGroup>
            </Box>

            {contextMenu && (
                <Box
                    sx={{
                        position: 'absolute', top: contextMenu.y, left: contextMenu.x, zIndex: 100,
                        bgcolor: 'white', boxShadow: '0px 4px 12px rgba(0,0,0,0.3)',
                        borderRadius: 1, overflow: 'hidden', minWidth: 160,
                    }}
                >
                    {contextMenu.subType === 'vertex' && (
                        <Button
                            size="small" color="warning" fullWidth
                            onClick={() => handleDeleteVertex(contextMenu.vertexIdx)}
                            sx={{ textTransform: 'none', px: 2, py: 1, justifyContent: 'flex-start', fontWeight: 'bold' }}
                        >
                            <DeleteIcon fontSize="small" sx={{ mr: 1 }} /> Xóa điểm
                        </Button>
                    )}
                    {contextMenu.subType === 'edge' && (
                        <Button
                            size="small" color="primary" fullWidth
                            onClick={() => handleAddVertex(contextMenu.insertAfterIdx, contextMenu.insertPos)}
                            sx={{ textTransform: 'none', px: 2, py: 1, justifyContent: 'flex-start', fontWeight: 'bold' }}
                        >
                            <AddIcon fontSize="small" sx={{ mr: 1 }} /> Thêm điểm
                        </Button>
                    )}
                    <Button
                        size="small" color="error" fullWidth onClick={handleDeletePolygon}
                        sx={{ textTransform: 'none', px: 2, py: 1, justifyContent: 'flex-start', fontWeight: 'bold' }}
                    >
                        <DeleteIcon fontSize="small" sx={{ mr: 1 }} /> Xóa vùng vẽ
                    </Button>
                </Box>
            )}

            {/* Top-right controls: basemap dropdown + 2D/3D toggle */}
            <Box sx={{ position: 'absolute', top: 14, right: 16, zIndex: 10, display: 'flex', alignItems: 'center', gap: 1 }}>

                {/* Custom Basemap Dropdown */}
                <Box ref={basemapMenuRef} sx={{ position: 'relative' }}>
                    <Button
                        size="small"
                        onClick={() => setBasemapMenuOpen(v => !v)}
                        sx={{
                            bgcolor: '#fff',
                            border: '1px solid #d7dbe1',
                            borderRadius: '10px',
                            boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)',
                            color: '#344054',
                            textTransform: 'none',
                            height: 36,
                            px: 1.5,
                            gap: 0.5,
                            '&:hover': { bgcolor: '#f9fafb', borderColor: '#b0b8c7' },
                        }}
                    >
                        <LayersIcon sx={{ fontSize: 16, color: '#667085' }} />
                        <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, mx: 0.5, color: '#344054' }}>
                            {CESIUM_BASEMAPS[currentBasemap].name}
                        </Typography>
                        <KeyboardArrowDownIcon
                            sx={{
                                fontSize: 16,
                                color: '#667085',
                                transform: basemapMenuOpen ? 'rotate(180deg)' : 'none',
                                transition: 'transform 0.2s',
                            }}
                        />
                    </Button>

                    {basemapMenuOpen && (
                        <Box
                            sx={{
                                position: 'absolute',
                                top: 'calc(100% + 6px)',
                                right: 0,
                                bgcolor: '#fff',
                                borderRadius: '12px',
                                border: '1px solid #e4e7ec',
                                boxShadow: '0 8px 20px rgba(16, 24, 40, 0.12)',
                                minWidth: 180,
                                py: 0.5,
                                zIndex: 200,
                            }}
                        >
                            {BASEMAP_ORDER.map(key => (
                                <Box
                                    key={key}
                                    onClick={() => switchBasemap(key)}
                                    sx={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        px: 2,
                                        py: 0.875,
                                        cursor: 'pointer',
                                        fontSize: '0.875rem',
                                        color: currentBasemap === key ? '#1976d2' : '#344054',
                                        fontWeight: currentBasemap === key ? 700 : 400,
                                        '&:hover': { bgcolor: '#f5f7fa' },
                                    }}
                                >
                                    {CESIUM_BASEMAPS[key].name}
                                    {currentBasemap === key && (
                                        <CheckIcon sx={{ fontSize: 16, color: '#1976d2' }} />
                                    )}
                                </Box>
                            ))}
                        </Box>
                    )}
                </Box>

                {/* 2D/3D Toggle */}
                {!force3DMode && (
                    <Box sx={locationPickerModeToggleSx}>
                        <ButtonGroup variant="text" size="small">
                            <Button
                                onClick={() => { switchBasemap(prevBasemapRef.current); setIs3D(false) }}
                                variant={!is3D ? 'contained' : 'text'}
                                sx={locationPickerModeButtonSx}
                            >
                                2D
                            </Button>
                            <Button
                                onClick={() => { prevBasemapRef.current = currentBasemap; switchBasemap('GOOGLE_SATELLITE'); setIs3D(true) }}
                                variant={is3D ? 'contained' : 'text'}
                                sx={locationPickerModeButtonSx}
                            >
                                3D
                            </Button>
                        </ButtonGroup>
                    </Box>
                )}
            </Box>

            <Box sx={locationPickerZoomGroupSx}>
                <Tooltip title="Zoom vào" placement="left">
                    <IconButton onClick={handleZoomIn} size="small" sx={locationPickerZoomButtonSx}>
                        <AddIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
                <Tooltip title="Zoom ra" placement="left">
                    <IconButton onClick={handleZoomOut} size="small" sx={locationPickerZoomButtonSx}>
                        <RemoveIcon fontSize="small" />
                    </IconButton>
                </Tooltip>
            </Box>
        </Box>
    )
}