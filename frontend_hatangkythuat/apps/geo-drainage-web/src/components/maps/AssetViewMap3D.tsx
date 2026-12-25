'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import ButtonGroup from '@mui/material/ButtonGroup'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import FullscreenIcon from '@mui/icons-material/Fullscreen'
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit'
import ExploreIcon from '@mui/icons-material/Explore'
import { CESIUM_BASEMAPS, DEFAULT_BASEMAP } from '@/lib/cesiumBasemaps'
import { DEFAULT_OBJECT_3D } from '@/lib/mocks/drainageMock'
import { useFullscreenBox } from '@/lib/hooks/useFullscreenBox'
import { addSovereigntyLabels } from '@/lib/cesiumSovereigntyLabels'
import { safeColor } from '@/lib/cesiumColorUtils'
import { resetCameraToNorth } from '@/lib/cesiumCameraUtils'

const DEFAULT_2D_IMAGE =
  process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE ||
  'https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png'

interface AssetViewMap3DAsset {
  geometry: { type: string; coordinates: any }
  asset_name?: string
  asset_code?: string
  name?: string
  /** URL ảnh icon 2D (Point) */
  image2D?: string
  /** Cấu hình model GLTF cho chế độ 3D (Point) */
  model3D?: { modelUrl?: string; bearing?: number; scale?: number; elevation?: number }
  /** Style màu sắc/kích thước cho LineString/Polygon — cùng field name với AssetViewMap.tsx + DrainageMap.tsx */
  map_style?: {
    line_color?: string
    line_width?: number
    polygon_fill_color?: string
    polygon_stroke_color?: string
    polygon_fill_opacity?: number
    /** Đường kính ống (m) — dùng để vẽ tube tròn ở chế độ 3D, giống bản đồ chính */
    pipe_diameter_m?: number
  }
}

