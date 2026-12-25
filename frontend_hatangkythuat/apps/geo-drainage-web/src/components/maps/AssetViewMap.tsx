'use client'

import React, { useEffect } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Box from '@mui/material/Box'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'
import SovereigntyIslandLabels from './SovereigntyIslandLabels'
import { resolveAttachmentUrl } from '@/lib/services/api'
import { GOOGLE_MAPS_STREET_TILE } from '@/config/basemaps'
import { resolvePolygonFillOpacity } from '@/lib/mapStyleUtils'

interface AssetViewMapProps {
  assets: any[]
  height?: string
}

const DEFAULT_2D_IMAGE =
  process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE ||
  'https://s3.dthub.cloud/appgis/models/urban-admin-web/a081b060-ceeb-47d3-afda-70e3a4b481d9.png'

const resolveAssetImage = (asset: any): string => {
  const img = asset?.properties?.image2D ||
    asset?.propertiesGeojson?.image2D ||
    asset?.image2D ||
    asset?.map_style?.default_2d ||
    asset?.species_default_2d?.default_2d ||
    asset?.properties?.default_2d ||
    DEFAULT_2D_IMAGE;
  if (img && img.startsWith('/assets/')) {
    return DEFAULT_2D_IMAGE;
  }
  return resolveAttachmentUrl(img);
};

const resolveLineColor = (asset: any): string =>
  asset?.map_style?.line_color || asset?.propertiesGeojson?.stroke || asset?.properties?.stroke || '#1976D2'

const resolveLineWidth = (asset: any): number =>
  asset?.map_style?.line_width ||
  (asset?.propertiesGeojson?.strokeWidth ? parseInt(asset.propertiesGeojson.strokeWidth, 10) : 4)

const resolvePolygonFill = (asset: any): string =>
  asset?.map_style?.polygon_fill_color || asset?.propertiesGeojson?.fill || asset?.properties?.fill || '#90CAF9'

const resolvePolygonStroke = (asset: any): string =>
  asset?.map_style?.polygon_stroke_color || asset?.propertiesGeojson?.stroke || asset?.properties?.stroke || '#1565C0'

const assetIcon = (asset: any) =>
  L.icon({
    iconUrl: resolveAssetImage(asset),
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  })

// Canvas renderer mặc định của Leaflet không có vùng đệm hover/click cho
// line/polygon mảnh như renderer SVG — cần khai báo tolerance riêng, nếu
// không đường mương/tuyến ống mỏng sẽ gần như không hover được để xem tooltip.
const canvasRenderer = L.canvas({ tolerance: 8 })

function MapFitBounds({ assets }: { assets: any[] }) {
  const map = useMap()
  // `assets` là mảng mới mỗi lần component cha re-render (vd: state zoom đổi)
  // — dùng key ổn định theo id thay vì reference mảng, để không fitBounds lại
  // (kéo zoom về mức cũ) mỗi khi có re-render không liên quan tới danh sách
  // tài sản thực tế.
  const assetsKey = assets.map(a => a.name || a.id || a.gis_id).join(',')

  useEffect(() => {
    if (assets.length > 0) {
      try {
        const featureCollection = {
          type: 'FeatureCollection',
          features: assets.map(a => ({
            type: 'Feature',
            geometry: a.geometry,
            properties: {}
          }))
        }
        const layer = L.geoJSON(featureCollection as any)
        const bounds = layer.getBounds()
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [50, 50], maxZoom: 18 })
        }
      } catch (err) {
        console.warn('Could not fit bounds', err)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetsKey, map])

  return null
}

export default function AssetViewMap({ assets, height = '300px' }: AssetViewMapProps) {
  const validAssets = assets.filter(a => a.geometry && a.geometry.coordinates)
  const { defaultMapLat, defaultMapLng } = useSystemSettings()

  if (validAssets.length === 0) {
    return null
  }

  return (
    <Box height={height} width="100%" borderRadius={1} overflow="hidden" border="1px solid" borderColor="divider">
      <MapContainer
        center={[defaultMapLat, defaultMapLng]}
        zoom={13}
        maxZoom={22}
        zoomSnap={0}
        zoomDelta={0.5}
        wheelPxPerZoomLevel={60}
        wheelDebounceTime={40}
        renderer={canvasRenderer}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer
          {...GOOGLE_MAPS_STREET_TILE}
          maxZoom={22}
          maxNativeZoom={19}
          keepBuffer={4}
          updateWhenZooming={false}
        />

        <SovereigntyIslandLabels />

        <MapFitBounds assets={validAssets} />

        {validAssets.map((asset, idx) => {
          const isPoint = asset.geometry?.type === 'Point' || asset.geometry?.type === 'MultiPoint'
          return (
            <GeoJSON
              key={`${asset.name || asset.id || asset.gis_id || idx}`}
              data={asset.geometry}
              style={{
                color: resolvePolygonStroke(asset) || resolveLineColor(asset),
                weight: resolveLineWidth(asset),
                opacity: 0.9,
                fillColor: resolvePolygonFill(asset),
                fillOpacity: resolvePolygonFillOpacity(asset),
              }}
              pointToLayer={(feature, latlng) => {
                return isPoint
                  ? L.marker(latlng, { icon: assetIcon(asset) })
                  : L.circleMarker(latlng, { radius: 7, fillColor: '#d32f2f', color: '#ffffff', weight: 1.5, opacity: 1, fillOpacity: 0.8 })
              }}
              onEachFeature={(feature, layer) => {
                layer.bindTooltip(asset.asset_name || asset.asset_code || asset.name || '', { permanent: false, direction: 'top' })
              }}
            />
          )
        })}
      </MapContainer>
    </Box>
  )
}
