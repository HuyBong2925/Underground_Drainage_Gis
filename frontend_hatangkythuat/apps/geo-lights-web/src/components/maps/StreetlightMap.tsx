'use client'
/**
 * StreetlightMap — Mapbox GL 2D + Cesium 3D toggle, BaseMapDropdown pill, locate button.
 * Markers: HTML <img> hiển thị ảnh 2D đặc trưng của loại đèn (image_2d_url / species_default_2d).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { LocateFixed, Map as MapIcon, Globe } from 'lucide-react'
import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import { toast } from 'react-toastify'
import BaseMapDropdown from './BaseMapDropdown'
import Cesium3DOverlay, { type CesiumCamera } from './Cesium3DOverlay'
import ElectricalLineLayer from './ElectricalLineLayer'
import CabinetLayer from './CabinetLayer'
import type { ElectricalLineMock, CabinetMock } from '@/lib/mock/electricalInfrastructureMock'
import STYLES, { resolveStyle, type StyleId } from '@/lib/map/default_styles'

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ''
if (MAPBOX_TOKEN) mapboxgl.accessToken = MAPBOX_TOKEN

const DEFAULT_2D_IMAGE = '/appConfig_data/geolights/streetlight-icon.svg'

interface MapViewState {
  lng: number
  lat: number
  height: number
  heading: number
  pitch: number
}

interface StreetlightMapProps {
  trees: any[]
  selectedTreeId?: string | null
  onEntityClick?: (tree: any) => void
  initialStyleId?: StyleId
  isLoading?: boolean
  initialViewState?: MapViewState | null
  initialIs3D?: boolean
  electricalLines?: ElectricalLineMock[]
  cabinets?: CabinetMock[]
  showStreetlights?: boolean
  showElectricalLines?: boolean
  showCabinets?: boolean
  onElectricalLineClick?: (line: ElectricalLineMock) => void
  onCabinetClick?: (cabinet: CabinetMock) => void
  onMapClick?: (coordinate: { longitude: number; latitude: number }) => void
}

const DEFAULT_LNG = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '108.2068')
const DEFAULT_LAT = parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '16.0471')
const STREETLIGHT_FOCUS_ZOOM_2D = 20
const STREETLIGHT_FOCUS_HEIGHT_3D = 70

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

function resolve2dImage(t: any): string {
  return t?.species_default_2d?.default_2d || t?.image_2d_url || DEFAULT_2D_IMAGE
}

export default function StreetlightMap({
  trees, selectedTreeId, onEntityClick, initialStyleId = 'GOOGLE', isLoading,
  initialViewState = null, initialIs3D = false,
  electricalLines = [], cabinets = [], showStreetlights = true, showElectricalLines = false, showCabinets = false,
  onElectricalLineClick, onCabinetClick, onMapClick,
}: StreetlightMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const popupRef = useRef<mapboxgl.Popup | null>(null)
  /** Map từ tree id → Mapbox Marker (HTML <img> đại diện đèn). */
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map())
  const cameraStateRef = useRef<CesiumCamera | null>(null)
  const onEntityClickRef = useRef(onEntityClick)
  const onMapClickRef = useRef(onMapClick)
  const treesRef = useRef(trees)

  const [activeStyle, setActiveStyle] = useState<StyleId>(initialStyleId)
  const [is3D, setIs3D] = useState(initialIs3D)
  const [locating, setLocating] = useState(false)
  const [flyToTick, setFlyToTick] = useState(0)
  const [flyToTarget, setFlyToTarget] = useState<{ lng: number; lat: number; height?: number } | null>(null)
  const [styleReady, setStyleReady] = useState(false)
  const [mapInstance, setMapInstance] = useState<mapboxgl.Map | null>(null)

  useEffect(() => { onEntityClickRef.current = onEntityClick }, [onEntityClick])
  useEffect(() => { onMapClickRef.current = onMapClick }, [onMapClick])
  useEffect(() => { treesRef.current = trees }, [trees])

  // Seed Cesium camera từ initialViewState (deep-link ?lng&lat&h&mode=3d) — chỉ chạy 1 lần khi mount.
  useEffect(() => {
    if (!initialViewState || cameraStateRef.current) return
    cameraStateRef.current = {
      lng: initialViewState.lng,
      lat: initialViewState.lat,
      zoom: Math.log2(40_000_000 / Math.max(100, initialViewState.height)),
      bearing: initialViewState.heading,
      pitch: initialViewState.pitch,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Đếm số đèn có toạ độ (cho pill trạng thái)
  const visiblePointCount = useMemo(
    () => showStreetlights ? trees.filter(t => pickLatLng(t) !== null).length : 0,
    [trees, showStreetlights],
  )

  // ─── Tạo / xoá / cập nhật markers ────────────────────────
  const syncMarkers = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    if (!showStreetlights) {
      for (const marker of markersRef.current.values()) marker.remove()
      markersRef.current.clear()
      return
    }
    const next = new Set<string>()
    for (const t of treesRef.current) {
      const ll = pickLatLng(t)
      if (!ll) continue
      const id = String(t.id ?? t.name)
      next.add(id)
      const isSelected = id === selectedTreeId
      const existing = markersRef.current.get(id)
      if (existing) {
        existing.setLngLat(ll)
        // Cập nhật style selected nếu cần
        const el = existing.getElement()
        el.dataset.selected = isSelected ? '1' : '0'
        const img = el.querySelector('img') as HTMLImageElement | null
        if (img) {
          const newSrc = resolve2dImage(t)
          if (img.src !== newSrc) img.src = newSrc
          const size = isSelected ? 44 : 32
          img.style.width = `${size}px`
          img.style.height = `${size}px`
        }
      } else {
        const el = buildMarkerElement(t, isSelected, () => {
          map.flyTo({ center: ll, zoom: STREETLIGHT_FOCUS_ZOOM_2D, duration: 900 })
          onEntityClickRef.current?.(t)
        })
        const marker = new mapboxgl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat(ll)
          .addTo(map)
        markersRef.current.set(id, marker)
      }
    }
    // Xoá marker không còn trong data
    for (const [id, marker] of markersRef.current) {
      if (!next.has(id)) {
        marker.remove()
        markersRef.current.delete(id)
      }
    }
  }, [selectedTreeId, showStreetlights])

  // ─── Init Mapbox map ─────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    if (!MAPBOX_TOKEN) {
      console.warn('[StreetlightMap] Missing NEXT_PUBLIC_MAPBOX_TOKEN — Mapbox vector styles will fail.')
    }
    const styleCfg = STYLES[activeStyle] || STYLES.GOOGLE
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: resolveStyle(styleCfg) as any,
      center: initialViewState
        ? [initialViewState.lng, initialViewState.lat]
        : [DEFAULT_LNG, DEFAULT_LAT],
      zoom: initialViewState ? 17 : 13,
      attributionControl: true,
      projection: 'mercator',
    })
    map.addControl(new mapboxgl.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new mapboxgl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    map.on('load', () => {
      setStyleReady(true)
      syncMarkers()
    })
    map.on('click', event => {
      onMapClickRef.current?.({ longitude: event.lngLat.lng, latitude: event.lngLat.lat })
    })

    mapRef.current = map
    setMapInstance(map)
    return () => {
      popupRef.current?.remove(); popupRef.current = null
      for (const m of markersRef.current.values()) m.remove()
      markersRef.current.clear()
      map.remove(); mapRef.current = null
      setMapInstance(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Cập nhật markers khi data hoặc selected thay đổi
  useEffect(() => {
    if (!styleReady) return
    syncMarkers()
  }, [trees, selectedTreeId, styleReady, syncMarkers])

  // Khi đổi style, markers vẫn tồn tại (HTML, không bị xoá theo style)
  // nhưng cần re-attach sau style.load (Mapbox không yêu cầu, nhưng để chắc).

  // ─── Bay tới đèn đang chọn ───────────────────────────────
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selectedTreeId || is3D) return
    const tree = trees.find((t: any) => String(t.id ?? t.name) === String(selectedTreeId))
    if (!tree) return
    const ll = pickLatLng(tree)
    if (!ll) return
    map.flyTo({ center: ll, zoom: STREETLIGHT_FOCUS_ZOOM_2D, duration: 900 })
  }, [selectedTreeId, trees, is3D])

  // ─── Bay tới đèn đang chọn trong Cesium 3D ───────────────
  useEffect(() => {
    if (!selectedTreeId || !is3D) return
    const tree = trees.find((t: any) => String(t.id ?? t.name) === String(selectedTreeId))
    if (!tree) return
    const ll = pickLatLng(tree)
    if (!ll) return
    setFlyToTarget({ lng: ll[0], lat: ll[1], height: STREETLIGHT_FOCUS_HEIGHT_3D })
    setFlyToTick((tick) => tick + 1)
  }, [selectedTreeId, trees, is3D])

  // ─── Switch basemap ─────────────────────────────────────
  const switchStyle = useCallback((id: StyleId) => {
    const map = mapRef.current
    if (!map) return
    const cfg = STYLES[id]
    if (!cfg) return
    setStyleReady(false)
    map.setStyle(resolveStyle(cfg) as any, { diff: false } as any)
    setActiveStyle(id)
    map.once('style.load', () => {
      setStyleReady(true)
      // HTML markers tự động re-attach sau setStyle; không cần làm gì thêm.
    })
  }, [])

  // ─── Locate ──────────────────────────────────────────────
  const handleLocate = useCallback(() => {
    if (!navigator.geolocation) { toast.error('Trình duyệt không hỗ trợ định vị'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        if (is3D) {
          setFlyToTarget({ lng: longitude, lat: latitude, height: 500 })
          setFlyToTick(t => t + 1)
        } else if (mapRef.current) {
          mapRef.current.flyTo({ center: [longitude, latitude], zoom: 17, duration: 1200 })
        }
        setLocating(false)
      },
      (err) => { toast.error(`Không lấy được vị trí: ${err.message}`); setLocating(false) },
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }, [is3D])

  // ─── 2D ↔ 3D toggle: capture / restore camera ────────────
  const goToggle3D = useCallback((next3D: boolean) => {
    if (next3D && mapRef.current) {
      const c = mapRef.current.getCenter()
      cameraStateRef.current = {
        lng: c.lng, lat: c.lat,
        zoom: mapRef.current.getZoom(),
        bearing: mapRef.current.getBearing(),
        pitch: mapRef.current.getPitch(),
      }
    } else if (!next3D && mapRef.current && cameraStateRef.current) {
      const c = cameraStateRef.current
      mapRef.current.jumpTo({ center: [c.lng, c.lat], zoom: c.zoom, bearing: c.bearing, pitch: c.pitch })
    }
    setIs3D(next3D)
  }, [])

  return (
    <Box sx={{ position: 'relative', width: '100%', height: '100%', minHeight: 500, '.mapboxgl-ctrl-top-right': { mt: '56px' } }}>
      {/* Floating toolbar — top right */}
      <Box sx={{ position: 'absolute', top: 12, right: 12, zIndex: 20, display: 'flex', alignItems: 'center', gap: 1 }}>
        {!is3D && <BaseMapDropdown activeStyle={activeStyle} onChange={switchStyle} inline />}

        <Tooltip title={locating ? 'Đang lấy vị trí...' : 'Lấy vị trí GPS hiện tại'}>
          <IconButton
            onClick={handleLocate} disabled={locating}
            sx={{
              bgcolor: 'white', color: '#374151', border: '1px solid #e5e7eb', borderRadius: '8px',
              width: 36, height: 36, boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
              '&:hover': { bgcolor: '#f9fafb' },
            }}
          >
            {locating
              ? <Box sx={{ width: 14, height: 14, border: '2px solid #2563eb', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite', '@keyframes spin': { to: { transform: 'rotate(360deg)' } } }} />
              : <LocateFixed size={14} />}
          </IconButton>
        </Tooltip>

        <Box sx={{
          display: 'inline-flex', overflow: 'hidden', borderRadius: '8px',
          border: '1px solid #e5e7eb', bgcolor: 'white',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
        }}>
          <SegButton active={!is3D} onClick={() => goToggle3D(false)}><MapIcon size={14} /> 2D</SegButton>
          <SegButton active={is3D} onClick={() => goToggle3D(true)} leftBorder><Globe size={14} /> 3D</SegButton>
        </Box>
      </Box>

      {/* 2D Mapbox container */}
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, display: is3D ? 'none' : 'block' }} />

      {!is3D && (
        <>
          <ElectricalLineLayer
            map={mapInstance}
            lines={electricalLines}
            visible={showElectricalLines}
            mapReady={styleReady}
            onLineClick={onElectricalLineClick}
          />
          <CabinetLayer
            map={mapInstance}
            cabinets={cabinets}
            visible={showCabinets}
            mapReady={styleReady}
            onCabinetClick={onCabinetClick}
          />
        </>
      )}

      {/* 3D Cesium overlay */}
      {is3D && (
        <Box sx={{ position: 'absolute', inset: 0 }}>
          <Cesium3DOverlay
            trees={trees}
            selectedId={selectedTreeId}
            onSelect={t => onEntityClickRef.current?.(t)}
            initialCamera={cameraStateRef.current}
            onCameraChange={c => { cameraStateRef.current = c }}
            flyToTick={flyToTick}
            flyToTarget={flyToTarget}
            electricalLines={electricalLines}
            cabinets={cabinets}
            showElectricalLines={showElectricalLines}
            showCabinets={showCabinets}
            onElectricalLineSelect={onElectricalLineClick}
            onCabinetSelect={onCabinetClick}
          />
        </Box>
      )}

      {/* Pill trạng thái góc trên-trái */}
      {(isLoading || visiblePointCount > 0) && (
        <Box sx={{
          position: 'absolute', top: 12, left: 12, zIndex: 20,
          display: 'flex', alignItems: 'center', gap: 1,
          bgcolor: 'white', borderRadius: '8px', border: '1px solid #e5e7eb',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
          px: 1.5, py: 0.75, fontSize: '0.8rem', color: '#374151',
        }}>
          {isLoading && (
            <Box sx={{
              width: 12, height: 12, border: '2px solid #2563eb', borderTopColor: 'transparent',
              borderRadius: '50%', animation: 'spin 0.8s linear infinite',
              '@keyframes spin': { to: { transform: 'rotate(360deg)' } },
            }} />
          )}
          <span>{isLoading ? 'Đang tải' : `${visiblePointCount} đèn`}</span>
        </Box>
      )}

      <Box component="style">{`
        .cesium-viewer-toolbar { top: 56px !important; }
        .cesium-button { border-radius: 6px !important; }
        /* Chỉ ẩn credit/logo Cesium, KHÔNG ẩn .cesium-viewer-bottom vì nó chứa timeline */
        .cesium-credit-logoContainer,
        .cesium-credit-textContainer,
        .cesium-credit-expand-link { display: none !important; }
        /* Timeline + animation widgets — nâng z-index, không bị thanh trạng thái chèn */
        .cesium-viewer-timelineContainer { z-index: 4 !important; }
        .cesium-viewer-animationContainer { z-index: 4 !important; }
        .streetlight-marker { cursor: pointer; transition: transform 120ms ease; }
        .streetlight-marker:hover { transform: scale(1.15); z-index: 5; }
        .streetlight-marker[data-selected="1"] { filter: drop-shadow(0 0 6px #ef4444); }
      `}</Box>
    </Box>
  )
}

