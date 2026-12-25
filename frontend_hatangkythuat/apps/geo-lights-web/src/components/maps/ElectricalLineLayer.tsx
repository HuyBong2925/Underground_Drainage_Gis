'use client'

import { useEffect, useMemo, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import type { ElectricalLineMock } from '@/lib/mock/electricalInfrastructureMock'

interface ElectricalLineLayerProps {
  map: mapboxgl.Map | null
  lines: ElectricalLineMock[]
  visible: boolean
  mapReady?: boolean
  onLineClick?: (line: ElectricalLineMock) => void
}

const SOURCE_ID = 'geo-lights-electrical-lines-source'
const LINE_LAYER_ID = 'geo-lights-electrical-lines-layer'
const HIT_LAYER_ID = 'geo-lights-electrical-lines-hit-layer'

const STATUS_COLORS: Record<string, string> = {
  'Bình thường': '#16a34a',
  'Cần kiểm tra': '#f59e0b',
  'Đang bảo trì': '#2563eb',
  'Có sự cố': '#dc2626',
  'Mất nguồn': '#7c3aed',
}

function lineColor(status: string) {
  return STATUS_COLORS[status] || '#64748b'
}

function isValidLngLat(point: unknown): point is [number, number] {
  return Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])
}

function hasValidLineGeometry(line: ElectricalLineMock) {
  return Array.isArray(line.coordinates) && line.coordinates.length >= 2 && line.coordinates.every(isValidLngLat)
}

function removeLineLayers(map: mapboxgl.Map) {
  if (map.getLayer(HIT_LAYER_ID)) map.removeLayer(HIT_LAYER_ID)
  if (map.getLayer(LINE_LAYER_ID)) map.removeLayer(LINE_LAYER_ID)
  if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID)
}

export default function ElectricalLineLayer({ map, lines, visible, mapReady = true, onLineClick }: ElectricalLineLayerProps) {
  const safeLines = useMemo(() => (Array.isArray(lines) ? lines.filter(hasValidLineGeometry) : []), [lines])
  const onLineClickRef = useRef(onLineClick)
  useEffect(() => { onLineClickRef.current = onLineClick }, [onLineClick])

  const lineById = useMemo(() => {
    const result = new Map<string, ElectricalLineMock>()
    safeLines.forEach(line => result.set(line.id, line))
    return result
  }, [safeLines])

  const geojson = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: safeLines.map(line => ({
      type: 'Feature' as const,
      geometry: {
        type: 'LineString' as const,
        coordinates: line.coordinates,
      },
      properties: {
        id: line.id,
        line_code: line.line_code,
        line_name: line.line_name,
        status: line.status,
        color: lineColor(line.status),
      },
    })),
  }), [safeLines])

  useEffect(() => {
    if (!map || !mapReady) return

    const handleClick = (event: mapboxgl.MapLayerMouseEvent) => {
      const feature = event.features?.[0]
      const id = feature?.properties?.id
      const line = id ? lineById.get(String(id)) : null
      if (line) onLineClickRef.current?.(line)
    }

    const handleMouseEnter = () => {
      map.getCanvas().style.cursor = 'pointer'
    }

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = ''
    }

    if (!visible || safeLines.length === 0) {
      removeLineLayers(map)
      return
    }

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, {
        type: 'geojson',
        data: geojson as any,
      })

      map.addLayer({
        id: LINE_LAYER_ID,
        type: 'line',
        source: SOURCE_ID,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2,
          'line-opacity': 0.72,
          'line-blur': 0.1,
          'line-dasharray': [1.5, 1.2],
        },
      } as any)

      map.addLayer({
        id: HIT_LAYER_ID,
        type: 'line',
        source: SOURCE_ID,
        layout: {
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#000000',
          'line-width': 16,
          'line-opacity': 0,
        },
      } as any)
    } else {
      const source = map.getSource(SOURCE_ID) as mapboxgl.GeoJSONSource | undefined
      source?.setData(geojson as any)
    }

    map.on('click', HIT_LAYER_ID, handleClick)
    map.on('mouseenter', HIT_LAYER_ID, handleMouseEnter)
    map.on('mouseleave', HIT_LAYER_ID, handleMouseLeave)

    return () => {
      if (!map.getStyle()) return
      map.off('click', HIT_LAYER_ID, handleClick)
      map.off('mouseenter', HIT_LAYER_ID, handleMouseEnter)
      map.off('mouseleave', HIT_LAYER_ID, handleMouseLeave)
    }
  }, [geojson, lineById, map, mapReady, safeLines.length, visible])

  useEffect(() => {
    return () => {
      if (map && map.getStyle()) removeLineLayers(map)
    }
  }, [map])

  return null
}
