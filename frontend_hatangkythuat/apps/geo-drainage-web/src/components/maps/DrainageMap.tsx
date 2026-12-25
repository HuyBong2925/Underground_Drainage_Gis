'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Paper from '@mui/material/Paper'
import Slider from '@mui/material/Slider'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import LayersIcon from '@mui/icons-material/Layers'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import CheckIcon from '@mui/icons-material/Check'
import GpsFixedIcon from '@mui/icons-material/GpsFixed'
import MapOutlinedIcon from '@mui/icons-material/MapOutlined'
import PublicIcon from '@mui/icons-material/Public'
import ShareIcon from '@mui/icons-material/Share'
import ExploreIcon from '@mui/icons-material/Explore'
import { DEFAULT_OBJECT_3D } from '@/lib/mocks/drainageMock'
import { useRouter } from 'next/navigation'
import { drainageApi, resolveAttachmentUrl } from '@/lib/services/api'
import { undergroundApi } from '@/lib/services/undergroundApi'
import { CESIUM_BASEMAPS, BASEMAP_ORDER, DEFAULT_BASEMAP, type BasemapKey } from '@/lib/cesiumBasemaps'
import { useUndergroundStore } from '@/lib/store/DrainageContext'
import { parseBoundaryGeometry } from '@/utils/boundaryGeojson'
import { addSovereigntyLabels } from '@/lib/cesiumSovereigntyLabels'
import { resolvePolygonFillOpacity } from '@/lib/mapStyleUtils'
import { safeColor } from '@/lib/cesiumColorUtils'
import { resetCameraToNorth } from '@/lib/cesiumCameraUtils'

    ; (window as any).CESIUM_BASE_URL = '/cesium'
Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN!
const Geo_Tree_Tileset = process.env.NEXT_PUBLIC_GEO_TREE_TILESET_URL!

const DEFAULT_2D_IMAGE = process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!;
const ZOOM_3D_THRESHOLD = 2000; // meters — below this show 3D models, above show 2D billboards
// Bản đồ 2D: khoảng cách camera-điểm (m) mà icon 2D biến mất hẳn khi zoom xa, chỉ còn lại
// các đường thẳng (LineString) — khớp với mốc scaleByDistance đã co nhỏ icon xuống thấp nhất,
// để icon co nhỏ dần liên tục rồi biến mất đúng lúc (thay vì bị kẹp ở scale nhỏ nhất từ sớm
// rồi mãi sau đó mới biến mất).
const ICON_DISAPPEAR_DISTANCE_2D = 5000;

