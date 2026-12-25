'use client'

import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import { toast } from 'react-toastify'
import Button from '@mui/material/Button'
import ButtonGroup from '@mui/material/ButtonGroup'
import Typography from '@mui/material/Typography'
import Tooltip from '@mui/material/Tooltip'
import IconButton from '@mui/material/IconButton'
import LocationOnIcon from '@mui/icons-material/LocationOn'
import PolylineIcon from '@mui/icons-material/Polyline'
import PolygonIcon from '@mui/icons-material/CropLandscapeOutlined'
import DeleteIcon from '@mui/icons-material/Delete'
import AddIcon from '@mui/icons-material/Add'
import RemoveIcon from '@mui/icons-material/Remove'
import LayersIcon from '@mui/icons-material/Layers'
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown'
import CheckIcon from '@mui/icons-material/Check'
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline'
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline'
import FullscreenIcon from '@mui/icons-material/Fullscreen'
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit'
import ExploreIcon from '@mui/icons-material/Explore'
import { DEFAULT_OBJECT_3D } from '@/lib/mocks/drainageMock'
import type { DrainageAssetSpec } from '@/models/drainage-asset'
import type { DrainageGeometryType } from '@/config/drainageAssetConfig'
import { DEFAULT_DRAINAGE_STYLE } from '@/config/drainageAssetConfig'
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
import { Polygon } from 'recharts'
import { useFullscreenBox } from '@/lib/hooks/useFullscreenBox'
import { resolveAttachmentUrl } from '@/lib/services/api'
import { addSovereigntyLabels } from '@/lib/cesiumSovereigntyLabels'
import { resolvePolygonFillOpacity } from '@/lib/mapStyleUtils'
import { resetCameraToNorth } from '@/lib/cesiumCameraUtils'
import { safeColor } from '@/lib/cesiumColorUtils'

// Icon mặc định hiển thị trên bản đồ khi không có ảnh tùy chỉnh
const DEFAULT_2D_IMAGE = resolveAttachmentUrl(process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE || 'https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png')

// 3 chế độ vẽ: đặt điểm | vẽ đường | vẽ vùng
type DrawMode = 'point' | 'line' | 'polygon'

// Dữ liệu geometry chuẩn GeoJSON-like
interface GeometryValue {
  type: DrainageGeometryType
  coordinates: any
}

// Trạng thái context menu (chuột phải khi chỉnh sửa vertex)
interface ContextMenuState {
  x: number          // vị trí pixel X trên màn hình
  y: number          // vị trí pixel Y trên màn hình
  vertexIndex: number      // index vertex đang click (>=0 nếu click trúng vertex)
  edgeInsertIndex: number  // index chèn thêm điểm vào cạnh (>=0 nếu click trúng cạnh)
}

// Props của component
interface LocationPickerMapProps {
  location: any                        // Dữ liệu vị trí hiện tại (GeoJSON geometry)
  onLocationChange?: (loc: any) => void // Callback khi người dùng thay đổi vị trí
  activeTabIdx?: number                // Tab đang active: 0=2D, 1=3D
  modelUrl?: string                    // URL model GLTF cho chế độ 3D
  bearing?: number                     // Góc xoay của model 3D (độ)
  scale?: number                       // Tỉ lệ model 3D
  height?: number                      // Độ cao so với mặt đất (meter)
  defaultLocation?: [number, number]   // Tọa độ mặc định [lng, lat]
  image2DUrl?: string                  // URL ảnh icon cho chế độ 2D
  geometryType?: DrainageGeometryType  // Loại geometry: Point | LineString | Polygon
  style?: Partial<DrainageAssetSpec> | null // Style màu sắc, độ rộng...
  boundaryGeoJson?: any                // Ranh giới địa lý được vẽ dưới dạng geojson
  existingAssets?: any[]               // Các tài sản hiện có cùng khu vực/dự án
  editingAssetId?: string              // ID của tài sản đang chỉnh sửa
}


// Chuyển chuỗi màu CSS (#hex, rgb...) sang Cesium.Color, nếu lỗi thì dùng fallback
// Chuyển đổi tọa độ Cartesian3 (3D xyz) của Cesium sang [lng, lat] độ thập phân
function toLonLat(cartesian: Cesium.Cartesian3): [number, number] {
  const cartographic = Cesium.Cartographic.fromCartesian(cartesian)
  return [
    Cesium.Math.toDegrees(cartographic.longitude),
    Cesium.Math.toDegrees(cartographic.latitude),
  ]
}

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

/**
 * Chuẩn hóa giá trị location thành GeometryValue đúng kiểu.
 * - Nếu location đã có dạng GeoJSON hợp lệ VÀ type khớp geometryType → trả nguyên
 * - Nếu type không khớp geometryType → trả geometry rỗng đúng kiểu
 *   (ví dụ: location={type:'Point'} nhưng geometryType='LineString' → trả LineString rỗng)
 * - Nếu chưa có dạng GeoJSON → tạo geometry rỗng phù hợp với geometryType
 */
// Hỗ trợ chuyển đổi bất kỳ định dạng tọa độ nào (object, string, array lồng) thành [number, number] số thực hợp lệ
function parsePointCoordinates(coord: any, fallback: [number, number]): [number, number] {
  if (!coord) return fallback

  // Trường hợp là Mảng
  if (Array.isArray(coord)) {
    // Nếu mảng bị lồng nhiều lớp, ví dụ [[108.2, 16.0]]
    if (Array.isArray(coord[0])) {
      return parsePointCoordinates(coord[0], fallback)
    }
    // Nếu phần tử đầu tiên là object: [{lng: 108.2, lat: 16.0}]
    if (coord[0] && typeof coord[0] === 'object' && !Array.isArray(coord[0])) {
      return parsePointCoordinates(coord[0], fallback)
    }

    const lng = Number(coord[0])
    const lat = Number(coord[1])
    if (!isNaN(lng) && !isNaN(lat)) {
      return [lng, lat]
    }
  }

  // Trường hợp là Object: {lng, lat} hoặc {longitude, latitude} hoặc {x, y}
  if (typeof coord === 'object') {
    const lngVal = coord.lng ?? coord.longitude ?? coord.x ?? coord.lon
    const latVal = coord.lat ?? coord.latitude ?? coord.y
    const lng = Number(lngVal)
    const lat = Number(latVal)
    if (!isNaN(lng) && !isNaN(lat)) {
      return [lng, lat]
    }
  }

  // Trường hợp là Chuỗi: "108.2068, 16.0471"
  if (typeof coord === 'string') {
    const parts = coord.split(',').map((s) => Number(s.trim()))
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      return [parts[0], parts[1]]
    }
  }

  return fallback
}

/**
 * Chuẩn hóa giá trị location thành GeometryValue đúng kiểu.
 * - Luôn ép toàn bộ tọa độ về định dạng số thực [number, number] để tránh lỗi thư viện Cesium
 */
function normalizeGeometry(location: any, geometryType: DrainageGeometryType, fallback: [number, number]): GeometryValue {
  if (geometryType === 'Polygon') {
    if (location?.type === 'Polygon' && Array.isArray(location.coordinates?.[0])) {
      const parsedRing = location.coordinates[0].map((c: any) => parsePointCoordinates(c, fallback))
      return { type: 'Polygon', coordinates: [parsedRing] }
    }
    const ring = Array.isArray(location?.[0]?.[0]) ? location : []
    const parsedRing = ring.map((c: any) => parsePointCoordinates(c, fallback))
    return { type: 'Polygon', coordinates: [parsedRing] }
  }

  if (geometryType === 'LineString') {
    if (location?.type === 'LineString' && Array.isArray(location.coordinates)) {
      const parsedCoords = location.coordinates.map((c: any) => parsePointCoordinates(c, fallback))
      return { type: 'LineString', coordinates: parsedCoords }
    }
    const coords = Array.isArray(location?.[0]) ? location : []
    const parsedCoords = coords.map((c: any) => parsePointCoordinates(c, fallback))
    return { type: 'LineString', coordinates: parsedCoords }
  }

  // Mặc định là Point
  if (location?.type === 'Point' && location.coordinates !== undefined) {
    return { type: 'Point', coordinates: parsePointCoordinates(location.coordinates, fallback) }
  }
  return { type: 'Point', coordinates: parsePointCoordinates(location, fallback) }
}

