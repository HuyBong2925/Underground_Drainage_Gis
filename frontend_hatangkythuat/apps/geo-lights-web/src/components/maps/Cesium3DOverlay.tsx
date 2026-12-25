'use client'
import React, { useEffect, useRef, useState, useCallback } from 'react'
import * as Cesium from 'cesium'
import 'cesium/Build/Cesium/Widgets/widgets.css'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Paper from '@mui/material/Paper'
import Slider from '@mui/material/Slider'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { Sun, Moon } from 'lucide-react'
import type { ElectricalLineMock, CabinetMock } from '@/lib/mock/electricalInfrastructureMock'

export interface CesiumCamera {
  lng: number
  lat: number
  zoom: number
  bearing: number
  pitch: number
}

interface Cesium3DOverlayProps {
  trees: any[]
  selectedId?: string | null
  onSelect?: (tree: any) => void
  initialCamera?: CesiumCamera | null
  onCameraChange?: (camera: CesiumCamera) => void
  flyToTick?: number
  flyToTarget?: { lng: number; lat: number; height?: number } | null
  electricalLines?: ElectricalLineMock[]
  cabinets?: CabinetMock[]
  showElectricalLines?: boolean
  showCabinets?: boolean
  onElectricalLineSelect?: (line: ElectricalLineMock) => void
  onCabinetSelect?: (cabinet: CabinetMock) => void
}

const DEFAULT_LNG = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068')
const DEFAULT_LAT = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471')
const DEFAULT_HEIGHT = parseFloat(process.env.NEXT_PUBLIC_MAP_CAMERA_HEIGHT ?? '1500')
const DEFAULT_3D_MODEL = '/models/street-lights/den-led-9m.gltf'
const STREETLIGHT_FOCUS_DISTANCE = 70
const STREETLIGHT_FOCUS_PITCH = -72
const FAR_BEACON_LENGTH = 900
const FAR_BEACON_RADIUS = 7

function pickLatLng(t: any): [number, number] | null {
  const geom = t.geometry
  if (geom?.coordinates) {
    const c = geom.coordinates
    if (Number.isFinite(c[0]) && Number.isFinite(c[1])) return [c[0], c[1]]
    if (Array.isArray(c[0])) {
      const first = Array.isArray(c[0][0]) ? c[0][0] : c[0]
      if (Number.isFinite(first[0]) && Number.isFinite(first[1])) return [first[0], first[1]]
    }
  }
  const lng = parseFloat(t.longitude ?? t.lng ?? t.lon)
  const lat = parseFloat(t.latitude ?? t.lat)
  if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat]
  return null
}

function flyToStreetlight(
  viewer: Cesium.Viewer,
  lng: number,
  lat: number,
  distance = STREETLIGHT_FOCUS_DISTANCE,
  duration = 0.9,
): void {
  const target = Cesium.Cartesian3.fromDegrees(lng, lat)
  viewer.camera.flyToBoundingSphere(
    new Cesium.BoundingSphere(target, 1),
    {
      offset: new Cesium.HeadingPitchRange(
        viewer.camera.heading,
        Cesium.Math.toRadians(STREETLIGHT_FOCUS_PITCH),
        distance,
      ),
      duration,
    },
  )
}

function zoomToHeight(zoom: number): number {
  return Math.max(100, 40_000_000 / Math.pow(2, zoom))
}

function readStreetlightText(t: any, keys: string[]): string {
  const sources = [t, t?.properties, t?.propertiesGeojson, t?.raw]
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue
    for (const key of keys) {
      const value = source[key]
      if (value !== undefined && value !== null && String(value).trim()) {
        return String(value).trim()
      }
    }
  }
  return ''
}

function streetlightRouteKey(t: any): string {
  return readStreetlightText(t, [
    'route',
    'route_id',
    'route_name',
    'road',
    'road_id',
    'road_name',
    'street_route',
    'tuyen_duong',
  ]).toLowerCase()
}

type StreetlightGeometryPoint = {
  index: number
  lng: number
  lat: number
  routeKey: string
}