interface AssetViewMap3DProps {
  assets: AssetViewMap3DAsset[]
  height?: string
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

/** Thu thập toàn bộ điểm [lon, lat] trong geometry (mọi cấp lồng nhau) để tính bounding box. */
function collectLonLatPoints(coords: any, out: number[][] = []): number[][] {
  if (!Array.isArray(coords)) return out
  if (typeof coords[0] === 'number') {
    out.push(coords as number[])
    return out
  }
  coords.forEach((c: any) => collectLonLatPoints(c, out))
  return out
}

export default function AssetViewMap3D({ assets, height = '360px' }: AssetViewMap3DProps) {
  const ref = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Cesium.Viewer | null>(null)
  const is3D = false
  const { containerRef: rootBoxRef, isFullscreen, toggleFullscreen, fullscreenSx } = useFullscreenBox<HTMLDivElement>()

  const validAssets = assets.filter(a => a.geometry?.coordinates)

  // Khởi tạo Cesium Viewer (chạy một lần khi mount)
  useEffect(() => {
    if (!ref.current) return

    ref.current.innerHTML = ''

    ;(window as any).CESIUM_BASE_URL = '/cesium'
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

    const creditContainer = viewer.cesiumWidget.creditContainer as HTMLElement
    if (creditContainer) creditContainer.style.display = 'none'

    addSovereigntyLabels(viewer)

    // Cesium mặc định zoomFactor=5 — giảm để cuộn chuột mượt hơn, đỡ nhảy mạnh.
    viewer.scene.screenSpaceCameraController.zoomFactor = 1.2
    // inertiaZoom mặc định ~0.8 khiến camera "trôi" tiếp sau khi ngừng cuộn — giảm để dừng dứt khoát hơn.
    viewer.scene.screenSpaceCameraController.inertiaZoom = 0.4
    // Tránh camera zoom quá gần khiến xuất hiện z-fighting/giật hình ở khoảng cách cực nhỏ.
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = 1.0

    // Tải địa hình 3D toàn cầu (Cesium World Terrain) tương tự như bản đồ chính
    Cesium.createWorldTerrainAsync({ requestVertexNormals: false, requestWaterMask: false })
      .then(tp => {
        if (!viewer.isDestroyed()) {
          viewer.terrainProvider = tp
        }
      })
      .catch(err => {
        console.warn('[AssetViewMap3D] Không tải được World Terrain:', err)
      })

    return () => {
      try {
        if (!viewer.isDestroyed()) viewer.destroy()
      } catch { /* ignore */ }
      viewerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Vẽ entities chỉ-xem cho từng asset, render lại khi đổi 2D/3D hoặc đổi dữ liệu
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return

    viewer.entities.removeAll()
    addSovereigntyLabels(viewer)

    const allPoints: number[][] = []

    validAssets.forEach((asset, idx) => {
      const geomType = asset.geometry.type
      const coords = asset.geometry.coordinates
      collectLonLatPoints(coords, allPoints)
      const label = asset.asset_name || asset.asset_code || asset.name || ''

      if (geomType === 'Point') {
        const [lon, lat] = coords
        if (is3D) {
          // Giống bản đồ chính (DrainageMap.tsx): luôn hiện model ở chế độ 3D, dùng model
          // mặc định (DEFAULT_OBJECT_3D) khi tài sản không có model riêng.
          const elevation = asset.model3D?.elevation ?? 0
          viewer.entities.add({
            id: `view-3d-${idx}`,
            position: Cesium.Cartesian3.fromDegrees(lon, lat, elevation),
            model: {
              uri: asset.model3D?.modelUrl || DEFAULT_OBJECT_3D.modelUrl,
              scale: asset.model3D?.scale ?? 1,
              heightReference: elevation !== 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
            },
            orientation: Cesium.Transforms.headingPitchRollQuaternion(
              Cesium.Cartesian3.fromDegrees(lon, lat, elevation),
              new Cesium.HeadingPitchRoll(Cesium.Math.toRadians(asset.model3D?.bearing ?? 0), 0, 0)
            ),
            label: label ? { text: label, pixelOffset: new Cesium.Cartesian2(0, -40), font: '13px sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 2, style: Cesium.LabelStyle.FILL_AND_OUTLINE } : undefined,
          })
        } else {
          viewer.entities.add({
            id: `view-2d-${idx}`,
            position: Cesium.Cartesian3.fromDegrees(lon, lat, 0),
            billboard: {
              image: asset.image2D || DEFAULT_2D_IMAGE,
              width: 32,
              height: 32,
              verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
            label: label ? { text: label, pixelOffset: new Cesium.Cartesian2(0, -40), font: '13px sans-serif', fillColor: Cesium.Color.WHITE, outlineColor: Cesium.Color.BLACK, outlineWidth: 2, style: Cesium.LabelStyle.FILL_AND_OUTLINE } : undefined,
          })
        }
      } else if (geomType === 'LineString' || geomType === 'MultiLineString') {
        const lines: number[][][] = geomType === 'LineString' ? [coords] : coords
        lines.forEach((line, lineIdx) => {
          const hasZ = line.some(pt => pt.length >= 3)
          let cartesianPositions: Cesium.Cartesian3[]
          if (hasZ) {
            const degreesArray = line.flatMap((pt: number[]) => [pt[0], pt[1], pt[2] ?? 0])
            cartesianPositions = Cesium.Cartesian3.fromDegreesArrayHeights(degreesArray)
          } else {
            const positions = line.flatMap(([lon, lat]: number[]) => [lon, lat])
            cartesianPositions = Cesium.Cartesian3.fromDegreesArray(positions)
          }
          const lineColor = safeColor(asset.map_style?.line_color, '#1976D2')
          if (is3D) {
            // Giống bản đồ chính: vẽ ống dạng tube tròn 3D thay vì đường kẻ phẳng.
            const pipeDiameter = Math.max(0.4, Number(asset.map_style?.pipe_diameter_m ?? 0.8))
            const pipeRadius = pipeDiameter / 2
            const segments = 16
            const crossSectionShape: Cesium.Cartesian2[] = []
            for (let i = 0; i < segments; i++) {
              const rad = (i / segments) * Math.PI * 2
              crossSectionShape.push(new Cesium.Cartesian2(pipeRadius * Math.cos(rad), pipeRadius * Math.sin(rad)))
            }
            viewer.entities.add({
              id: `view-line-${idx}-${lineIdx}`,
              polylineVolume: {
                positions: cartesianPositions,
                shape: crossSectionShape,
                material: lineColor,
              },
            })
          } else {
            viewer.entities.add({
              id: `view-line-${idx}-${lineIdx}`,
              polyline: {
                positions: cartesianPositions,
                width: asset.map_style?.line_width || 4,
                material: lineColor,
                clampToGround: true,
              },
            })
          }
        })
      } else if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
        const polygons: number[][][][] = geomType === 'Polygon' ? [coords] : coords
        polygons.forEach((rings, polyIdx) => {
          const outerRing = rings[0] || []
          const positions = outerRing.flatMap(([lon, lat]: number[]) => [lon, lat])
          viewer.entities.add({
            id: `view-polygon-${idx}-${polyIdx}`,
            polygon: {
              hierarchy: Cesium.Cartesian3.fromDegreesArray(positions),
              material: safeColor(asset.map_style?.polygon_fill_color, '#90CAF9', asset.map_style?.polygon_fill_opacity ?? 0.35),
              outline: true,
              outlineColor: safeColor(asset.map_style?.polygon_stroke_color, '#1565C0'),
              height: 0,
            },
          })
        })
      }
    })

    // Zoom tới bounding box của toàn bộ asset (tránh chỉ bay tới đỉnh đầu khiến lệch khung hình)
    if (allPoints.length > 0) {
      let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity
      for (const [lon, lat] of allPoints) {
        if (!isFinite(lon) || !isFinite(lat)) continue
        if (lon < minLon) minLon = lon
        if (lon > maxLon) maxLon = lon
        if (lat < minLat) minLat = lat
        if (lat > maxLat) maxLat = lat
      }
      if (isFinite(minLon) && isFinite(minLat)) {
        const centerLon = (minLon + maxLon) / 2
        const centerLat = (minLat + maxLat) / 2
        const latSpanMeters = (maxLat - minLat) * 111320
        const lonSpanMeters = (maxLon - minLon) * 111320 * Math.cos(Cesium.Math.toRadians(centerLat))
        const spanMeters = Math.max(latSpanMeters, lonSpanMeters)
        const range = Math.max(is3D ? 80 : 120, spanMeters * 1.5)
        const center = Cesium.Cartesian3.fromDegrees(centerLon, centerLat, 0)
        viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(center, range), {
          duration: 0,
          offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(0), is3D ? Cesium.Math.toRadians(-45) : Cesium.Math.toRadians(-90), range),
        })
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(validAssets), is3D])

  // Đổi basemap theo 2D/3D giống LocationPickerMap (vệ tinh khi 3D, basemap mặc định khi 2D) và cấu hình chế độ ngầm (underground)
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return

    // 1. Cập nhật Basemap
    const base = viewer.imageryLayers.get(0)
    if (base) viewer.imageryLayers.remove(base)
    viewer.imageryLayers.addImageryProvider(CESIUM_BASEMAPS[is3D ? 'GOOGLE_SATELLITE' : DEFAULT_BASEMAP].createProvider(), 0)

    // 2. Cấu hình chế độ ngầm (underground) giống bản đồ chính
    let removeCameraListener: (() => void) | undefined
    if (is3D) {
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
    } else {
      viewer.scene.globe.translucency.enabled = false
      viewer.scene.screenSpaceCameraController.enableCollisionDetection = true
      viewer.scene.globe.depthTestAgainstTerrain = true
    }

    return () => {
      if (removeCameraListener) removeCameraListener()
    }
  }, [is3D])

  // Cesium không tự nhận biết container đổi kích thước khi bật/tắt fullscreen
  useEffect(() => {
    const id = setTimeout(() => viewerRef.current?.resize(), 0)
    return () => clearTimeout(id)
  }, [isFullscreen])

  const handleResetNorth = useCallback(() => {
    if (viewerRef.current) resetCameraToNorth(viewerRef.current)
  }, [])

  if (validAssets.length === 0) return null

  return (
    <Box
      ref={rootBoxRef}
      sx={isFullscreen ? {
        ...fullscreenSx,
        borderRadius: 0,
      } : {
        height, width: '100%', borderRadius: 1, overflow: 'hidden',
        border: '1px solid', borderColor: 'divider', position: 'relative',
      }}
    >
      <div ref={ref} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} />



      <Tooltip title="Xoay về hướng Bắc">
        <IconButton
          size="small"
          onClick={handleResetNorth}
          sx={{
            position: 'absolute', bottom: 10, right: 54, zIndex: 10,
            bgcolor: 'background.paper', boxShadow: 1,
            '&:hover': { bgcolor: 'background.paper' },
          }}
        >
          <ExploreIcon fontSize="small" />
        </IconButton>
      </Tooltip>

      <Tooltip title={isFullscreen ? 'Thu nhỏ' : 'Mở rộng toàn màn hình'}>
        <IconButton
          size="small"
          onClick={toggleFullscreen}
          sx={{
            position: 'absolute', bottom: 10, right: 10, zIndex: 10,
            bgcolor: 'background.paper', boxShadow: 1,
            '&:hover': { bgcolor: 'background.paper' },
          }}
        >
          {isFullscreen ? <FullscreenExitIcon fontSize="small" /> : <FullscreenIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
    </Box>
  )
}
