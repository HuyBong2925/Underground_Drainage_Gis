// Basemap styles — bám sát file app/lib/default_styles của NhaDanMapPage.
// Mapbox styles dùng Mapbox token (NEXT_PUBLIC_MAPBOX_TOKEN), raster providers (Google/OSM/ArcGIS/Map4D) không cần.
import type { Style as MapboxStyle } from 'mapbox-gl'

export type StyleId =
  | 'STANDARD'
  | 'STANDARD_LIGHT'
  | 'STANDARD_DARK'
  | 'STANDARD_SATELLITE'
  | 'OUTDOORS'
  | 'OSM'
  | 'GOOGLE'
  | 'GOOGLE_SATELLITE'
  | 'ARCGIS'
  | 'ARCGIS_SATELLITE'
  | 'MAP4D'

export interface StyleConfigTemplate {
  name: string
  url?: string
  json?: MapboxStyle
}

function makeRasterStyle(tiles: string[], attribution = ''): MapboxStyle {
  return {
    version: 8,
    sources: {
      'raster-source': { type: 'raster', tiles, tileSize: 256, attribution },
    },
    layers: [{ id: 'raster-layer', type: 'raster', source: 'raster-source' }],
  } as MapboxStyle
}

const STYLES: Record<StyleId, StyleConfigTemplate> = {
  STANDARD: { name: 'Chuẩn', url: 'mapbox://styles/mapbox/streets-v12' },
  STANDARD_LIGHT: { name: 'Sáng chuẩn', url: 'mapbox://styles/mapbox/light-v11' },
  STANDARD_DARK: { name: 'Tối chuẩn', url: 'mapbox://styles/mapbox/dark-v11' },
  STANDARD_SATELLITE: { name: 'Vệ tinh chuẩn', url: 'mapbox://styles/mapbox/satellite-streets-v12' },
  OUTDOORS: { name: 'Ngoài trời', url: 'mapbox://styles/mapbox/outdoors-v12' },
  OSM: { name: 'OSM', json: makeRasterStyle(['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], '© OpenStreetMap contributors') },
  GOOGLE: { name: 'Google', json: makeRasterStyle([
    'https://mt0.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    'https://mt2.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    'https://mt3.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
  ], '© Google') },
  GOOGLE_SATELLITE: { name: 'Google Vệ tinh', json: makeRasterStyle([
    'https://mt0.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    'https://mt2.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    'https://mt3.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
  ], '© Google') },
  ARCGIS: { name: 'ArcGIS', json: makeRasterStyle([
    'https://services.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
  ], '© Esri') },
  ARCGIS_SATELLITE: { name: 'ArcGIS Vệ tinh', json: makeRasterStyle([
    'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  ], '© Esri') },
  MAP4D: { name: 'Map4D', json: makeRasterStyle(['https://rtile.map4d.vn/all/2d/{z}/{x}/{y}.png'], '© Map4D') },
}

export default STYLES

export function resolveStyle(cfg: StyleConfigTemplate): MapboxStyle | string {
  if (cfg.json) return cfg.json
  if (cfg.url) return cfg.url
  return { version: 8 as const, sources: {}, layers: [] } as unknown as MapboxStyle
}