function calculateStreetlightBearings(trees: any[]): Map<number, number> {
  const points: StreetlightGeometryPoint[] = trees.flatMap((tree, index) => {
    const coordinates = pickLatLng(tree)
    return coordinates
      ? [{ index, lng: coordinates[0], lat: coordinates[1], routeKey: streetlightRouteKey(tree) }]
      : []
  })
  const bearings = new Map<number, number>()

  for (const point of points) {
    const metresPerLongitudeDegree = 111_320 * Math.cos(Cesium.Math.toRadians(point.lat))
    const candidatesOnRoute = point.routeKey
      ? points.filter(candidate => candidate.index !== point.index && candidate.routeKey === point.routeKey)
      : []
    const candidates = candidatesOnRoute.length >= 3
      ? candidatesOnRoute
      : points.filter(candidate => candidate.index !== point.index)

    const neighbours = candidates
      .map(candidate => {
        const east = (candidate.lng - point.lng) * metresPerLongitudeDegree
        const north = (candidate.lat - point.lat) * 111_320
        return { east, north, distance: Math.hypot(east, north) }
      })
      .filter(candidate => candidate.distance > 0.5 && candidate.distance <= 120)
      .sort((left, right) => left.distance - right.distance)
      .slice(0, 16)

    if (neighbours.length < 2) continue

    const meanEast = neighbours.reduce((sum, neighbour) => sum + neighbour.east, 0) / neighbours.length
    const meanNorth = neighbours.reduce((sum, neighbour) => sum + neighbour.north, 0) / neighbours.length
    let covarianceEast = 0
    let covarianceNorth = 0
    let covarianceCross = 0

    for (const neighbour of neighbours) {
      const east = neighbour.east - meanEast
      const north = neighbour.north - meanNorth
      covarianceEast += east * east
      covarianceNorth += north * north
      covarianceCross += east * north
    }

    const tangentAngle = 0.5 * Math.atan2(
      2 * covarianceCross,
      covarianceEast - covarianceNorth,
    )
    const tangentEast = Math.cos(tangentAngle)
    const tangentNorth = Math.sin(tangentAngle)
    const normalEast = -tangentNorth
    const normalNorth = tangentEast

    let inwardProjection = meanEast * normalEast + meanNorth * normalNorth

    if (Math.abs(inwardProjection) < 1.5) {
      const oppositeRow = neighbours
        .map(neighbour => ({
          ...neighbour,
          along: neighbour.east * tangentEast + neighbour.north * tangentNorth,
          across: neighbour.east * normalEast + neighbour.north * normalNorth,
        }))
        .filter(neighbour => Math.abs(neighbour.across) >= 3 && Math.abs(neighbour.along) <= 35)
        .sort((left, right) => left.distance - right.distance)[0]
      inwardProjection = oppositeRow?.across ?? inwardProjection
    }

    if (Math.abs(inwardProjection) < 0.5) continue

    const direction = inwardProjection >= 0 ? 1 : -1
    const targetEast = normalEast * direction
    const targetNorth = normalNorth * direction
    const bearing = (Cesium.Math.toDegrees(Math.atan2(targetEast, targetNorth)) + 360) % 360
    bearings.set(point.index, bearing)
  }

  return bearings
}

function resolve3dModelUrl(t: any): string {
  const candidates = [
    t?.model3d_url,
    t?.object3D?.model_3d_file,
    t?.species_default_model_3d_url,
    DEFAULT_3D_MODEL,
  ]
  return candidates.find(v => typeof v === 'string' && v.trim().length > 0)?.trim() ?? DEFAULT_3D_MODEL
}

function parse3DProps(raw: any): { scale: number; bearing: number; elevation: number } {
  const defaults = { scale: 1.0, bearing: 0.0, elevation: 0.0 }
  if (!raw) return defaults
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return { ...defaults, ...parsed }
  } catch { return defaults }
}

function resolve3dProps(t: any): { scale: number; bearing: number; elevation: number } {
  const obj = parse3DProps(t?.object3D)
  const mapping = parse3DProps(t?.model3d_properties)
  if (t?.object3D || t?.model3d_properties) return { ...obj, ...mapping }
  if (t?.species_default_3d_properties) return parse3DProps(t.species_default_3d_properties)
  return { scale: 1.0, bearing: 0.0, elevation: 0.0 }
}

function modelOrientation(position: Cesium.Cartesian3, bearing: number, offsetDeg = 180) {
  const heading = Cesium.Math.toRadians((Number(bearing) || 0) + offsetDeg)
  return new Cesium.ConstantProperty(
    Cesium.Transforms.headingPitchRollQuaternion(position, new Cesium.HeadingPitchRoll(heading, 0, 0)),
  )
}

function normalizeStatusText(status: string) {
  return status
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function cesiumInfrastructureColor(status: string) {
  const normalized = normalizeStatusText(status)
  if (normalized.includes('mat')) return Cesium.Color.PURPLE
  if (normalized.includes('su co') || normalized.includes('hong')) return Cesium.Color.RED
  if (normalized.includes('bao tri')) return Cesium.Color.ROYALBLUE
  if (normalized.includes('kiem tra')) return Cesium.Color.ORANGE
  return Cesium.Color.LIMEGREEN
}

function colorMaterial(color: Cesium.Color) {
  return new Cesium.ColorMaterialProperty(color)
}
function isValidInfrastructureCoordinate(point: unknown): point is [number, number] {
  return Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])
}

