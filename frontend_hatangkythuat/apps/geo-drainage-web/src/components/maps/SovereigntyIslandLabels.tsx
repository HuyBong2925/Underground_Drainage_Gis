'use client'

import { useEffect } from 'react'
import { useMap } from 'react-leaflet'
import L from 'leaflet'
import { SOVEREIGNTY_POINTS } from '@/config/sovereigntyPoints'

function sovereigntyIcon(label: string) {
  return L.divIcon({
    className: 'sovereignty-label',
    html: `<div style="
      font: bold 15px sans-serif;
      color: #fff;
      text-shadow: -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000;
      background: rgba(0,0,0,0.45);
      padding: 3px 8px;
      border-radius: 4px;
      white-space: nowrap;
      text-align: center;
      line-height: 1.3;
      pointer-events: none;
    ">${label}</div>`,
    iconSize: [0, 0],
  })
}

/**
 * Nhãn "Quần đảo Hoàng Sa (Việt Nam)" và "Quần đảo Trường Sa (Việt Nam)" —
 * BẮT BUỘC hiển thị trên mọi bản đồ theo quy định dự án (xem CLAUDE.md).
 * Chỉ dùng bên trong <MapContainer> của react-leaflet.
 */
export default function SovereigntyIslandLabels() {
  const map = useMap()

  useEffect(() => {
    const markers = SOVEREIGNTY_POINTS.map(point =>
      L.marker([point.lat, point.lng], {
        icon: sovereigntyIcon(point.label.replace('\n', '<br/>')),
        interactive: false,
        keyboard: false,
      }).addTo(map)
    )

    return () => {
      markers.forEach(m => map.removeLayer(m))
    }
  }, [map])

  return null
}
