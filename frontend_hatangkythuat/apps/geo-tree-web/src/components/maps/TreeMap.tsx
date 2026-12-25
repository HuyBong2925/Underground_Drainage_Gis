'use client'

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import IconButton from '@mui/material/IconButton'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import LayersIcon from '@mui/icons-material/Layers'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import CheckIcon from '@mui/icons-material/Check'
import GpsFixedIcon from '@mui/icons-material/GpsFixed'
import MapOutlinedIcon from '@mui/icons-material/MapOutlined'
import PublicIcon from '@mui/icons-material/Public'
import ShareIcon from '@mui/icons-material/Share'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import { DEFAULT_OBJECT_3D } from '@/lib/mocks/treeMock'
import { useRouter } from 'next/navigation'
import { toast } from 'react-toastify'
import {
    CESIUM_BASEMAPS,
    BASEMAP_ORDER,
    DEFAULT_BASEMAP,
    type BasemapKey,
} from '@/lib/cesiumBasemaps'

import { FilterState, useTreeStore } from '../../lib/store/TreeContext'

    ; (window as any).CESIUM_BASE_URL = '/cesium'
Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN!
const Geo_Tree_Tileset = process.env.NEXT_PUBLIC_GEO_TREE_TILESET_URL!

const DEFAULT_2D_IMAGE = process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!;
const ZOOM_3D_THRESHOLD = 2000; // meters — below this show 3D models, above show 2D billboards

/** Parse species default_3d_properties JSON string safely */
function parseSpecies3DProps(raw: any): { scale: number; bearing: number; elevation: number } {
    const defaults = { scale: 1.0, bearing: 0.0, elevation: 0.0 };
    if (!raw) return defaults;
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return { ...defaults, ...parsed };
    } catch { return defaults; }
}

interface MapViewState {
    lng: number;
    lat: number;
    height: number;
    heading: number;
    pitch: number;
}

interface TreeMapProps {
    trees: any[];
    filterOptions?: {
        projects: any[];
        roads: any[];
        regions: any[];
        directories: any[];
    };
    selectedTreeId?: string | null;
    onEntityClick?: (tree: any) => void;
    hideFiltersOverlay?: boolean;
    enableActionPopup?: boolean;
    initialViewState?: MapViewState | null;
    initialIs3D?: boolean;
}