// Icon vòng tròn xanh dùng cho biểu tượng cluster (gộp nhiều điểm gần nhau khi thu nhỏ bản đồ)
const CLUSTER_ICON_DATA_URL =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">
            <circle cx="20" cy="20" r="18" fill="#5270f6" stroke="#ffffff" stroke-width="2" fill-opacity="0.9" />
        </svg>`
    );

function setCesiumTimeWidgetsVisible(viewer: Cesium.Viewer, visible: boolean) {
    const display = visible ? '' : 'none';
    const animationContainer = viewer.animation?.container as HTMLElement | undefined;
    const timelineContainer = viewer.timeline?.container as HTMLElement | undefined;

    if (animationContainer) animationContainer.style.display = display;
    if (timelineContainer) timelineContainer.style.display = display;
}

// Chuyển chuỗi màu CSS (từ spec/DB, có thể sai định dạng) sang Cesium.Color — dùng fallback
// nếu lỗi thay vì để Cesium.Color.fromCssColorString throw và làm hỏng cả vòng lặp vẽ asset.
// Nhớ trạng thái translucency đã áp dụng gần nhất cho từng viewer — camera.changed bắn liên tục
// (percentageChanged=0.01) khi đang zoom, nếu tính toán lại NearFarScalar/gán thuộc tính mỗi lần
// dù không có gì đổi sẽ gây tốn công vô ích và làm zoom giật. Chỉ áp dụng lại khi thực sự đổi.
const lastTranslucencyState = new WeakMap<Cesium.Viewer, { isUnderground: boolean; alphaPercent: number }>();

function applyGlobeTranslucency(viewer: Cesium.Viewer, showUnderground: boolean, alphaPercent: number) {
    viewer.scene.globe.translucency.enabled = showUnderground;
    if (showUnderground) {
        const isUnderground = viewer.scene.cameraUnderground || viewer.camera.positionCartographic.height < 0;
        const last = lastTranslucencyState.get(viewer);
        if (last && last.isUnderground === isUnderground && last.alphaPercent === alphaPercent) {
            return;
        }
        lastTranslucencyState.set(viewer, { isUnderground, alphaPercent });

        const a = alphaPercent / 100.0;

        // Đặt màu nền ngầm là màu tối để làm nền tương phản nổi bật đường ống ngầm và chặn bầu trời sao
        viewer.scene.globe.undergroundColor = Cesium.Color.fromCssColorString('#111827');

        if (isUnderground) {
            // Khi camera ở dưới mặt đất: cho phép nhìn xuyên qua cả 2 phía để thấy các công trình bên trên/bên cạnh
            viewer.scene.globe.translucency.frontFaceAlpha = a;
            viewer.scene.globe.translucency.backFaceAlpha = a;
            viewer.scene.globe.translucency.frontFaceAlphaByDistance = undefined;
            viewer.scene.globe.translucency.backFaceAlphaByDistance = undefined;
        } else {
            // Khi camera ở trên mặt đất:
            viewer.scene.globe.translucency.frontFaceAlpha = a;
            viewer.scene.globe.translucency.backFaceAlpha = 1.0; // Mặt sau đục hoàn toàn để chặn nhìn xuyên qua quả địa cầu

            // Ở khoảng cách gần (< 2000m), giữ độ mờ bằng đúng mức alpha cấu hình để luôn thấy rõ ảnh vệ tinh mặt đất
            // Ở khoảng cách xa (> 8000m), chuyển mặt đất thành đục hoàn toàn để hiển thị quả địa cầu tự nhiên
            viewer.scene.globe.translucency.frontFaceAlphaByDistance = new Cesium.NearFarScalar(
                2000.0,
                a,
                8000.0,
                1.0
            );
            viewer.scene.globe.translucency.backFaceAlphaByDistance = undefined;
        }
    }
}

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

interface DrainageMapProps {
    assets: any[];
    filterOptions?: {
        projects: any[];
        roads: any[];
        regions: any[];
        directories: any[];
        catchmentZones?: any[];
        drainageSubzones?: any[];
    };
    selectedAssetId?: string | null;
    onEntityClick?: (asset: any) => void;
    hideFiltersOverlay?: boolean;
    enableActionPopup?: boolean;
    initialViewState?: MapViewState | null;
    initialIs3D?: boolean;
    initialUnderground?: boolean;
    /** Vị trí camera mặc định khi không có initialViewState (chưa chọn vật thể nào trên URL) */
    defaultCenter?: { lat: number; lng: number };
}

export default function DrainageMap({ assets, filterOptions, selectedAssetId, onEntityClick, hideFiltersOverlay, enableActionPopup, initialViewState, initialIs3D, initialUnderground, defaultCenter }: DrainageMapProps) {
    const { filters } = useUndergroundStore()
    const ref = useRef<HTMLDivElement>(null)
    const viewerRef = useRef<Cesium.Viewer | null>(null)
    const [is3D, setIs3D] = useState(initialIs3D ?? false)
    const [showUnderground3D, setShowUnderground3D] = useState(initialUnderground ?? false)
    const [groundAlpha, setGroundAlpha] = useState(60)
    const [specMap, setSpecMap] = useState<Record<string, any>>({})
    const [terrainProvider, setTerrainProvider] = useState<Cesium.TerrainProvider | null>(null)
    const [benchmarkElevation, setBenchmarkElevation] = useState<number>(0.0);
    const [terrainProfileMap, setTerrainProfileMap] = useState<Record<string, { lon: number; lat: number; ground: number }[]>>({});
    const [terrainSamplingReady, setTerrainSamplingReady] = useState(false);
    const prevTerrainProfileMapRef = useRef<Record<string, { lon: number; lat: number; ground: number }[]>>({});
    const [showAllCatchments, setShowAllCatchments] = useState(false)
    const [showAllSubzones, setShowAllSubzones] = useState(false)
    const [boundaryMenuOpen, setBoundaryMenuOpen] = useState(false)
    const boundaryMenuRef = useRef<HTMLDivElement>(null)
    const prevShowAllCatchmentsRef = useRef<boolean>(false);
    const prevShowAllSubzonesRef = useRef<boolean>(false);
    const tilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
    const originalTerrainRef = useRef<Cesium.TerrainProvider | null>(null);
    const clickHandlerRef = useRef<Cesium.ScreenSpaceEventHandler | null>(null);
    const highlightedFeatureRef = useRef<any>(null);
    const highlightLabelEntityRef = useRef<Cesium.Entity | null>(null);
    const hoverLabelEntityRef = useRef<Cesium.Entity | null>(null);
    const hoveredLineEntityRef = useRef<Cesium.Entity | null>(null);

    const [currentBasemap, setCurrentBasemap] = useState<BasemapKey>(DEFAULT_BASEMAP)
    const [basemapMenuOpen, setBasemapMenuOpen] = useState(false)
    const basemapMenuRef = useRef<HTMLDivElement>(null)
    const [locating, setLocating] = useState(false)

    const assetsRef = useRef(assets);
    const onEntityClickRef = useRef(onEntityClick);
    const selectedAssetIdRef = useRef(selectedAssetId);
    const is3DRef = useRef(is3D);
    const showUnderground3DRef = useRef(showUnderground3D);
    const groundAlphaRef = useRef(groundAlpha);
    const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const prevIs3DRef = useRef<boolean>(is3D);
    const prevShowUndergroundRef = useRef<boolean>(showUnderground3D);
    const prevAssetsRef = useRef<any[]>(assets);
    const prevSpecMapRef = useRef<Record<string, any>>(specMap);
    const prevHasActiveFilterRef = useRef<boolean>(false);
    const prevTerrainProviderRef = useRef<Cesium.TerrainProvider | null>(null);
    const entityPairsRef = useRef<{ billboard: Cesium.Entity; model: Cesium.Entity }[]>([]);
    // DataSource riêng cho billboard tài sản (icon 2D) — cho phép Cesium tự gộp
    // (cluster) các điểm gần nhau thành 1 vòng tròn có số đếm khi thu nhỏ bản đồ,
    // tránh các icon chồng/dính sát nhau. Model 3D và polygon/polyline vẫn nằm ở
    // viewer.entities như cũ (không cần cluster vì chỉ hiện khi zoom gần).
    const clusterDataSourceRef = useRef<Cesium.CustomDataSource | null>(null);

    const zoomToAsset = useCallback((asset: any) => {
        const viewer = viewerRef.current;
        if (!viewer || !asset?.geometry?.coordinates) return;

        const geomType: string = asset.geometry?.type || '';

        // Thu thập tất cả điểm [lon, lat] của geometry để lấy bounding box,
        // tránh chỉ bay tới đỉnh đầu tiên (khiến asset dạng đường/vùng bị lệch khỏi khung hình).
        const points: number[][] = [];
        const collect = (coords: any) => {
            if (!Array.isArray(coords)) return;
            if (typeof coords[0] === 'number') {
                points.push(coords as number[]);
                return;
            }
            coords.forEach(collect);
        };
        collect(asset.geometry.coordinates);

        if (points.length === 0) return;

        let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
        for (const [lon, lat] of points) {
            if (!isFinite(lon) || !isFinite(lat)) continue;
            if (lon < minLon) minLon = lon;
            if (lon > maxLon) maxLon = lon;
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
        }
        if (!isFinite(minLon) || !isFinite(minLat)) return;

        const flyLon = (minLon + maxLon) / 2;
        const flyLat = (minLat + maxLat) / 2;

        const BASE_HEIGHT = is3D ? 45 : 75;
        let extentHeight = BASE_HEIGHT;
        if (geomType !== 'Point') {
            // Quy đổi gần đúng độ rộng geometry (độ) sang mét, đủ cao để thấy toàn bộ asset.
            const latSpanMeters = (maxLat - minLat) * 111320;
            const lonSpanMeters = (maxLon - minLon) * 111320 * Math.cos(Cesium.Math.toRadians(flyLat));
            const spanMeters = Math.max(latSpanMeters, lonSpanMeters);
            extentHeight = Math.max(BASE_HEIGHT, spanMeters * 1.5);
        }

        // `flyTo` với `destination` đặt camera ĐỨNG TẠI điểm đó — ở pitch -90° (nhìn thẳng
        // xuống, chế độ 2D) thì tài sản vẫn nằm giữa khung hình, nhưng ở pitch -45° (chế độ 3D,
        // nhìn xiên) tài sản sẽ nằm dưới/sau camera nên bị lệch khỏi khung hình. Dùng
        // `flyToBoundingSphere` để Cesium tự tính vị trí camera lùi lại theo offset
        // heading/pitch/range, giữ tài sản luôn ở giữa khung hình bất kể góc nhìn.
        const center = Cesium.Cartesian3.fromDegrees(flyLon, flyLat, 0);
        const boundingSphere = new Cesium.BoundingSphere(center, extentHeight);

        viewer.camera.flyToBoundingSphere(boundingSphere, {
            duration: 1.0,
            offset: new Cesium.HeadingPitchRange(
                Cesium.Math.toRadians(0),
                is3D ? Cesium.Math.toRadians(-45) : Cesium.Math.toRadians(-90),
                extentHeight
            )
        });
    }, [is3D]);

    const zoomToAssetRef = useRef(zoomToAsset);
    useEffect(() => {
        zoomToAssetRef.current = zoomToAsset;
    }, [zoomToAsset]);

    useEffect(() => { assetsRef.current = assets; }, [assets]);
    useEffect(() => { onEntityClickRef.current = onEntityClick; }, [onEntityClick]);
    useEffect(() => { selectedAssetIdRef.current = selectedAssetId; }, [selectedAssetId]);
    useEffect(() => { is3DRef.current = is3D; }, [is3D]);
    useEffect(() => { showUnderground3DRef.current = showUnderground3D; }, [showUnderground3D]);
    useEffect(() => { groundAlphaRef.current = groundAlpha; }, [groundAlpha]);

    useEffect(() => {
        if (!ref.current) return

        if (viewerRef.current) {
            try {
                if (!viewerRef.current.isDestroyed()) {
                    viewerRef.current.destroy()
                }
            } catch (e) {
                console.warn("Cesium destroy cleanup warning on mount:", e)
            }
            viewerRef.current = null
            setTerrainProvider(null)
        }

        ref.current.innerHTML = ''

        const viewer = new Cesium.Viewer(ref.current, {
            baseLayerPicker: false, geocoder: false,
            homeButton: false, sceneModePicker: false, navigationHelpButton: false,
            animation: true, timeline: true, fullscreenButton: false, vrButton: false,
            infoBox: false,
            selectionIndicator: false,
        })

        const creditContainer = viewer.cesiumWidget.creditContainer as HTMLElement
        if (creditContainer) creditContainer.style.display = 'none'

        setCesiumTimeWidgetsVisible(viewer, false)

        const base = viewer.imageryLayers.get(0)
        if (base) viewer.imageryLayers.remove(base)
        viewer.imageryLayers.addImageryProvider(CESIUM_BASEMAPS[DEFAULT_BASEMAP].createProvider(), 0)

        viewerRef.current = viewer
        setTerrainProvider(viewer.terrainProvider)

        // Bật cluster cho các billboard tài sản: khi thu nhỏ, nhiều điểm gần nhau
        // trên màn hình sẽ gộp lại thành 1 vòng tròn hiển thị số lượng thay vì
        // chồng/dính sát nhau; khi zoom gần đủ mức, cluster tự tách lại thành từng icon.
        const clusterDataSource = new Cesium.CustomDataSource('asset-billboards')
        clusterDataSource.clustering.enabled = true
        // pixelRange nhỏ hơn -> các icon phải gần nhau hơn trên màn hình mới gộp thành
        // số lượng, nghĩa là phải zoom xa hơn nữa mới chuyển sang hiển thị số lượng.
        clusterDataSource.clustering.pixelRange = 15
        clusterDataSource.clustering.minimumClusterSize = 5
        clusterDataSource.clustering.clusterEvent.addEventListener((clusteredEntities, cluster) => {
            cluster.label.show = true
            cluster.label.text = String(clusteredEntities.length)
            cluster.label.font = 'bold 14px sans-serif'
            cluster.label.fillColor = Cesium.Color.WHITE
            cluster.label.style = Cesium.LabelStyle.FILL
            cluster.label.verticalOrigin = Cesium.VerticalOrigin.CENTER
            cluster.label.horizontalOrigin = Cesium.HorizontalOrigin.CENTER
            cluster.billboard.show = true
            cluster.billboard.image = CLUSTER_ICON_DATA_URL
            cluster.billboard.width = 40
            cluster.billboard.height = 40
            cluster.billboard.verticalOrigin = Cesium.VerticalOrigin.CENTER
            cluster.billboard.disableDepthTestDistance = Number.POSITIVE_INFINITY
        })
        viewer.dataSources.add(clusterDataSource)
        clusterDataSourceRef.current = clusterDataSource

        // Cesium mặc định zoomFactor=5 — mỗi nấc cuộn chuột đổi khoảng cách camera theo hệ số
        // nhân rất lớn, khiến chỉ cuộn nhẹ cũng zoom rất mạnh. Giảm xuống để cuộn mượt hơn.
        viewer.scene.screenSpaceCameraController.zoomFactor = 1.2
        // inertiaZoom mặc định ~0.8 khiến camera "trôi" tiếp sau khi ngừng cuộn, dễ tạo cảm giác
        // giật/lố khi cuộn nhiều nấc liên tiếp — giảm xuống để camera dừng dứt khoát hơn.
        viewer.scene.screenSpaceCameraController.inertiaZoom = 0.4
        // Tránh camera zoom quá gần khiến xuất hiện z-fighting/giật hình ở khoảng cách cực nhỏ.
        viewer.scene.screenSpaceCameraController.minimumZoomDistance = 1.0

        if (initialViewState) {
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
        } else {
            viewer.camera.setView({
                destination: Cesium.Cartesian3.fromDegrees(
                    defaultCenter?.lng ?? parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068'),
                    defaultCenter?.lat ?? parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471'),
                    parseFloat(process.env.NEXT_PUBLIC_MAP_CAMERA_HEIGHT ?? '1500')
                )
            })
        }

        const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

        const resetHighlight = (h: any) => {
            if (!h) return;
            if (typeof h.getProperty === 'function') {
                h.color = Cesium.Color.WHITE;
            } else {
                try { h.silhouetteSize = 0; } catch (_) { }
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

        const findAssetByFeatureId = (featureId: string) => {
            if (!featureId) return undefined;
            return assetsRef.current.find(t =>
                t.id === featureId ||
                t.gis_id === featureId ||
                t.asset_code === featureId ||
                t.frappe_name === featureId ||
                t.asset_name === featureId ||
                t.name === featureId ||
                t.nameObject === featureId ||
                t.tree_mapping === featureId
            );
        };

        handler.setInputAction((click: any) => {
            const pickedObjects = viewer.scene.drillPick(click.position);

            let pickedAssetEntity: Cesium.Entity | undefined;
            let pickedTileFeature: any | undefined;
            let pickedTilesetPrimitive: any | undefined;

            for (const picked of pickedObjects) {
                // Bỏ qua nhãn nổi highlight
                if (picked.id && picked.id === highlightLabelEntityRef.current) {
                    continue;
                }
                if (picked.id && (picked.id as any)._assetId) {
                    pickedAssetEntity = picked.id;
                    break;
                }
                if (picked instanceof Cesium.Cesium3DTileFeature) {
                    pickedTileFeature = picked;
                    break;
                }
                if (picked && picked.primitive instanceof Cesium.Cesium3DTileset) {
                    pickedTilesetPrimitive = picked;
                    break;
                }
            }

            if (pickedAssetEntity) {
                const assetId = (pickedAssetEntity as any)._assetId;
                const asset = assetsRef.current.find(t => t.id === assetId);
                if (asset) {
                    if (onEntityClickRef.current) onEntityClickRef.current(asset);
                    if (selectedAssetIdRef.current === asset.id) {
                        zoomToAssetRef.current(asset);
                    }
                }
            }
            else if (pickedTileFeature) {
                const feature = pickedTileFeature;
                const featureId = feature.getProperty('id');

                let resolvedId = featureId;
                if (!resolvedId) {
                    const tile2 = (feature as any).content?.tile ?? (feature as any).content?._tile;
                    const tileHeader2 = tile2?.header ?? (tile2 as any)?._header;
                    resolvedId = tileHeader2?.extras?.id ?? tile2?.extras?.id;
                }

                const asset = resolvedId ? findAssetByFeatureId(resolvedId) : undefined;

                if (highlightedFeatureRef.current && highlightedFeatureRef.current !== feature) {
                    resetHighlight(highlightedFeatureRef.current);
                }
                feature.color = Cesium.Color.CYAN.withAlpha(0.8);
                highlightedFeatureRef.current = feature;
                viewer.scene.requestRender();

                if (asset) {
                    if (onEntityClickRef.current) onEntityClickRef.current(asset);
                    if (selectedAssetIdRef.current === asset.id) {
                        zoomToAssetRef.current(asset);
                    }
                }
            }
            else if (pickedTilesetPrimitive) {
                const content = pickedTilesetPrimitive.content;
                const tile = content?.tile ?? (content as any)?._tile;
                const tileHeader = tile?.header ?? (tile as any)?._header;
                const extrasId: string | undefined = tileHeader?.extras?.id ?? tile?.extras?.id;

                const asset3 = extrasId ? findAssetByFeatureId(extrasId) : undefined;
                const stub = extrasId ? { id: extrasId, name: extrasId } : null;
                const resolvedAsset = asset3 ?? stub;
                const displayName = (asset3 as any)?.asset_code || (asset3 as any)?.nameObject || extrasId || '';

                const model = (content as any)._model ?? (content as any).model;

                if (highlightedFeatureRef.current) {
                    resetHighlight(highlightedFeatureRef.current);
                    highlightedFeatureRef.current = null;
                }
                if (highlightLabelEntityRef.current) {
                    viewer.entities.remove(highlightLabelEntityRef.current);
                    highlightLabelEntityRef.current = null;
                }

                if (model) {
                    model.silhouetteColor = Cesium.Color.RED;
                    model.silhouetteSize = 4;
                    highlightedFeatureRef.current = model;
                    viewer.scene.requestRender();
                }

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

                if (resolvedAsset) {
                    if (onEntityClickRef.current) onEntityClickRef.current(resolvedAsset as any);
                    if (selectedAssetIdRef.current === resolvedAsset.id) {
                        zoomToAssetRef.current(resolvedAsset);
                    }
                } else if (Cesium.defined(pickedPosition)) {
                    const carto = Cesium.Cartographic.fromCartesian(pickedPosition);
                    const destHeight = is3DRef.current ? 45 : 75;
                    viewer.camera.flyTo({
                        destination: Cesium.Cartesian3.fromDegrees(
                            Cesium.Math.toDegrees(carto.longitude),
                            Cesium.Math.toDegrees(carto.latitude),
                            destHeight
                        ),
                        duration: 1.0,
                        orientation: {
                            heading: Cesium.Math.toRadians(0),
                            pitch: is3DRef.current ? Cesium.Math.toRadians(-45) : Cesium.Math.toRadians(-90),
                            roll: 0
                        }
                    });
                }
            }
            else {
                clearTilesetHighlight();
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        const getAssetDisplayName = (asset: any) =>
            asset?.asset_name || asset?.asset_code || asset?.nameObject || asset?.name || '';

        const clearHoverLabel = () => {
            if (hoverLabelEntityRef.current) {
                viewer.entities.remove(hoverLabelEntityRef.current);
                hoverLabelEntityRef.current = null;
            }
        };

        const HOVER_LINE_COLOR = Cesium.Color.ORANGE;

        // Đường ống/đường thoát nước (polyline, polylineVolume) đổi màu khi rê chuột tới,
        // trả lại đúng màu cũ (hoặc màu highlight nếu đang được chọn) khi rê đi chỗ khác.
        const restoreLineHoverStyle = (entity: Cesium.Entity | null) => {
            if (!entity) return;
            const style = (entity as any)._originalStyle;
            if (!style) return;
            const isSelected = (entity as any)._assetId === selectedAssetIdRef.current;
            const color = isSelected ? style.highlightColor : style.material;
            if (style.type === 'pipe' && entity.polylineVolume) {
                (entity.polylineVolume.material as any) = color;
            } else if (style.type === 'polyline' && entity.polyline) {
                (entity.polyline.material as any) = color;
                (entity.polyline.width as any) = isSelected ? style.width + 3 : style.width;
            }
        };

        const applyLineHoverStyle = (entity: Cesium.Entity) => {
            const style = (entity as any)._originalStyle;
            if (!style) return;
            if (style.type === 'pipe' && entity.polylineVolume) {
                (entity.polylineVolume.material as any) = HOVER_LINE_COLOR;
            } else if (style.type === 'polyline' && entity.polyline) {
                (entity.polyline.material as any) = HOVER_LINE_COLOR;
                (entity.polyline.width as any) = style.width + 3;
            }
        };

        handler.setInputAction((movement: any) => {
            const picked = viewer.scene.pick(movement.endPosition);

            const pickedLineEntity =
                picked &&
                    picked.id instanceof Cesium.Entity &&
                    (picked.id as any)._originalStyle &&
                    ((picked.id as any)._originalStyle.type === 'pipe' || (picked.id as any)._originalStyle.type === 'polyline')
                    ? (picked.id as Cesium.Entity)
                    : null;

            if (hoveredLineEntityRef.current !== pickedLineEntity) {
                restoreLineHoverStyle(hoveredLineEntityRef.current);
                if (pickedLineEntity) applyLineHoverStyle(pickedLineEntity);
                hoveredLineEntityRef.current = pickedLineEntity;
            }

            let displayName = '';

            if (picked && picked.id && (picked.id as any)._assetId) {
                const asset = assetsRef.current.find(t => t.id === (picked.id as any)._assetId);
                displayName = getAssetDisplayName(asset);
            } else if (picked instanceof Cesium.Cesium3DTileFeature) {
                const featureId = picked.getProperty('id');
                let resolvedId = featureId;
                if (!resolvedId) {
                    const tile2 = (picked as any).content?.tile ?? (picked as any).content?._tile;
                    const tileHeader2 = tile2?.header ?? (tile2 as any)?._header;
                    resolvedId = tileHeader2?.extras?.id ?? tile2?.extras?.id;
                }
                const asset = resolvedId ? findAssetByFeatureId(resolvedId) : undefined;
                displayName = asset ? getAssetDisplayName(asset) : (resolvedId || '');
            } else if (picked && picked.primitive instanceof Cesium.Cesium3DTileset) {
                const content = picked.content;
                const tile = content?.tile ?? (content as any)?._tile;
                const tileHeader = tile?.header ?? (tile as any)?._header;
                const extrasId: string | undefined = tileHeader?.extras?.id ?? tile?.extras?.id;
                const asset = extrasId ? findAssetByFeatureId(extrasId) : undefined;
                displayName = asset ? getAssetDisplayName(asset) : (extrasId || '');
            }

            viewer.scene.canvas.style.cursor = displayName ? 'pointer' : '';

            if (!displayName) {
                clearHoverLabel();
                return;
            }

            const hoverPosition = viewer.scene.pickPosition(movement.endPosition);
            if (!Cesium.defined(hoverPosition)) {
                clearHoverLabel();
                return;
            }

            if (hoverLabelEntityRef.current) {
                hoverLabelEntityRef.current.position = new Cesium.ConstantPositionProperty(hoverPosition);
                if (hoverLabelEntityRef.current.label) {
                    (hoverLabelEntityRef.current.label.text as any) = displayName;
                }
            } else {
                hoverLabelEntityRef.current = viewer.entities.add({
                    position: hoverPosition,
                    label: {
                        text: displayName,
                        font: 'bold 12px sans-serif',
                        fillColor: Cesium.Color.WHITE,
                        outlineColor: Cesium.Color.BLACK,
                        outlineWidth: 2,
                        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                        pixelOffset: new Cesium.Cartesian2(0, -16),
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                        showBackground: true,
                        backgroundColor: Cesium.Color.fromCssColorString('#1976d2').withAlpha(0.9),
                        backgroundPadding: new Cesium.Cartesian2(6, 3),
                    }
                });
            }
        }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

        clickHandlerRef.current = handler;

        return () => {
            if (clickHandlerRef.current) {
                clickHandlerRef.current.destroy();
                clickHandlerRef.current = null;
            }
            hoverLabelEntityRef.current = null;
            hoveredLineEntityRef.current = null;
            if (viewerRef.current) {
                try {
                    if ((viewerRef.current as any)._cesiumWidget) {
                        (viewerRef.current as any)._cesiumWidget._canAnimateUpdateCallback = () => { };
                    }
                    viewerRef.current.entities.removeAll();
                    viewerRef.current.scene.primitives.removeAll();
                    if (!viewerRef.current.isDestroyed()) {
                        viewerRef.current.destroy()
                    }
                } catch (error) {
                    console.warn("Cesium destroy cleanup warning:", error)
                } finally {
                    viewerRef.current = null
                    clusterDataSourceRef.current = null
                }
            }
            if (ref.current) {
                ref.current.innerHTML = ''
            }
        }
    }, [])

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
                if (showUnderground3DRef.current) {
                    url.searchParams.set('underground', '1')
                } else {
                    url.searchParams.delete('underground')
                }
                if (selectedAssetIdRef.current) {
                    url.searchParams.set('assetId', selectedAssetIdRef.current)
                } else {
                    url.searchParams.delete('assetId')
                }
                window.history.replaceState(null, '', url.toString())
            }, 300)
        }
        const removeListener = viewer.camera.changed.addEventListener(syncUrlFromCamera)
        viewer.camera.percentageChanged = 0.01
        syncUrlFromCamera()
        return () => {
            removeListener()
            if (syncTimerRef.current) clearTimeout(syncTimerRef.current)
        }
    }, [])

    useEffect(() => {
        const viewer = viewerRef.current
        if (!viewer) return
        setCesiumTimeWidgetsVisible(viewer, is3D)
        // Bản đồ 2D: bỏ gom nhóm số lượng — icon tự nhỏ dần rồi biến mất khi zoom xa
        // (xem distanceDisplayCondition trong addBillboardEntity), không cần cluster nữa.
        if (clusterDataSourceRef.current) {
            clusterDataSourceRef.current.clustering.enabled = is3D
        }
    }, [is3D])

    useEffect(() => {
        const url = new URL(window.location.href)
        if (showUnderground3D) {
            url.searchParams.set('underground', '1')
        } else {
            url.searchParams.delete('underground')
        }
        window.history.replaceState(null, '', url.toString())
    }, [showUnderground3D])

    useEffect(() => {
        if (!selectedAssetId) return;
        const selectedAsset = assetsRef.current.find(t => t.id === selectedAssetId);
        if (selectedAsset) {
            zoomToAssetRef.current(selectedAsset);
        }
        // Chỉ bay camera khi selectedAssetId thực sự đổi — không re-fly mỗi khi
        // `assets` được fetch lại (reference mới) hoặc khi toggle 2D/3D đổi `zoomToAsset`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedAssetId]);

    useEffect(() => {
        let isActive = true;
        Promise.all([
            drainageApi.getAssetSpecs(),
            undergroundApi.getAssetSpecs('WATER_SUPPLY').catch(err => {
                console.error("Failed to load water supply specs, fallback to empty array:", err);
                return [];
            }),
            undergroundApi.getAssetSpecs('ELECTRIC_CABLE').catch(err => {
                console.error("Failed to load electric cable specs, fallback to empty array:", err);
                return [];
            }),
            undergroundApi.getAssetSpecs('TELECOM_CABLE').catch(err => {
                console.error("Failed to load telecom cable specs, fallback to empty array:", err);
                return [];
            })
        ]).then(([drainageSpecs, waterSpecs, electricSpecs, telecomSpecs]) => {
            if (!isActive) return;
            const map: Record<string, any> = {};
            [drainageSpecs, waterSpecs, electricSpecs, telecomSpecs].forEach((list: any[]) => {
                list.forEach((s: any) => {
                    map[s.name] = s;
                });
            });
            setSpecMap(map);
        }).catch((err) => {
            console.error("Failed to load asset specs:", err);
        });
        return () => {
            isActive = false;
        };
    }, []);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer || !terrainProvider || terrainProvider instanceof Cesium.EllipsoidTerrainProvider) {
            setBenchmarkElevation(0.0);
            return;
        }

        // Tìm tuyến cống đầu tiên trong danh sách assets để lấy mốc độ cao
        const firstPipe = assets.find(t => t.geometry?.type === 'LineString' || t.geometry?.type === 'MultiLineString');
        if (!firstPipe || !firstPipe.geometry?.coordinates) {
            setBenchmarkElevation(0.0);
            return;
        }

        const rawCoords: any[] = firstPipe.geometry.type === 'MultiLineString'
            ? firstPipe.geometry.coordinates[0]
            : firstPipe.geometry.coordinates;

        if (!rawCoords || !rawCoords[0]) {
            setBenchmarkElevation(0.0);
            return;
        }

        const lon = Number(rawCoords[0][0]);
        const lat = Number(rawCoords[0][1]);
        if (!isFinite(lon) || !isFinite(lat)) {
            setBenchmarkElevation(0.0);
            return;
        }

        const carto = Cesium.Cartographic.fromDegrees(lon, lat);

        // Lấy mẫu cao trình địa hình tại điểm này để làm mốc cao trình chuẩn cho toàn bộ hệ thống cống của dự án
        Cesium.sampleTerrainMostDetailed(terrainProvider, [carto])
            .then((sampled) => {
                if (sampled[0] && sampled[0].height !== undefined) {
                    setBenchmarkElevation(sampled[0].height);
                } else {
                    setBenchmarkElevation(0.0);
                }
            })
            .catch((err) => {
                console.warn("Failed to sample benchmark elevation for project:", err);
                setBenchmarkElevation(0.0);
            });
    }, [assets, terrainProvider]);

    // Cache chữ ký hình học (tọa độ gốc) đã lấy mẫu gần nhất theo id tài sản — tránh gọi lại
    // Cesium.sampleTerrainMostDetailed qua mạng cho các tuyến cáp/kênh không hề đổi khi `assets`
    // chỉ đổi THAM CHIẾU (vd đổi filter dự án/khu vực khác, refetch định kỳ...). Không dùng để
    // gate vẽ (xem addUndergroundPipeEntity — đã tự fallback về benchmarkElevation khi chưa có
    // profile), chỉ dùng để quyết định lấy mẫu lại hay giữ nguyên kết quả cũ.
    const sampledSignatureRef = useRef<Record<string, string>>({});

    // Lấy mẫu cao trình địa hình thực theo lô cho cáp điện ngầm/cáp viễn thông (mọi hình học) và
    // mương/kênh thoát nước (asset_subtype = 'Drainage Channel'). Tuyến được chia nhỏ ~8m TRƯỚC khi
    // lấy mẫu để hình học bám địa hình cả ở giữa 2 đỉnh, và kết quả lưu theo id tài sản thay vì key
    // chuỗi tọa độ (tránh lệch làm tròn khi tọa độ đi vòng qua radian lúc vẽ). Các đối tượng còn lại
    // (cống thoát nước, ống cấp nước, Point DRAINAGE/WATER_SUPPLY) tiếp tục dùng benchmarkElevation.
    useEffect(() => {
        if (!terrainProvider || terrainProvider instanceof Cesium.EllipsoidTerrainProvider) {
            setTerrainProfileMap({});
            sampledSignatureRef.current = {};
            setTerrainSamplingReady(true);
            return;
        }

        const needsRealTerrain = (t: any): boolean => {
            if (t.infrastructure_type === 'ELECTRIC_CABLE' || t.infrastructure_type === 'TELECOM_CABLE') return true;
            if (t.infrastructure_type === 'DRAINAGE' && t.asset_subtype === 'Drainage Channel') return true;
            return false;
        };

        const SAMPLE_STEP_METERS = 5;
        const subdivideDegrees = (rawCoords: any[]): { lon: number; lat: number }[] => {
            const pts: { lon: number; lat: number }[] = [];
            for (const coord of rawCoords || []) {
                const lon = Number(coord[0]);
                const lat = Number(coord[1]);
                if (!isFinite(lon) || !isFinite(lat)) continue;
                pts.push({ lon, lat });
            }
            if (pts.length < 2) return pts;
            const result: { lon: number; lat: number }[] = [pts[0]];
            for (let i = 0; i < pts.length - 1; i++) {
                const a = pts[i];
                const b = pts[i + 1];
                const dist = Cesium.Cartesian3.distance(
                    Cesium.Cartesian3.fromDegrees(a.lon, a.lat),
                    Cesium.Cartesian3.fromDegrees(b.lon, b.lat),
                );
                const steps = Math.max(1, Math.ceil(dist / SAMPLE_STEP_METERS));
                for (let j = 1; j < steps; j++) {
                    const ratio = j / steps;
                    result.push({ lon: a.lon + (b.lon - a.lon) * ratio, lat: a.lat + (b.lat - a.lat) * ratio });
                }
                result.push(b);
            }
            return result;
        };

        const profilePoints: Record<string, { lon: number; lat: number }[]> = {};
        const rawSignatures: Record<string, string> = {};
        for (const t of assets) {
            if (!needsRealTerrain(t) || !t.geometry?.coordinates) continue;
            const gtype = t.geometry.type;
            const id = String(t.id);
            if (gtype === 'LineString' || gtype === 'MultiLineString') {
                const rawCoords: any[] = gtype === 'MultiLineString' ? t.geometry.coordinates[0] : t.geometry.coordinates;
                const pts = subdivideDegrees(rawCoords);
                if (pts.length >= 2) {
                    profilePoints[id] = pts;
                    rawSignatures[id] = JSON.stringify(rawCoords);
                }
            } else if (gtype === 'Point') {
                const lon = Number(t.geometry.coordinates[0]);
                const lat = Number(t.geometry.coordinates[1]);
                if (isFinite(lon) && isFinite(lat)) {
                    profilePoints[id] = [{ lon, lat }];
                    rawSignatures[id] = `${lon},${lat}`;
                }
            }
        }

        const ids = Object.keys(profilePoints);
        const idSet = new Set(ids);

        // Dọn cache/kết quả cũ của các id không còn cần bám địa hình nữa (asset bị xoá khỏi
        // danh sách hiện tại hoặc đổi loại hạ tầng/asset_subtype).
        for (const cachedId of Object.keys(sampledSignatureRef.current)) {
            if (!idSet.has(cachedId)) delete sampledSignatureRef.current[cachedId];
        }
        setTerrainProfileMap(prev => {
            const prevKeys = Object.keys(prev);
            if (prevKeys.every(k => idSet.has(k))) return prev; // không có gì để dọn, giữ nguyên tham chiếu
            const next: typeof prev = {};
            for (const id of ids) {
                if (prev[id]) next[id] = prev[id];
            }
            return next;
        });

        if (ids.length === 0) {
            setTerrainSamplingReady(true);
            return;
        }

        // Chỉ lấy mẫu lại các id MỚI hoặc có hình học đã đổi so với lần lấy mẫu gần nhất — id
        // không đổi giữ nguyên profile cũ, tránh gọi mạng + vẽ lại toàn bộ bản đồ vô ích.
        const dirtyIds = ids.filter(id => sampledSignatureRef.current[id] !== rawSignatures[id]);
        if (dirtyIds.length === 0) {
            setTerrainSamplingReady(true);
            return;
        }

        const cartos: Cesium.Cartographic[] = [];
        for (const id of dirtyIds) {
            for (const p of profilePoints[id]) cartos.push(Cesium.Cartographic.fromDegrees(p.lon, p.lat));
        }

        let cancelled = false;
        setTerrainSamplingReady(false);

        Cesium.sampleTerrainMostDetailed(terrainProvider, cartos)
            .then((sampled) => {
                if (cancelled) return;
                const partial: Record<string, { lon: number; lat: number; ground: number }[]> = {};
                let idx = 0;
                for (const id of dirtyIds) {
                    partial[id] = profilePoints[id].map((p) => ({ lon: p.lon, lat: p.lat, ground: sampled[idx++]?.height ?? 0 }));
                    sampledSignatureRef.current[id] = rawSignatures[id];
                }
                setTerrainProfileMap(prev => ({ ...prev, ...partial }));
                setTerrainSamplingReady(true);
            })
            .catch((err) => {
                if (cancelled) return;
                console.warn("Failed to batch-sample real terrain heights:", err);
                setTerrainSamplingReady(true);
            });

        return () => { cancelled = true; };
    }, [assets, terrainProvider]);

    const filterDirectoriesLength = filterOptions?.directories?.length ?? 0;
    const selectedDirectoriesLength = filters?.idDirectories?.length ?? 0;
    const projectIdFilter = filters?.projectId;
    const roadIdFilter = filters?.roadId;
    const areaCodeFilter = filters?.area_code;
    const idDirectoriesStr = JSON.stringify(filters?.idDirectories || []);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;
        // Không chặn vẽ theo terrainSamplingReady nữa — addUndergroundPipeEntity đã tự fallback
        // về benchmarkElevation khi terrainProfileMap[id] chưa có, nên vẽ ngay với dữ liệu tốt
        // nhất hiện có; khi mẫu địa hình thực về, terrainProfileMap đổi sẽ tự kích hoạt vẽ lại
        // (qua isTerrainProfileMapChanged trong shouldRedraw) mà không cần "đứng hình" chờ trước.

        let isActive = true;

        const totalDirectories = filterOptions?.directories?.length ?? 0;
        const selectedDirectories = filters?.idDirectories?.length ?? 0;
        const hasDirectoryFilter = selectedDirectories > 0 && selectedDirectories < totalDirectories;

        const hasActiveFilter = !!(
            filters?.projectId || filters?.roadId || filters?.area_code || hasDirectoryFilter
        );

        const isModeChanged = is3D !== prevIs3DRef.current || showUnderground3D !== prevShowUndergroundRef.current;
        const isAssetsChanged = assets !== prevAssetsRef.current;
        const isSpecsChanged = specMap !== prevSpecMapRef.current;
        const isFiltersChanged = hasActiveFilter !== prevHasActiveFilterRef.current;
        const isTerrainProviderChanged = terrainProvider !== prevTerrainProviderRef.current;

        const isBoundaryOverlayChanged = showAllCatchments !== prevShowAllCatchmentsRef.current || showAllSubzones !== prevShowAllSubzonesRef.current;
        const isTerrainProfileMapChanged = terrainProfileMap !== prevTerrainProfileMapRef.current;
        const shouldRedraw = isModeChanged || isAssetsChanged || isSpecsChanged || isFiltersChanged || isTerrainProviderChanged || isBoundaryOverlayChanged || isTerrainProfileMapChanged;

        prevIs3DRef.current = is3D;
        prevShowUndergroundRef.current = showUnderground3D;
        prevAssetsRef.current = assets;
        prevSpecMapRef.current = specMap;
        prevHasActiveFilterRef.current = hasActiveFilter;
        prevTerrainProviderRef.current = terrainProvider;
        prevShowAllCatchmentsRef.current = showAllCatchments;
        prevShowAllSubzonesRef.current = showAllSubzones;
        prevTerrainProfileMapRef.current = terrainProfileMap;

        const resolve2dImage = (t: any): string => {
            const spec = t?.spec_id ? specMap[t.spec_id] : null;
            const img = t?.properties?.image2D || spec?.default_2d || t?.map_style?.default_2d || t?.species_default_2d?.default_2d || t?.properties?.default_2d || DEFAULT_2D_IMAGE;
            if (img && img.startsWith('/assets/')) {
                return DEFAULT_2D_IMAGE;
            }
            return resolveAttachmentUrl(img);
        };

        const resolve3dModelUrl = (t: any): string | undefined => {
            const spec = t?.spec_id ? specMap[t.spec_id] : null;
            return t?.model3d_url || spec?.default_model_3d_url || t?.species_default_model_3d_url || DEFAULT_OBJECT_3D.modelUrl;
        };

        const resolve3dProps = (t: any) => {
            if (t.object3D) return t.object3D;
            const spec = t?.spec_id ? specMap[t.spec_id] : null;
            if (spec?.default_3d_properties) return parseSpecies3DProps(spec.default_3d_properties);
            if (t.species_default_3d_properties) return parseSpecies3DProps(t.species_default_3d_properties);
            return DEFAULT_OBJECT_3D;
        };

        // Độ sâu kỹ thuật (m) cho tài sản dạng Point thuộc cáp điện ngầm/cáp viễn thông — tái dùng
        // field default_depth_m trên Underground Asset Spec, cùng convention với ống/ cống.
        const cableDepth = (t: any): number => {
            const spec = t?.spec_id ? specMap[t.spec_id] : null;
            return Math.max(0, Number(spec?.default_depth_m ?? t.map_style?.default_depth_m ?? 0.5));
        };
        const isUndergroundCableAsset = (t: any): boolean =>
            showUnderground3D && (t.infrastructure_type === 'ELECTRIC_CABLE' || t.infrastructure_type === 'TELECOM_CABLE');

        const subdivideCartographics = (coords: Cesium.Cartographic[], maxDistanceMeters: number = 8): Cesium.Cartographic[] => {
            const result: Cesium.Cartographic[] = [];
            if (coords.length === 0) return result;
            result.push(coords[0]);
            for (let i = 0; i < coords.length - 1; i++) {
                const start = coords[i];
                const end = coords[i + 1];
                const startCartesian = Cesium.Cartesian3.fromRadians(start.longitude, start.latitude, start.height ?? 0);
                const endCartesian = Cesium.Cartesian3.fromRadians(end.longitude, end.latitude, end.height ?? 0);
                const dist = Cesium.Cartesian3.distance(startCartesian, endCartesian);

                if (dist > maxDistanceMeters) {
                    const steps = Math.ceil(dist / maxDistanceMeters);
                    for (let j = 1; j < steps; j++) {
                        const ratio = j / steps;
                        const lon = start.longitude + (end.longitude - start.longitude) * ratio;
                        const lat = start.latitude + (end.latitude - start.latitude) * ratio;
                        const height = (start.height ?? 0) + ((end.height ?? 0) - (start.height ?? 0)) * ratio;
                        const newCarto = new Cesium.Cartographic(lon, lat, height);
                        if ((start as any)._hasNoZ || (end as any)._hasNoZ) {
                            (newCarto as any)._hasNoZ = true;
                        }
                        result.push(newCarto);
                    }
                }
                result.push(end);
            }
            return result;
        };

        const addUndergroundPipeEntity = (t: any, isSelected: boolean, highlightColor: Cesium.Color) => {
            const isChannel = t.asset_subtype === 'Drainage Channel';
            const isCable = t.infrastructure_type === 'ELECTRIC_CABLE' || t.infrastructure_type === 'TELECOM_CABLE';
            const usesRealTerrain = isCable || (t.infrastructure_type === 'DRAINAGE' && isChannel);
            const rawCoords: any[] = t.geometry.type === 'MultiLineString'
                ? t.geometry.coordinates[0]
                : t.geometry.coordinates;
            // MultiLineString/MultiPolygon với coordinates: [] (mảng rỗng, vẫn truthy) khiến
            // coordinates[0] là undefined — chặn ở đây tránh .map() trên undefined làm crash
            // cả vòng lặp vẽ asset.
            if (!Array.isArray(rawCoords) || rawCoords.length === 0) return null;
            const positions = rawCoords
                .map((coord: any) => {
                    const lon = Number(coord[0]);
                    const lat = Number(coord[1]);
                    if (!isFinite(lon) || !isFinite(lat)) return null;
                    if (!isChannel && coord[2] !== undefined && Number(coord[2]) !== 0) {
                        return Cesium.Cartographic.fromDegrees(lon, lat, Number(coord[2]));
                    }
                    const carto = Cesium.Cartographic.fromDegrees(lon, lat, 0.0);
                    (carto as any)._hasNoZ = true;
                    return carto;
                })
                .filter((p): p is Cesium.Cartographic => p !== null);
            if (positions.length < 2) return null;

            const spec = t.spec_id ? specMap[t.spec_id] : null;

            const pipeDiameter = Math.max(0.4, Number(
                spec?.pipe_diameter_m ?? t.map_style?.pipe_diameter_m ?? 0.8
            ));

            const pipeDepth = isChannel
                ? Math.max(0.3, Number(spec?.channel_depth_m ?? t.map_style?.channel_depth_m ?? 0.8))
                : Math.max(0.5, Number(spec?.default_depth_m ?? t.map_style?.default_depth_m ?? 2.5));

            const lineColorHex = isChannel
                ? (spec?.channel_color || spec?.pipe_3d_color || spec?.line_color || t.map_style?.channel_color || t.map_style?.pipe_3d_color || t.map_style?.line_color || '#2E7D32')
                : (spec?.pipe_3d_color || spec?.line_color || t.map_style?.pipe_3d_color || t.map_style?.line_color || t.propertiesGeojson?.stroke || '#1976D2');

            const lineColor = safeColor(lineColorHex, '#1976D2');
            const pipeRadius = pipeDiameter / 2;

            // Kênh/cáp bám địa hình: dùng thẳng tuyến đã chia nhỏ ~5m kèm cao trình thực lấy mẫu
            // theo lô. Hạ tuyến xuống bằng độ sâu (pipeDepth) để với mương/kênh MẶT TRÊN nằm sát
            // mặt đất (thân kênh chìm dưới đất), còn cáp chôn ngầm theo độ sâu kỹ thuật. Cống/ống —
            // và fallback khi chưa có dữ liệu địa hình thực — giữ hành vi cũ: mặt phẳng mốc benchmark.
            const profile = usesRealTerrain ? terrainProfileMap[String(t.id)] : undefined;
            const degreesArray: number[] = [];
            if (profile && profile.length >= 2) {
                for (const p of profile) {
                    degreesArray.push(p.lon, p.lat, p.ground - pipeDepth);
                }
            } else {
                const anchoredPositions = positions.map(p => {
                    if ((p as any)._hasNoZ) {
                        const targetHeight = benchmarkElevation - pipeDepth;
                        const newCarto = new Cesium.Cartographic(p.longitude, p.latitude, targetHeight);
                        (newCarto as any)._hasNoZ = true;
                        return newCarto;
                    }
                    return p;
                });
                const renderPositions = subdivideCartographics(anchoredPositions, 5);
                for (const p of renderPositions) {
                    degreesArray.push(
                        Cesium.Math.toDegrees(p.longitude),
                        Cesium.Math.toDegrees(p.latitude),
                        p.height,
                    );
                }
            }
            const cartesianPositions = Cesium.Cartesian3.fromDegreesArrayHeights(degreesArray);

            let crossSectionShape: Cesium.Cartesian2[] = [];
            if (isChannel) {
                const w = Math.max(0.4, Number(spec?.channel_width_m ?? t.map_style?.channel_width_m ?? 1.2));
                const h = pipeDepth;
                const t_wall = 0.2;

                crossSectionShape = [
                    new Cesium.Cartesian2(-w / 2 - t_wall, 0),
                    new Cesium.Cartesian2(-w / 2 - t_wall, -h),
                    new Cesium.Cartesian2(w / 2 + t_wall, -h),
                    new Cesium.Cartesian2(w / 2 + t_wall, 0),
                    new Cesium.Cartesian2(w / 2, 0),
                    new Cesium.Cartesian2(w / 2, -h + t_wall),
                    new Cesium.Cartesian2(-w / 2, -h + t_wall),
                    new Cesium.Cartesian2(-w / 2, 0),
                    new Cesium.Cartesian2(-w / 2 - t_wall, 0)
                ];
            } else {
                const segments = 16;
                for (let i = 0; i < segments; i++) {
                    const rad = (i / segments) * Math.PI * 2;
                    crossSectionShape.push(new Cesium.Cartesian2(
                        pipeRadius * Math.cos(rad),
                        pipeRadius * Math.sin(rad),
                    ));
                }
                crossSectionShape.push(new Cesium.Cartesian2(pipeRadius, 0));
            }

            const entity = viewer.entities.add({
                polylineVolume: {
                    positions: cartesianPositions,
                    shape: crossSectionShape,
                    material: isSelected ? highlightColor : lineColor,
                },
                name: t.asset_name || t.nameObject || t.id,
                description: `${t.asset_subtype || ''}: ${t.asset_code || t.id}`,
            } as any);
            (entity as any)._assetId = t.id;
            (entity as any)._originalStyle = {
                type: 'pipe',
                material: lineColor,
                highlightColor: highlightColor,
            };

            if (!isChannel) {
                const surfaceLine = viewer.entities.add({
                    polyline: {
                        positions: positions.map(p =>
                            Cesium.Cartesian3.fromRadians(p.longitude, p.latitude, 0)
                        ),
                        width: 2,
                        material: new Cesium.PolylineDashMaterialProperty({
                            color: lineColor.withAlpha(0.6),
                            dashLength: 8,
                        }),
                        clampToGround: true,
                    },
                });
                (surfaceLine as any)._assetId = t.id;
            }

            return entity;
        };

        const addPolylineEntity = (t: any, isSelected: boolean, highlightColor: Cesium.Color) => {
            const rawCoords: any[] = t.geometry.type === 'MultiLineString'
                ? t.geometry.coordinates[0]
                : t.geometry.coordinates;
            if (!Array.isArray(rawCoords) || rawCoords.length === 0) return null;
            const positions = rawCoords
                .map((coord: any) => {
                    const lon = Number(coord[0]);
                    const lat = Number(coord[1]);
                    if (!isFinite(lon) || !isFinite(lat)) return null;
                    return Cesium.Cartesian3.fromDegrees(lon, lat);
                })
                .filter((p): p is Cesium.Cartesian3 => p !== null);
            if (positions.length < 2) return null;

            const lineColorHex = t.map_style?.line_color || t.propertiesGeojson?.stroke || '#1976D2';
            const lineWidth = t.map_style?.line_width || 4;
            const lineColor = safeColor(lineColorHex, '#1976D2');

            const entity = viewer.entities.add({
                polyline: {
                    positions,
                    width: isSelected ? lineWidth + 3 : lineWidth,
                    material: isSelected ? highlightColor : lineColor,
                    clampToGround: true,
                },
                name: t.asset_name || t.nameObject || t.id,
                description: `${t.asset_subtype || ''}: ${t.asset_code || t.id}`,
            });
            (entity as any)._assetId = t.id;
            (entity as any)._originalStyle = {
                type: 'polyline',
                width: lineWidth,
                material: lineColor,
                highlightColor: highlightColor,
            };
            return entity;
        };

        const addPolygonEntity = (t: any, isSelected: boolean, highlightColor: Cesium.Color) => {
            const rawCoords: any[] = t.geometry.type === 'MultiPolygon'
                ? t.geometry.coordinates[0]
                : t.geometry.coordinates;
            if (!Array.isArray(rawCoords) || rawCoords.length === 0) return null;
            const ring: any[] = Array.isArray(rawCoords[0][0]) ? rawCoords[0] : rawCoords;
            if (!Array.isArray(ring) || ring.length === 0) return null;
            const positions = ring
                .map((coord: any) => {
                    const lon = Number(coord[0]);
                    const lat = Number(coord[1]);
                    if (!isFinite(lon) || !isFinite(lat)) return null;
                    return Cesium.Cartesian3.fromDegrees(lon, lat);
                })
                .filter((p): p is Cesium.Cartesian3 => p !== null);
            if (positions.length < 3) return null;

            const fillHex = t.map_style?.polygon_fill_color || t.propertiesGeojson?.fill || '#90CAF9';
            const strokeHex = t.map_style?.polygon_stroke_color || t.propertiesGeojson?.stroke || '#1565C0';
            const fillOpacity = resolvePolygonFillOpacity(t);
            const strokeWidth = t.map_style?.line_width || (t.propertiesGeojson?.strokeWidth ? parseInt(t.propertiesGeojson.strokeWidth) : 2);
            const fillColor = safeColor(fillHex, '#90CAF9');
            const strokeColor = safeColor(strokeHex, '#1565C0');

            const entity = viewer.entities.add({
                polygon: {
                    hierarchy: new Cesium.PolygonHierarchy(positions),
                    material: isSelected ? highlightColor.withAlpha(0.6) : fillColor.withAlpha(fillOpacity),
                    heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                },
                polyline: {
                    positions,
                    width: strokeWidth,
                    material: isSelected ? highlightColor : strokeColor,
                    clampToGround: true,
                },
                name: t.asset_name || t.properties?.nameObject || t.id,
                description: `${t.asset_subtype || 'Asset'}: ${t.asset_code || t.tree_code || t.id}`,
            });
            (entity as any)._assetId = t.id;
            (entity as any)._originalStyle = {
                type: 'polygon',
                fillMaterial: fillColor.withAlpha(fillOpacity),
                strokeMaterial: strokeColor,
                strokeWidth: strokeWidth,
                highlightColor: highlightColor,
            };
            return entity;
        };

        const addBillboardEntity = (t: any, lon: number, lat: number, isSelected: boolean, absoluteHeight?: number) => {
            const safeLon = Number(lon);
            const safeLat = Number(lat);
            if (!isFinite(safeLon) || !isFinite(safeLat)) return null;
            const iconTint = t.map_style?.icon_color
                ? safeColor(t.map_style.icon_color, '#FFFFFF')
                : Cesium.Color.WHITE;
            // absoluteHeight: dùng cho cáp điện ngầm/cáp viễn thông dạng Point cần hiển thị đúng
            // độ sâu kỹ thuật dưới mặt đất thực tại vị trí đó — vị trí tuyệt đối (HeightReference.NONE)
            // thay vì luôn clamp lên mặt đất như mặc định.
            const hasAbsoluteHeight = absoluteHeight !== undefined && isFinite(absoluteHeight);
            const entityHeightReference = hasAbsoluteHeight ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND;
            // Thêm vào cluster data source (nếu đã khởi tạo) để tự gộp nhóm khi
            // thu nhỏ bản đồ, thay vì viewer.entities (không hỗ trợ cluster).
            const targetCollection = clusterDataSourceRef.current?.entities ?? viewer.entities;
            const entity = targetCollection.add({
                position: hasAbsoluteHeight
                    ? Cesium.Cartesian3.fromDegrees(safeLon, safeLat, absoluteHeight)
                    : Cesium.Cartesian3.fromDegrees(safeLon, safeLat),
                billboard: {
                    image: resolve2dImage(t),
                    width: isSelected ? 44 : 32,
                    height: isSelected ? 44 : 32,
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    heightReference: entityHeightReference,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    color: isSelected ? Cesium.Color.CYAN : iconTint,
                    pixelOffset: new Cesium.Cartesian2(0, isSelected ? -8 : 0),
                    // Ảnh 2D co nhỏ dần liên tục khi zoom xa, hết cỡ đúng lúc chạm ngưỡng biến mất
                    // (ICON_DISAPPEAR_DISTANCE_2D) để không bị "kẹp" ở scale nhỏ nhất quá sớm.
                    scaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, ICON_DISAPPEAR_DISTANCE_2D, 0.12),
                    pixelOffsetScaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, ICON_DISAPPEAR_DISTANCE_2D, 0.12),
                    // Bản đồ 2D: không gom nhóm số lượng nữa — icon nhỏ dần rồi biến mất hẳn khi
                    // zoom đủ xa, chỉ còn lại các đường thẳng (LineString) trên bản đồ.
                    distanceDisplayCondition: !is3D
                        ? new Cesium.DistanceDisplayCondition(0.0, ICON_DISAPPEAR_DISTANCE_2D)
                        : undefined,
                },
                label: isSelected ? {
                    text: t.asset_code || t.tree_code || t.asset_name || t.nameObject || '',
                    font: 'bold 12px sans-serif',
                    fillColor: Cesium.Color.WHITE,
                    outlineColor: Cesium.Color.BLACK,
                    outlineWidth: 2,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                    pixelOffset: new Cesium.Cartesian2(0, -64),
                    heightReference: entityHeightReference,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    showBackground: true,
                    backgroundColor: Cesium.Color.fromCssColorString('#FF6B00').withAlpha(0.9),
                    backgroundPadding: new Cesium.Cartesian2(7, 4),
                    scaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, ICON_DISAPPEAR_DISTANCE_2D, 0.4),
                    pixelOffsetScaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, ICON_DISAPPEAR_DISTANCE_2D, 0.4),
                    distanceDisplayCondition: !is3D
                        ? new Cesium.DistanceDisplayCondition(0.0, ICON_DISAPPEAR_DISTANCE_2D)
                        : undefined,
                } : undefined,
                name: t.asset_name || t.properties?.nameObject || t.id,
                description: `${t.asset_subtype || 'Asset'}: ${t.asset_code || t.tree_code || t.id}`,
            });
            (entity as any)._assetId = t.id;
            (entity as any)._originalStyle = {
                type: 'billboard',
                color: iconTint,
                width: 32,
                height: 32,
                pixelOffset: new Cesium.Cartesian2(0, 0),
            };
            return entity;
        };

        const addModelEntity = (t: any, lon: number, lat: number, isSelected: boolean) => {
            const safeLon = Number(lon);
            const safeLat = Number(lat);
            if (!isFinite(safeLon) || !isFinite(safeLat)) return null;
            const obj3D = resolve3dProps(t);
            const modelUrl = resolve3dModelUrl(t);
            const position = Cesium.Cartesian3.fromDegrees(safeLon, safeLat, obj3D.elevation || 0);
            const hpr = new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(obj3D.bearing || 0), 0, 0);

            const entity = viewer.entities.add({
                position,
                orientation: Cesium.Transforms.headingPitchRollQuaternion(position, hpr) as any,
                model: {
                    uri: modelUrl,
                    scale: obj3D.scale || 1,
                    heightReference: (obj3D.elevation || 0) !== 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
                    color: isSelected ? Cesium.Color.CYAN.withAlpha(0.8) : undefined,
                    silhouetteColor: isSelected ? Cesium.Color.RED : undefined,
                    silhouetteSize: isSelected ? 5.0 : 0,
                },
                name: t.asset_name || t.properties?.nameObject || t.id,
                description: `${t.asset_subtype || 'Asset'}: ${t.asset_code || t.tree_code || t.id}`,
            });
            (entity as any)._assetId = t.id;
            (entity as any)._originalStyle = {
                type: 'model',
                color: undefined,
                silhouetteColor: undefined,
                silhouetteSize: 0,
            };
            return entity;
        };

        if (shouldRedraw) {
            viewer.entities.removeAll();
            clusterDataSourceRef.current?.entities.removeAll();
            highlightLabelEntityRef.current = null;
            hoverLabelEntityRef.current = null;
            hoveredLineEntityRef.current = null;

            addSovereigntyLabels(viewer);

            // Draw boundaries of catchment zones and subzones
            const drawBoundaryGeometry = (
                geometryStr: string | undefined,
                name: string,
                typeLabel: string,
                fillColor: Cesium.Color,
                strokeColor: Cesium.Color,
                strokeWidth: number,
                labelBgColor: Cesium.Color
            ) => {
                const geom = parseBoundaryGeometry(geometryStr);
                if (!geom) return;

                const polygons = geom.type === 'MultiPolygon'
                    ? geom.coordinates
                    : [geom.coordinates];

                polygons.forEach((polyCoords) => {
                    const ring = polyCoords[0]; // outer ring
                    if (!ring || ring.length < 3) return;

                    const positions = ring
                        .map((coord) => {
                            const lon = Number(coord[0]);
                            const lat = Number(coord[1]);
                            if (!isFinite(lon) || !isFinite(lat)) return null;
                            return Cesium.Cartesian3.fromDegrees(lon, lat);
                        })
                        .filter((p): p is Cesium.Cartesian3 => p !== null);

                    if (positions.length < 3) return;

                    viewer.entities.add({
                        polygon: {
                            hierarchy: new Cesium.PolygonHierarchy(positions),
                            material: fillColor,
                            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                        },
                        polyline: {
                            positions,
                            width: strokeWidth,
                            material: strokeColor,
                            clampToGround: true,
                        },
                        name: name,
                        description: `${typeLabel}: ${name}`,
                    });

                    // Centroid calculation for label
                    const lngs = ring.map(([lng]) => Number(lng));
                    const lats = ring.map(([, lat]) => Number(lat));
                    const cLng = lngs.reduce((a, b) => a + b, 0) / lngs.length;
                    const cLat = lats.reduce((a, b) => a + b, 0) / lats.length;

                    if (isFinite(cLng) && isFinite(cLat)) {
                        viewer.entities.add({
                            position: Cesium.Cartesian3.fromDegrees(cLng, cLat),
                            label: {
                                text: name,
                                font: typeLabel === 'Lưu vực' ? 'bold 11px sans-serif' : 'bold 10px sans-serif',
                                fillColor: Cesium.Color.WHITE,
                                outlineColor: Cesium.Color.BLACK,
                                outlineWidth: 2,
                                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                                verticalOrigin: Cesium.VerticalOrigin.CENTER,
                                horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                                heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                                disableDepthTestDistance: Number.POSITIVE_INFINITY,
                                showBackground: true,
                                backgroundColor: labelBgColor,
                                backgroundPadding: new Cesium.Cartesian2(6, 3),
                            }
                        });
                    }
                });
            };

            if (showAllCatchments && filterOptions?.catchmentZones) {
                const catchmentFillColor = Cesium.Color.fromCssColorString('#f97316').withAlpha(0.04);
                const catchmentStrokeColor = Cesium.Color.fromCssColorString('#f97316').withAlpha(0.6);
                const catchmentLabelBgColor = Cesium.Color.fromCssColorString('#f97316').withAlpha(0.85);
                filterOptions.catchmentZones.forEach((cz: any) => {
                    drawBoundaryGeometry(
                        cz.boundary_geojson,
                        cz.name || cz.zone_name || cz.zone_code,
                        'Lưu vực',
                        catchmentFillColor,
                        catchmentStrokeColor,
                        2.5,
                        catchmentLabelBgColor
                    );
                });
            }

            if (showAllSubzones && filterOptions?.drainageSubzones) {
                const subzoneFillColor = Cesium.Color.fromCssColorString('#10b981').withAlpha(0.04);
                const subzoneStrokeColor = Cesium.Color.fromCssColorString('#10b981').withAlpha(0.6);
                const subzoneLabelBgColor = Cesium.Color.fromCssColorString('#10b981').withAlpha(0.85);
                filterOptions.drainageSubzones.forEach((sz: any) => {
                    drawBoundaryGeometry(
                        sz.boundary_geojson,
                        sz.name || sz.subzone_name || sz.subzone_code,
                        'Tiểu lưu vực',
                        subzoneFillColor,
                        subzoneStrokeColor,
                        2.0,
                        subzoneLabelBgColor
                    );
                });
            }

            if (tilesetRef.current) {
                viewer.scene.primitives.remove(tilesetRef.current);
                tilesetRef.current = null;
            }

            if (highlightedFeatureRef.current) {
                highlightedFeatureRef.current = null;
            }

            const lineStringAssets = assets.filter(t => t.geometry?.type === 'LineString' || t.geometry?.type === 'MultiLineString');

            if (!is3D) {
                viewer.scene.globe.translucency.enabled = false;
                assets.forEach((t: any) => {
                    if (!t.geometry?.coordinates) return;
                    const geomType: string = t.geometry?.type || '';
                    const isSelected = selectedAssetId === t.id;

                    if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
                        addPolygonEntity(t, isSelected, Cesium.Color.YELLOW);
                    } else if (geomType === 'LineString' || geomType === 'MultiLineString') {
                        addPolylineEntity(t, isSelected, Cesium.Color.YELLOW);
                    } else {
                        addBillboardEntity(t, Number(t.geometry.coordinates[0]), Number(t.geometry.coordinates[1]), isSelected);
                    }
                });

            } else if (hasActiveFilter) {
                applyGlobeTranslucency(viewer, showUnderground3D, groundAlpha);

                entityPairsRef.current = [];

                assets.forEach((t: any) => {
                    if (!t.geometry?.coordinates) return;
                    const geomType: string = t.geometry?.type || '';
                    const isSelected = selectedAssetId === t.id;

                    if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
                        addPolygonEntity(t, isSelected, Cesium.Color.CYAN);
                    } else if (geomType === 'LineString' || geomType === 'MultiLineString') {
                        if (showUnderground3D) {
                            addUndergroundPipeEntity(t, isSelected, Cesium.Color.CYAN);
                        } else {
                            addPolylineEntity(t, isSelected, Cesium.Color.CYAN);
                        }
                    } else {
                        const lon = Number(t.geometry.coordinates[0]);
                        const lat = Number(t.geometry.coordinates[1]);
                        const cableGround = terrainProfileMap[String(t.id)]?.[0]?.ground;
                        const billboard = isUndergroundCableAsset(t)
                            ? addBillboardEntity(t, lon, lat, isSelected, (cableGround ?? benchmarkElevation) - cableDepth(t))
                            : addBillboardEntity(t, lon, lat, isSelected);
                        const model = addModelEntity(t, lon, lat, isSelected);
                        if (billboard && model) entityPairsRef.current.push({ billboard, model });
                    }
                });

            } else {
                applyGlobeTranslucency(viewer, showUnderground3D, groundAlpha);
                if (showUnderground3D) {
                    lineStringAssets.forEach((t: any) => {
                        const isSelected = selectedAssetId === t.id;
                        addUndergroundPipeEntity(t, isSelected, Cesium.Color.CYAN);
                    });

                    assets.filter((t: any) => {
                        const gt: string = t.geometry?.type || '';
                        return gt !== 'LineString' && gt !== 'MultiLineString';
                    }).forEach((t: any) => {
                        if (!t.geometry?.coordinates) return;
                        const geomType: string = t.geometry?.type || '';
                        const isSelected = selectedAssetId === t.id;
                        if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
                            addPolygonEntity(t, isSelected, Cesium.Color.CYAN);
                        } else {
                            const lon = Number(t.geometry.coordinates[0]);
                            const lat = Number(t.geometry.coordinates[1]);
                            addModelEntity(t, lon, lat, isSelected);
                        }
                    });
                } else {
                    try {
                        Cesium.Cesium3DTileset.fromUrl(Geo_Tree_Tileset, {
                            maximumScreenSpaceError: 32,
                            preloadWhenHidden: true
                        })
                            .then((tileset) => {
                                if (!isActive) return;
                                viewer.scene.primitives.add(tileset);
                                tilesetRef.current = tileset;
                            });
                    } catch (error) {
                        console.error('Error creating 3D tileset:', error);
                    }

                    // Render các tài sản thoát nước nổi trên mặt đất khi ẩn cống ngầm
                    entityPairsRef.current = [];
                    assets.forEach((t: any) => {
                        if (!t.geometry?.coordinates) return;
                        const geomType: string = t.geometry?.type || '';
                        const isSelected = selectedAssetId === t.id;

                        if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
                            addPolygonEntity(t, isSelected, Cesium.Color.CYAN);
                        } else if (geomType === 'LineString' || geomType === 'MultiLineString') {
                            addPolylineEntity(t, isSelected, Cesium.Color.CYAN);
                        } else {
                            const lon = Number(t.geometry.coordinates[0]);
                            const lat = Number(t.geometry.coordinates[1]);
                            const billboard = addBillboardEntity(t, lon, lat, isSelected);
                            const model = addModelEntity(t, lon, lat, isSelected);
                            if (billboard && model) entityPairsRef.current.push({ billboard, model });
                        }
                    });
                }
            }
        }

        let removeListener: (() => void) | undefined;

        if (is3D && !showUnderground3D) {
            const updateVisibility = () => {
                if (!viewerRef.current) return;
                const height = viewerRef.current.camera.positionCartographic.height;
                const showModels = height <= ZOOM_3D_THRESHOLD;
                entityPairsRef.current.forEach(({ billboard, model }) => {
                    billboard.show = !showModels;
                    model.show = showModels;
                });
            };

            updateVisibility();

            removeListener = viewer.camera.changed.addEventListener(updateVisibility);
            viewer.camera.percentageChanged = 0.1;
        }

        return () => {
            isActive = false;
            if (removeListener) removeListener();
        };
    }, [
        assets,
        is3D,
        showUnderground3D,
        specMap,
        filterDirectoriesLength,
        selectedDirectoriesLength,
        projectIdFilter,
        roadIdFilter,
        areaCodeFilter,
        idDirectoriesStr,
        terrainProvider,
        benchmarkElevation,
        terrainProfileMap,
        terrainSamplingReady,
        showAllCatchments,
        showAllSubzones,
        filterOptions?.catchmentZones?.length,
        filterOptions?.drainageSubzones?.length,
    ]);

    // Lightweight effect: chỉ cập nhật style highlight khi selectedAssetId thay đổi
    // KHÔNG redraw toàn bộ → tránh nhấp nháy
    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;

        const allEntities = clusterDataSourceRef.current
            ? [...viewer.entities.values, ...clusterDataSourceRef.current.entities.values]
            : viewer.entities.values;
        allEntities.forEach((entity: Cesium.Entity) => {
            const assetId = (entity as any)._assetId;
            if (!assetId) return;
            const style = (entity as any)._originalStyle;
            if (!style) return;

            const isSelected = assetId === selectedAssetId;

            if (style.type === 'billboard' && entity.billboard) {
                entity.billboard.width = new Cesium.ConstantProperty(isSelected ? 44 : 32);
                entity.billboard.height = new Cesium.ConstantProperty(isSelected ? 44 : 32);
                entity.billboard.color = new Cesium.ConstantProperty(isSelected ? Cesium.Color.CYAN : style.color);
                entity.billboard.pixelOffset = new Cesium.ConstantProperty(
                    new Cesium.Cartesian2(0, isSelected ? -8 : 0)
                );
            } else if (style.type === 'model' && entity.model) {
                entity.model.color = new Cesium.ConstantProperty(
                    isSelected ? Cesium.Color.CYAN.withAlpha(0.8) : style.color
                );
                entity.model.silhouetteColor = new Cesium.ConstantProperty(
                    isSelected ? Cesium.Color.RED : style.silhouetteColor
                );
                entity.model.silhouetteSize = new Cesium.ConstantProperty(
                    isSelected ? 5.0 : style.silhouetteSize
                );
            } else if (style.type === 'polyline' && entity.polyline) {
                entity.polyline.width = new Cesium.ConstantProperty(
                    isSelected ? style.width + 3 : style.width
                );
                entity.polyline.material = isSelected
                    ? new Cesium.ColorMaterialProperty(style.highlightColor)
                    : new Cesium.ColorMaterialProperty(style.material);
            } else if (style.type === 'polygon') {
                if (entity.polygon) {
                    entity.polygon.material = isSelected
                        ? new Cesium.ColorMaterialProperty(style.highlightColor.withAlpha(0.6))
                        : new Cesium.ColorMaterialProperty(style.fillMaterial);
                }
                if (entity.polyline) {
                    entity.polyline.material = isSelected
                        ? new Cesium.ColorMaterialProperty(style.highlightColor)
                        : new Cesium.ColorMaterialProperty(style.strokeMaterial);
                }
            } else if (style.type === 'pipe' && entity.polylineVolume) {
                entity.polylineVolume.material = isSelected
                    ? new Cesium.ColorMaterialProperty(style.highlightColor)
                    : new Cesium.ColorMaterialProperty(style.material);
            }
        });
    }, [selectedAssetId]);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer) return;
        let removeCameraListener: (() => void) | undefined;

        if (showUnderground3D) {
            if (!is3D) setIs3D(true);

            if (!originalTerrainRef.current) {
                originalTerrainRef.current = viewer.terrainProvider;
            }

            viewer.scene.globe.baseColor = Cesium.Color.WHITESMOKE;
            viewer.scene.globe.enableLighting = false;
            viewer.scene.fog.enabled = false;

            Cesium.createWorldTerrainAsync({ requestVertexNormals: false, requestWaterMask: false })
                .then(tp => {
                    if (!viewerRef.current) return;
                    viewerRef.current.terrainProvider = tp;
                    setTerrainProvider(tp);
                    viewerRef.current.scene.screenSpaceCameraController.enableCollisionDetection = false;
                    viewerRef.current.scene.globe.depthTestAgainstTerrain = false;
                    if (!originalTerrainRef.current) {
                        originalTerrainRef.current = tp;
                    }
                })
                .catch(() => {
                    viewer.scene.screenSpaceCameraController.enableCollisionDetection = false;
                    viewer.scene.globe.depthTestAgainstTerrain = false;
                });

            viewer.camera.flyTo({
                destination: viewer.camera.position,
                orientation: {
                    heading: viewer.camera.heading,
                    pitch: Cesium.Math.toRadians(-45),
                    roll: 0,
                },
                duration: 0.8,
            });

            const onCameraChange = () => {
                if (!viewerRef.current) return;
                applyGlobeTranslucency(viewerRef.current, true, groundAlphaRef.current);
            };
            removeCameraListener = viewer.camera.changed.addEventListener(onCameraChange);
            viewer.camera.percentageChanged = 0.01;
            onCameraChange();
        } else {
            viewer.scene.globe.translucency.enabled = false;
            viewer.scene.screenSpaceCameraController.enableCollisionDetection = true;
            viewer.scene.globe.depthTestAgainstTerrain = true;
            viewer.scene.globe.baseColor = Cesium.Color.TRANSPARENT;
            viewer.scene.globe.enableLighting = true;
            viewer.scene.fog.enabled = true;
        }

        return () => {
            if (removeCameraListener) removeCameraListener();
        };
    }, [showUnderground3D, is3D]);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer || !showUnderground3D) return;
        applyGlobeTranslucency(viewer, showUnderground3D, groundAlpha);
    }, [groundAlpha, showUnderground3D]);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (basemapMenuRef.current && !basemapMenuRef.current.contains(e.target as Node)) {
                setBasemapMenuOpen(false)
            }
            if (boundaryMenuRef.current && !boundaryMenuRef.current.contains(e.target as Node)) {
                setBoundaryMenuOpen(false)
            }
        }
        document.addEventListener('mousedown', handler)
        return () => document.removeEventListener('mousedown', handler)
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

    const handleLocate = useCallback(() => {
        if (!navigator.geolocation) return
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
            () => { setLocating(false) },
            { enableHighAccuracy: true, timeout: 10_000 },
        )
    }, [])

    const handleZoomIn = useCallback(() => {
        viewerRef.current?.camera.zoomIn(300)
    }, [])

    const handleZoomOut = useCallback(() => {
        viewerRef.current?.camera.zoomOut(300)
    }, [])

    const handleResetNorth = useCallback(() => {
        if (viewerRef.current) resetCameraToNorth(viewerRef.current)
    }, [])

    return (
        <Box sx={{ position: 'relative', height: '100%', width: '100%' }}>
            <div ref={ref} style={{ height: '100%', width: '100%', minHeight: 600, position: 'relative' }} />

            <Box sx={{ position: 'absolute', top: 12, right: 12, zIndex: 20, display: 'flex', alignItems: 'center', gap: 1 }}>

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

                <Box ref={boundaryMenuRef} sx={{ position: 'relative' }}>
                    <Button
                        onClick={() => setBoundaryMenuOpen(v => !v)}
                        startIcon={<MapOutlinedIcon sx={{ fontSize: 16 }} />}
                        endIcon={
                            <KeyboardArrowDownIcon sx={{
                                fontSize: 16,
                                transition: 'transform 0.15s',
                                transform: boundaryMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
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
                        Ranh giới
                    </Button>
                    {boundaryMenuOpen && (
                        <Box sx={{
                            position: 'absolute', top: 'calc(100% + 4px)', right: 0, zIndex: 20,
                            bgcolor: 'white', border: '1px solid #e5e7eb',
                            borderRadius: '8px', boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                            overflow: 'hidden', minWidth: 220,
                            p: 1.5, display: 'flex', flexDirection: 'column', gap: 1
                        }}>
                            <Box
                                onClick={() => setShowAllCatchments(v => !v)}
                                sx={{
                                    display: 'flex', alignItems: 'center', gap: 1.5,
                                    px: 1.5, py: 1, cursor: 'pointer', fontSize: '0.813rem',
                                    color: '#374151', borderRadius: '6px',
                                    '&:hover': { bgcolor: '#f9fafb' },
                                }}
                            >
                                <Box sx={{
                                    width: 16, height: 16, border: '1.5px solid #d1d5db',
                                    borderRadius: '3px', display: 'flex', alignItems: 'center',
                                    justifyContent: 'center', bgcolor: showAllCatchments ? '#f97316' : 'transparent',
                                    borderColor: showAllCatchments ? '#f97316' : '#d1d5db',
                                    color: 'white', transition: 'all 0.1s',
                                }}>
                                    {showAllCatchments && <CheckIcon sx={{ fontSize: 12, fontWeight: 'bold' }} />}
                                </Box>
                                <span>Ranh giới Lưu vực</span>
                            </Box>
                            <Box
                                onClick={() => setShowAllSubzones(v => !v)}
                                sx={{
                                    display: 'flex', alignItems: 'center', gap: 1.5,
                                    px: 1.5, py: 1, cursor: 'pointer', fontSize: '0.813rem',
                                    color: '#374151', borderRadius: '6px',
                                    '&:hover': { bgcolor: '#f9fafb' },
                                }}
                            >
                                <Box sx={{
                                    width: 16, height: 16, border: '1.5px solid #d1d5db',
                                    borderRadius: '3px', display: 'flex', alignItems: 'center',
                                    justifyContent: 'center', bgcolor: showAllSubzones ? '#10b981' : 'transparent',
                                    borderColor: showAllSubzones ? '#10b981' : '#d1d5db',
                                    color: 'white', transition: 'all 0.1s',
                                }}>
                                    {showAllSubzones && <CheckIcon sx={{ fontSize: 12, fontWeight: 'bold' }} />}
                                </Box>
                                <span>Ranh giới Tiểu vùng</span>
                            </Box>
                        </Box>
                    )}
                </Box>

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

                {is3D && (
                    <Tooltip title={showUnderground3D ? 'Ẩn cống 3D ngầm' : 'Hiện cống 3D ngầm'}>
                        <IconButton
                            onClick={() => setShowUnderground3D(prev => !prev)}
                            sx={{
                                bgcolor: showUnderground3D ? '#0D47A1' : 'white',
                                color: showUnderground3D ? 'white' : '#374151',
                                border: '1px solid #e5e7eb', borderRadius: '8px',
                                width: 36, height: 36, boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                                fontSize: '0.75rem', fontWeight: 700,
                                '&:hover': { bgcolor: showUnderground3D ? '#1565C0' : '#f9fafb' },
                            }}
                        >
                            🔩
                        </IconButton>
                    </Tooltip>
                )}

                <Box sx={{
                    display: 'inline-flex', overflow: 'hidden', borderRadius: '8px',
                    border: '1px solid #e5e7eb', bgcolor: 'white', height: 36,
                    boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                }}>
                    <DrainageSegBtn active={!is3D} onClick={() => { setIs3D(false); setShowUnderground3D(false); switchBasemap('GOOGLE'); }}>
                        <MapOutlinedIcon sx={{ fontSize: 16 }} /> 2D
                    </DrainageSegBtn>
                    <DrainageSegBtn active={is3D} onClick={() => { setIs3D(true); setShowUnderground3D(true); switchBasemap('GOOGLE_SATELLITE'); }} leftBorder>
                        <PublicIcon sx={{ fontSize: 16 }} /> 3D
                    </DrainageSegBtn>
                </Box>

                <Tooltip title="Chia sẻ link bản đồ">
                    <IconButton
                        onClick={() => {
                            navigator.clipboard.writeText(window.location.href).then(() => {
                                const { toast } = require('react-toastify')
                                toast.success('Đã sao chép link bản đồ!', { autoClose: 2000 })
                            })
                        }}
                        sx={{
                            bgcolor: 'white', color: '#374151', border: '1px solid #e5e7eb', borderRadius: '8px',
                            width: 36, height: 36, boxShadow: '0 2px 4px rgba(0,0,0,0.08)',
                            '&:hover': { bgcolor: '#f9fafb' },
                        }}
                    >
                        <ShareIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                </Tooltip>
            </Box>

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
                <Box sx={{ height: '1px', bgcolor: '#e5e7eb' }} />
                <Tooltip title="Xoay về hướng Bắc" arrow placement="left">
                    <IconButton
                        onClick={handleResetNorth}
                        sx={{ width: 36, height: 36, color: '#374151', borderRadius: 0, '&:hover': { bgcolor: '#f9fafb' } }}
                    >
                        <ExploreIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                </Tooltip>
            </Box>

            {showUnderground3D && (
                <Paper
                    elevation={4}
                    sx={{
                        position: 'absolute', bottom: 24, right: 12, zIndex: 10,
                        p: '10px 14px 8px', borderRadius: '10px', minWidth: 140,
                        bgcolor: 'rgba(13,71,161,0.92)', color: 'white',
                        backdropFilter: 'blur(6px)',
                    }}
                >
                    <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.3, display: 'block', mb: 0.5 }}>
                        Độ mờ mặt đất
                    </Typography>
                    <Slider
                        value={groundAlpha}
                        onChange={(_e, v) => setGroundAlpha(v as number)}
                        min={0} max={95} step={5}
                        size="small"
                        sx={{
                            color: 'white', py: '6px',
                            '& .MuiSlider-thumb': { width: 14, height: 14, bgcolor: 'white' },
                            '& .MuiSlider-rail': { bgcolor: 'rgba(255,255,255,0.3)' },
                        }}
                    />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: -0.5 }}>
                        <Typography variant="caption" sx={{ opacity: 0.75, fontSize: '0.62rem' }}>Trong suốt</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700, fontSize: '0.7rem' }}>{groundAlpha}%</Typography>
                        <Typography variant="caption" sx={{ opacity: 0.75, fontSize: '0.62rem' }}>Đục</Typography>
                    </Box>
                </Paper>
            )}
        </Box>
    )
}

function DrainageSegBtn({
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