// Map geometryType sang DrawMode mặc định khi component khởi tạo
function initialMode(geometryType: DrainageGeometryType): DrawMode {
  if (geometryType === 'LineString') return 'line'
  if (geometryType === 'Polygon') return 'polygon'
  return 'point'
}

/**
 * Tìm vị trí index để chèn vertex mới vào cạnh gần nhất khi chuột phải.
 * Thuật toán: chiếu điểm position lên từng cạnh, tìm cạnh có khoảng cách gần nhất.
 * Trả về index để splice() vào editVerticesRef (= index sau điểm đầu cạnh).
 * Trả về -1 nếu không đủ vertex.
 */
function findNearestEdgeInsertIdx(
  position: Cesium.Cartesian3,
  vertices: Cesium.Cartesian3[],
  isPolygon: boolean
): number {
  if (vertices.length < 2) return -1

  let minDist = Infinity
  let bestIdx = -1
  // Polygon: kiểm tra cả cạnh cuối nối lại đầu; Line: chỉ các cạnh liên tiếp
  const segmentCount = isPolygon ? vertices.length : vertices.length - 1

  for (let i = 0; i < segmentCount; i++) {
    const j = (i + 1) % vertices.length
    const a = vertices[i]
    const b = vertices[j]

    // Vector cạnh ab và vector từ a đến position (ap)
    const ab = Cesium.Cartesian3.subtract(b, a, new Cesium.Cartesian3())
    const ap = Cesium.Cartesian3.subtract(position, a, new Cesium.Cartesian3())
    const abLen2 = Cesium.Cartesian3.dot(ab, ab)
    if (abLen2 === 0) continue

    // t = tham số chiếu (0..1), clamp để nằm trong đoạn cạnh
    const t = Math.max(0, Math.min(1, Cesium.Cartesian3.dot(ap, ab) / abLen2))

    // Điểm gần nhất trên cạnh
    const closest = Cesium.Cartesian3.add(
      a,
      Cesium.Cartesian3.multiplyByScalar(ab, t, new Cesium.Cartesian3()),
      new Cesium.Cartesian3()
    )

    const dist = Cesium.Cartesian3.distance(position, closest)
    if (dist < minDist) {
      minDist = dist
      bestIdx = i + 1  // chèn sau điểm a (index i), tức là tại vị trí i+1
    }
  }

  return bestIdx
}

import { isPointInGeoJson, isGeometryInBoundary } from '@/utils/boundaryGeojson'

