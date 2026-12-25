import * as XLSX from 'xlsx'

export type StreetlightPlacement = 'LEFT' | 'RIGHT' | 'MEDIAN' | 'ISLAND' | 'CUSTOM'

export interface StreetlightImportRow {
  rowNumber: number
  sequence: number
  branchCode: string
  placement: StreetlightPlacement
  lightCode: string
  lightName: string
  streetlightType: string
  armCount: number
  wattage?: number
  longitude: number
  latitude: number
  bearing?: number
}

export interface StreetlightRouteMetadata {
  routeCode?: string
  routeName?: string
  roadId?: string
  projectId?: string
  areaCode?: string
  cabinetCode?: string
  cabinetName?: string
  cabinetLongitude?: number
  cabinetLatitude?: number
  cableHeight?: number
}

export interface StreetlightImportResult {
  metadata: StreetlightRouteMetadata
  rows: StreetlightImportRow[]
}

export interface StreetlightImportIssue {
  rowNumber?: number
  field: string
  message: string
}

const HEADER_ALIASES: Record<string, string[]> = {
  sequence: ['stt', 'sequence', 'thu_tu', 'thutu'],
  branchCode: ['nhanh_dien', 'nhanh', 'branch', 'branch_code', 'circuit_code', 'ma_nhanh'],
  placement: ['vi_tri', 'vitri', 'placement', 'bo_tri', 'botri'],
  lightCode: ['ma_den', 'maden', 'light_code', 'asset_code', 'code'],
  lightName: ['ten_den', 'tenden', 'light_name', 'name'],
  streetlightType: ['loai_den', 'loaiden', 'streetlight_type', 'type_code', 'type'],
  armCount: ['so_can', 'socan', 'arm_count', 'fixture_count', 'so_bong'],
  wattage: ['cong_suat', 'congsuat', 'wattage', 'power'],
  longitude: ['kinh_do', 'kinhdo', 'longitude', 'lng', 'lon', 'x'],
  latitude: ['vi_do', 'vido', 'latitude', 'lat', 'y'],
  bearing: ['goc_quay', 'gocquay', 'bearing', 'heading'],
}

const METADATA_ALIASES: Record<keyof StreetlightRouteMetadata, string[]> = {
  routeCode: ['route_code', 'ma_tuyen', 'ma_tuyen_chieu_sang'],
  routeName: ['route_name', 'ten_tuyen', 'ten_tuyen_chieu_sang'],
  roadId: ['road_id', 'tuyen_duong', 'ma_duong'],
  projectId: ['project_id', 'du_an', 'ma_du_an'],
  areaCode: ['area_code', 'khu_vuc', 'ma_khu_vuc'],
  cabinetCode: ['cabinet_code', 'ma_tu', 'ma_tu_dieu_khien'],
  cabinetName: ['cabinet_name', 'ten_tu', 'ten_tu_dieu_khien'],
  cabinetLongitude: ['cabinet_longitude', 'kinh_do_tu', 'tu_lng'],
  cabinetLatitude: ['cabinet_latitude', 'vi_do_tu', 'tu_lat'],
  cableHeight: ['cable_height', 'do_cao_day', 'do_cao_day_dien'],
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function readAliasedValue(row: Record<string, unknown>, aliases: string[]): unknown {
  const entries = Object.entries(row)
  for (const alias of aliases) {
    const normalizedAlias = normalizeHeader(alias)
    const match = entries.find(([key]) => normalizeHeader(key) === normalizedAlias)
    if (match && match[1] !== undefined && match[1] !== null && String(match[1]).trim() !== '') {
      return match[1]
    }
  }
  return undefined
}

function optionalNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || String(value).trim() === '') return undefined
  const number = Number(String(value).replace(',', '.'))
  return Number.isFinite(number) ? number : undefined
}

function requiredNumber(value: unknown): number {
  return optionalNumber(value) ?? Number.NaN
}

function normalizePlacement(value: unknown): StreetlightPlacement {
  const normalized = normalizeHeader(value)
  if (['left', 'trai', 'ben_trai'].includes(normalized)) return 'LEFT'
  if (['right', 'phai', 'ben_phai'].includes(normalized)) return 'RIGHT'
  if (['median', 'middle', 'center', 'giua', 'dai_phan_cach'].includes(normalized)) return 'MEDIAN'
  if (['island', 'dao', 'vong_xoay'].includes(normalized)) return 'ISLAND'
  return 'CUSTOM'
}

