'use client'

import React, { useEffect } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap, Marker, Popup } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Link from 'next/link'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'
import SovereigntyIslandLabels from '@/components/maps/SovereigntyIslandLabels'
import { GOOGLE_MAPS_STREET_TILE } from '@/config/basemaps'

interface IncidentAsset {
  gis_id: string
  asset_code: string
  asset_name?: string
  geometry: any
}

interface DashboardIncident {
  name: string
  incident_code: string
  incident_type: string
  incident_level: string
  status: string
  assets?: IncidentAsset[]
}

interface BlockedAsset {
  name: string
  gis_id: string
  asset_code: string
  asset_name: string
  asset_status: string
  geometry?: any
  /** Loại hạ tầng thực của tài sản — bắt buộc để build đúng link chi tiết khi
   * đang xem "Tất cả" (danh sách gộp từ nhiều loại hạ tầng khác nhau). */
  infrastructure_type?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE' | null
}

interface DashboardMiniMapProps {
  incidents: DashboardIncident[]
  blockedAssets: BlockedAsset[]
  infrastructureType?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE'
  height?: string
}

// Custom Leaflet icons using RemixIcon
const createIncidentIcon = () =>
  L.divIcon({
    html: `
      <div class="map-pulse-incident" style="display:flex;justify-content:center;align-items:center;width:32px;height:32px;background-color:rgba(211,47,47,0.25);border-radius:50%;">
        <i class="ri-error-warning-fill" style="color:#d32f2f;font-size:22px;filter:drop-shadow(0 1px 3px rgba(0,0,0,0.35));"></i>
      </div>
    `,
    className: '',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  })

const createBlockedIcon = () =>
  L.divIcon({
    html: `
      <div style="display:flex;justify-content:center;align-items:center;width:28px;height:28px;background-color:rgba(245,124,0,0.25);border-radius:50%;">
        <i class="ri-alert-fill" style="color:#f57c00;font-size:18px;filter:drop-shadow(0 1px 3px rgba(0,0,0,0.3));"></i>
      </div>
    `,
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })

// Auto-zoom map bounds helper
function MapFitBounds({
  incidents,
  blockedAssets,
}: {
  incidents: DashboardIncident[]
  blockedAssets: BlockedAsset[]
}) {
  const map = useMap()

  useEffect(() => {
    const geometries: any[] = []
    
    // Collect geometries from incidents
    incidents.forEach((inc) => {
      inc.assets?.forEach((asset) => {
        if (asset.geometry) {
          geometries.push(asset.geometry)
        }
      })
    })

    // Collect geometries from blocked assets
    blockedAssets.forEach((asset) => {
      if (asset.geometry) {
        geometries.push(asset.geometry)
      }
    })

    if (geometries.length > 0) {
      try {
        const featureCollection = {
          type: 'FeatureCollection',
          features: geometries.map((geom) => ({
            type: 'Feature',
            geometry: geom,
            properties: {},
          })),
        }
        const layer = L.geoJSON(featureCollection as any)
        const bounds = layer.getBounds()
        if (bounds.isValid()) {
          // flyToBounds thay vì fitBounds: đổi hạ tầng khiến vị trí marker đổi
          // hoàn toàn, fitBounds nhảy khung hình tức thì trông giật; flyTo có
          // animation pan/zoom mượt nên cảm giác "trượt" thay vì "nhảy".
          map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 17, duration: 0.75 })
        }
      } catch (err) {
        console.warn('Could not fit bounds on Dashboard Map', err)
      }
    }
  }, [incidents, blockedAssets, map])

  return null
}