export { isPointInGeoJson, isGeometryInBoundary }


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
  geometryType = 'Point',
  style,
  boundaryGeoJson,
  existingAssets,
  editingAssetId,
}: LocationPickerMapProps) {
  const ref = useRef<HTMLDivElement>(null)           // DOM container cho Cesium gắn vào
  const viewerRef = useRef<Cesium.Viewer | null>(null) // Instance Cesium Viewer

  // point2DEntityRef: billboard (ảnh icon 32x32) hiển thị khi mode 2D + loại Point
  const point2DEntityRef = useRef<Cesium.Entity | null>(null)
  // point3DEntityRef: model GLTF 3D hiển thị khi mode 3D + loại Point
  const point3DEntityRef = useRef<Cesium.Entity | null>(null)

  const existingAssetEntitiesRef = useRef<Cesium.Entity[]>([])

  // Các entity tạm thời khi đang vẽ line/polygon (click từng điểm)
  const drawnEntitiesRef = useRef<Cesium.Entity[]>([])      // Danh sách điểm đã click (pixelSize:8)
  const drawingPointsRef = useRef<Cesium.Cartesian3[]>([])  // Tọa độ Cartesian3 tương ứng
  const drawingShapeRef = useRef<Cesium.Entity | null>(null) // Entity polyline/polygon đang vẽ
  const floatingPointRef = useRef<Cesium.Entity | null>(null) // Điểm đầu tiên khi bắt đầu vẽ

  const editVerticesRef = useRef<Cesium.Cartesian3[]>([])    // Tọa độ các vertex đang chỉnh sửa
  const vertexEntitiesRef = useRef<Cesium.Entity[]>([])      // Entity handle trắng tại mỗi vertex
  const editShapeEntityRef = useRef<Cesium.Entity | null>(null) // Entity polyline/polygon edit
  const dragVertexIdxRef = useRef(-1)     // Index vertex đang bị kéo (-1 = không kéo)
  /**
   * Flag quan trọng: khi TRUE, main useEffect sẽ EARLY RETURN (không reset Cesium state).
   * Set = true trước khi emit geometry từ edit (kéo vertex, thêm/xóa vertex)
   * để tránh React re-render làm mất trạng thái chỉnh sửa.
   * Được reset = false ngay trong early-return path.
   */
  const emittedFromEditRef = useRef(false)

  const is3D = false                              // Chỉ hiển thị 2D trên trang này
  const [drawMode, setDrawMode] = useState<DrawMode>(initialMode(geometryType)) // Chế độ vẽ hiện tại
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null) // Context menu chuột phải
  const [currentBasemap, setCurrentBasemap] = useState<BasemapKey>(DEFAULT_BASEMAP) // Basemap đang dùng
  const [basemapMenuOpen, setBasemapMenuOpen] = useState(false)        // Trạng thái mở/đóng dropdown basemap
  const { containerRef: rootBoxRef, isFullscreen, toggleFullscreen, fullscreenSx } = useFullscreenBox<HTMLDivElement>() // Mở rộng toàn màn hình (không che sidebar/topbar)
  const basemapMenuRef = useRef<HTMLDivElement>(null)   // Ref để detect click ngoài dropdown
  const prevBasemapRef = useRef<BasemapKey>(DEFAULT_BASEMAP) // Lưu basemap trước khi chuyển sang 3D satellite

  // geometry: chuẩn hóa location prop thành GeometryValue {type, coordinates}
  const geometry = useMemo(
    () => normalizeGeometry(location, geometryType, defaultLocation),
    [location, geometryType, defaultLocation]
  )

  // force3DMode: chỉ hiển thị 2D nên luôn là false
  const force3DMode = false
  // effectiveIs3D: chỉ hiển thị 2D nên luôn là false
  const effectiveIs3D = false

  // pointCoordinates: tọa độ trung tâm để camera bay đến khi khởi tạo
  // - Point: lấy tọa độ trực tiếp
  // - LineString: lấy điểm giữa
  // - Polygon: tính trung tâm (centroid)
  const pointCoordinates: [number, number] = useMemo(() => {
    if (geometry.type === 'Point') return geometry.coordinates as [number, number];
    if (geometry.type === 'LineString') {
      const coords = geometry.coordinates as [number, number][];
      if (coords.length > 0) return coords[Math.floor(coords.length / 2)];
    }
    if (geometry.type === 'Polygon') {
      const ring = (geometry.coordinates as [number, number][][])[0];
      if (ring?.length > 0) {
        const lng = ring.reduce((s, c) => s + c[0], 0) / ring.length;
        const lat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
        return [lng, lat] as [number, number];
      }
    }
    return defaultLocation;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geometry.type, geometry.coordinates, defaultLocation])
  // Màu sắc/kích thước lấy từ style prop, fallback về DEFAULT_DRAINAGE_STYLE
  const lineColor = safeColor(style?.line_color, DEFAULT_DRAINAGE_STYLE.lineColor)
  const lineWidth = style?.line_width ?? DEFAULT_DRAINAGE_STYLE.lineWidth
  const polygonFill = safeColor(
    style?.polygon_fill_color,
    DEFAULT_DRAINAGE_STYLE.polygonFillColor,
    style?.polygon_fill_opacity ?? DEFAULT_DRAINAGE_STYLE.polygonFillOpacity
  )
  const polygonStroke = safeColor(style?.polygon_stroke_color, DEFAULT_DRAINAGE_STYLE.polygonStrokeColor)
  let iconUrl = image2DUrl || style?.default_2d || DEFAULT_2D_IMAGE
  if (iconUrl && iconUrl.startsWith('/assets/')) {
    iconUrl = DEFAULT_2D_IMAGE
  } else {
    iconUrl = resolveAttachmentUrl(iconUrl)
  }

  // Vấn đề: Cesium event handlers (LEFT_CLICK, MOUSE_MOVE...) được tạo 1 lần trong
  // useEffect([], []) nên chúng KHÔNG thể đọc React state mới nhất qua closure.
  // Giải pháp: tạo ref mirror cho mỗi state/prop, cập nhật ref.current mỗi render.
  // Cesium handlers đọc từ ref.current để luôn có giá trị mới nhất.
  const drawModeRef = useRef(drawMode)
  const is3DRef = useRef(effectiveIs3D)
  const bearingRef = useRef(bearing)
  const onLocationChangeRef = useRef(onLocationChange)
  const geometryRef = useRef(geometry)  // Dùng để check geometry.type trong switchDrawMode
  const boundaryGeoJsonRef = useRef(boundaryGeoJson)

  // Cập nhật ref mỗi render (đồng bộ, không gây re-render)
  drawModeRef.current = drawMode
  is3DRef.current = effectiveIs3D
  bearingRef.current = bearing
  onLocationChangeRef.current = onLocationChange
  geometryRef.current = geometry
  boundaryGeoJsonRef.current = boundaryGeoJson

  // Xóa tất cả các handle vertex (chấm trắng viền xanh) khỏi viewer
  const removeVertexHandles = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    vertexEntitiesRef.current.forEach((e) => viewer.entities.remove(e))
    vertexEntitiesRef.current = []
  }, [])

  // Xóa entity edit shape (polyline/polygon đang trong trạng thái chỉnh sửa)
  const removeEditShape = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (editShapeEntityRef.current) {
      viewer.entities.remove(editShapeEntityRef.current)
      editShapeEntityRef.current = null
    }
  }, [])

  // Ẩn triệt để cả entity.show lẫn billboard.show/model.show
  const hidePointMarkers = useCallback(() => {
    if (point2DEntityRef.current) {
      point2DEntityRef.current.show = false
      if (point2DEntityRef.current.billboard) {
        point2DEntityRef.current.billboard.show = new Cesium.ConstantProperty(false) as any
      }
    }
    if (point3DEntityRef.current) {
      point3DEntityRef.current.show = false
    }
  }, [])

  // Hiện billboard/model tùy theo 2D/3D
  const showPointMarker = useCallback((is3D: boolean) => {
    if (point2DEntityRef.current) {
      point2DEntityRef.current.show = !is3D
      if (point2DEntityRef.current.billboard) {
        point2DEntityRef.current.billboard.show = new Cesium.ConstantProperty(!is3D) as any
      }
    }
    if (point3DEntityRef.current) {
      point3DEntityRef.current.show = is3D
    }
  }, [])

  const purgeNonPermanentEntities = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    const p2d = point2DEntityRef.current
    const p3d = point3DEntityRef.current
    const snapshot = viewer.entities.values.slice()
    let removed = 0
    for (let i = 0; i < snapshot.length; i++) {
      const ent = snapshot[i]
      if (ent !== p2d && ent !== p3d && !(ent as any)._isSovereigntyMarker && !(ent as any)._isExistingAsset) {
        viewer.entities.remove(ent)
        removed++
      }
    }
    if (removed > 0) {
    }
    drawnEntitiesRef.current = []
    vertexEntitiesRef.current = []
    editVerticesRef.current = []
    editShapeEntityRef.current = null
    drawingPointsRef.current = []
    drawingShapeRef.current = null
    floatingPointRef.current = null
  }, [])

  /**
   * Xóa tất cả entity của pha EDIT:
   * - drawnEntitiesRef: các điểm đã click (pixelSize:8)
   * - vertexEntities: handle vertex (chấm trắng)
   * - editShape: polyline/polygon chỉnh sửa
   * - editVerticesRef: reset mảng tọa độ
   * Gọi khi: switchDrawMode, hoàn thành vẽ, hoặc khi React re-render (main useEffect)
   */
  const removeDrawnEntities = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    drawnEntitiesRef.current.forEach((entity) => viewer.entities.remove(entity))
    drawnEntitiesRef.current = []
    removeVertexHandles()
    removeEditShape()
    editVerticesRef.current = []
  }, [removeVertexHandles, removeEditShape])

  /**
   * Xóa các entity của pha DRAWING (đang vẽ dở):
   * - drawingShapeRef: entity polyline/polygon preview
   * - floatingPointRef: điểm đầu tiên
   * - drawingPointsRef: reset array tọa độ
   * Gọi khi: double-click kết thúc, hoặc switch mode
   */
  const clearActiveDrawing = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (drawingShapeRef.current) viewer.entities.remove(drawingShapeRef.current)
    if (floatingPointRef.current) viewer.entities.remove(floatingPointRef.current)
    drawingPointsRef.current = []
    drawingShapeRef.current = null
    floatingPointRef.current = null
  }, [])

  const pickGlobe = useCallback((position: Cesium.Cartesian2) => {
    const viewer = viewerRef.current
    if (!viewer) return undefined

    // 1. Thử pick đối tượng 3D (ví dụ: đường ống, hố ga, mô hình mẫu) để lấy tọa độ bề mặt chính xác
    if (viewer.scene.pickPositionSupported) {
      const pickedObject = viewer.scene.pick(position)
      if (Cesium.defined(pickedObject)) {
        const activeEntity = is3DRef.current ? point3DEntityRef.current : point2DEntityRef.current
        // Bỏ qua các helper entities dùng cho việc vẽ/chỉnh sửa để tránh tự bắt dính
        if (
          pickedObject.id &&
          pickedObject.id !== activeEntity &&
          !vertexEntitiesRef.current.includes(pickedObject.id) &&
          pickedObject.id !== editShapeEntityRef.current &&
          pickedObject.id !== drawingShapeRef.current &&
          pickedObject.id !== floatingPointRef.current
        ) {
          const pickedPos = viewer.scene.pickPosition(position)
          if (Cesium.defined(pickedPos)) {
            return pickedPos
          }
        }
      }
    }

    // 2. Fallback: Raycast xuống bề mặt địa hình (globe)
    const ray = viewer.camera.getPickRay(position)
    return ray ? viewer.scene.globe.pick(ray, viewer.scene) : undefined
  }, [])

  // Emit geometry lên parent component thông qua onLocationChange callback
  // Dùng ref để không cần deps (callback luôn gọi version mới nhất)
  const emitGeometry = useCallback((nextGeometry: GeometryValue) => {
    if (boundaryGeoJsonRef.current && !isGeometryInBoundary(nextGeometry, boundaryGeoJsonRef.current)) {
      toast.warn("Cảnh báo: Vị trí nằm ngoài ranh giới đã chọn!");
    }
    onLocationChangeRef.current?.(nextGeometry)
  }, [])

  // Rebuild toàn bộ handle vertex (xóa cũ, tạo lại từ editVerticesRef)
  // Gọi sau mỗi lần editVerticesRef thay đổi (thêm/xóa/kéo vertex)
  const rebuildVertexHandles = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    removeVertexHandles()
    editVerticesRef.current.forEach((pos) => {
      const entity = viewer.entities.add({
        position: pos,
        point: {
          color: Cesium.Color.WHITE,
          pixelSize: 10,
          outlineColor: Cesium.Color.fromCssColorString('#1976d2'),
          outlineWidth: 2,
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        },
      })
      vertexEntitiesRef.current.push(entity)
    })
  }, [removeVertexHandles])

  /**
   * Emit geometry hiện tại từ editVerticesRef lên parent.
   * QUAN TRỌNG: set emittedFromEditRef.current = true TRƯỚC khi emit,
   * để main useEffect biết đây là update từ edit → early return,
   * không reset lại Cesium entities (giữ nguyên edit shape + vertex handles).
   */
  const emitCurrentEditGeometry = useCallback(() => {
    const mode = drawModeRef.current
    const coords = editVerticesRef.current.map(toLonLat)
    emittedFromEditRef.current = true  // ← báo hiệu cho main useEffect
    if (mode === 'polygon') {
      coords.push([...coords[0]] as [number, number])  // đóng ring
      emitGeometry({ type: 'Polygon', coordinates: [coords] })
    } else {
      emitGeometry({ type: 'LineString', coordinates: coords })
    }
  }, [emitGeometry])

  // Thêm vertex mới vào giữa cạnh (gọi từ context menu "Thêm điểm")
  const handleAddVertex = useCallback(() => {
    if (!contextMenu || contextMenu.edgeInsertIndex < 0) return
    if (editVerticesRef.current.length < 2) return

    const idx = contextMenu.edgeInsertIndex
    const prevIdx = idx - 1
    const nextIdx = idx < editVerticesRef.current.length ? idx : 0

    const mid = Cesium.Cartesian3.midpoint(
      editVerticesRef.current[prevIdx],
      editVerticesRef.current[nextIdx],
      new Cesium.Cartesian3()
    )

    editVerticesRef.current.splice(idx, 0, mid)
    rebuildVertexHandles()
    emitCurrentEditGeometry()
    setContextMenu(null)
  }, [contextMenu, rebuildVertexHandles, emitCurrentEditGeometry])

  // Xóa vertex tại vị trí đã click (gọi từ context menu "Xóa điểm")
  const handleDeleteVertex = useCallback(() => {
    if (!contextMenu || contextMenu.vertexIndex < 0) return

    const mode = drawModeRef.current
    const minVertices = mode === 'polygon' ? 3 : 2
    if (editVerticesRef.current.length <= minVertices) return

    editVerticesRef.current.splice(contextMenu.vertexIndex, 1)
    rebuildVertexHandles()
    emitCurrentEditGeometry()
    setContextMenu(null)
  }, [contextMenu, rebuildVertexHandles, emitCurrentEditGeometry])

  // Khi geometryType prop thay đổi (ví dụ: form switch từ Point sang LineString)
  // → reset drawMode về mặc định, đóng context menu, xóa drawing dở
  // QUAN TRỌNG: cập nhật drawModeRef TRƯỚC setDrawMode để main useEffect
  // (chạy ngay sau trong cùng effect cycle) không dùng drawMode cũ.
  useEffect(() => {
    const newMode = initialMode(geometryType)
    emittedFromEditRef.current = true
    drawModeRef.current = newMode
    hidePointMarkers()
    purgeNonPermanentEntities()
    setDrawMode(newMode)
    setContextMenu(null)
    clearActiveDrawing()
  }, [clearActiveDrawing, geometryType, purgeNonPermanentEntities, hidePointMarkers])

  // Chạy 1 LẦN DUY NHẤT khi component mount (deps = []).
  // Tạo Cesium Viewer, thêm entity điểm (point2D + point3D), đăng ký tất cả
  // event handlers (click, drag, double-click, right-click, mouse-move).
  // Cleanup: destroy viewer khi component unmount.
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
    }

    ref.current.innerHTML = ''

      ; (window as any).CESIUM_BASE_URL = '/cesium'
    Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN!

    const viewer = new Cesium.Viewer(ref.current, {
      animation: false,
      timeline: false,
      infoBox: false,
      selectionIndicator: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      vrButton: false,
    })
    viewerRef.current = viewer

    // Cesium mặc định zoomFactor=5 — mỗi nấc cuộn chuột đổi khoảng cách camera theo hệ số
    // nhân rất lớn, khiến chỉ cuộn nhẹ cũng zoom rất mạnh. Giảm xuống để cuộn mượt hơn.
    viewer.scene.screenSpaceCameraController.zoomFactor = 1.2
    // inertiaZoom mặc định ~0.8 khiến camera "trôi" tiếp sau khi ngừng cuộn, dễ tạo cảm giác
    // giật/lố khi cuộn nhiều nấc liên tiếp — giảm xuống để camera dừng dứt khoát hơn.
    viewer.scene.screenSpaceCameraController.inertiaZoom = 0.4
    // Tránh camera zoom quá gần khiến xuất hiện z-fighting/giật hình ở khoảng cách cực nhỏ.
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = 1.0

    viewer.scene.canvas.addEventListener('contextmenu', (e: Event) => e.preventDefault())

    // Tắt double-click zoom mặc định của Cesium (gây nhảy camera khi finish drawing)
    viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK)
    viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK)

    const defaultLayer = viewer.imageryLayers.get(0)
    if (defaultLayer) viewer.imageryLayers.remove(defaultLayer)
    viewer.imageryLayers.addImageryProvider(
      CESIUM_BASEMAPS.GOOGLE.createProvider(),
      0,
    )

    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(pointCoordinates[0], pointCoordinates[1], 1000),
      orientation: {
        heading: Cesium.Math.toRadians(0.0),
        pitch: Cesium.Math.toRadians(-90.0),
        roll: 0.0
      }
    })

    const initialPosition = Cesium.Cartesian3.fromDegrees(pointCoordinates[0], pointCoordinates[1], height)
    point2DEntityRef.current = viewer.entities.add({
      position: initialPosition,
      billboard: {
        image: iconUrl,
        width: 32,
        height: 32,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        scaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, 10000.0, 0.4),
        pixelOffsetScaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, 10000.0, 0.4),
      },
      show: geometryType === 'Point' && !effectiveIs3D,
    })

    point3DEntityRef.current = viewer.entities.add({
      position: initialPosition,
      orientation: Cesium.Transforms.headingPitchRollQuaternion(
        initialPosition,
        new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(bearing), 0, 0)
      ) as any,
      model: {
        uri: modelUrl || DEFAULT_OBJECT_3D.modelUrl,
        scale,
        heightReference: height !== 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
      },
      show: geometryType === 'Point' && effectiveIs3D,
    })

    // Thêm nhãn nổi bật cho Quần đảo Hoàng Sa và Trường Sa (Việt Nam)
    addSovereigntyLabels(viewer);

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
    let isDraggingPoint = false  // local flag: đang kéo point marker

    // LEFT_DOWN: chuẩn bị drag
    // - mode 'point': check có click trúng entity không → bắt đầu drag marker
    // - mode 'line'/'polygon' với edit vertices: check click trúng vertex → bắt đầu drag vertex
    handler.setInputAction((event: any) => {
      setContextMenu(null)

      if (drawModeRef.current === 'point') {
        const activeEntity = is3DRef.current ? point3DEntityRef.current : point2DEntityRef.current
        const pickedObject = viewer.scene.pick(event.position)
        if (Cesium.defined(pickedObject) && activeEntity && pickedObject.id === activeEntity) {
          isDraggingPoint = true
          viewer.scene.screenSpaceCameraController.enableInputs = false
        }
        return
      }

      if (editVerticesRef.current.length > 0) {
        const pickedObject = viewer.scene.pick(event.position)
        if (Cesium.defined(pickedObject)) {
          const idx = vertexEntitiesRef.current.findIndex((e) => e === pickedObject.id)
          if (idx >= 0) {
            dragVertexIdxRef.current = idx
            viewer.scene.screenSpaceCameraController.enableInputs = false
          }
        }
      }
    }, Cesium.ScreenSpaceEventType.LEFT_DOWN)

    // LEFT_CLICK: hành động chính
    // - mode 'point': click vào vị trí mới → di chuyển marker, emit Point geometry
    // - mode 'line'/'polygon' + đang vẽ: thêm điểm vào drawingPoints
    // - mode 'line'/'polygon' + đang edit (editVertices>0): bỏ qua (đang drag vertex)
    handler.setInputAction((event: any) => {
      setContextMenu(null)

      if (drawModeRef.current === 'point') {
        const earthPosition = pickGlobe(event.position)
        if (!earthPosition) return

        if (point2DEntityRef.current) point2DEntityRef.current.position = earthPosition as any
        if (point3DEntityRef.current) {
          point3DEntityRef.current.position = earthPosition as any
          point3DEntityRef.current.orientation = Cesium.Transforms.headingPitchRollQuaternion(
            earthPosition,
            new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(bearingRef.current), 0, 0)
          ) as any
        }
        emittedFromEditRef.current = true
        emitGeometry({ type: 'Point', coordinates: toLonLat(earthPosition) })
        return
      }

      if (drawModeRef.current !== 'line' && drawModeRef.current !== 'polygon') return

      if (editVerticesRef.current.length > 0) return

      const earthPosition = pickGlobe(event.position)
      if (!earthPosition) return


      if (drawingPointsRef.current.length === 0) {
        // Điểm đầu tiên: khởi tạo drawing phase
        purgeNonPermanentEntities()
        hidePointMarkers()
        // floatingPoint: entity điểm đầu tiên (không vào drawnEntitiesRef để tránh bị xóa)
        floatingPointRef.current = viewer.entities.add({
          position: earthPosition,
          point: { color: lineColor, pixelSize: 8, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND },
        })
        drawingPointsRef.current.push(earthPosition)

        // Tạo entity shape preview dùng CallbackProperty → tự cập nhật realtime theo drawingPointsRef
        if (drawModeRef.current === 'line') {
          drawingShapeRef.current = viewer.entities.add({
            polyline: {
              positions: new Cesium.CallbackProperty(() => drawingPointsRef.current, false),
              width: lineWidth,
              material: lineColor,
              clampToGround: true,
            },
          })
        } else {
          drawingShapeRef.current = viewer.entities.add({
            polygon: {
              hierarchy: new Cesium.CallbackProperty(
                () => new Cesium.PolygonHierarchy(drawingPointsRef.current),
                false
              ),
              material: polygonFill,
              heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            },
            polyline: {
              positions: new Cesium.CallbackProperty(() => drawingPointsRef.current, false),
              width: 2,
              material: polygonStroke,
              clampToGround: true,
            },
          })
        }
      }

      drawingPointsRef.current.push(earthPosition)
      const point = viewer.entities.add({
        position: earthPosition,
        point: { color: lineColor, pixelSize: 8, heightReference: Cesium.HeightReference.CLAMP_TO_GROUND },
      })
      drawnEntitiesRef.current.push(point)
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

    // MOUSE_MOVE: xử lý kéo và preview
    // - mode 'point' + isDraggingPoint: di chuyển marker theo chuột
    // - dragVertexIdx >= 0: di chuyển vertex đang kéo
    // - mode 'line'/'polygon' + đang vẽ: cập nhật điểm cuối cùng (floating preview)
    handler.setInputAction((movement: any) => {
      if (drawModeRef.current === 'point' && isDraggingPoint) {
        const cartesian = pickGlobe(movement.endPosition)
        if (!cartesian) return

        if (point2DEntityRef.current) point2DEntityRef.current.position = cartesian as any
        if (point3DEntityRef.current) {
          point3DEntityRef.current.position = cartesian as any
          point3DEntityRef.current.orientation = Cesium.Transforms.headingPitchRollQuaternion(
            cartesian,
            new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(bearingRef.current), 0, 0)
          ) as any
        }

        emittedFromEditRef.current = true
        emitGeometry({ type: 'Point', coordinates: toLonLat(cartesian) })
      } else if (dragVertexIdxRef.current >= 0) {
        const cartesian = pickGlobe(movement.endPosition)
        if (!cartesian) return
        const idx = dragVertexIdxRef.current
        editVerticesRef.current[idx] = cartesian
        if (vertexEntitiesRef.current[idx]) {
          vertexEntitiesRef.current[idx].position = cartesian as any
        }
      } else if ((drawModeRef.current === 'line' || drawModeRef.current === 'polygon') && drawingPointsRef.current.length > 0) {
        const newPosition = pickGlobe(movement.endPosition)
        if (!newPosition) return
        if (floatingPointRef.current) floatingPointRef.current.position = newPosition as any
        drawingPointsRef.current.pop()
        drawingPointsRef.current.push(newPosition)
      }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE)

    // LEFT_UP: kết thúc drag
    // - Nếu đang kéo vertex: emit geometry mới + set emittedFromEditRef=true
    // - Nếu đang kéo point marker: kết thúc drag (emit đã xử lý trong MOUSE_MOVE)
    handler.setInputAction(() => {
      if (dragVertexIdxRef.current >= 0) {
        dragVertexIdxRef.current = -1
        viewer.scene.screenSpaceCameraController.enableInputs = true
        const mode = drawModeRef.current
        if (mode === 'line' || mode === 'polygon') {
          const coords = editVerticesRef.current.map(toLonLat)
          emittedFromEditRef.current = true
          if (mode === 'polygon') {
            coords.push([...coords[0]] as [number, number])
            emitGeometry({ type: 'Polygon', coordinates: [coords] })
          } else {
            emitGeometry({ type: 'LineString', coordinates: coords })
          }
        }
        return
      }

      isDraggingPoint = false
      viewer.scene.screenSpaceCameraController.enableInputs = true
    }, Cesium.ScreenSpaceEventType.LEFT_UP)

    // Hàm hoàn thành vẽ (dùng cho cả double-click và phím Enter)
    const finishDrawing = (byDoubleClick: boolean) => {
      const mode = drawModeRef.current
      if (mode !== 'line' && mode !== 'polygon') return

      if (drawingPointsRef.current.length === 0) return


      const savedCoords = drawingPointsRef.current.slice()
      savedCoords.pop() // Pop điểm floating của MOUSE_MOVE

      // Loại bỏ các điểm trùng nhau liên tiếp (ví dụ do click đúp tạo ra điểm trùng tọa độ)
      const uniqueCoords: Cesium.Cartesian3[] = []
      for (const pos of savedCoords) {
        if (uniqueCoords.length === 0) {
          uniqueCoords.push(pos)
        } else {
          const prev = uniqueCoords[uniqueCoords.length - 1]
          // Khoảng cách giữa 2 điểm liên tiếp phải lớn hơn 0.01m (1cm)
          if (Cesium.Cartesian3.distance(prev, pos) > 0.01) {
            uniqueCoords.push(pos)
          }
        }
      }

      const minPoints = mode === 'line' ? 2 : 3

      purgeNonPermanentEntities()
      hidePointMarkers()

      if (uniqueCoords.length >= minPoints) {
        const coords = uniqueCoords.map(toLonLat)
        if (mode === 'polygon') {
          coords.push([...coords[0]] as [number, number])
          emitGeometry({ type: 'Polygon', coordinates: [coords] })
        } else {
          emitGeometry({ type: 'LineString', coordinates: coords })
        }
      }

    }

    // LEFT_DOUBLE_CLICK: hoàn thành vẽ
    handler.setInputAction(() => {
      finishDrawing(true)
    }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK)

    // Hỗ trợ phím Enter để hoàn thành vẽ (đặc biệt khi đúp chuột bị trượt/pan)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        finishDrawing(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    // RIGHT_CLICK: hiện context menu khi đang ở edit mode (có vertex handles)
    // - Click trúng vertex → vertexIndex >= 0 → menu "Xóa điểm"
    // - Click trúng cạnh → edgeInsertIndex >= 0 → menu "Thêm điểm"
    handler.setInputAction((event: any) => {
      const mode = drawModeRef.current
      if (mode !== 'line' && mode !== 'polygon') return
      if (editVerticesRef.current.length === 0) return  // chưa có edit shape → bỏ qua

      const screenPos = event.position
      const pickedObject = viewer.scene.pick(screenPos)

      let vertexIndex = -1
      let edgeInsertIndex = -1

      if (Cesium.defined(pickedObject)) {
        vertexIndex = vertexEntitiesRef.current.findIndex((e) => e === pickedObject.id)
      }

      if (vertexIndex === -1) {
        const earthPosition = pickGlobe(screenPos)
        if (earthPosition) {
          edgeInsertIndex = findNearestEdgeInsertIdx(earthPosition, editVerticesRef.current, mode === 'polygon')
        }
      }

      setContextMenu({ x: screenPos.x, y: screenPos.y, vertexIndex, edgeInsertIndex })
    }, Cesium.ScreenSpaceEventType.RIGHT_CLICK)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      handler.destroy()
      if (viewerRef.current) {
        try {
          if (!viewerRef.current.isDestroyed()) {
            viewerRef.current.destroy()
          }
        } catch (e) {
          console.warn("Cesium destroy cleanup warning on unmount:", e)
        }
      }
      viewerRef.current = null
      if (ref.current) {
        ref.current.innerHTML = ''
      }
    }
  }, [])

  // Chạy mỗi khi geometry/drawMode/style thay đổi.
  // Nhiệm vụ: đồng bộ Cesium entities theo React state mới nhất.
  //
  // EARLY RETURN: Nếu emittedFromEditRef=true → geometry thay đổi do người dùng
  // kéo/sửa vertex (không phải từ bên ngoài) → KHÔNG reset Cesium entities
  // (sẽ mất edit shape + vertex handles), chỉ reset flag và return.
  //
  // NẾU KHÔNG early return:
  // 1. Xóa hết entities (drawn + vertex handles + edit shape)
  // 2. Cập nhật show/hide billboard (point2D) và model (point3D)
  // 3. Build lại edit shape + vertex handles tương ứng với geometry mới
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return

    if (emittedFromEditRef.current) {
      emittedFromEditRef.current = false
      return
    }

    purgeNonPermanentEntities()

    // Dùng drawModeRef.current thay vì drawMode state
    // để tránh transient state khi geometryType useEffect chạy trước main useEffect
    const currentMode = drawModeRef.current
    const showPoint = geometry.type === 'Point' && currentMode === 'point'
    if (showPoint) {
      showPointMarker(effectiveIs3D)
    } else {
      hidePointMarkers()
    }

    if (geometry.type === 'Point') {
      const [lng, lat] = geometry.coordinates
      const position = Cesium.Cartesian3.fromDegrees(lng, lat, height)
      if (point2DEntityRef.current) point2DEntityRef.current.position = position as any
      if (point3DEntityRef.current) {
        point3DEntityRef.current.position = position as any
        point3DEntityRef.current.orientation = Cesium.Transforms.headingPitchRollQuaternion(
          position,
          new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(bearing), 0, 0)
        ) as any
      }
    } else if (geometry.type === 'LineString' && currentMode === 'line') {
      const coords = Array.isArray(geometry.coordinates) ? geometry.coordinates : []
      if (coords.length >= 2) {
        const positions = coords.map(([lng, lat]: [number, number]) => Cesium.Cartesian3.fromDegrees(lng, lat))
        editVerticesRef.current = [...positions]

        editShapeEntityRef.current = viewer.entities.add({
          polyline: {
            positions: new Cesium.CallbackProperty(() => [...editVerticesRef.current], false),
            width: lineWidth,
            material: lineColor,
            clampToGround: true,
          },
        })

        rebuildVertexHandles()
      }
    } else if (geometry.type === 'Polygon' && currentMode === 'polygon') {
      const ring = geometry.coordinates?.[0] || []
      if (ring.length >= 3) {
        const closedRing = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
        const openRing = closedRing ? ring.slice(0, -1) : ring
        const positions = openRing.map(([lng, lat]: [number, number]) => Cesium.Cartesian3.fromDegrees(lng, lat))
        editVerticesRef.current = [...positions]

        editShapeEntityRef.current = viewer.entities.add({
          polygon: {
            hierarchy: new Cesium.CallbackProperty(
              () => new Cesium.PolygonHierarchy([...editVerticesRef.current]),
              false
            ),
            material: polygonFill,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          },
          polyline: {
            positions: new Cesium.CallbackProperty(
              () => [...editVerticesRef.current, editVerticesRef.current[0]],
              false
            ),
            width: 2,
            material: polygonStroke,
            clampToGround: true,
          },
        })

        rebuildVertexHandles()
      }
    }

  }, [bearing, drawMode, effectiveIs3D, geometry, height, lineColor, lineWidth, polygonFill, polygonStroke, rebuildVertexHandles, purgeNonPermanentEntities, hidePointMarkers, showPointMarker])

  // Cập nhật model URI, scale và heightReference khi thay đổi mà không cần rebuild toàn bộ entity
  useEffect(() => {
    if (!point3DEntityRef.current || !effectiveIs3D || geometry.type !== 'Point') return
    if (point3DEntityRef.current.model) {
      point3DEntityRef.current.model.uri = new Cesium.ConstantProperty(modelUrl || DEFAULT_OBJECT_3D.modelUrl) as any
      point3DEntityRef.current.model.scale = new Cesium.ConstantProperty(scale) as any
      point3DEntityRef.current.model.heightReference = new Cesium.ConstantProperty(
        height !== 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND
      ) as any
    }
  }, [modelUrl, scale, height, effectiveIs3D, geometry.type])

  // Cấu hình chế độ ngầm (underground) khi ở chế độ 3D
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return

    let removeCameraListener: (() => void) | undefined
    if (effectiveIs3D) {
      viewer.scene.globe.translucency.enabled = true
      applyGlobeTranslucency(viewer, true, 40) // mặc định mặt đất trong suốt 40%

      viewer.scene.screenSpaceCameraController.enableCollisionDetection = false
      viewer.scene.globe.depthTestAgainstTerrain = false

      const onCameraChange = () => {
        if (!viewerRef.current) return
        applyGlobeTranslucency(viewerRef.current, true, 40)
      }
      removeCameraListener = viewer.camera.changed.addEventListener(onCameraChange)
      viewer.camera.percentageChanged = 0.01
      onCameraChange()

      // Tải địa hình 3D toàn cầu khi ở chế độ 3D để đồng bộ với bản đồ chính
      if (viewer.terrainProvider instanceof Cesium.EllipsoidTerrainProvider) {
        Cesium.createWorldTerrainAsync({ requestVertexNormals: false, requestWaterMask: false })
          .then(tp => {
            if (!viewer.isDestroyed()) {
              viewer.terrainProvider = tp
            }
          })
          .catch(err => {
            console.warn('[LocationPickerMap] Không tải được World Terrain:', err)
          })
      }
    } else {
      viewer.scene.globe.translucency.enabled = false
      viewer.scene.screenSpaceCameraController.enableCollisionDetection = true
      viewer.scene.globe.depthTestAgainstTerrain = true
      // Khôi phục về EllipsoidTerrainProvider khi về 2D để tránh lệch tọa độ vẽ
      viewer.terrainProvider = new Cesium.EllipsoidTerrainProvider()
    }

    return () => {
      if (removeCameraListener) removeCameraListener()
    }
  }, [effectiveIs3D])

  // Cập nhật icon billboard khi image2DUrl/style thay đổi
  useEffect(() => {
    if (!point2DEntityRef.current || geometry.type !== 'Point') return
    if (point2DEntityRef.current.billboard) {
      point2DEntityRef.current.billboard.image = new Cesium.ConstantProperty(iconUrl) as any
    }
  }, [iconUrl, geometry.type])

  // Xóa toàn bộ hình vẽ + emit geometry rỗng (reset về trạng thái ban đầu)
  const handleDeleteDrawing = useCallback(() => {
    purgeNonPermanentEntities()
    setContextMenu(null)
    if (drawMode === 'line') {
      emitGeometry({ type: 'LineString', coordinates: [] })
    } else if (drawMode === 'polygon') {
      emitGeometry({ type: 'Polygon', coordinates: [[]] })
    } else {
      emitGeometry({ type: 'Point', coordinates: defaultLocation })
    }
  }, [purgeNonPermanentEntities, defaultLocation, drawMode, emitGeometry])

  // Tự động bay camera tới defaultLocation khi nó thay đổi (chỉ khi chưa có tọa độ vẽ cụ thể hoặc đang ở tọa độ mặc định Đà Nẵng)
  const lastFlownDefaultRef = useRef<string>('')
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !defaultLocation) return

    const isDefault = !location || !location.coordinates || (
      Array.isArray(location.coordinates) && location.coordinates.length === 0
    ) || (
      location.type === 'Point' &&
      location.coordinates[0] === 108.2068 &&
      location.coordinates[1] === 16.0471
    )

    if (isDefault) {
      const key = `${defaultLocation[0]},${defaultLocation[1]}`
      if (lastFlownDefaultRef.current !== key) {
        lastFlownDefaultRef.current = key
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(defaultLocation[0], defaultLocation[1], 1000),
          duration: 1.5
        })
      }
    }
  }, [defaultLocation, location])

  // Cesium không tự nhận biết container đổi kích thước (vd: bật/tắt fullscreen),
  // phải gọi viewer.resize() sau khi layout đã áp dụng kích thước mới.
  useEffect(() => {
    const id = setTimeout(() => viewerRef.current?.resize(), 0)
    return () => clearTimeout(id)
  }, [isFullscreen])

  const handleZoomIn = useCallback(() => {
    viewerRef.current?.camera.zoomIn(300)
  }, [])

  const handleZoomOut = useCallback(() => {
    viewerRef.current?.camera.zoomOut(300)
  }, [])

  const handleResetNorth = useCallback(() => {
    if (viewerRef.current) resetCameraToNorth(viewerRef.current)
  }, [])

  /**
   * Chuyển chế độ vẽ (bấm button Point/Line/Polygon).
   * Xóa hết entities cũ, ẩn/hiện billboard tùy theo:
   * - mode = 'point' VÀ geometry hiện tại là Point → hiện billboard
   * - Các trường hợp khác → ẩn billboard
   * 
   * Dùng geometryRef (không phải geometry state) để đọc giá trị sync ngay lập tức
   * (geometry state cập nhật sau 1 render cycle).
   */
  const switchDrawMode = useCallback((mode: DrawMode) => {
    const isGeometryPoint = geometryRef.current.type === 'Point'
    purgeNonPermanentEntities()
    setContextMenu(null)
    if (mode === 'point' && isGeometryPoint) {
      showPointMarker(effectiveIs3D)
    } else {
      hidePointMarkers()
    }
    setDrawMode(mode)
  }, [purgeNonPermanentEntities, effectiveIs3D, showPointMarker, hidePointMarkers])

  const switchBasemap = useCallback((key: BasemapKey) => {
    const viewer = viewerRef.current
    if (!viewer) return
    const base = viewer.imageryLayers.get(0)
    if (base) viewer.imageryLayers.remove(base)
    viewer.imageryLayers.addImageryProvider(CESIUM_BASEMAPS[key].createProvider(), 0)
    setCurrentBasemap(key)
    setBasemapMenuOpen(false)
  }, [])

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (basemapMenuRef.current && !basemapMenuRef.current.contains(e.target as Node)) {
        setBasemapMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const coordinateLabel = useMemo(() => {
    if (geometry.type === 'Point' && Array.isArray(geometry.coordinates)) {
      const [lng, lat] = geometry.coordinates
      const numLng = Number(lng)
      const numLat = Number(lat)
      if (isNaN(numLng) || isNaN(numLat)) {
        return `${lng ?? ''}, ${lat ?? ''}`
      }
      return `${numLng.toFixed(6)}, ${numLat.toFixed(6)}`
    }
    if (geometry.type === 'LineString') {
      return `LineString: ${geometry.coordinates?.length || 0} điểm`
    }
    return `Polygon: ${geometry.coordinates?.[0]?.length || 0} điểm`
  }, [geometry])

  const boundaryEntityRef = useRef<Cesium.Entity | null>(null)

  // Render boundary geojson
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !boundaryGeoJson) {
      if (boundaryEntityRef.current) {
        viewer?.entities.remove(boundaryEntityRef.current)
        boundaryEntityRef.current = null
      }
      return
    }

    if (boundaryEntityRef.current) {
      viewer.entities.remove(boundaryEntityRef.current)
      boundaryEntityRef.current = null
    }

    try {
      const geom = typeof boundaryGeoJson === 'string' ? JSON.parse(boundaryGeoJson) : boundaryGeoJson
      if (!geom || !geom.type) return

      if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
        const coords = geom.coordinates[0]
        const cartesians = coords.map((c: any) => Cesium.Cartesian3.fromDegrees(Number(c[0]), Number(c[1])))
        boundaryEntityRef.current = viewer.entities.add({
          polygon: {
            hierarchy: new Cesium.PolygonHierarchy(cartesians),
            material: Cesium.Color.fromCssColorString('#0ea5e9').withAlpha(0.15),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#0ea5e9'),
            outlineWidth: 3,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          },
        } as any)
        viewer.zoomTo(boundaryEntityRef.current, new Cesium.HeadingPitchRange(0.0, Cesium.Math.toRadians(-90.0), undefined))
      } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates)) {
        const firstPoly = geom.coordinates[0]
        if (Array.isArray(firstPoly?.[0])) {
          const coords = firstPoly[0]
          const cartesians = coords.map((c: any) => Cesium.Cartesian3.fromDegrees(Number(c[0]), Number(c[1])))
          boundaryEntityRef.current = viewer.entities.add({
            polygon: {
              hierarchy: new Cesium.PolygonHierarchy(cartesians),
              material: Cesium.Color.fromCssColorString('#0ea5e9').withAlpha(0.15),
              outline: true,
              outlineColor: Cesium.Color.fromCssColorString('#0ea5e9'),
              outlineWidth: 3,
              heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            },
          } as any)
          viewer.zoomTo(boundaryEntityRef.current, new Cesium.HeadingPitchRange(0.0, Cesium.Math.toRadians(-90.0), undefined))
        }
      }
    } catch (error) {
      console.error('Failed to render boundary on LocationPickerMap:', error)
    }

    return () => {
      if (boundaryEntityRef.current && viewerRef.current) {
        viewerRef.current.entities.remove(boundaryEntityRef.current)
        boundaryEntityRef.current = null
      }
    }
  }, [boundaryGeoJson])

  // Render existing assets in 2D
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return

    // Clear old existing asset entities
    existingAssetEntitiesRef.current.forEach((e) => viewer.entities.remove(e))
    existingAssetEntitiesRef.current = []

    // Do not show surrounding assets if we are in edit mode
    if (editingAssetId || !existingAssets || existingAssets.length === 0) return

    const resolveAsset2dImage = (t: any): string => {
      const img = t?.propertiesGeojson?.image2D || t?.image2D || t?.properties?.image2D || DEFAULT_2D_IMAGE
      if (img && img.startsWith('/assets/')) {
        return DEFAULT_2D_IMAGE
      }
      return resolveAttachmentUrl(img)
    }

    existingAssets.forEach((t: any) => {
      // Don't render the asset currently being edited
      if (editingAssetId && String(t.id) === String(editingAssetId)) return
      if (!t.geometry?.coordinates) return

      const geomType = t.geometry.type

      if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
        const rawCoords = geomType === 'MultiPolygon' ? t.geometry.coordinates[0] : t.geometry.coordinates
        const ring = Array.isArray(rawCoords[0][0]) ? rawCoords[0] : rawCoords
        const positions = ring
          .map((coord: any) => {
            const lon = Number(coord[0])
            const lat = Number(coord[1])
            if (!isFinite(lon) || !isFinite(lat)) return null
            return Cesium.Cartesian3.fromDegrees(lon, lat)
          })
          .filter((p: any): p is Cesium.Cartesian3 => p !== null)
        if (positions.length < 3) return

        const fillHex = t.map_style?.polygon_fill_color || t.propertiesGeojson?.fill || '#90CAF9'
        const strokeHex = t.map_style?.polygon_stroke_color || t.propertiesGeojson?.stroke || '#1565C0'
        const fillOpacity = resolvePolygonFillOpacity(t)
        const strokeWidth = t.map_style?.line_width || (t.propertiesGeojson?.strokeWidth ? parseInt(t.propertiesGeojson.strokeWidth) : 2)
        const fillColor = safeColor(fillHex, '#90CAF9', fillOpacity)
        const strokeColor = safeColor(strokeHex, '#1565C0')

        const entity = viewer.entities.add({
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
          name: t.asset_name || t.properties?.nameObject || t.nameObject || t.id,
          description: `${t.asset_subtype || 'Asset'}: ${t.asset_code || t.id}`,
        })
          ; (entity as any)._isExistingAsset = true
        existingAssetEntitiesRef.current.push(entity)
      } else if (geomType === 'LineString' || geomType === 'MultiLineString') {
        const rawCoords = geomType === 'MultiLineString' ? t.geometry.coordinates[0] : t.geometry.coordinates
        const positions = rawCoords
          .map((coord: any) => {
            const lon = Number(coord[0])
            const lat = Number(coord[1])
            if (!isFinite(lon) || !isFinite(lat)) return null
            return Cesium.Cartesian3.fromDegrees(lon, lat)
          })
          .filter((p: any): p is Cesium.Cartesian3 => p !== null)
        if (positions.length < 2) return

        const lineColorHex = t.map_style?.line_color || t.propertiesGeojson?.stroke || '#1976D2'
        const lineWidth = t.map_style?.line_width || 4
        const lineColor = safeColor(lineColorHex, '#1976D2')

        const entity = viewer.entities.add({
          polyline: {
            positions,
            width: lineWidth,
            material: lineColor,
            clampToGround: true,
          },
          name: t.asset_name || t.properties?.nameObject || t.nameObject || t.id,
          description: `${t.asset_subtype || 'Asset'}: ${t.asset_code || t.id}`,
        })
          ; (entity as any)._isExistingAsset = true
        existingAssetEntitiesRef.current.push(entity)
      } else {
        // Point
        const lon = Number(t.geometry.coordinates[0])
        const lat = Number(t.geometry.coordinates[1])
        if (!isFinite(lon) || !isFinite(lat)) return

        const iconTint = t.map_style?.icon_color
          ? safeColor(t.map_style.icon_color, '#FFFFFF')
          : Cesium.Color.WHITE

        const entity = viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(lon, lat),
          billboard: {
            image: resolveAsset2dImage(t),
            width: 32,
            height: 32,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            color: iconTint,
            scaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, 10000.0, 0.4),
            pixelOffsetScaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, 10000.0, 0.4),
          },
          label: {
            text: t.asset_code || t.asset_name || t.nameObject || '',
            font: '10px sans-serif',
            fillColor: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            pixelOffset: new Cesium.Cartesian2(0, -36),
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
            scaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, 10000.0, 0.4),
            pixelOffsetScaleByDistance: new Cesium.NearFarScalar(500.0, 1.0, 10000.0, 0.4),
          },
          name: t.asset_name || t.properties?.nameObject || t.nameObject || t.id,
          description: `${t.asset_subtype || 'Asset'}: ${t.asset_code || t.id}`,
        })
          ; (entity as any)._isExistingAsset = true
        existingAssetEntitiesRef.current.push(entity)
      }
    })

    return () => {
      if (viewerRef.current) {
        existingAssetEntitiesRef.current.forEach((e) => viewerRef.current!.entities.remove(e))
        existingAssetEntitiesRef.current = []
      }
    }
  }, [existingAssets, editingAssetId])

  return (
    <Box ref={rootBoxRef} sx={isFullscreen ? { ...locationPickerMapRootSx, ...fullscreenSx } : locationPickerMapRootSx}>
      <div ref={ref} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />

      {/* Nút mở rộng/thu nhỏ toàn màn hình */}
      <Tooltip title={isFullscreen ? 'Thu nhỏ' : 'Mở rộng toàn màn hình'}>
        <IconButton
          size="small"
          onClick={toggleFullscreen}
          sx={{
            position: 'absolute', bottom: 14, right: 16, zIndex: 10,
            bgcolor: 'white', boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)', border: '1px solid #d7dbe1',
            '&:hover': { bgcolor: '#f9fafb' },
          }}
        >
          {isFullscreen ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
        </IconButton>
      </Tooltip>

      {/* Top-left: draw mode buttons */}
      <Box sx={{ position: 'absolute', top: 14, left: 16, zIndex: 10, bgcolor: 'white', borderRadius: '10px', boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)', border: '1px solid #d7dbe1' }}>
        <ButtonGroup variant="outlined" size="small">
          <Tooltip title="Chọn điểm (click trái để đặt, kéo thả để di chuyển)" arrow placement="right">
            <Button variant={drawMode === 'point' ? 'contained' : 'outlined'} onClick={() => switchDrawMode('point')}>
              <LocationOnIcon fontSize="small" />
            </Button>
          </Tooltip>
          <Tooltip title="Vẽ LineString, đúp chuột để kết thúc. Sau đó chuột phải để chỉnh sửa" arrow placement="right">
            <Button variant={drawMode === 'line' ? 'contained' : 'outlined'} onClick={() => switchDrawMode('line')}>
              <PolylineIcon fontSize="small" />
            </Button>
          </Tooltip>
          <Tooltip title="Vẽ Polygon, đúp chuột để kết thúc. Sau đó chuột phải để chỉnh sửa" arrow placement="right">
            <Button variant={drawMode === 'polygon' ? 'contained' : 'outlined'} onClick={() => switchDrawMode('polygon')}>
              <PolygonIcon fontSize="small" />
            </Button>
          </Tooltip>
        </ButtonGroup>
      </Box>

      {contextMenu && (
        <Box
          sx={{
            position: 'absolute', top: contextMenu.y, left: contextMenu.x, zIndex: 100,
            bgcolor: 'white', boxShadow: '0px 4px 12px rgba(0,0,0,0.3)',
            borderRadius: 1, overflow: 'hidden', minWidth: 180,
          }}
        >
          {contextMenu.edgeInsertIndex >= 0 && contextMenu.vertexIndex < 0 && (
            <Button
              size="small"
              fullWidth
              onClick={handleAddVertex}
              sx={{ textTransform: 'none', px: 2, py: 1, justifyContent: 'flex-start', fontWeight: 'bold', color: '#1976d2' }}
            >
              <AddCircleOutlineIcon fontSize="small" sx={{ mr: 1 }} /> Thêm điểm
            </Button>
          )}
          {contextMenu.vertexIndex >= 0 && (
            <Button
              size="small"
              fullWidth
              onClick={handleDeleteVertex}
              disabled={
                editVerticesRef.current.length <= (drawMode === 'polygon' ? 3 : 2)
              }
              sx={{ textTransform: 'none', px: 2, py: 1, justifyContent: 'flex-start', fontWeight: 'bold', color: '#ed6c02' }}
            >
              <RemoveCircleOutlineIcon fontSize="small" sx={{ mr: 1 }} /> Xóa điểm
            </Button>
          )}
          <Button
            size="small"
            color="error"
            fullWidth
            onClick={handleDeleteDrawing}
            sx={{ textTransform: 'none', px: 2, py: 1, justifyContent: 'flex-start', fontWeight: 'bold' }}
          >
            <DeleteIcon fontSize="small" sx={{ mr: 1 }} /> Xóa hình vẽ
          </Button>
        </Box>
      )}

      {/* Top-right: basemap dropdown + 2D/3D toggle */}
      <Box sx={{ position: 'absolute', top: 14, right: 16, zIndex: 10, display: 'flex', alignItems: 'center', gap: 1 }}>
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


      </Box>

      {/* Right: zoom controls */}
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
        <Tooltip title="Xoay về hướng Bắc" placement="left">
          <IconButton onClick={handleResetNorth} size="small" sx={locationPickerZoomButtonSx}>
            <ExploreIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  )
}