function normalizeBranch(value: unknown, placement: StreetlightPlacement): string {
  const text = String(value ?? '').trim()
  if (text) return text.toUpperCase().replace(/\s+/g, '-')
  const fallback: Record<StreetlightPlacement, string> = {
    LEFT: 'NHANH-TRAI',
    RIGHT: 'NHANH-PHAI',
    MEDIAN: 'NHANH-GIUA',
    ISLAND: 'NHANH-DAO',
    CUSTOM: 'NHANH-A',
  }
  return fallback[placement]
}

function parseLightRows(rawRows: Record<string, unknown>[]): StreetlightImportRow[] {
  return rawRows
    .map((row, index) => {
      const placement = normalizePlacement(readAliasedValue(row, HEADER_ALIASES.placement))
      const lightCode = String(readAliasedValue(row, HEADER_ALIASES.lightCode) ?? '').trim()
      const sequence = requiredNumber(readAliasedValue(row, HEADER_ALIASES.sequence))
      const longitude = requiredNumber(readAliasedValue(row, HEADER_ALIASES.longitude))
      const latitude = requiredNumber(readAliasedValue(row, HEADER_ALIASES.latitude))
      return {
        rowNumber: index + 2,
        sequence,
        branchCode: normalizeBranch(readAliasedValue(row, HEADER_ALIASES.branchCode), placement),
        placement,
        lightCode,
        lightName: String(readAliasedValue(row, HEADER_ALIASES.lightName) ?? lightCode).trim(),
        streetlightType: String(readAliasedValue(row, HEADER_ALIASES.streetlightType) ?? '').trim(),
        armCount: optionalNumber(readAliasedValue(row, HEADER_ALIASES.armCount)) ?? 1,
        wattage: optionalNumber(readAliasedValue(row, HEADER_ALIASES.wattage)),
        longitude,
        latitude,
        bearing: optionalNumber(readAliasedValue(row, HEADER_ALIASES.bearing)),
      }
    })
    .filter(row => row.lightCode || Number.isFinite(row.longitude) || Number.isFinite(row.latitude))
}

function parseMetadata(raw: Record<string, unknown> | undefined): StreetlightRouteMetadata {
  if (!raw) return {}
  const result: StreetlightRouteMetadata = {}
  for (const [key, aliases] of Object.entries(METADATA_ALIASES) as [keyof StreetlightRouteMetadata, string[]][]) {
    const value = readAliasedValue(raw, aliases)
    if (value === undefined) continue
    if (['cabinetLongitude', 'cabinetLatitude', 'cableHeight'].includes(key)) {
      const number = optionalNumber(value)
      if (number !== undefined) (result as Record<string, unknown>)[key] = number
    } else {
      (result as Record<string, unknown>)[key] = String(value).trim()
    }
  }
  if (result.cableHeight === undefined) {
    const legacyDepth = optionalNumber(readAliasedValue(raw, ['burial_depth', 'do_sau_day', 'do_sau']))
    if (legacyDepth !== undefined) result.cableHeight = -Math.abs(legacyDepth)
  }
  return result
}

export function parseStreetlightWorkbook(buffer: ArrayBuffer): StreetlightImportResult {
  const workbook = XLSX.read(buffer, { type: 'array' })
  const metadataSheetName = workbook.SheetNames.find(name => normalizeHeader(name) === 'thong_tin_tuyen')
  const lightSheetName = workbook.SheetNames.find(name => normalizeHeader(name) === 'danh_sach_den')
    ?? workbook.SheetNames.find(name => normalizeHeader(name) !== 'thong_tin_tuyen')
  if (!lightSheetName) throw new Error('Không tìm thấy sheet DANH_SACH_DEN')

  const metadataRows = metadataSheetName
    ? XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[metadataSheetName], { defval: '' })
    : []
  const lightRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[lightSheetName], { defval: '' })

  return {
    metadata: parseMetadata(metadataRows[0]),
    rows: parseLightRows(lightRows),
  }
}

export function parseStreetlightText(value: string): StreetlightImportRow[] {
  const lines = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (lines.length === 0) return []
  const delimiter = lines[0].includes('\t') ? '\t' : ','
  const cells = lines.map(line => line.split(delimiter).map(cell => cell.trim()))
  const firstRow = cells[0].map(normalizeHeader)
  const hasHeader = firstRow.some(cell => Object.values(HEADER_ALIASES).flat().map(normalizeHeader).includes(cell))
  const headers = hasHeader ? cells[0] : ['stt', 'ma_den', 'kinh_do', 'vi_do', 'nhanh_dien', 'vi_tri', 'loai_den']
  const dataRows = hasHeader ? cells.slice(1) : cells
  const records = dataRows.map(row => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ''])))
  return parseLightRows(records)
}

