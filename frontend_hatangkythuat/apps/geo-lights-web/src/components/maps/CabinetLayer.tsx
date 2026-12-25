'use client'

import { useEffect, useMemo, useRef } from 'react'
import mapboxgl from 'mapbox-gl'
import type { CabinetMock } from '@/lib/mock/electricalInfrastructureMock'

interface CabinetLayerProps {
  map: mapboxgl.Map | null
  cabinets: CabinetMock[]
  visible: boolean
  mapReady?: boolean
  onCabinetClick?: (cabinet: CabinetMock) => void
}

const STATUS_COLORS: Record<string, string> = {
  'Đang hoạt động': '#16a34a',
  'Cần kiểm tra': '#f59e0b',
  'Đang bảo trì': '#2563eb',
  'Có sự cố': '#dc2626',
  'Mất nguồn': '#7c3aed',
}

function statusColor(status: string) {
  return STATUS_COLORS[status] || '#64748b'
}

function hasValidCabinetCoordinate(cabinet: CabinetMock) {
  return Number.isFinite(cabinet.longitude) && Number.isFinite(cabinet.latitude)
}

function buildCabinetMarker(cabinet: CabinetMock, onClick: () => void) {
  const wrapper = document.createElement('button')
  wrapper.type = 'button'
  wrapper.className = 'streetlight-cabinet-marker'
  wrapper.title = `${cabinet.cabinet_code} - ${cabinet.cabinet_name}`
  wrapper.style.cssText = `
    width:32px;height:32px;border-radius:8px;border:2px solid white;
    background:${statusColor(cabinet.status)};box-shadow:0 6px 14px rgba(15,23,42,.35);
    color:white;display:flex;align-items:center;justify-content:center;
    cursor:pointer;padding:0;line-height:1;transform:translateY(-2px);
  `

  const icon = document.createElement('span')
  icon.textContent = '▣'
  icon.style.cssText = 'font-size:18px;font-weight:800;line-height:1;'
  wrapper.appendChild(icon)

  wrapper.addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    onClick()
  })

  return wrapper
}

export default function CabinetLayer({ map, cabinets, visible, mapReady = true, onCabinetClick }: CabinetLayerProps) {
  const safeCabinets = useMemo(() => (Array.isArray(cabinets) ? cabinets.filter(hasValidCabinetCoordinate) : []), [cabinets])
  const markersRef = useRef<Map<string, mapboxgl.Marker>>(new Map())
  const onCabinetClickRef = useRef(onCabinetClick)
  useEffect(() => { onCabinetClickRef.current = onCabinetClick }, [onCabinetClick])

  useEffect(() => {
    if (!map || !mapReady) return

    if (!visible) {
      markersRef.current.forEach(marker => marker.remove())
      markersRef.current.clear()
      return
    }

    const next = new Set<string>()

    safeCabinets.forEach(cabinet => {
      next.add(cabinet.id)
      const current = markersRef.current.get(cabinet.id)
      const lngLat: [number, number] = [cabinet.longitude, cabinet.latitude]

      if (current) {
        current.setLngLat(lngLat)
        current.getElement().style.background = statusColor(cabinet.status)
        return
      }

      const element = buildCabinetMarker(cabinet, () => onCabinetClickRef.current?.(cabinet))
      const marker = new mapboxgl.Marker({ element, anchor: 'bottom' })
        .setLngLat(lngLat)
        .addTo(map)
      markersRef.current.set(cabinet.id, marker)
    })

    markersRef.current.forEach((marker, id) => {
      if (!next.has(id)) {
        marker.remove()
        markersRef.current.delete(id)
      }
    })
  }, [map, mapReady, safeCabinets, visible])

  useEffect(() => {
    return () => {
      markersRef.current.forEach(marker => marker.remove())
      markersRef.current.clear()
    }
  }, [])

  return null
}
