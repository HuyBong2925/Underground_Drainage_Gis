'use client'

import { useEffect, useRef, useState } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { useRouter } from 'next/navigation'

import { FilterState, useTreeStore } from '../../lib/store/TreeContext'

const DEFAULT_2D_IMAGE = "/appConfig_data/geolights/streetlight-icon.svg";
const ZOOM_3D_THRESHOLD = 2000; // meters — below this show 3D models, above show 2D billboards
const Geo_Lights_Tileset = process.env.NEXT_PUBLIC_GEO_LIGHTS_TILESET_URL || "";

/** Parse species default_3d_properties JSON string safely */
function parseSpecies3DProps(raw: any): { scale: number; bearing: number; elevation: number } {
    const defaults = { scale: 1.0, bearing: 0.0, elevation: 0.0 };
    if (!raw) return defaults;
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return { ...defaults, ...parsed };
    } catch { return defaults; }
}

function firstNonEmpty(...values: any[]): string | undefined {
    return values.find((value) => typeof value === 'string' && value.trim().length > 0)?.trim();
}

function createModelOrientation(position: Cesium.Cartesian3, bearing: number, offsetDegrees = 0) {
    const heading = Cesium.Math.toRadians((Number(bearing) || 0) + offsetDegrees);
    return new Cesium.ConstantProperty(
        Cesium.Transforms.headingPitchRollQuaternion(
            position,
            new Cesium.HeadingPitchRoll(heading, 0, 0)
        )
    );
}

function destroyCesiumViewer(viewer: Cesium.Viewer | null) {
    if (!viewer || viewer.isDestroyed()) return;

    try {
        const widget = (viewer as any)._cesiumWidget;
        if (widget && !widget.isDestroyed?.()) {
            widget.useDefaultRenderLoop = false;
            widget._allowDataSourcesToSuspendAnimation = false;
            widget._canAnimateUpdateCallback = () => {};
        }
        viewer.clock.shouldAnimate = false;
        viewer.trackedEntity = undefined;
        viewer.selectedEntity = undefined;
        viewer.entities.removeAll();
        viewer.scene.primitives.removeAll();
        viewer.destroy();
    } catch (error) {
        if ((error as any)?.message?.includes('This object was destroyed')) return;
        console.warn("Cesium destroy cleanup warning:", error);
    }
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
}