function geoJsonFeatures(value: unknown): Array<Record<string, any>> {
  if (!value || typeof value !== 'object') return []
  const source = value as Record<string, any>
  if (source.type === 'FeatureCollection') return Array.isArray(source.features) ? source.features : []
  if (source.type === 'Feature') return [source]
  if (['Point', 'LineString', 'MultiLineString'].includes(source.type)) {
    return [{ type: 'Feature', properties: {}, geometry: source }]
  }
  return []
}

function generatedLightCode(prefix: string, index: number): string {
  const safePrefix = String(prefix || 'DEN')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'DEN'
  return `${safePrefix}-${String(index).padStart(3, '0')}`
}

export function parseStreetlightGeoJson(value: string, codePrefix = 'DEN'): StreetlightImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error('File GeoJSON không đúng định dạng JSON')
  }

  const features = geoJsonFeatures(parsed)
  if (features.length === 0) throw new Error('GeoJSON không có Point, LineString hoặc MultiLineString hợp lệ')

  const rows: StreetlightImportRow[] = []
  let generatedIndex = 1
  let branchIndex = 1

  features.forEach(feature => {
    const properties = feature?.properties && typeof feature.properties === 'object' ? feature.properties : {}
    const geometry = feature?.geometry
    if (!geometry || !geometry.type) return

    const coordinateGroups: unknown[][] = geometry.type === 'Point'
      ? [[geometry.coordinates]]
      : geometry.type === 'LineString'
        ? [geometry.coordinates]
        : geometry.type === 'MultiLineString'
          ? geometry.coordinates
          : []

    coordinateGroups.forEach((coordinates, groupIndex) => {
      if (!Array.isArray(coordinates)) return
      const placement = normalizePlacement(readAliasedValue(properties, HEADER_ALIASES.placement))
      const configuredBranch = String(readAliasedValue(properties, HEADER_ALIASES.branchCode) ?? '').trim()
      const branchCode = configuredBranch
        ? `${normalizeBranch(configuredBranch, placement)}${coordinateGroups.length > 1 ? `-${groupIndex + 1}` : ''}`
        : geometry.type === 'Point'
          ? 'NHANH-01'
          : `NHANH-${String(branchIndex).padStart(2, '0')}`
      if (geometry.type !== 'Point') branchIndex += 1

      const lightCodes = Array.isArray(properties.light_codes) ? properties.light_codes : []
      const lightNames = Array.isArray(properties.light_names) ? properties.light_names : []

      coordinates.forEach((coordinate, coordinateIndex) => {
        if (!Array.isArray(coordinate) || coordinate.length < 2) return
        const longitude = Number(coordinate[0])
        const latitude = Number(coordinate[1])
        const propertyCode = geometry.type === 'Point'
          ? readAliasedValue(properties, HEADER_ALIASES.lightCode)
          : lightCodes[coordinateIndex]
        const lightCode = String(propertyCode ?? generatedLightCode(codePrefix, generatedIndex)).trim()
        const propertyName = geometry.type === 'Point'
          ? readAliasedValue(properties, HEADER_ALIASES.lightName)
          : lightNames[coordinateIndex]

        rows.push({
          rowNumber: rows.length + 2,
          sequence: geometry.type === 'Point'
            ? optionalNumber(readAliasedValue(properties, HEADER_ALIASES.sequence)) ?? generatedIndex
            : coordinateIndex + 1,
          branchCode,
          placement,
          lightCode,
          lightName: String(propertyName ?? lightCode).trim(),
          streetlightType: String(readAliasedValue(properties, HEADER_ALIASES.streetlightType) ?? '').trim(),
          armCount: optionalNumber(readAliasedValue(properties, HEADER_ALIASES.armCount)) ?? 1,
          wattage: optionalNumber(readAliasedValue(properties, HEADER_ALIASES.wattage)),
          longitude,
          latitude,
          bearing: optionalNumber(readAliasedValue(properties, HEADER_ALIASES.bearing)),
        })
        generatedIndex += 1
      })
    })
  })

  if (rows.length === 0) throw new Error('GeoJSON không có tọa độ đèn hợp lệ')
  const collectionProperties = parsed && typeof parsed === 'object'
    ? (parsed as Record<string, any>).properties
    : undefined
  const firstProperties = features[0]?.properties

  return {
    metadata: parseMetadata(collectionProperties ?? firstProperties),
    rows,
  }
}
export function validateStreetlightImportRows(rows: StreetlightImportRow[]): StreetlightImportIssue[] {
  const issues: StreetlightImportIssue[] = []
  const codes = new Set<string>()
  const branchSequences = new Set<string>()

  rows.forEach(row => {
    if (!row.lightCode) issues.push({ rowNumber: row.rowNumber, field: 'lightCode', message: 'Thiếu mã đèn' })
    const normalizedCode = row.lightCode.toLowerCase()
    if (normalizedCode && codes.has(normalizedCode)) {
      issues.push({ rowNumber: row.rowNumber, field: 'lightCode', message: `Trùng mã đèn ${row.lightCode}` })
    }
    codes.add(normalizedCode)

    if (!Number.isInteger(row.sequence) || row.sequence <= 0) {
      issues.push({ rowNumber: row.rowNumber, field: 'sequence', message: 'STT phải là số nguyên dương' })
    }
    const branchSequence = `${row.branchCode.toLowerCase()}::${row.sequence}`
    if (Number.isInteger(row.sequence) && branchSequences.has(branchSequence)) {
      issues.push({ rowNumber: row.rowNumber, field: 'sequence', message: `Trùng STT ${row.sequence} trong ${row.branchCode}` })
    }
    branchSequences.add(branchSequence)

    if (!Number.isFinite(row.longitude) || row.longitude < -180 || row.longitude > 180) {
      issues.push({ rowNumber: row.rowNumber, field: 'longitude', message: 'Kinh độ không hợp lệ' })
    }
    if (!Number.isFinite(row.latitude) || row.latitude < -90 || row.latitude > 90) {
      issues.push({ rowNumber: row.rowNumber, field: 'latitude', message: 'Vĩ độ không hợp lệ' })
    }
    if (!Number.isInteger(row.armCount) || row.armCount <= 0) {
      issues.push({ rowNumber: row.rowNumber, field: 'armCount', message: 'Số cần đèn phải là số nguyên dương' })
    }
  })

  return issues
}

