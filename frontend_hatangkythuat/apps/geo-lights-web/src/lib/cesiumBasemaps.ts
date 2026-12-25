/**
 * Cesium basemap definitions for custom basemap dropdown.
 * This file is client-side only (imported via LocationPickerMap which is dynamically loaded with ssr:false).
 */
import * as Cesium from 'cesium'

export type BasemapKey =
  | 'STANDARD'
  | 'STANDARD_LIGHT'
  | 'STANDARD_DARK'
  | 'STANDARD_SATELLITE'
  | 'OUTDOORS'
  | 'OSM'
  | 'GOOGLE'
  | 'GOOGLE_SATELLITE'

export interface BasemapDef {
  name: string
  createProvider: () => Cesium.ImageryProvider
}

const urlProvider = (url: string, subdomains?: string[]) =>
  new Cesium.UrlTemplateImageryProvider({ url, subdomains } as any)

export const CESIUM_BASEMAPS: Record<BasemapKey, BasemapDef> = {
  STANDARD: {
    name: 'Chuẩn',
    createProvider: () =>
      urlProvider('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png'),
  },
  STANDARD_LIGHT: {
    name: 'Sáng chuẩn',
    createProvider: () =>
      urlProvider('https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png'),
  },
  STANDARD_DARK: {
    name: 'Tối chuẩn',
    createProvider: () =>
      urlProvider('https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'),
  },
  STANDARD_SATELLITE: {
    name: 'Vệ tinh chuẩn',
    createProvider: () =>
      urlProvider('https://mt0.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'),
  },
  OUTDOORS: {
    name: 'Ngoài trời',
    createProvider: () =>
      urlProvider('https://tile.opentopomap.org/{z}/{x}/{y}.png'),
  },
  OSM: {
    name: 'OSM',
    createProvider: () =>
      urlProvider('https://tile.openstreetmap.org/{z}/{x}/{y}.png'),
  },
  GOOGLE: {
    name: 'Google',
    createProvider: () =>
      urlProvider(
        'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
        ['0', '1', '2', '3'],
      ),
  },
  GOOGLE_SATELLITE: {
    name: 'Google Vệ tinh',
    createProvider: () =>
      urlProvider(
        'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
        ['0', '1', '2', '3'],
      ),
  }
}

export const BASEMAP_ORDER: BasemapKey[] = [
  'STANDARD',
  'STANDARD_LIGHT',
  'STANDARD_DARK',
  'STANDARD_SATELLITE',
  'OUTDOORS',
  'OSM',
  'GOOGLE',
  'GOOGLE_SATELLITE',
]

export const DEFAULT_BASEMAP: BasemapKey = 'GOOGLE'