function validLineCoordinates(line: ElectricalLineMock) {
  return Array.isArray(line.coordinates)
    ? line.coordinates.filter(isValidInfrastructureCoordinate)
    : []
}

const UNDERGROUND_CABLE_DEPTH = 1.2
const UNDERGROUND_CABLE_CLEARANCE = 0.15
const UNDERGROUND_CABLE_RADIUS = 0.04
const UNDERGROUND_CABLE_SAMPLE_SPACING = 6
const UNDERGROUND_GROUND_ALPHA = 35
const CABINET_BODY_HEIGHT = 2.0
const CABINET_BASE_HEIGHT = 0.16

function cableVolumeShape() {
  const shape: Cesium.Cartesian2[] = []
  const segments = 12
  for (let index = 0; index < segments; index += 1) {
    const radians = (index / segments) * Math.PI * 2
    shape.push(new Cesium.Cartesian2(
      UNDERGROUND_CABLE_RADIUS * Math.cos(radians),
      UNDERGROUND_CABLE_RADIUS * Math.sin(radians),
    ))
  }
  shape.push(new Cesium.Cartesian2(UNDERGROUND_CABLE_RADIUS, 0))

  return shape
}

function undergroundCoordinateKey([lng, lat]: [number, number]) {
  return `${lng.toFixed(7)}:${lat.toFixed(7)}`
}

function densifyCableCoordinates(coordinates: [number, number][]) {
  const result: [number, number][] = []

  coordinates.forEach((coordinate, index) => {
    if (index === 0) {
      result.push(coordinate)
      return
    }

    const previous = coordinates[index - 1]
    const latitude = (previous[1] + coordinate[1]) / 2
    const metresPerLongitudeDegree = 111_320 * Math.cos(Cesium.Math.toRadians(latitude))
    const east = (coordinate[0] - previous[0]) * metresPerLongitudeDegree
    const north = (coordinate[1] - previous[1]) * 111_320
    const segmentLength = Math.hypot(east, north)
    const segmentCount = Math.max(1, Math.ceil(segmentLength / UNDERGROUND_CABLE_SAMPLE_SPACING))

    for (let step = 1; step <= segmentCount; step += 1) {
      const ratio = step / segmentCount
      result.push([
        previous[0] + (coordinate[0] - previous[0]) * ratio,
        previous[1] + (coordinate[1] - previous[1]) * ratio,
      ])
    }
  })

  return result
}

type SampledUndergroundCable = {
  positions: Cesium.Cartesian3[]
  groundHeightByCoordinate: Map<string, number>
}

async function sampleUndergroundCable(
  viewer: Cesium.Viewer,
  coordinates: [number, number][],
  heightOffset = -UNDERGROUND_CABLE_DEPTH,
): Promise<SampledUndergroundCable> {
  const denseCoordinates = densifyCableCoordinates(coordinates)
  const cartographics = denseCoordinates.map(([lng, lat]) => Cesium.Cartographic.fromDegrees(lng, lat))
  let sampled = cartographics

  try {
    sampled = await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, cartographics)
  } catch (error) {
    console.warn('[Cesium3DOverlay] Không lấy được cao độ địa hình cho cáp ngầm:', error)
  }

  const groundHeightByCoordinate = new Map<string, number>()
  const positions = sampled.map((cartographic, index) => {
    const terrainHeight = Number.isFinite(cartographic.height)
      ? cartographic.height
      : viewer.scene.globe.getHeight(cartographic) ?? 0
    groundHeightByCoordinate.set(undergroundCoordinateKey(denseCoordinates[index]), terrainHeight)

    return Cesium.Cartesian3.fromRadians(
      cartographic.longitude,
      cartographic.latitude,
      terrainHeight + heightOffset,
    )
  })

  return { positions, groundHeightByCoordinate }
}

const lastInfrastructureGlobeState = new WeakMap<Cesium.Viewer, { underground: boolean; alphaPercent: number }>()

