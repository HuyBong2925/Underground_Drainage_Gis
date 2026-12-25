'use client'

import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import SovereigntyIslandLabels from './SovereigntyIslandLabels'
import { GOOGLE_MAPS_STREET_TILE } from '@/config/basemaps'
import { fixLeafletDefaultIcon } from './leafletSetup'

fixLeafletDefaultIcon()

interface MapPointPickerProps {
  lat: number
  lng: number
  zoom?: number
  height?: string
  onChange: (lat: number, lng: number) => void
}

function ClickHandler({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

/** Recenter map khi lat/lng đổi từ bên ngoài (ví dụ nhập tay vào ô input) */
function RecenterOnChange({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap()
  useEffect(() => {
    map.setView([lat, lng], map.getZoom())
  }, [lat, lng, map])
  return null
}

export default function MapPointPicker({ lat, lng, zoom = 14, height = '320px', onChange }: MapPointPickerProps) {
  return (
    <Box>
      <Box height={height} width="100%" borderRadius={1} overflow="hidden" border="1px solid" borderColor="divider">
        <MapContainer
          center={[lat, lng]}
          zoom={zoom}
          zoomSnap={0}
          zoomDelta={0.5}
          wheelPxPerZoomLevel={60}
          wheelDebounceTime={40}
          style={{ height: '100%', width: '100%' }}
          scrollWheelZoom
        >
          <TileLayer {...GOOGLE_MAPS_STREET_TILE} />
          <SovereigntyIslandLabels />
          <Marker
            position={[lat, lng]}
            draggable
            eventHandlers={{
              dragend: (e) => {
                const pos = e.target.getLatLng()
                onChange(pos.lat, pos.lng)
              },
            }}
          />
          <ClickHandler onChange={onChange} />
          <RecenterOnChange lat={lat} lng={lng} />
        </MapContainer>
      </Box>
      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
        Click vào bản đồ hoặc kéo marker để chọn vị trí mặc định.
      </Typography>
    </Box>
  )
}
