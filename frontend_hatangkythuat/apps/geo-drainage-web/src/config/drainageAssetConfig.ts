import type { DrainageAssetSpec } from '@/models/drainage-asset'

export type DrainageAssetSubtype =
  | 'Drain Pipe'
  | 'Catch Basin'
  | 'Drain Inlet'
  | 'Drainage Channel'
  | 'Drainage Outfall'
  | 'Retention Pond'
  | 'Pumping Station'
  | 'Water Treatment Plant'
  | 'Wastewater Treatment Station'

export type DrainageGeometryType = 'Point' | 'LineString' | 'Polygon'

export interface DrainageDirectoryLike {
  id?: string
  name?: string
  codeTypeDirectory?: string
  code?: string
}

export const DRAINAGE_SUBTYPE_ORDER: DrainageAssetSubtype[] = [
  'Drain Pipe',
  'Catch Basin',
  'Drain Inlet',
  'Drainage Channel',
  'Drainage Outfall',
  'Retention Pond',
  'Pumping Station',
  'Water Treatment Plant',
  'Wastewater Treatment Station',
]

export const DRAINAGE_SUBTYPE_GEOMETRY: Record<DrainageAssetSubtype, DrainageGeometryType> = {
  'Drain Pipe': 'LineString',
  'Catch Basin': 'Point',
  'Drain Inlet': 'Point',
  'Drainage Channel': 'LineString',
  'Drainage Outfall': 'Point',
  'Retention Pond': 'Polygon',
  'Pumping Station': 'Point',
  'Water Treatment Plant': 'Point',
  'Wastewater Treatment Station': 'Point',
}

export const DRAINAGE_SUBTYPE_LABEL: Record<DrainageAssetSubtype, string> = {
  'Drain Pipe': 'Đường cống thoát nước',
  'Catch Basin': 'Hố ga thu nước',
  'Drain Inlet': 'Miệng thu nước',
  'Drainage Channel': 'Mương/kênh thoát nước',
  'Drainage Outfall': 'Cửa xả',
  'Retention Pond': 'Hồ điều hòa',
  'Pumping Station': 'Trạm bơm',
  'Water Treatment Plant': 'Nhà máy xử lý nước thải',
  'Wastewater Treatment Station': 'Trạm xử lý nước thải',
}

export const DEFAULT_DRAINAGE_STYLE = {
  pointIcon: process.env.NEXT_PUBLIC_DEFAULT_2D_IMAGE!,
  lineColor: '#1976D2',
  lineWidth: 4,
  lineDash: 'solid',
  polygonFillColor: '#90CAF9',
  polygonStrokeColor: '#1565C0',
  polygonFillOpacity: 0.35,
}

const DIRECTORY_MATCHERS: Array<{
  subtype: string
  patterns: string[]
}> = [
  { subtype: 'Drain Pipe',                  patterns: ['DRAIN_PIPE', 'DRAIN PIPE', 'CONGTHOATNUOC', 'DUONGCONG', 'ĐƯỜNG CỐNG', 'DUONG CONG', 'CỐNG', 'CONG', 'THOATNUOC', 'THOAT NUOC', 'THOÁT NƯỚC', 'THOAT NUOC MUA', 'THOAT NUOC THAI'] },
  { subtype: 'Catch Basin',                 patterns: ['CATCH_BASIN', 'CATCH BASIN', 'HOGA', 'HỐ GA', 'HO GA'] },
  { subtype: 'Drain Inlet',                 patterns: ['DRAIN_INLET', 'DRAIN INLET', 'MIENGTHU', 'MIỆNG THU', 'MIENG THU'] },
  { subtype: 'Drainage Channel',            patterns: ['DRAINAGE_CHANNEL', 'DRAINAGE CHANNEL', 'MUONGKENH', 'MƯƠNG', 'MUONG', 'KÊNH', 'KENH'] },
  { subtype: 'Drainage Outfall',            patterns: ['DRAINAGE_OUTFALL', 'DRAINAGE OUTFALL', 'CUAXA', 'CỬA XẢ', 'CUA XA'] },
  { subtype: 'Retention Pond',              patterns: ['RETENTION_POND', 'RETENTION POND', 'HODIEU', 'HỒ ĐIỀU', 'HO DIEU', 'HỒ ĐIỀU HÒA'] },
  { subtype: 'Pumping Station',             patterns: ['PUMPING_STATION', 'PUMPING STATION', 'TRAMBOM', 'TRẠM BƠM', 'TRAM BOM'] },
  { subtype: 'Water Treatment Plant',       patterns: ['WATER_TREATMENT_PLANT', 'WATER TREATMENT PLANT', 'NHAMAYXULY', 'NHÀ MÁY XỬ LÝ', 'NHA MAY XU LY'] },
  { subtype: 'Wastewater Treatment Station',patterns: ['WASTEWATER_TREATMENT_STATION', 'WASTEWATER TREATMENT STATION', 'TRAMXULY', 'TRẠM XỬ LÝ', 'TRAM XU LY'] },
  { subtype: 'Water Pipe',                  patterns: ['WATER_PIPE', 'WATER PIPE', 'ONG CAP NUOC', 'ỐNG CẤP NƯỚC', 'ONG CAP', 'CAPNUOC'] },
  { subtype: 'Water Valve',                 patterns: ['WATER_VALVE', 'WATER VALVE', 'VAN CAP NUOC', 'VAN CẤP NƯỚC', 'VAN'] },
  { subtype: 'Water Hydrant',               patterns: ['WATER_HYDRANT', 'WATER HYDRANT', 'TRU CAP NUOC', 'TRỤ CỨU HỎA', 'TRU CUU HOA', 'TRU_CUU_HOA', 'HYDRANT'] },
  { subtype: 'Air Valve',                   patterns: ['AIR_VALVE', 'AIR VALVE', 'VAN XA KHI', 'VAN XẢ KHÍ'] },
  { subtype: 'PRV Valve',                   patterns: ['PRV_VALVE', 'PRV VALVE', 'VAN GIAN AP', 'VAN GIẢM ÁP'] },
]

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/-/g, '_')
    .toUpperCase()
}