function buildMarkerElement(tree: any, isSelected: boolean, onClick: () => void): HTMLDivElement {
  const wrapper = document.createElement('div')
  wrapper.className = 'streetlight-marker'
  wrapper.dataset.selected = isSelected ? '1' : '0'
  wrapper.style.cssText = 'pointer-events:auto;line-height:0;'
  const size = isSelected ? 44 : 32

  const img = document.createElement('img')
  img.src = resolve2dImage(tree)
  img.alt = tree.tree_code || tree.streetlightCode || tree.name || 'Đèn'
  img.draggable = false
  img.style.cssText = `width:${size}px;height:${size}px;object-fit:contain;`
  img.onerror = () => { img.src = DEFAULT_2D_IMAGE }

  wrapper.appendChild(img)

  wrapper.addEventListener('click', (e) => {
    e.stopPropagation()
    onClick()
  })
  return wrapper
}

function SegButton({ active, onClick, children, leftBorder }: { active: boolean; onClick: () => void; children: React.ReactNode; leftBorder?: boolean }) {
  return (
    <Box
      component="button" type="button" onClick={onClick}
      sx={{
        display: 'inline-flex', alignItems: 'center', gap: 0.75,
        px: 1.5, py: 1, border: 0,
        borderLeft: leftBorder ? '1px solid #e5e7eb' : 0,
        bgcolor: active ? '#2563eb' : 'white',
        color: active ? 'white' : '#374151',
        fontSize: '0.875rem', fontWeight: 500, cursor: 'pointer', textTransform: 'none',
        '&:hover': { bgcolor: active ? '#1d4ed8' : '#f9fafb' },
      }}
    >
      {children}
    </Box>
  )
}