export default function DashboardMiniMap({
  incidents,
  blockedAssets,
  infrastructureType,
  height = '420px',
}: DashboardMiniMapProps) {
  const { defaultMapLat, defaultMapLng } = useSystemSettings()

  return (
    <Box
      height={height}
      width="100%"
      borderRadius="12px"
      overflow="hidden"
      border="1px solid"
      borderColor="divider"
      position="relative"
    >
      {/* Dynamic Pulse Animation Style */}
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes pulse-ring {
          0% { transform: scale(0.85); opacity: 0.9; }
          50% { transform: scale(1.15); opacity: 0.4; }
          100% { transform: scale(0.85); opacity: 0.9; }
        }
        .map-pulse-incident {
          animation: pulse-ring 1.8s infinite ease-in-out;
        }
      `}} />

      <MapContainer
        center={[defaultMapLat, defaultMapLng]}
        zoom={13}
        maxZoom={22}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer {...GOOGLE_MAPS_STREET_TILE} maxZoom={22} maxNativeZoom={19} />

        <SovereigntyIslandLabels />

        <MapFitBounds incidents={incidents} blockedAssets={blockedAssets} />

        {/* 1. Render Active Incident Assets */}
        {incidents.map((inc) =>
          (inc.assets || []).map((asset) => {
            const geom = asset.geometry
            if (!geom || !geom.coordinates) return null
            const isPoint = geom.type === 'Point' || geom.type === 'MultiPoint'

            if (isPoint) {
              const [lon, lat] = geom.coordinates
              return (
                <Marker
                  key={`${inc.name}-${asset.gis_id}`}
                  position={[lat, lon]}
                  icon={createIncidentIcon()}
                >
                  <Popup>
                    <Box p={0.5}>
                      <Typography variant="subtitle2" fontWeight="bold" color="error.main" gutterBottom>
                        🚨 Sự cố khẩn cấp: {inc.incident_code}
                      </Typography>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        <strong>Loại:</strong> {inc.incident_type}
                      </Typography>
                      <Typography variant="body2" sx={{ mb: 0.5 }}>
                        <strong>Mức độ:</strong> {inc.incident_level}
                      </Typography>
                      <Typography variant="body2" sx={{ mb: 1.5 }}>
                        <strong>Trạng thái:</strong> {inc.status}
                      </Typography>
                      <Link href={`/incidents/${inc.name}`} passHref>
                        <Button variant="contained" color="error" size="small" fullWidth sx={{ textTransform: 'none' }}>
                          Chi tiết Sự cố
                        </Button>
                      </Link>
                    </Box>
                  </Popup>
                </Marker>
              )
            }

            // Render Non-Point incident geometries
            return (
              <GeoJSON
                key={`${inc.name}-${asset.gis_id}`}
                data={geom}
                style={{
                  color: '#d32f2f',
                  weight: 5,
                  opacity: 0.85,
                }}
                onEachFeature={(feat, layer) => {
                  layer.bindPopup(`
                    <div style="padding: 4px;">
                      <div style="font-weight:bold;color:#d32f2f;margin-bottom:4px;">🚨 Sự cố khẩn cấp: ${inc.incident_code}</div>
                      <div style="font-size:12px;margin-bottom:2px;"><b>Loại:</b> ${inc.incident_type}</div>
                      <div style="font-size:12px;margin-bottom:8px;"><b>Trạng thái:</b> ${inc.status}</div>
                      <a href="/incidents/${inc.name}" style="display:block;text-align:center;background:#d32f2f;color:#fff;padding:4px 8px;border-radius:4px;text-decoration:none;font-size:12px;font-weight:bold;">Chi tiết Sự cố</a>
                    </div>
                  `)
                }}
              />
            )
          })
        )}

        {/* 2. Render Blocked Assets */}
        {blockedAssets.map((asset) => {
          const geom = asset.geometry
          if (!geom || !geom.coordinates) return null
          const isPoint = geom.type === 'Point' || geom.type === 'MultiPoint'
          const basePathMap: Record<string, string> = {
            DRAINAGE: '/drainage-management',
            WATER_SUPPLY: '/water-management',
            ELECTRIC_CABLE: '/cable-management',
            TELECOM_CABLE: '/telecom-management',
          }
          // Ưu tiên loại hạ tầng thực của chính tài sản (asset.infrastructure_type) —
          // khi đang xem "Tất cả", danh sách gộp nhiều loại khác nhau nên không thể
          // dùng chung infrastructureType của filter, dùng sai sẽ ra link chi tiết sai.
          const assetInfraType = asset.infrastructure_type || infrastructureType
          // Trang chi tiết fetch theo gis_id (xem getAsset() gọi ?gis_id=...), KHÔNG
          // phải theo asset.name (document name của Underground Asset) — dùng nhầm
          // asset.name sẽ luôn ra "không tìm thấy tài sản".
          const assetUrl = `${basePathMap[assetInfraType || ''] || '/drainage-management'}/details/${asset.gis_id}`

          if (isPoint) {
            const [lon, lat] = geom.coordinates
            return (
              <Marker
                key={`blocked-${asset.name}`}
                position={[lat, lon]}
                icon={createBlockedIcon()}
              >
                <Popup>
                  <Box p={0.5}>
                    <Typography variant="subtitle2" fontWeight="bold" color="warning.main" gutterBottom>
                      ⚠️ Tài sản bị nghẹt/hư hỏng
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Mã tài sản:</strong> {asset.asset_code}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>
                      <strong>Tên:</strong> {asset.asset_name}
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1.5 }}>
                      <strong>Hiện trạng:</strong> {asset.asset_status}
                    </Typography>
                    <Link href={assetUrl} passHref>
                      <Button variant="contained" color="warning" size="small" fullWidth sx={{ textTransform: 'none', color: '#fff' }}>
                        Chi tiết Tài sản
                      </Button>
                    </Link>
                  </Box>
                </Popup>
              </Marker>
            )
          }

          // Render Non-Point blocked geometries (e.g. blocked sewer line)
          return (
            <GeoJSON
              key={`blocked-${asset.name}`}
              data={geom}
              style={{
                color: '#f57c00',
                weight: 5,
                opacity: 0.85,
                dashArray: '5, 8',
              }}
              onEachFeature={(feat, layer) => {
                layer.bindPopup(`
                  <div style="padding: 4px;">
                    <div style="font-weight:bold;color:#f57c00;margin-bottom:4px;">⚠️ Tài sản bị nghẹt/hư hỏng</div>
                    <div style="font-size:12px;margin-bottom:2px;"><b>Mã tài sản:</b> ${asset.asset_code}</div>
                    <div style="font-size:12px;margin-bottom:2px;"><b>Tên:</b> ${asset.asset_name}</div>
                    <div style="font-size:12px;margin-bottom:8px;"><b>Hiện trạng:</b> ${asset.asset_status}</div>
                    <a href="${assetUrl}" style="display:block;text-align:center;background:#f57c00;color:#fff;padding:4px 8px;border-radius:4px;text-decoration:none;font-size:12px;font-weight:bold;">Chi tiết Tài sản</a>
                  </div>
                `)
              }}
            />
          )
        })}
      </MapContainer>
    </Box>
  )
}