const WATER_SUPPLY_SUBTYPES = new Set(['Water Pipe', 'Water Valve', 'Water Hydrant', 'Air Valve', 'PRV Valve'])
const WATER_SUBTYPE_ORDER = ['Water Pipe', 'Water Valve', 'Water Hydrant', 'Air Valve', 'PRV Valve']

export function resolveDrainageAssetSubtype(
  directories: DrainageDirectoryLike[],
  selectedDirectoryId?: string | null,
  isWaterSupply?: boolean
): string {
  const directoryIndex = directories.findIndex((item) => String(item.id) === String(selectedDirectoryId))
  const directory = directoryIndex >= 0 ? directories[directoryIndex] : undefined
  if (directory && (directory as any).asset_subtype) {
    return (directory as any).asset_subtype;
  }
  const searchText = normalizeText(
    [directory?.name, directory?.codeTypeDirectory, directory?.code, directory?.id].filter(Boolean).join(' ')
  )

  // Lọc matcher đúng nhóm hạ tầng (thoát nước / cấp nước) để tránh nhận nhầm subtype
  // và rơi vào fallback theo vị trí (vd. luôn ra "Catch Basin" cho mọi layer cấp nước không khớp pattern).
  const relevantMatchers = DIRECTORY_MATCHERS.filter(({ subtype }) =>
    isWaterSupply ? WATER_SUPPLY_SUBTYPES.has(subtype) : !WATER_SUPPLY_SUBTYPES.has(subtype)
  )

  const matched = relevantMatchers.find(({ patterns }) =>
    patterns.some((pattern) => searchText.includes(normalizeText(pattern)))
  )
  if (matched) return matched.subtype

  if (isWaterSupply) return WATER_SUBTYPE_ORDER[0]

  return DRAINAGE_SUBTYPE_ORDER[directoryIndex >= 0 ? directoryIndex : 0] ?? 'Drain Pipe'
}

export function getDrainageGeometryType(subtype?: string | null): DrainageGeometryType {
  if (
    subtype === 'Water Pipe' ||
    subtype === 'Electric Cable Line' ||
    subtype === 'Telecom Cable Line' ||
    subtype === 'Cable Duct'
  ) {
    return 'LineString';
  }
  if (subtype && ['Water Valve', 'Water Hydrant', 'Air Valve', 'PRV Valve'].includes(subtype)) return 'Point'
  return DRAINAGE_SUBTYPE_GEOMETRY[(subtype as DrainageAssetSubtype) || 'Drain Pipe'] ?? 'Point'
}

export function buildDrainagePropertiesGeojson(
  geometryType: DrainageGeometryType,
  spec?: Partial<DrainageAssetSpec> | null
) {
  if (geometryType === 'Point') {
    return {
      image2D: (spec?.default_2d && !spec.default_2d.startsWith('/assets/')) ? spec.default_2d : DEFAULT_DRAINAGE_STYLE.pointIcon,
      stroke: spec?.line_color || DEFAULT_DRAINAGE_STYLE.lineColor,
      strokeWidth: String(spec?.line_width ?? DEFAULT_DRAINAGE_STYLE.lineWidth),
      strokeOpacity: 1,
      styleStroke: spec?.line_dash || null,
      fill: spec?.polygon_fill_color || DEFAULT_DRAINAGE_STYLE.polygonFillColor,
      fillOpacity: spec?.polygon_fill_opacity ?? DEFAULT_DRAINAGE_STYLE.polygonFillOpacity,
    }
  }

  if (geometryType === 'LineString') {
    return {
      image2D: spec?.default_2d || null,
      stroke: spec?.line_color || DEFAULT_DRAINAGE_STYLE.lineColor,
      strokeWidth: String(spec?.line_width ?? DEFAULT_DRAINAGE_STYLE.lineWidth),
      strokeOpacity: 1,
      styleStroke: spec?.line_dash || DEFAULT_DRAINAGE_STYLE.lineDash,
      fill: spec?.line_color || DEFAULT_DRAINAGE_STYLE.lineColor,
      fillOpacity: 0.3,
    }
  }

  return {
    image2D: spec?.default_2d || null,
    stroke: spec?.polygon_stroke_color || DEFAULT_DRAINAGE_STYLE.polygonStrokeColor,
    strokeWidth: String(spec?.line_width ?? 2),
    strokeOpacity: 1,
    styleStroke: null,
    fill: spec?.polygon_fill_color || DEFAULT_DRAINAGE_STYLE.polygonFillColor,
    fillOpacity: spec?.polygon_fill_opacity ?? DEFAULT_DRAINAGE_STYLE.polygonFillOpacity,
  }
}