export default function TreeMap({ trees, filterOptions, selectedTreeId, onEntityClick, hideFiltersOverlay, enableActionPopup }: TreeMapProps) {
    const { filters, setFilter, clearFilters } = useTreeStore()
    const router = useRouter()

    const ref = useRef<HTMLDivElement>(null)
    const viewerRef = useRef<Cesium.Viewer | null>(null)
    const [is3D, setIs3D] = useState(false)
    const tilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
    const clickHandlerRef = useRef<Cesium.ScreenSpaceEventHandler | null>(null);
    const highlightedFeatureRef = useRef<any>(null);
    const highlightLabelEntityRef = useRef<Cesium.Entity | null>(null);

    // Popup state for map-to-form interaction
    const [popupData, setPopupData] = useState<{ screenX: number; screenY: number; tree: any } | null>(null);

    const treesRef = useRef(trees);
    const onEntityClickRef = useRef(onEntityClick);

    useEffect(() => { treesRef.current = trees; }, [trees]);
    useEffect(() => { onEntityClickRef.current = onEntityClick; }, [onEntityClick]);

    // === EFFECT 1: Khởi tạo viewer ===
    useEffect(() => {
        if (!ref.current || viewerRef.current) return

        ;(window as any).CESIUM_BASE_URL = '/cesium'
        Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN!

        const providerViewModels = (Cesium as any).createDefaultImageryProviderViewModels();
        const googleMapsModel = providerViewModels.find((item: any) => item.name === "Google Maps Roadmap");

        const viewer = new Cesium.Viewer(ref.current, {
            baseLayerPicker: true, geocoder: false,
            homeButton: false, sceneModePicker: false, navigationHelpButton: false,
            animation: false, timeline: false, fullscreenButton: false, vrButton: false,
            infoBox: false, 
            selectionIndicator: false,
            selectedImageryProviderViewModel: googleMapsModel
        })

        viewerRef.current = viewer

        viewer.camera.setView({
            destination: Cesium.Cartesian3.fromDegrees(
                parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068'),
                parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471'),
                parseFloat(process.env.NEXT_PUBLIC_MAP_CAMERA_HEIGHT ?? '1500')
            )
        })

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
            destroyCesiumViewer(viewerRef.current);
            viewerRef.current = null;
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

        // Helper: resolve 2D image URL — rely on backend-enriched species_default_2d
        const resolve2dImage = (t: any): string =>
            t?.species_default_2d?.default_2d || t?.image_2d_url || DEFAULT_2D_IMAGE;

        // Helper: resolve 3D model URL with species fallback
        const resolve3dModelUrl = (t: any): string | undefined => {
            return firstNonEmpty(
                t?.model3d_url,
                t?.object3D?.model_3d_file,
                t?.species_default_model_3d_url,
                t?.species_default_2d?.default_model_3d_url
            );
        };

        // Helper: resolve 3D properties (tree-specific > species default > global default)
        const resolve3dProps = (t: any) => {
            const object3DProps = parseSpecies3DProps(t?.object3D);
            const mappingProps = parseSpecies3DProps(t?.model3d_properties);
            if (t?.object3D || t?.model3d_properties) return { ...object3DProps, ...mappingProps };
            if (t.species_default_3d_properties) return parseSpecies3DProps(t.species_default_3d_properties);
            return { scale: 1.0, bearing: 0.0, elevation: 0.0 };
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
                description: `Đèn: ${t.tree_code || t.id}<br/>Loại đèn: ${t.species_name || t.light_type_name || 'N/A'}`,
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
                description: `Đèn: ${t.tree_code || t.id}<br/>Loại đèn: ${t.species_name || t.light_type_name || 'N/A'}`,
            });
            (entity as any)._treeId = t.id;
            return entity;
        };

        const addStreetlightFallbackEntity = (t: any, lon: number, lat: number, isSelected: boolean) => {
            const obj3D = resolve3dProps(t);
            const poleHeight = Math.max(5, 6 * (obj3D.scale || 1));
            const position = Cesium.Cartesian3.fromDegrees(lon, lat, (obj3D.elevation || 0) + poleHeight / 2);
            const lampOffsetHeading = Cesium.Math.toRadians((Number(obj3D.bearing) || 0) + 180);
            const lampDistance = 0.45 * (obj3D.scale || 1);
            const lampLon = lon + Math.sin(lampOffsetHeading) * lampDistance * 0.00001;
            const lampLat = lat + Math.cos(lampOffsetHeading) * lampDistance * 0.00001;
            const entity = viewer.entities.add({
                position,
                orientation: createModelOrientation(position, obj3D.bearing, 180) as any,
                cylinder: {
                    length: poleHeight,
                    topRadius: 0.055,
                    bottomRadius: 0.075,
                    material: isSelected ? Cesium.Color.CYAN.withAlpha(0.9) : Cesium.Color.fromCssColorString('#4b5563'),
                    heightReference: (obj3D.elevation || 0) > 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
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
                    pixelOffset: new Cesium.Cartesian2(0, -44),
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    showBackground: true,
                    backgroundColor: Cesium.Color.fromCssColorString('#FF6B00').withAlpha(0.9),
                    backgroundPadding: new Cesium.Cartesian2(7, 4),
                } : undefined,
                name: t.properties?.nameObject || t.id,
                description: `Đèn: ${t.tree_code || t.id}<br/>Loại đèn: ${t.species_name || t.light_type_name || 'N/A'}`,
            });
            const lampEntity = viewer.entities.add({
                position: Cesium.Cartesian3.fromDegrees(lampLon, lampLat, (obj3D.elevation || 0) + poleHeight + 0.35),
                ellipsoid: {
                    radii: new Cesium.Cartesian3(0.35, 0.35, 0.18),
                    material: Cesium.Color.fromCssColorString('#facc15').withAlpha(0.95),
                    heightReference: (obj3D.elevation || 0) > 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
                },
                point: {
                    pixelSize: isSelected ? 15 : 10,
                    color: Cesium.Color.fromCssColorString('#fde68a'),
                    outlineColor: Cesium.Color.fromCssColorString('#f59e0b'),
                    outlineWidth: 2,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                },
            });
            (entity as any)._treeId = t.id;
            (lampEntity as any)._treeId = t.id;
            (entity as any)._extraEntities = [lampEntity];
            return entity;
        };

        // Helper: add a 3D model entity
        const addModelEntity = (t: any, lon: number, lat: number, isSelected: boolean) => {
            const obj3D = resolve3dProps(t);
            const modelUrl = resolve3dModelUrl(t);
            if (!modelUrl) return addStreetlightFallbackEntity(t, lon, lat, isSelected);
            const position = Cesium.Cartesian3.fromDegrees(lon, lat, obj3D.elevation || 0);

            const entity = viewer.entities.add({
                position,
                orientation: createModelOrientation(position, obj3D.bearing, 180) as any,
                model: {
                    uri: modelUrl,
                    scale: obj3D.scale || 1,
                    heightReference: (obj3D.elevation || 0) > 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
                    color: isSelected ? Cesium.Color.CYAN.withAlpha(0.8) : undefined,
                    silhouetteColor: isSelected ? Cesium.Color.RED : undefined,
                    silhouetteSize: isSelected ? 5.0 : 0,
                },
                name: t.properties?.nameObject || t.id,
                description: `Đèn: ${t.tree_code || t.id}<br/>Loại đèn: ${t.species_name || t.light_type_name || 'N/A'}`,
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
            const entityPairs: { billboard: Cesium.Entity; model: Cesium.Entity; tree?: any }[] = [];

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
                    entityPairs.push({ billboard, model, tree: t });
                }
            });

            // Zoom-based toggle: show billboards when far, models when close
            const updateVisibility = () => {
                if (!viewerRef.current) return;
                const height = viewerRef.current.camera.positionCartographic.height;
                const showModelsGlobal = height <= ZOOM_3D_THRESHOLD;

                entityPairs.forEach(({ billboard, model, tree }) => {
                    const isSingleLamp = (tree.species_name || tree.light_type_name || '').toLowerCase().includes('đèn đơn');
                    const showModels = showModelsGlobal || isSingleLamp;

                    if (billboard.billboard) billboard.billboard.show = new Cesium.ConstantProperty(!showModels) as any;
                    if (model.model) model.model.show = new Cesium.ConstantProperty(showModels) as any;
                    if (model.cylinder) model.cylinder.show = new Cesium.ConstantProperty(showModels) as any;
                    ((model as any)._extraEntities || []).forEach((extra: Cesium.Entity) => { extra.show = showModels; });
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

            // Shared helper: render individual model entities with zoom-based toggle
            const renderIndividualModels = () => {
                const entityPairs: { billboard: Cesium.Entity; model: Cesium.Entity; tree: any }[] = [];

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
                        entityPairs.push({ billboard, model, tree: t });
                    }
                });

                const updateVisibility = () => {
                    if (!viewerRef.current) return;
                    const height = viewerRef.current.camera.positionCartographic.height;
                    const showModelsGlobal = height <= ZOOM_3D_THRESHOLD;

                    entityPairs.forEach(({ billboard, model, tree }) => {
                        const isSingleLamp = (tree.species_name || tree.light_type_name || '').toLowerCase().includes('đèn đơn');
                        const showModels = showModelsGlobal || isSingleLamp;

                        if (billboard.billboard) billboard.billboard.show = new Cesium.ConstantProperty(!showModels) as any;
                        if (model.model) model.model.show = new Cesium.ConstantProperty(showModels) as any;
                        if (model.cylinder) model.cylinder.show = new Cesium.ConstantProperty(showModels) as any;
                        ((model as any)._extraEntities || []).forEach((extra: Cesium.Entity) => { extra.show = showModels; });
                    });
                };

                updateVisibility();
                const removeListener = viewer.camera.changed.addEventListener(updateVisibility);
                viewer.camera.percentageChanged = 0.1;
                return removeListener;
            };

            if (Geo_Lights_Tileset) {
                // Try pre-baked tileset; fall back to individual models on error
                Cesium.Cesium3DTileset.fromUrl(Geo_Lights_Tileset)
                    .then((tileset) => {
                        if (!isActive) return;
                        viewer.scene.primitives.add(tileset);
                        tilesetRef.current = tileset;
                    })
                    .catch(() => {
                        if (!isActive) return;
                        renderIndividualModels();
                    });
                return () => { isActive = false; };
            }

            // No tileset URL — render individual models directly
            const removeListener = renderIndividualModels();
            return () => {
                isActive = false;
                removeListener();
            };
        }
    }, [trees, is3D, filters, selectedTreeId])

    const handleClearContext = () => {
        const allIds = filterOptions?.directories?.map((d: any) => d.id) || [];
        clearFilters(allIds);
    };

    const showOverlays = !hideFiltersOverlay && !!setFilter && !!filterOptions

    return (
        <Box sx={{ position: 'relative', height: '100%', width: '100%' }}>
            <div ref={ref} style={{ height: '100%', width: '100%', minHeight: 600, position: 'relative' }} />
            {showOverlays && (
                <Box sx={{ position: 'absolute', top: 16, left: 16, zIndex: 10, display: 'flex', flexWrap: 'wrap', gap: 1.5, maxWidth: 'calc(100% - 150px)' }}>
                    {/* ... Component Select Box của bạn được giữ nguyên ... */}
                </Box>
            )}
            <Box sx={{ position: 'absolute', bottom: 16, right: 16, zIndex: 10 }}>
                <Button variant="contained" size="small" onClick={() => setIs3D(prev => !prev)}
                    sx={{
                        textTransform: 'none', fontWeight: 600, fontSize: '0.9rem', bgcolor: 'white', color: is3D ? '#1a73e8' : '#3c4043',
                        borderRadius: '8px', boxShadow: '0 1px 4px rgba(0,0,0,0.2)', '&:hover': { bgcolor: '#f8f9fa' },
                        width: 30, height: 30, minWidth: 0, p: 0,
                    }}
                >
                    {is3D ? '3D' : '2D'}
                </Button>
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