export default function TreeMap({ trees, filterOptions, selectedTreeId, onEntityClick, hideFiltersOverlay, enableActionPopup, initialViewState, initialIs3D }: TreeMapProps) {
    const { filters, setFilter, clearFilters } = useTreeStore()
    const router = useRouter()

    const ref = useRef<HTMLDivElement>(null)
    const viewerRef = useRef<Cesium.Viewer | null>(null)
    const initialViewApplied = useRef(false)
    const [is3D, setIs3D] = useState(initialIs3D ?? false)
    const [currentBasemap, setCurrentBasemap] = useState<BasemapKey>(initialIs3D ? 'GOOGLE_SATELLITE' : DEFAULT_BASEMAP)
    const [basemapMenuOpen, setBasemapMenuOpen] = useState(false)
    const basemapMenuRef = useRef<HTMLDivElement>(null)
    const tilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
    const clickHandlerRef = useRef<Cesium.ScreenSpaceEventHandler | null>(null);
    const highlightedFeatureRef = useRef<any>(null);
    const highlightLabelEntityRef = useRef<Cesium.Entity | null>(null);
    const animWidgetRef = useRef<Cesium.Animation | null>(null);
    const tlWidgetRef = useRef<Cesium.Timeline | null>(null);

    // Popup state for map-to-form interaction
    const [popupData, setPopupData] = useState<{ screenX: number; screenY: number; tree: any } | null>(null);
    const [locating, setLocating] = useState(false)

    const treesRef = useRef(trees);
    const onEntityClickRef = useRef(onEntityClick);

    useEffect(() => { treesRef.current = trees; }, [trees]);
    useEffect(() => { onEntityClickRef.current = onEntityClick; }, [onEntityClick]);

    // === EFFECT 1: Khởi tạo viewer ===
    useEffect(() => {
        if (!ref.current || viewerRef.current) return

        const viewer = new Cesium.Viewer(ref.current, {
            baseLayerPicker: false, geocoder: false,
            homeButton: false, sceneModePicker: false, navigationHelpButton: false,
            animation: false, timeline: false, fullscreenButton: false, vrButton: false,
            infoBox: false,
            selectionIndicator: false,
        })

        // Replace default imagery with appropriate basemap
        const defaultLayer = viewer.imageryLayers.get(0)
        if (defaultLayer) viewer.imageryLayers.remove(defaultLayer)
        const initBasemap = initialIs3D ? 'GOOGLE_SATELLITE' : 'GOOGLE'
        viewer.imageryLayers.addImageryProvider(
            CESIUM_BASEMAPS[initBasemap].createProvider(),
            0,
        )

        viewerRef.current = viewer

        if (initialViewState) {
            // Dùng URL params làm initial camera — phải set TRƯỚC khi syncUrlFromCamera chạy
            viewer.camera.setView({
                destination: Cesium.Cartesian3.fromDegrees(
                    initialViewState.lng,
                    initialViewState.lat,
                    initialViewState.height,
                ),
                orientation: {
                    heading: Cesium.Math.toRadians(initialViewState.heading),
                    pitch: Cesium.Math.toRadians(initialViewState.pitch),
                    roll: 0,
                },
            })
            initialViewApplied.current = true
        } else {
            viewer.camera.setView({
                destination: Cesium.Cartesian3.fromDegrees(
                    parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068'),
                    parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471'),
                    parseFloat(process.env.NEXT_PUBLIC_MAP_CAMERA_HEIGHT ?? '1500')
                )
            })
        }

        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

        // Helper: reset highlight cho cả Cesium3DTileFeature (có getProperty) và Model (không có)
        const resetHighlight = (h: any) => {
            if (!h) return;
            if (typeof h.getProperty === 'function') {
                h.color = Cesium.Color.WHITE; // Cesium3DTileFeature
            } else {
                try { h.silhouetteSize = 0; } catch (_) {} // Cesium Model — chỉ tắt viền
            }
        };

        const clearTilesetHighlight = () => {
            if (highlightedFeatureRef.current) {
                resetHighlight(highlightedFeatureRef.current);
                highlightedFeatureRef.current = null;
                viewer.scene.requestRender();
            }
            if (highlightLabelEntityRef.current) {
                viewer.entities.remove(highlightLabelEntityRef.current);
                highlightLabelEntityRef.current = null;
            }
        };

        const findTreeByFeatureId = (featureId: string) =>
            treesRef.current.find(t => t.name === featureId || t.tree_mapping === featureId || t.id === featureId);

        handler.setInputAction((click: any) => {
            const pickedObject = viewer.scene.pick(click.position);

            // Case 1: Entity click (billboard/model entity)
            if (Cesium.defined(pickedObject) && pickedObject.id) {
                const entity = pickedObject.id;
                const treeId = (entity as any)._treeId;
                if (treeId) {
                    const tree = treesRef.current.find(t => t.id === treeId);
                    if (tree) {
                        if (onEntityClickRef.current) onEntityClickRef.current(tree);
                        setPopupData({ screenX: click.position.x, screenY: click.position.y, tree });
                    }
                }
            }
            // Case 2: Tileset feature click - tileset CÓ batch table (Cesium3DTileFeature)
            else if (pickedObject instanceof Cesium.Cesium3DTileFeature) {
                const feature = pickedObject;
                const featureId = feature.getProperty('id');

                // Fallback: nếu không có batch table property 'id', lấy từ tile.header.extras
                let resolvedId = featureId;
                if (!resolvedId) {
                    const tile2 = (feature as any).content?.tile ?? (feature as any).content?._tile;
                    const tileHeader2 = tile2?.header ?? (tile2 as any)?._header;
                    resolvedId = tileHeader2?.extras?.id ?? tile2?.extras?.id;
                }

                console.log('[TreeMap Click] Case2 - Cesium3DTileFeature:', {
                    featureId,
                    resolvedId,
                    pickedObject,
                });

                const tree = resolvedId ? findTreeByFeatureId(resolvedId) : undefined;
                console.log('[TreeMap Click] Case2 - tree found:', tree);

                if (highlightedFeatureRef.current && highlightedFeatureRef.current !== feature) {
                    resetHighlight(highlightedFeatureRef.current);
                }
                feature.color = Cesium.Color.CYAN.withAlpha(0.8);
                highlightedFeatureRef.current = feature;
                viewer.scene.requestRender();

                if (tree) {
                    if (onEntityClickRef.current) onEntityClickRef.current(tree);
                    setPopupData({ screenX: click.position.x, screenY: click.position.y, tree });
                }
            }
            // Case 3: Tileset click - tileset KHÔNG có batch table (per-tile GLB với extras)
            else if (Cesium.defined(pickedObject) && pickedObject?.primitive instanceof Cesium.Cesium3DTileset) {
                const content = pickedObject.content;

                // Lấy extras.id từ tile metadata
                // Cesium lưu toàn bộ tile JSON (bao gồm extras) trong tile.header
                const tile = content?.tile ?? (content as any)?._tile;
                const tileHeader = tile?.header ?? (tile as any)?._header;
                const extrasId: string | undefined =
                    tileHeader?.extras?.id ??
                    tile?.extras?.id;

                console.log('[TreeMap Click] Case3 - Cesium3DTileset primitive:', {
                    pickedObject,
                    content,
                    tile,
                    tileHeader,
                    extrasId,
                    featuresLength: content?.featuresLength,
                });

                // Resolve tree info trước để có displayName
                const tree3 = extrasId ? findTreeByFeatureId(extrasId) : undefined;
                const stub = extrasId ? { id: extrasId, name: extrasId } : null;
                const resolvedTree = tree3 ?? stub;
                const displayName = (tree3 as any)?.tree_code || (tree3 as any)?.nameObject || extrasId || '';

                // ── Highlight: viền đỏ qua silhouette của Cesium Model ──
                const model = (content as any)._model ?? (content as any).model;
                console.log('[TreeMap Click] Case3 - model:', model, 'tree3:', tree3, 'extrasId:', extrasId);

                // Clear previous highlight và label — chỉ xoá đối tượng trước, không reset toàn bộ
                if (highlightedFeatureRef.current) {
                    resetHighlight(highlightedFeatureRef.current);
                    highlightedFeatureRef.current = null;
                }
                if (highlightLabelEntityRef.current) {
                    viewer.entities.remove(highlightLabelEntityRef.current);
                    highlightLabelEntityRef.current = null;
                }

                if (model) {
                    // Viền đỏ, không tô màu model
                    model.silhouetteColor = Cesium.Color.RED;
                    model.silhouetteSize = 4;
                    highlightedFeatureRef.current = model;
                    viewer.scene.requestRender();
                }

                // ── Label nổi phía trên đối tượng (giống 2D billboard selected) ──
                const pickedPosition = viewer.scene.pickPosition(click.position);
                if (displayName && Cesium.defined(pickedPosition)) {
                    const labelEntity = viewer.entities.add({
                        position: pickedPosition,
                        label: {
                            text: displayName,
                            font: 'bold 12px sans-serif',
                            fillColor: Cesium.Color.WHITE,
                            outlineColor: Cesium.Color.BLACK,
                            outlineWidth: 2,
                            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                            pixelOffset: new Cesium.Cartesian2(0, -20),
                            disableDepthTestDistance: Number.POSITIVE_INFINITY,
                            showBackground: true,
                            backgroundColor: Cesium.Color.fromCssColorString('#FF6B00').withAlpha(0.9),
                            backgroundPadding: new Cesium.Cartesian2(7, 4),
                        }
                    });
                    highlightLabelEntityRef.current = labelEntity;
                }

                if (resolvedTree) {
                    if (onEntityClickRef.current) onEntityClickRef.current(resolvedTree as any);
                }
            }
            // Case 4: Click background - clear selection
            else {
                setPopupData(null);
                clearTilesetHighlight();
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        clickHandlerRef.current = handler;

        return () => {
            if (clickHandlerRef.current) {
                clickHandlerRef.current.destroy();
                clickHandlerRef.current = null;
            }
            // Destroy animation/timeline widgets before viewer
            if (animWidgetRef.current && !animWidgetRef.current.isDestroyed()) {
                const c = animWidgetRef.current.container;
                animWidgetRef.current.destroy();
                animWidgetRef.current = null;
                c?.parentNode?.removeChild(c);
            }
            if (tlWidgetRef.current && !tlWidgetRef.current.isDestroyed()) {
                const c = tlWidgetRef.current.container;
                tlWidgetRef.current.destroy();
                tlWidgetRef.current = null;
                c?.parentNode?.removeChild(c);
            }
            if (viewerRef.current && !viewerRef.current.isDestroyed()) {
                try {
                    viewerRef.current.entities.removeAll();
                    viewerRef.current.scene.primitives.removeAll();
                    viewerRef.current.destroy()
                } catch (error) {
                    console.warn("Cesium destroy cleanup warning:", error)
                } finally {
                    viewerRef.current = null
                }
            }
        }
    }, [])

    // === EFFECT 2: FlyTo và highlight entity ===
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer || !selectedTreeId) return

        const selectedTree = trees.find(t => t.id === selectedTreeId)
        if (!selectedTree || !selectedTree.geometry?.coordinates) return

        // Xử lý tọa độ an toàn cho cả Polygon và Point
        const isPolygon = Array.isArray(selectedTree.geometry.coordinates[0]);
        
        let flyLon, flyLat;
        if (isPolygon) {
            // Kiểm tra xem nó lồng 2 lớp [[lon, lat]] hay 3 lớp [[[lon, lat]]] chuẩn GeoJSON
            const firstPoint = Array.isArray(selectedTree.geometry.coordinates[0][0]) 
                ? selectedTree.geometry.coordinates[0][0] 
                : selectedTree.geometry.coordinates[0];
            flyLon = firstPoint[0];
            flyLat = firstPoint[1];
        } else {
            flyLon = selectedTree.geometry.coordinates[0];
            flyLat = selectedTree.geometry.coordinates[1];
        }

        // Nếu đang zoom gần hơn mức mặc định (height < 500m) thì giữ nguyên độ cao, chỉ di chuyển ngang
        const currentHeight = viewer.camera.positionCartographic.height;
        const TARGET_HEIGHT = 500;
        const destHeight = currentHeight < TARGET_HEIGHT ? currentHeight : TARGET_HEIGHT;

        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(flyLon, flyLat, destHeight),
            duration: 1.0,
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(-90),
                roll: 0
            }
        })
    }, [selectedTreeId, trees])

    // === EFFECT 3: Cập nhật entities ===
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return

        let isActive = true;

        const totalDirectories = filterOptions?.directories?.length ?? 0;
        const selectedDirectories = filters?.idDirectories?.length ?? 0;
        const hasDirectoryFilter = selectedDirectories > 0 && selectedDirectories < totalDirectories;

        const hasActiveFilter = !!(
            filters?.projectId || filters?.roadId || filters?.area_code || hasDirectoryFilter
        )

        viewer.entities.removeAll()
        setPopupData(null);
        // Xóa label entity đã lưu riêng (nếu có) — entities.removeAll() đã xóa rồi, chỉ reset ref
        highlightLabelEntityRef.current = null;

        if (tilesetRef.current) {
            viewer.scene.primitives.remove(tilesetRef.current)
            tilesetRef.current = null
        }

        if (highlightedFeatureRef.current) {
            highlightedFeatureRef.current = null
        }

        // Helper: resolve 2D image URL with species fallback
        const resolve2dImage = (t: any): string => {

            return t?.species_default_2d?.default_2d || DEFAULT_2D_IMAGE;
        };

        // Helper: resolve 3D model URL with species fallback
        const resolve3dModelUrl = (t: any): string | undefined => {
            return t.model3d_url || t.species_default_model_3d_url || DEFAULT_OBJECT_3D.modelUrl;
        };

        // Helper: resolve 3D properties (tree-specific > species default > global default)
        const resolve3dProps = (t: any) => {
            if (t.object3D) return t.object3D;
            if (t.species_default_3d_properties) return parseSpecies3DProps(t.species_default_3d_properties);
            return DEFAULT_OBJECT_3D;
        };

        // Helper: add a polygon entity
        const addPolygonEntity = (t: any, isSelected: boolean, highlightColor: Cesium.Color) => {
            const positions = t.geometry.coordinates.map((coord: number[]) => Cesium.Cartesian3.fromDegrees(coord[0], coord[1]));
            const fillColor = Cesium.Color.fromCssColorString(t.propertiesGeojson?.fill || '#5c8b50');
            const strokeColor = Cesium.Color.fromCssColorString(t.propertiesGeojson?.stroke || '#5c8b50');

            const entity = viewer.entities.add({
                polygon: {
                    hierarchy: new Cesium.PolygonHierarchy(positions),
                    material: isSelected ? highlightColor.withAlpha(0.6) : fillColor.withAlpha(t.propertiesGeojson?.fillOpacity || 0.3),
                    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                },
                polyline: {
                    positions: positions,
                    width: t.propertiesGeojson?.strokeWidth ? parseInt(t.propertiesGeojson.strokeWidth) : 2,
                    material: isSelected ? highlightColor : strokeColor,
                    clampToGround: true,
                },
                name: t.properties?.nameObject || t.id,
                description: `Tree: ${t.tree_code || t.id}<br/>Species: ${t.species_name || 'N/A'}`,
            });
            (entity as any)._treeId = t.id;
            return entity;
        };

        // Helper: add a 2D billboard entity
        const addBillboardEntity = (t: any, lon: number, lat: number, isSelected: boolean) => {
            const entity = viewer.entities.add({
                position: Cesium.Cartesian3.fromDegrees(lon, lat),
                billboard: {
                    image: resolve2dImage(t),
                    width: isSelected ? 44 : 32,
                    height: isSelected ? 44 : 32,
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    color: Cesium.Color.WHITE,
                    // Đẩy icon lên trên ring 8px để 2 thứ không chồng nhau
                    pixelOffset: new Cesium.Cartesian2(0, isSelected ? -8 : 0),
                },
                label: isSelected ? {
                    text: t.tree_code || t.nameObject || '',
                    font: 'bold 12px sans-serif',
                    fillColor: Cesium.Color.WHITE,
                    outlineColor: Cesium.Color.BLACK,
                    outlineWidth: 2,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                    // Đẩy lên phía trên icon (icon 44px + 8px offset + 4px gap)
                    pixelOffset: new Cesium.Cartesian2(0, -64),
                    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    showBackground: true,
                    backgroundColor: Cesium.Color.fromCssColorString('#FF6B00').withAlpha(0.9),
                    backgroundPadding: new Cesium.Cartesian2(7, 4),
                } : undefined,
                name: t.properties?.nameObject || t.id,
                description: `Tree: ${t.tree_code || t.id}<br/>Species: ${t.species_name || 'N/A'}`,
            });
            (entity as any)._treeId = t.id;
            return entity;
        };

        // Helper: add a 3D model entity
        const addModelEntity = (t: any, lon: number, lat: number, isSelected: boolean) => {
            const obj3D = resolve3dProps(t);
            const modelUrl = resolve3dModelUrl(t);
            const position = Cesium.Cartesian3.fromDegrees(lon, lat, obj3D.elevation || 0);
            const hpr = new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(obj3D.bearing || 0), 0, 0);

            const entity = viewer.entities.add({
                position,
                orientation: Cesium.Transforms.headingPitchRollQuaternion(position, hpr) as any,
                model: {
                    uri: modelUrl,
                    scale: obj3D.scale || 1,
                    heightReference: (obj3D.elevation || 0) > 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
                    color: isSelected ? Cesium.Color.CYAN.withAlpha(0.8) : undefined,
                    silhouetteColor: isSelected ? Cesium.Color.RED : undefined,
                    silhouetteSize: isSelected ? 5.0 : 0,
                },
                name: t.properties?.nameObject || t.id,
                description: `Tree: ${t.tree_code || t.id}<br/>Species: ${t.species_name || 'N/A'}`,
            });
            (entity as any)._treeId = t.id;
            return entity;
        };

        if (!is3D) {
            // === Case 1: 2D Mode — always show billboards ===
            trees.forEach((t: any) => {
                if (!t.geometry?.coordinates) return;
                const isPolygon = Array.isArray(t.geometry.coordinates[0]);
                const isSelected = selectedTreeId === t.id;

                if (isPolygon) {
                    addPolygonEntity(t, isSelected, Cesium.Color.YELLOW);
                } else {
                    addBillboardEntity(t, t.geometry.coordinates[0], t.geometry.coordinates[1], isSelected);
                }
            });

        } else if (hasActiveFilter) {
            // === Case 2: 3D Mode WITH Filters — zoom-based 2D/3D switch ===
            // Track billboard and model entity pairs for zoom toggling
            const entityPairs: { billboard: Cesium.Entity; model: Cesium.Entity }[] = [];

            trees.forEach((t: any) => {
                if (!t.geometry?.coordinates) return;
                const isPolygon = Array.isArray(t.geometry.coordinates[0]);
                const isSelected = selectedTreeId === t.id;

                if (isPolygon) {
                    addPolygonEntity(t, isSelected, Cesium.Color.CYAN);
                } else {
                    const lon = t.geometry.coordinates[0];
                    const lat = t.geometry.coordinates[1];
                    const billboard = addBillboardEntity(t, lon, lat, isSelected);
                    const model = addModelEntity(t, lon, lat, isSelected);
                    entityPairs.push({ billboard, model });
                }
            });

            // Zoom-based toggle: show billboards when far, models when close
            const updateVisibility = () => {
                if (!viewerRef.current) return;
                const height = viewerRef.current.camera.positionCartographic.height;
                const showModels = height <= ZOOM_3D_THRESHOLD;
                entityPairs.forEach(({ billboard, model }) => {
                    if (billboard.billboard) billboard.billboard.show = new Cesium.ConstantProperty(!showModels) as any;
                    if (model.model) model.model.show = new Cesium.ConstantProperty(showModels) as any;
                });
            };

            // Initial visibility
            updateVisibility();

            // Listen for camera changes
            const removeListener = viewer.camera.changed.addEventListener(updateVisibility);
            // Sensitivity for change event
            viewer.camera.percentageChanged = 0.1;

            return () => {
                isActive = false;
                removeListener();
            };

        } else {
            // === Case 3: 3D Mode WITHOUT Filters (Show All) ===
            try {
                Cesium.Cesium3DTileset.fromUrl(Geo_Tree_Tileset)
                    .then((tileset) => {
                        if (!isActive) return;
                        viewer.scene.primitives.add(tileset)
                        tilesetRef.current = tileset
                    })
            } catch (error) {
                console.error('Error creating 3D tileset:', error)
            }
            return () => { isActive = false; }
        }
    }, [trees, is3D, filters, selectedTreeId])

    // === EFFECT: Tạo/hủy animation & timeline widgets theo chế độ 3D ===
    // Dùng Cesium API tạo widget động thay vì CSS display toggle (tránh crash canAnimate RAF)
    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;

        if (is3D) {
            // Tạo Animation widget
            if (!animWidgetRef.current) {
                const animDiv = document.createElement('div');
                animDiv.style.cssText = 'position:absolute;bottom:0;left:0;width:169px;height:112px;z-index:10;';
                viewer.container.appendChild(animDiv);
                const animViewModel = new Cesium.AnimationViewModel(viewer.clockViewModel);
                animWidgetRef.current = new Cesium.Animation(animDiv, animViewModel);
            }
            // Tạo Timeline widget
            if (!tlWidgetRef.current) {
                const tlDiv = document.createElement('div');
                tlDiv.style.cssText = 'position:absolute;bottom:0;left:169px;right:0;height:28px;z-index:10;';
                viewer.container.appendChild(tlDiv);
                tlWidgetRef.current = new Cesium.Timeline(tlDiv, viewer.clock);
            }
        } else {
            // Hủy Animation widget
            if (animWidgetRef.current && !animWidgetRef.current.isDestroyed()) {
                const c = animWidgetRef.current.container;
                animWidgetRef.current.destroy();
                animWidgetRef.current = null;
                c?.parentNode?.removeChild(c);
            }
            // Hủy Timeline widget
            if (tlWidgetRef.current && !tlWidgetRef.current.isDestroyed()) {
                const c = tlWidgetRef.current.container;
                tlWidgetRef.current.destroy();
                tlWidgetRef.current = null;
                c?.parentNode?.removeChild(c);
            }
        }
    }, [is3D]);

    const handleClearContext = () => {
        const allIds = filterOptions?.directories?.map((d: any) => d.id) || [];
        clearFilters(allIds);
    };

    const switchBasemap = useCallback((key: BasemapKey) => {
        const viewer = viewerRef.current
        if (!viewer) return
        const base = viewer.imageryLayers.get(0)
        if (base) viewer.imageryLayers.remove(base)
        viewer.imageryLayers.addImageryProvider(CESIUM_BASEMAPS[key].createProvider(), 0)
        setCurrentBasemap(key)
        setBasemapMenuOpen(false)
    }, [])

    const handleZoomIn = useCallback(() => {
        viewerRef.current?.camera.zoomIn(300)
    }, [])

    const handleZoomOut = useCallback(() => {
        viewerRef.current?.camera.zoomOut(300)
    }, [])

    // Đếm số cây có toạ độ hợp lệ
    const visiblePointCount = useMemo(
        () => trees.filter(t => {
            const coords = t.geometry?.coordinates
            if (!coords) return false
            if (Array.isArray(coords[0])) return true
            return Number.isFinite(coords[0]) && Number.isFinite(coords[1])
        }).length,
        [trees],
    )

    // Lấy vị trí GPS
    const handleLocate = useCallback(() => {
        if (!navigator.geolocation) { toast.error('Trình duyệt không hỗ trợ định vị'); return }
        setLocating(true)
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const { latitude, longitude } = pos.coords
                const viewer = viewerRef.current
                if (viewer) {
                    viewer.camera.flyTo({
                        destination: Cesium.Cartesian3.fromDegrees(longitude, latitude, 500),
                        duration: 1.2,
                    })
                }
                setLocating(false)
            },
            (err) => { toast.error(`Không lấy được vị trí: ${err.message}`); setLocating(false) },
            { enableHighAccuracy: true, timeout: 10_000 },
        )
    }, [])

    const [shareCopied, setShareCopied] = useState(false)

    // Sync camera state → URL address bar in real-time (debounced)
    const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const is3DRef = useRef(is3D)
    useEffect(() => { is3DRef.current = is3D }, [is3D])
    const selectedTreeIdRef = useRef(selectedTreeId)
    useEffect(() => { selectedTreeIdRef.current = selectedTreeId }, [selectedTreeId])

    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return

        const syncUrlFromCamera = () => {
            if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
            syncTimerRef.current = setTimeout(() => {
                const v = viewerRef.current
                if (!v) return
                const carto = v.camera.positionCartographic
                const url = new URL(window.location.href)
                url.searchParams.set('lng', Cesium.Math.toDegrees(carto.longitude).toFixed(6))
                url.searchParams.set('lat', Cesium.Math.toDegrees(carto.latitude).toFixed(6))
                url.searchParams.set('h', String(Math.round(carto.height)))
                url.searchParams.set('heading', Cesium.Math.toDegrees(v.camera.heading).toFixed(1))
                url.searchParams.set('pitch', Cesium.Math.toDegrees(v.camera.pitch).toFixed(1))
                url.searchParams.set('mode', is3DRef.current ? '3d' : '2d')
                if (selectedTreeIdRef.current) {
                    url.searchParams.set('treeId', selectedTreeIdRef.current)
                } else {
                    url.searchParams.delete('treeId')
                }
                window.history.replaceState(null, '', url.toString())
            }, 300)
        }

        const removeListener = viewer.camera.changed.addEventListener(syncUrlFromCamera)
        viewer.camera.percentageChanged = 0.01

        // Initial sync
        syncUrlFromCamera()

        return () => {
            removeListener()
            if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
        }
    }, [])

    // Also sync when selectedTreeId or is3D changes (camera might not move)
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        const carto = viewer.camera.positionCartographic
        const url = new URL(window.location.href)
        url.searchParams.set('lng', Cesium.Math.toDegrees(carto.longitude).toFixed(6))
        url.searchParams.set('lat', Cesium.Math.toDegrees(carto.latitude).toFixed(6))
        url.searchParams.set('h', String(Math.round(carto.height)))
        url.searchParams.set('heading', Cesium.Math.toDegrees(viewer.camera.heading).toFixed(1))
        url.searchParams.set('pitch', Cesium.Math.toDegrees(viewer.camera.pitch).toFixed(1))
        url.searchParams.set('mode', is3D ? '3d' : '2d')
        if (selectedTreeId) {
            url.searchParams.set('treeId', selectedTreeId)
        } else {
            url.searchParams.delete('treeId')
        }
        window.history.replaceState(null, '', url.toString())
    }, [selectedTreeId, is3D])

    const handleShareMap = useCallback(() => {
        navigator.clipboard.writeText(window.location.href).then(() => {
            setShareCopied(true)
            toast.success('Đã sao chép link bản đồ!')
            setTimeout(() => setShareCopied(false), 2000)
        }).catch(() => {
            toast.error('Không thể sao chép link')
        })
    }, [])

    // Restore camera from shared link params on first load (fallback: nếu viewer chưa ready khi mount)
    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer || !initialViewState || initialViewApplied.current) return
        initialViewApplied.current = true

        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(
                initialViewState.lng,
                initialViewState.lat,
                initialViewState.height,
            ),
            orientation: {
                heading: Cesium.Math.toRadians(initialViewState.heading),
                pitch: Cesium.Math.toRadians(initialViewState.pitch),
                roll: 0,
            },
            duration: 1.5,
        })
    }, [initialViewState])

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

    const showOverlays = !hideFiltersOverlay && !!setFilter && !!filterOptions

    return (
        <Box sx={{
            position: 'relative', height: '100%', width: '100%',
            '& .cesium-viewer-bottom': { display: 'none' },
            '& .cesium-credit-overlay': { display: 'none' },
            '& .cesium-credit-logoContainer': { display: 'none' },
            '& .cesium-viewer-toolbar': { display: 'none' },
            '& .cesium-widget-credits': { display: 'none' },

        }}>
            <div ref={ref} style={{ height: '100%', width: '100%', position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            {showOverlays && (
                <Box sx={{ position: 'absolute', top: 16, left: 16, zIndex: 10, display: 'flex', flexWrap: 'wrap', gap: 1.5, maxWidth: 'calc(100% - 150px)' }}>
                    {/* ... Component Select Box của bạn được giữ nguyên ... */}
                </Box>
            )}

            {/* Pill trạng thái góc trên-trái */}
            {visiblePointCount > 0 && (
                <Box sx={{
                    position: 'absolute', top: 12, left: 12, zIndex: 20,
                    display: 'flex', alignItems: 'center', gap: 1,
                    bgcolor: 'white', borderRadius: '8px', border: '1px solid #e5e7eb',
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                    px: 1.5, py: 0.75, fontSize: '0.8rem', color: '#374151',
                }}>
                    <span>{visiblePointCount} cây</span>
                </Box>
            )}

            {/* Top-right controls: basemap dropdown + locate + 2D/3D toggle */}
            <Box sx={{ position: 'absolute', top: 12, right: 12, zIndex: 20, display: 'flex', alignItems: 'center', gap: 1 }}>

                {/* Basemap Dropdown */}
                <Box ref={basemapMenuRef} sx={{ position: 'relative' }}>
                    <Button
                        onClick={() => setBasemapMenuOpen(v => !v)}
                        startIcon={<LayersIcon sx={{ fontSize: 16 }} />}
                        endIcon={
                            <KeyboardArrowDownIcon sx={{
                                fontSize: 16,
                                transition: 'transform 0.15s',
                                transform: basemapMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                            }} />
                        }
                        sx={{
                            bgcolor: 'white', color: '#374151', textTransform: 'none',
                            fontWeight: 500, fontSize: '0.813rem',
                            border: '1px solid #e5e7eb', borderRadius: '8px',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                            px: 1.5, py: 0, minWidth: 0, height: 36,
                            '&:hover': { bgcolor: '#f9fafb' },
                        }}
                    >
                        {CESIUM_BASEMAPS[currentBasemap].name}
                    </Button>
                    {basemapMenuOpen && (
                        <Box sx={{
                            position: 'absolute', top: 'calc(100% + 4px)', right: 0, zIndex: 20,
                            bgcolor: 'white', border: '1px solid #e5e7eb',
                            borderRadius: '8px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                            overflow: 'hidden', minWidth: 200,
                        }}>
                            {BASEMAP_ORDER.map(key => (
                                <Box
                                    key={key}
                                    onClick={() => switchBasemap(key)}
                                    sx={{
                                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                        px: 2, py: 1, cursor: 'pointer', fontSize: '0.813rem',
                                        color: currentBasemap === key ? '#2563eb' : '#374151',
                                        fontWeight: currentBasemap === key ? 600 : 400,
                                        bgcolor: 'transparent',
                                        '&:hover': { bgcolor: currentBasemap === key ? '#eff6ff' : '#f9fafb' },
                                    }}
                                >
                                    <span>{CESIUM_BASEMAPS[key].name}</span>
                                    {currentBasemap === key && <CheckIcon sx={{ fontSize: 16, color: '#2563eb' }} />}
                                </Box>
                            ))}
                        </Box>
                    )}
                </Box>

                {/* GPS Locate button */}
                <Tooltip title={locating ? 'Đang lấy vị trí...' : 'Lấy vị trí GPS hiện tại'}>
                    <IconButton
                        onClick={handleLocate} disabled={locating}
                        sx={{
                            bgcolor: 'white', color: '#374151', border: '1px solid #e5e7eb', borderRadius: '8px',
                            width: 36, height: 36, boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                            '&:hover': { bgcolor: '#f9fafb' },
                        }}
                    >
                        {locating
                            ? <Box sx={{ width: 16, height: 16, border: '2px solid #2563eb', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', '@keyframes spin': { to: { transform: 'rotate(360deg)' } } }} />
                            : <GpsFixedIcon sx={{ fontSize: 18 }} />}
                    </IconButton>
                </Tooltip>

                {/* Share Map Link */}
                <Tooltip title={shareCopied ? 'Đã sao chép!' : 'Chia sẻ vị trí bản đồ'}>
                    <IconButton
                        onClick={handleShareMap}
                        sx={{
                            bgcolor: shareCopied ? '#dcfce7' : 'white',
                            color: shareCopied ? '#16a34a' : '#374151',
                            border: '1px solid',
                            borderColor: shareCopied ? '#86efac' : '#e5e7eb',
                            borderRadius: '8px',
                            width: 36, height: 36,
                            boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                            transition: 'all 0.2s',
                            '&:hover': { bgcolor: shareCopied ? '#bbf7d0' : '#f9fafb' },
                        }}
                    >
                        {shareCopied
                            ? <ContentCopyIcon sx={{ fontSize: 18 }} />
                            : <ShareIcon sx={{ fontSize: 18 }} />}
                    </IconButton>
                </Tooltip>

                {/* 2D / 3D Toggle */}
                <Box sx={{
                    display: 'inline-flex', overflow: 'hidden', borderRadius: '8px',
                    border: '1px solid #e5e7eb', bgcolor: 'white', height: 36,
                    boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                }}>
                    <TreeMapSegBtn active={!is3D} onClick={() => { setIs3D(false); switchBasemap('GOOGLE'); }}>
                        <MapOutlinedIcon sx={{ fontSize: 16 }} /> 2D
                    </TreeMapSegBtn>
                    <TreeMapSegBtn active={is3D} onClick={() => { setIs3D(true); switchBasemap('GOOGLE_SATELLITE'); }} leftBorder>
                        <PublicIcon sx={{ fontSize: 16 }} /> 3D
                    </TreeMapSegBtn>
                </Box>

            </Box>

            {/* Right-side zoom controls — positioned below top controls */}
            <Box sx={{
                position: 'absolute', top: 60, right: 12, zIndex: 20,
                display: 'flex', flexDirection: 'column', gap: 0,
                bgcolor: 'white', borderRadius: '8px',
                boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                border: '1px solid #e5e7eb', overflow: 'hidden',
            }}>
                <Tooltip title="Phóng to" arrow placement="left">
                    <IconButton
                        onClick={handleZoomIn}
                        sx={{ width: 36, height: 36, color: '#374151', borderRadius: 0, '&:hover': { bgcolor: '#f9fafb' } }}
                    >
                        <AddIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                </Tooltip>
                <Box sx={{ height: '1px', bgcolor: '#e5e7eb' }} />
                <Tooltip title="Thu nhỏ" arrow placement="left">
                    <IconButton
                        onClick={handleZoomOut}
                        sx={{ width: 36, height: 36, color: '#374151', borderRadius: 0, '&:hover': { bgcolor: '#f9fafb' } }}
                    >
                        <RemoveIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                </Tooltip>
            </Box>
            {/* Action popup on tree click */}
            {/* {enableActionPopup && popupData && (
                <Paper
                    sx={{
                        position: 'absolute',
                        left: popupData.screenX + 10,
                        top: popupData.screenY - 10,
                        zIndex: 1000,
                        p: 1.5,
                        minWidth: 180,
                        maxWidth: 260,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                        borderRadius: 2,
                    }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <Typography variant="subtitle2" noWrap>
                        {popupData.tree.tree_code || popupData.tree.properties?.nameObject || popupData.tree.id}
                    </Typography>
                    {popupData.tree.species_name && (
                        <Typography variant="caption" color="text.secondary" display="block" noWrap>
                            {popupData.tree.species_name}
                        </Typography>
                    )}
                    {popupData.tree.route_name && (
                        <Typography variant="caption" color="text.secondary" display="block" noWrap>
                            {popupData.tree.route_name}
                        </Typography>
                    )}
                    <Box display="flex" gap={0.5} mt={1}>
                        <Button
                            size="small" variant="contained" color="error"
                            sx={{ textTransform: 'none', fontSize: '0.7rem', py: 0.25, px: 1 }}
                            onClick={() => {
                                const tmName = popupData.tree.treeMappingName || '';
                                setPopupData(null);
                                router.push(`/incidents/create?tree_mapping=${encodeURIComponent(tmName)}`);
                            }}
                        >
                            Sự cố
                        </Button>
                        <Button
                            size="small" variant="contained" color="primary"
                            sx={{ textTransform: 'none', fontSize: '0.7rem', py: 0.25, px: 1 }}
                            onClick={() => {
                                const tmName = popupData.tree.treeMappingName || '';
                                setPopupData(null);
                                router.push(`/inspections/create?tree_mapping=${encodeURIComponent(tmName)}`);
                            }}
                        >
                            Kiểm tra
                        </Button>
                    </Box>
                </Paper>
            )} */}
        </Box>
    )
}

/** Segmented button — giống SegButton trong StreetlightMap của geo-lights-web */
function TreeMapSegBtn({
    active, onClick, children, leftBorder,
}: { active: boolean; onClick: () => void; children: React.ReactNode; leftBorder?: boolean }) {
    return (
        <Box
            component="button" type="button" onClick={onClick}
            sx={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 0.5,
                px: 1.5, height: 36, border: 0,
                borderLeft: leftBorder ? '1px solid #e5e7eb' : 0,
                bgcolor: active ? '#2563eb' : 'white',
                color: active ? 'white' : '#374151',
                fontSize: '0.813rem', fontWeight: 600, cursor: 'pointer', textTransform: 'none',
                '&:hover': { bgcolor: active ? '#1d4ed8' : '#f9fafb' },
            }}
        >
            {children}
        </Box>
    )
}