'use client'

import React, { useEffect, useState, useMemo } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import Box from '@mui/material/Box'
import CircularProgress from '@mui/material/CircularProgress'
import Typography from '@mui/material/Typography'
import { drainageDirectoryApi, drainageMapStyleApi } from '@/lib/services/drainageApi'
import { waterSupplyDirectoryApi, waterSupplyGisApi } from '@/lib/services/waterSupplyApi'
import { undergroundApi } from '@/lib/services/undergroundApi'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'
import SovereigntyIslandLabels from './SovereigntyIslandLabels'
import { resolveAttachmentUrl } from '@/lib/services/api'
import { GOOGLE_MAPS_STREET_TILE } from '@/config/basemaps'
import { resolvePolygonFillOpacity } from '@/lib/mapStyleUtils'

interface AssetSelectionMapProps {
  infrastructureType: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE'
  selectedAssets: any[]
  onChange: (assets: any[]) => void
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

const assetIcon = (asset: any, isSelected: boolean) =>
  L.divIcon({
    html: `<img src="${resolveAssetImage(asset)}" style="width:28px;height:28px;border-radius:50%;border:2px solid ${isSelected ? '#d32f2f' : '#ffffff'
      };box-shadow:0 0 0 1px rgba(0,0,0,0.25);object-fit:cover;" />`,
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  })

// Canvas renderer mặc định của Leaflet không có vùng đệm click cho line/polygon
// mảnh như renderer SVG — cần khai báo tolerance riêng, nếu không đường mương/
// tuyến ống mỏng sẽ gần như không click chọn được.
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

export default function AssetSelectionMap({
  infrastructureType,
  selectedAssets,
  onChange,
  height = '400px'
}: AssetSelectionMapProps) {
  const [assets, setAssets] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const { defaultMapLat, defaultMapLng } = useSystemSettings()

  // Fetch all assets based on infrastructureType
  useEffect(() => {
    let active = true
    const loadAssets = async () => {
      setLoading(true)
      try {
        let list: any[] = []
        if (infrastructureType === 'DRAINAGE') {
          const dirs = await drainageDirectoryApi.list()
          const dirIds = dirs.map(d => d.id)
          if (dirIds.length > 0) {
            const raw = await drainageMapStyleApi.getAssets({ id_directories: dirIds })
            list = (raw || []).map((item: any) => ({
              ...item,
              id: item.gis_id || item.name,
              gis_id: item.gis_id,
              name: item.frappe_name || item.name,
              asset_code: item.asset_code,
              asset_name: item.asset_name,
              asset_subtype: item.asset_subtype,
              geometry: item.geometry,
              infrastructure_type: 'DRAINAGE'
            }))
          }
        } else {
          const dirs = await undergroundApi.getDirectories(infrastructureType)
          const dirIds = dirs.map(d => d.id)
          if (dirIds.length > 0) {
            const raw = await undergroundApi.getAssets({ idDirectories: dirIds, limit: 5000 }, infrastructureType)
            list = (raw?.data || raw || []).map((item: any) => ({
              ...item,
              id: item.id || item.gis_id,
              gis_id: item.id || item.gis_id,
              name: item.frappe_name || item.name,
              asset_code: item.asset_code,
              asset_name: item.asset_name,
              asset_subtype: item.asset_subtype,
              geometry: item.geometry,
              infrastructure_type: infrastructureType
            }))
          }
        }

        // Filter out assets without valid geometry
        const validList = list.filter(item => item.geometry && item.geometry.coordinates)

        if (active) {
          setAssets(validList)
        }
      } catch (err) {
        console.error('Failed to load assets for map picker:', err)
      } finally {
        if (active) {
          setLoading(false)
        }
      }
    }

    loadAssets()
    return () => {
      active = false
    }
  }, [infrastructureType])

  const selectedIds = useMemo(() => {
    return new Set(selectedAssets.map(a => a.name || a.id || a.gis_id))
  }, [selectedAssets])

  const handleToggleAsset = (asset: any) => {
    const isSelected = selectedIds.has(asset.name || asset.id || asset.gis_id)
    if (isSelected) {
      onChange(selectedAssets.filter(a => (a.name || a.id || a.gis_id) !== (asset.name || asset.id || asset.gis_id)))
    } else {
      onChange([...selectedAssets, asset])
    }
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height={height} border="1px solid" borderColor="divider" borderRadius={1}>
        <CircularProgress size={24} sx={{ mr: 1 }} />
        <Typography variant="body2" color="text.secondary">Đang tải bản đồ tài sản...</Typography>
      </Box>
    )
  }

  return (
    <Box height={height} width="100%" borderRadius={1} overflow="hidden" border="1px solid" borderColor="divider" position="relative">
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

        <MapFitBounds assets={assets} />

        {assets.map(asset => {
          const isSelected = selectedIds.has(asset.name || asset.id || asset.gis_id)
          const isPoint = asset.geometry?.type === 'Point' || asset.geometry?.type === 'MultiPoint'
          return (
            <GeoJSON
              key={`${asset.id}_${isSelected}`}
              data={asset.geometry}
              style={{
                color: isSelected ? '#d32f2f' : (resolvePolygonStroke(asset) || resolveLineColor(asset)),
                weight: isSelected ? resolveLineWidth(asset) + 1 : resolveLineWidth(asset),
                opacity: isSelected ? 1.0 : 0.6,
                fillColor: isSelected ? '#d32f2f' : resolvePolygonFill(asset),
                fillOpacity: isSelected ? 0.4 : resolvePolygonFillOpacity(asset),
              }}
              pointToLayer={(feature, latlng) => {
                return isPoint
                  ? L.marker(latlng, { icon: assetIcon(asset, isSelected) })
                  : L.circleMarker(latlng, {
                    radius: isSelected ? 8 : 6,
                    fillColor: isSelected ? '#d32f2f' : '#78909c',
                    color: '#ffffff',
                    weight: 1.5,
                    opacity: 1,
                    fillOpacity: 0.8
                  })
              }}
              onEachFeature={(feature, layer) => {
                layer.bindTooltip(asset.asset_name || asset.asset_code || asset.name || '', { permanent: false, direction: 'top' })
              }}
              eventHandlers={{
                click: () => handleToggleAsset(asset)
              }}
            />
          )
        })}
      </MapContainer>
    </Box>
  )
}