function applyInfrastructureGlobeView(
  viewer: Cesium.Viewer,
  enabled: boolean,
  alphaPercent = UNDERGROUND_GROUND_ALPHA,
) {
  viewer.scene.globe.translucency.enabled = enabled
  if (!enabled) {
    lastInfrastructureGlobeState.delete(viewer)
    viewer.scene.globe.translucency.frontFaceAlphaByDistance = undefined
    viewer.scene.globe.translucency.backFaceAlphaByDistance = undefined
    return
  }

  const isUnderground = viewer.scene.cameraUnderground || viewer.camera.positionCartographic.height < 0
  const normalizedAlphaPercent = Math.min(95, Math.max(0, alphaPercent))
  const lastState = lastInfrastructureGlobeState.get(viewer)
  if (lastState?.underground === isUnderground && lastState.alphaPercent === normalizedAlphaPercent) return
  lastInfrastructureGlobeState.set(viewer, { underground: isUnderground, alphaPercent: normalizedAlphaPercent })

  const alpha = normalizedAlphaPercent / 100
  viewer.scene.globe.translucency.frontFaceAlpha = alpha
  viewer.scene.globe.translucency.backFaceAlpha = 0.0
  viewer.scene.globe.undergroundColor = Cesium.Color.BLACK.withAlpha(0.0)

  if (isUnderground) {
    viewer.scene.globe.translucency.frontFaceAlphaByDistance = new Cesium.NearFarScalar(1000.0, alpha, 5000.0, 0.0)
    viewer.scene.globe.translucency.backFaceAlphaByDistance = new Cesium.NearFarScalar(1000.0, alpha, 5000.0, 0.0)
  } else {
    viewer.scene.globe.translucency.frontFaceAlphaByDistance = new Cesium.NearFarScalar(
      400.0,
      Math.max(0.05, alpha - 0.15),
      800.0,
      Math.min(1.0, alpha + 0.55),
    )
    viewer.scene.globe.translucency.backFaceAlphaByDistance = undefined
  }
}

function undergroundRiserPosition([lng, lat]: [number, number], groundHeight: number, heightOffset = -UNDERGROUND_CABLE_DEPTH) {
  const riserLength = Math.max(Math.abs(heightOffset), UNDERGROUND_CABLE_RADIUS * 2)
  const centreHeight = groundHeight + heightOffset / 2
  return {
    position: Cesium.Cartesian3.fromDegrees(lng, lat, centreHeight),
    length: riserLength,
  }
}

/** 3 ProviderViewModel: Google Vệ tinh + Vệ tinh có tên + Roadmap. */
function buildImageryProviderViewModels(): Cesium.ProviderViewModel[] {
  return [
    new Cesium.ProviderViewModel({
      name: 'Google Vệ tinh',
      iconUrl: Cesium.buildModuleUrl('Widgets/Images/ImageryProviders/bingAerial.png'),
      tooltip: 'Google Maps — Vệ tinh thuần',
      creationFunction: () => new Cesium.UrlTemplateImageryProvider({
        url: 'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
        subdomains: ['0', '1', '2', '3'], credit: '© Google', maximumLevel: 22,
      }),
    }),
    new Cesium.ProviderViewModel({
      name: 'Google Vệ tinh + Tên đường',
      iconUrl: Cesium.buildModuleUrl('Widgets/Images/ImageryProviders/bingAerialLabels.png'),
      tooltip: 'Google Maps — Vệ tinh có tên đường và nhãn',
      creationFunction: () => new Cesium.UrlTemplateImageryProvider({
        url: 'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
        subdomains: ['0', '1', '2', '3'], credit: '© Google', maximumLevel: 22,
      }),
    }),
    new Cesium.ProviderViewModel({
      name: 'Google Roadmap',
      iconUrl: Cesium.buildModuleUrl('Widgets/Images/ImageryProviders/bingRoads.png'),
      tooltip: 'Google Maps — Roadmap (đường phố)',
      creationFunction: () => new Cesium.UrlTemplateImageryProvider({
        url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
        subdomains: ['0', '1', '2', '3'], credit: '© Google', maximumLevel: 22,
      }),
    }),
  ]
}

function formatVNDate(julianDate: Cesium.JulianDate): string {
  const d = Cesium.JulianDate.toDate(julianDate)
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(d)
}

function formatVNTime(julianDate: Cesium.JulianDate): string {
  const d = Cesium.JulianDate.toDate(julianDate)
  return new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(d) + ' (VN)'
}

