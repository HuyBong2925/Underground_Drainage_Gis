import * as Cesium from 'cesium'

export type BasemapKey =
  | 'STANDARD'
  | 'STANDARD_SATELLITE'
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
  STANDARD_SATELLITE: {
    name: 'Vệ tinh chuẩn',
    createProvider: () =>
      urlProvider('https://mt0.google.com/vt/lyrs=y&x={x}&y={y}&z={z}'),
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
  'STANDARD_SATELLITE',
  'GOOGLE',
  'GOOGLE_SATELLITE',
]

export const DEFAULT_BASEMAP: BasemapKey = 'GOOGLE'