export function createStreetlightGeoJsonTemplate(): Record<string, unknown> {
  return {
    type: 'FeatureCollection',
    properties: {
      route_code: 'TCS-HV-01',
      route_name: 'Tuyến chiếu sáng Hùng Vương',
      cable_height: -0.7,
    },
    features: [
      {
        type: 'Feature',
        properties: { branch_code: 'NHANH-TRAI', placement: 'Bên trái', streetlight_type: 'LED', arm_count: 1, wattage: 80 },
        geometry: {
          type: 'LineString',
          coordinates: [[108.4961, 15.5557], [108.4962, 15.5558], [108.4963, 15.5559]],
        },
      },
      {
        type: 'Feature',
        properties: { branch_code: 'NHANH-PHAI', placement: 'Bên phải', streetlight_type: 'LED', arm_count: 1, wattage: 80 },
        geometry: {
          type: 'LineString',
          coordinates: [[108.49615, 15.55565], [108.49625, 15.55575], [108.49635, 15.55585]],
        },
      },
    ],
  }
}
export function createStreetlightImportTemplate(): XLSX.WorkBook {
  const metadata = [{
    route_code: 'TCS-HV-01',
    route_name: 'Tuyến chiếu sáng Hùng Vương',
    road_id: '',
    project_id: '',
    area_code: '',

    cable_height: -0.7,
  }]
  const lights = [
    { stt: 1, ma_den: 'DCS00001', ten_den: 'Đèn DCS00001', nhanh_dien: 'NHANH-TRAI', vi_tri: 'Bên trái', loai_den: '', so_can: 1, cong_suat: 80, kinh_do: 108.4961, vi_do: 15.5557, goc_quay: '' },
    { stt: 2, ma_den: 'DCS00002', ten_den: 'Đèn DCS00002', nhanh_dien: 'NHANH-TRAI', vi_tri: 'Bên trái', loai_den: '', so_can: 1, cong_suat: 80, kinh_do: 108.4962, vi_do: 15.5558, goc_quay: '' },
    { stt: 1, ma_den: 'DCS00003', ten_den: 'Đèn đôi DCS00003', nhanh_dien: 'NHANH-GIUA', vi_tri: 'Dải phân cách', loai_den: '', so_can: 2, cong_suat: 160, kinh_do: 108.49615, vi_do: 15.55565, goc_quay: '' },
  ]
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(metadata), 'THONG_TIN_TUYEN')
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(lights), 'DANH_SACH_DEN')
  return workbook
}