export default function Cesium3DOverlay({
  trees, selectedId, onSelect, initialCamera, onCameraChange, flyToTick, flyToTarget,
  electricalLines = [], cabinets = [], showElectricalLines = false, showCabinets = false,
  onElectricalLineSelect, onCabinetSelect,
}: Cesium3DOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Cesium.Viewer | null>(null)
  const handlerRef = useRef<Cesium.ScreenSpaceEventHandler | null>(null)
  const onSelectRef = useRef(onSelect)
  const onElectricalLineSelectRef = useRef(onElectricalLineSelect)
  const onCabinetSelectRef = useRef(onCabinetSelect)
  const treesRef = useRef(trees)
  const electricalLinesRef = useRef(electricalLines)
  const cabinetsRef = useRef(cabinets)
  const cameraListenerRef = useRef<(() => void) | null>(null)
  const [lighting, setLighting] = useState(true)
  const [terrainReady, setTerrainReady] = useState(false)
  const [groundAlpha, setGroundAlpha] = useState(UNDERGROUND_GROUND_ALPHA)
  const groundAlphaRef = useRef(groundAlpha)

  useEffect(() => { onSelectRef.current = onSelect }, [onSelect])
  useEffect(() => { onElectricalLineSelectRef.current = onElectricalLineSelect }, [onElectricalLineSelect])
  useEffect(() => { onCabinetSelectRef.current = onCabinetSelect }, [onCabinetSelect])
  useEffect(() => { groundAlphaRef.current = groundAlpha }, [groundAlpha])
  useEffect(() => { treesRef.current = trees }, [trees])
  useEffect(() => { electricalLinesRef.current = electricalLines }, [electricalLines])
  useEffect(() => { cabinetsRef.current = cabinets }, [cabinets])

  // ─── Init viewer ─────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || viewerRef.current) return
    ;(window as any).CESIUM_BASE_URL = '/cesium'
    if (process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN) {
      Cesium.Ion.defaultAccessToken = process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN
    }

    const imageryViewModels = buildImageryProviderViewModels()

    const viewer = new Cesium.Viewer(containerRef.current, {
      baseLayerPicker: true,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: true,            // Đồng hồ kim đồng hồ (góc dưới-trái)
      timeline: true,             // Thanh thời gian (đáy)
      fullscreenButton: false,
      vrButton: false,
      infoBox: false,
      selectionIndicator: false,
      imageryProviderViewModels: imageryViewModels,
      selectedImageryProviderViewModel: imageryViewModels[1], // mặc định Hybrid (có tên đường)
      terrainProviderViewModels: [],
    })
    viewerRef.current = viewer

    // Bật chiếu sáng theo thời gian thực — sáng/tối theo vị trí mặt trời
    viewer.scene.globe.enableLighting = true
    viewer.scene.globe.dynamicAtmosphereLighting = true
    viewer.shadows = false

    // Địa hình 3D toàn cầu (Cesium World Terrain) — đồi, núi, sông, biển đúng độ cao thật
    ;(async () => {
      try {
        const terrain = await Cesium.createWorldTerrainAsync({
          requestVertexNormals: true,
          requestWaterMask: true,
        })
        if (!viewer.isDestroyed()) {
          viewer.terrainProvider = terrain
          viewer.scene.globe.depthTestAgainstTerrain = true
          setTerrainReady(true)
        }
      } catch (err) {
        console.warn('[Cesium3DOverlay] Không tải được World Terrain:', err)
        if (!viewer.isDestroyed()) setTerrainReady(true)
      }
    })()

    // Bắt đầu ở thời điểm hiện tại
    viewer.clock.currentTime = Cesium.JulianDate.now()
    viewer.clock.multiplier = 3600 // 1 giây thực = 1 giờ Cesium → quan sát chuyển ngày-đêm nhanh
    viewer.clock.shouldAnimate = false // dừng mặc định; user bấm play trong animation widget

    // Hiển thị thời gian theo múi giờ Việt Nam (UTC+7) thay vì UTC
    if (viewer.animation) {
      viewer.animation.viewModel.dateFormatter = formatVNDate
      viewer.animation.viewModel.timeFormatter = formatVNTime
    }
    if (viewer.timeline) {
      ;(viewer.timeline as any).makeLabel = (julian: Cesium.JulianDate) => {
        const d = Cesium.JulianDate.toDate(julian)
        return new Intl.DateTimeFormat('vi-VN', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
          hour12: false, timeZone: 'Asia/Ho_Chi_Minh',
        }).format(d)
      }
    }

    // Initial camera
    const initLng = initialCamera?.lng ?? DEFAULT_LNG
    const initLat = initialCamera?.lat ?? DEFAULT_LAT
    const initHeight = initialCamera ? zoomToHeight(initialCamera.zoom) : DEFAULT_HEIGHT
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(initLng, initLat, initHeight),
      orientation: initialCamera ? {
        heading: Cesium.Math.toRadians(initialCamera.bearing),
        pitch: Cesium.Math.toRadians(-45),
        roll: 0,
      } : undefined,
    })

    // Click handler
    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas)
    handler.setInputAction((click: any) => {
      const picked = viewer.scene.pick(click.position)
      if (!Cesium.defined(picked) || !picked.id) return
      if (picked.id._treeId) {
        const tree = treesRef.current.find((t: any) => (t.id ?? t.name) === picked.id._treeId)
        if (tree) {
          const coordinates = pickLatLng(tree)
          if (coordinates) {
            flyToStreetlight(viewer, coordinates[0], coordinates[1])
          }
          onSelectRef.current?.(tree)
        }
        return
      }
      if (picked.id._electricalLineId) {
        const line = electricalLinesRef.current.find(item => item.id === picked.id._electricalLineId)
        if (line) onElectricalLineSelectRef.current?.(line)
        return
      }
      if (picked.id._cabinetId) {
        const cabinet = cabinetsRef.current.find(item => item.id === picked.id._cabinetId)
        if (cabinet) onCabinetSelectRef.current?.(cabinet)
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)
    handlerRef.current = handler

    if (onCameraChange) {
      viewer.camera.percentageChanged = 0.1
      const removeListener = viewer.camera.changed.addEventListener(() => {
        const cart = viewer.camera.positionCartographic
        const lng = Cesium.Math.toDegrees(cart.longitude)
        const lat = Cesium.Math.toDegrees(cart.latitude)
        const zoom = Math.max(1, Math.log2(40_000_000 / Math.max(100, cart.height)))
        onCameraChange({
          lng, lat, zoom,
          bearing: Cesium.Math.toDegrees(viewer.camera.heading),
          pitch: 0,
        })
      })
      cameraListenerRef.current = removeListener
    }

    return () => {
      cameraListenerRef.current?.()
      cameraListenerRef.current = null
      handlerRef.current?.destroy()
      handlerRef.current = null
      try {
        viewer.entities.removeAll()
        viewer.destroy()
      } catch {}
      viewerRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])


  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    let removeCameraListener: (() => void) | undefined

    if (showElectricalLines) {
      viewer.scene.globe.baseColor = Cesium.Color.WHITESMOKE
      viewer.scene.globe.enableLighting = false
      viewer.scene.fog.enabled = false
      viewer.scene.screenSpaceCameraController.enableCollisionDetection = false
      viewer.scene.globe.depthTestAgainstTerrain = false

      const onCameraChange = () => applyInfrastructureGlobeView(viewer, true, groundAlpha)
      removeCameraListener = viewer.camera.changed.addEventListener(onCameraChange)
      viewer.camera.percentageChanged = 0.01
      onCameraChange()
    } else {
      applyInfrastructureGlobeView(viewer, false)
      viewer.scene.screenSpaceCameraController.enableCollisionDetection = true
      viewer.scene.globe.depthTestAgainstTerrain = true
      viewer.scene.globe.baseColor = Cesium.Color.TRANSPARENT
      viewer.scene.globe.enableLighting = lighting
      viewer.scene.fog.enabled = true
    }

    viewer.scene.requestRender()
    return () => removeCameraListener?.()
  }, [groundAlpha, lighting, showElectricalLines])

  // ─── Render 3D streetlight models ──────────────────────
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    let renderCancelled = false
    viewer.entities.removeAll()
    const automaticBearings = calculateStreetlightBearings(trees)

    trees.forEach((t, treeIndex) => {
      const ll = pickLatLng(t)
      if (!ll) return
      const isSelected = !!(selectedId && (t.id === selectedId || t.name === selectedId))
      const id = String(t.id ?? t.name)
      const obj3D = resolve3dProps(t)
      const modelUrl = resolve3dModelUrl(t)
      const elevation = Number(obj3D.elevation) || 0

      const configuredBearing = Number(obj3D.bearing)
      const modelBearing = Number.isFinite(configuredBearing) && Math.abs(configuredBearing) > 0.001
        ? configuredBearing
        : automaticBearings.get(treeIndex) ?? 0
      const modelPos = Cesium.Cartesian3.fromDegrees(ll[0], ll[1], elevation)
      const model = viewer.entities.add({
        position: modelPos,
        orientation: modelOrientation(modelPos, modelBearing, 180) as any,
        model: {
          uri: modelUrl,
          scale: obj3D.scale || 1,
          minimumPixelSize: isSelected ? 22 : 12,
          heightReference: elevation > 0 ? Cesium.HeightReference.NONE : Cesium.HeightReference.CLAMP_TO_GROUND,
          color: isSelected ? Cesium.Color.CYAN.withAlpha(0.9) : undefined,
          silhouetteColor: isSelected ? Cesium.Color.RED : undefined,
          silhouetteSize: isSelected ? 4 : 0,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 60_000),
        },
        name: t.tree_code || t.streetlightCode || t.name || 'Đèn',
      })
      ;(model as any)._treeId = id

      const beacon = viewer.entities.add({
        position: Cesium.Cartesian3.fromDegrees(ll[0], ll[1], elevation + FAR_BEACON_LENGTH / 2),
        cylinder: {
          length: FAR_BEACON_LENGTH,
          topRadius: FAR_BEACON_RADIUS,
          bottomRadius: FAR_BEACON_RADIUS,
          material: colorMaterial(
            (isSelected ? Cesium.Color.CYAN : Cesium.Color.MEDIUMPURPLE).withAlpha(isSelected ? 0.55 : 0.32),
          ),
          outline: true,
          outlineColor: (isSelected ? Cesium.Color.RED : Cesium.Color.BLACK).withAlpha(0.55),
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(8_000, 1_500_000),
        },
        point: {
          pixelSize: isSelected ? 12 : 7,
          color: isSelected ? Cesium.Color.CYAN : Cesium.Color.YELLOW,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 1,
          distanceDisplayCondition: new Cesium.DistanceDisplayCondition(2_000, 1_500_000),
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: 20_000,
        },
        name: t.tree_code || t.streetlightCode || t.name || 'Vị trí đèn',
      })
      ;(beacon as any)._treeId = id

      if (isSelected) {
        const selectedGlow = viewer.entities.add({
          position: Cesium.Cartesian3.fromDegrees(ll[0], ll[1], elevation + 1),
          ellipse: {
            semiMajorAxis: 3.2,
            semiMinorAxis: 3.2,
            material: colorMaterial(Cesium.Color.RED.withAlpha(0.08)),
            outline: true,
            outlineColor: Cesium.Color.RED.withAlpha(0.9),
            height: 0,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3_000),
          },
          point: {
            pixelSize: 9,
            color: Cesium.Color.RED.withAlpha(0.9),
            outlineColor: Cesium.Color.WHITE,
            outlineWidth: 1,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            disableDepthTestDistance: 3_000,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 3_000),
          },
          name: 'Đèn đang chọn',
        })
        ;(selectedGlow as any)._treeId = id
      }
    })


    applyInfrastructureGlobeView(viewer, showElectricalLines, groundAlphaRef.current)

    if (showElectricalLines && terrainReady) {
      const renderElectricalLines = async () => {
        const cableShape = cableVolumeShape()
        const renderedRisers = new Set<string>()

        for (const line of electricalLines) {
          const coordinates = validLineCoordinates(line)
          if (coordinates.length < 2) continue

          const cableHeight = Number.isFinite(line.height_offset)
            ? line.height_offset as number
            : Number.isFinite(line.burial_depth) && (line.burial_depth as number) > UNDERGROUND_CABLE_CLEARANCE
              ? -(line.burial_depth as number)
              : -UNDERGROUND_CABLE_DEPTH
          const sampledCable = await sampleUndergroundCable(viewer, coordinates, cableHeight)
          if (renderCancelled || viewer.isDestroyed()) return

          const color = cesiumInfrastructureColor(line.status)
          const lineEntity = viewer.entities.add({
            name: line.line_name,
            polylineVolume: {
              positions: sampledCable.positions,
              shape: cableShape,
              material: colorMaterial(color.withAlpha(0.9)),
              distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 80_000),
            },
          } as any)
          ;(lineEntity as any)._electricalLineId = line.id

          coordinates.forEach(coordinate => {
            const riserKey = undergroundCoordinateKey(coordinate)
            if (renderedRisers.has(riserKey)) return
            renderedRisers.add(riserKey)

            const groundHeight = sampledCable.groundHeightByCoordinate.get(riserKey)
            if (!Number.isFinite(groundHeight)) return
            const riser = undergroundRiserPosition(coordinate, groundHeight as number, cableHeight)
            const riserEntity = viewer.entities.add({
              name: 'Cáp nhánh ngầm nối chân đèn',
              position: riser.position,
              cylinder: {
                length: riser.length,
                topRadius: UNDERGROUND_CABLE_RADIUS * 0.7,
                bottomRadius: UNDERGROUND_CABLE_RADIUS * 0.7,
                material: colorMaterial(color.withAlpha(0.72)),
                outline: true,
                outlineColor: Cesium.Color.WHITE.withAlpha(0.35),
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 20_000),
              },
            } as any)
            ;(riserEntity as any)._electricalLineId = line.id
          })

          viewer.scene.requestRender()
        }
      }

      void renderElectricalLines()
    }

    if (showCabinets) {
      cabinets.forEach(cabinet => {
        if (!Number.isFinite(cabinet.longitude) || !Number.isFinite(cabinet.latitude)) return
        const color = cesiumInfrastructureColor(cabinet.status)
        const cabinetCenterHeight = CABINET_BASE_HEIGHT + CABINET_BODY_HEIGHT / 2
        const position = Cesium.Cartesian3.fromDegrees(cabinet.longitude, cabinet.latitude, cabinetCenterHeight)
        const orientation = modelOrientation(position, 0, 0)
        const cabinetEntity = viewer.entities.add({
          name: cabinet.cabinet_name,
          position,
          orientation: orientation as any,
          box: {
            dimensions: new Cesium.Cartesian3(1.25, 0.55, CABINET_BODY_HEIGHT),
            material: colorMaterial(color.withAlpha(0.92)),
            outline: true,
            outlineColor: Cesium.Color.WHITE.withAlpha(0.9),
            heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 50_000),
          },
        } as any)
        ;(cabinetEntity as any)._cabinetId = cabinet.id

        const baseEntity = viewer.entities.add({
          name: `${cabinet.cabinet_name} - base`,
          position: Cesium.Cartesian3.fromDegrees(cabinet.longitude, cabinet.latitude, CABINET_BASE_HEIGHT / 2),
          orientation: orientation as any,
          box: {
            dimensions: new Cesium.Cartesian3(1.6, 0.8, CABINET_BASE_HEIGHT),
            material: colorMaterial(Cesium.Color.DARKSLATEGRAY.withAlpha(0.85)),
            outline: true,
            outlineColor: Cesium.Color.WHITE.withAlpha(0.45),
            heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 50_000),
          },
        } as any)
        ;(baseEntity as any)._cabinetId = cabinet.id

        const labelEntity = viewer.entities.add({
          name: `${cabinet.cabinet_name} - label`,
          position: Cesium.Cartesian3.fromDegrees(
            cabinet.longitude,
            cabinet.latitude,
            CABINET_BASE_HEIGHT + CABINET_BODY_HEIGHT + 0.35,
          ),
          label: {
            text: cabinet.cabinet_code,
            font: '12px sans-serif',
            fillColor: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 3,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            pixelOffset: new Cesium.Cartesian2(0, -4),
            heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 8_000),
          },
        })
        ;(labelEntity as any)._cabinetId = cabinet.id
      })
    }

    viewer.scene.requestRender()

    return () => {
      renderCancelled = true
    }
  }, [cabinets, electricalLines, selectedId, showCabinets, showElectricalLines, terrainReady, trees])

  // ─── Fly to ────────────────────────────────────────────
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !flyToTarget) return
    flyToStreetlight(
      viewer,
      flyToTarget.lng,
      flyToTarget.lat,
      flyToTarget.height ?? STREETLIGHT_FOCUS_DISTANCE,
      1.2,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyToTick])

  // ─── Toggle sáng/tối ──────────────────────────────────
  const toggleLighting = useCallback(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    const next = !lighting
    viewer.scene.globe.enableLighting = next
    viewer.scene.globe.dynamicAtmosphereLighting = next
    setLighting(next)
    viewer.scene.requestRender()
  }, [lighting])

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Nút toggle sáng/tối — góc trên-trái để không đè baseLayerPicker (top-right Cesium toolbar) */}
      <Box sx={{ position: 'absolute', top: 60, left: 12, zIndex: 5 }}>
        <Tooltip title={lighting ? 'Tắt chiếu sáng động' : 'Bật chiếu sáng động (theo mặt trời)'}>
          <IconButton
            onClick={toggleLighting}
            sx={{
              bgcolor: lighting ? '#1f2937' : 'white',
              color: lighting ? '#fbbf24' : '#374151',
              border: '1px solid #e5e7eb', borderRadius: '8px',
              width: 36, height: 36, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.2)',
              '&:hover': { bgcolor: lighting ? '#111827' : '#f9fafb' },
            }}
          >
            {lighting ? <Sun size={14} /> : <Moon size={14} />}
          </IconButton>
        </Tooltip>
      </Box>

      {showElectricalLines && (
        <Paper
          elevation={4}
          sx={{
            position: 'absolute', bottom: 72, right: 12, zIndex: 10,
            p: '10px 14px 8px', borderRadius: '10px', minWidth: 180,
            bgcolor: 'rgba(13,71,161,0.92)', color: 'white',
            backdropFilter: 'blur(6px)',
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.3, display: 'block', mb: 0.5 }}>
            Độ mờ mặt đất
          </Typography>
          <Slider
            value={groundAlpha}
            onChange={(_event, value) => setGroundAlpha(value as number)}
            min={0}
            max={95}
            step={5}
            size="small"
            aria-label="Điều chỉnh độ mờ mặt đất"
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
