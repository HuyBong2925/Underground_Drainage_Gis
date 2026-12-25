// Mock/prototype data cho lớp hạ tầng điện trên bản đồ.
// Chưa phải dữ liệu backend thật và không dùng để submit form nghiệp vụ.

export type ElectricalLineStatus = 'Bình thường' | 'Cần kiểm tra' | 'Đang bảo trì' | 'Có sự cố' | 'Mất nguồn'

export interface ElectricalLineMock {
  id: string
  line_code: string
  line_name: string
  route_name: string
  area_name: string
  cabinet_code: string
  cabinet_name: string
  total_length: number
  status: ElectricalLineStatus
  condition: string
  light_count: number
  coordinates: [number, number][]
  burial_depth?: number
  height_offset?: number
}

export interface CabinetMock {
  id: string
  cabinet_code: string
  cabinet_name: string
  route_name: string
  area_name: string
  management_unit: string
  status: string
  condition: string
  line_count: number
  light_count: number
  latitude: number
  longitude: number
  power_source: string
  capacity: string
}

export const electricalLines: ElectricalLineMock[] = [
  {
    id: 'line-hung-vuong-01',
    line_code: 'TD-HV-01',
    line_name: 'Tuyến dây Hùng Vương 01',
    route_name: 'Đường Hùng Vương',
    area_name: 'Khu vực Hùng Vương',
    cabinet_code: 'TCS-HV-01',
    cabinet_name: 'Tủ chiếu sáng Hùng Vương 01',
    total_length: 680,
    status: 'Bình thường',
    condition: 'Ổn định',
    light_count: 86,
    coordinates: [
      [108.49605, 15.55555],
      [108.49618, 15.55586],
      [108.49635, 15.55622],
      [108.49652, 15.55658],
      [108.49672, 15.55695],
    ],
  },
  {
    id: 'line-hung-vuong-02',
    line_code: 'TD-HV-02',
    line_name: 'Tuyến dây Hùng Vương 02',
    route_name: 'Đường Hùng Vương',
    area_name: 'Khu vực Hùng Vương',
    cabinet_code: 'TCS-HV-01',
    cabinet_name: 'Tủ chiếu sáng Hùng Vương 01',
    total_length: 520,
    status: 'Cần kiểm tra',
    condition: 'Có đoạn cáp cũ cần kiểm tra',
    light_count: 64,
    coordinates: [
      [108.4960, 15.55545],
      [108.49578, 15.55525],
      [108.49552, 15.55505],
      [108.49522, 15.55488],
      [108.49495, 15.55472],
    ],
  },
  {
    id: 'line-nguyen-trac-01',
    line_code: 'TD-NT-01',
    line_name: 'Tuyến dây Nguyễn Trác 01',
    route_name: 'Đường Nguyễn Trác',
    area_name: 'Khu vực Nguyễn Trác',
    cabinet_code: 'TCS-NT-01',
    cabinet_name: 'Tủ chiếu sáng Nguyễn Trác 01',
    total_length: 740,
    status: 'Có sự cố',
    condition: 'Nghi ngờ chập tại hộp nối',
    light_count: 92,
    coordinates: [
      [108.49648, 15.55535],
      [108.49665, 15.55512],
      [108.49685, 15.55485],
      [108.49712, 15.55452],
      [108.49742, 15.55416],
    ],
  },
  {
    id: 'line-ton-duc-thang-01',
    line_code: 'TD-TDT-01',
    line_name: 'Tuyến dây Tôn Đức Thắng 01',
    route_name: 'Đường Tôn Đức Thắng',
    area_name: 'Khu vực trung tâm',
    cabinet_code: 'TCS-TT-01',
    cabinet_name: 'Tủ chiếu sáng trung tâm 01',
    total_length: 910,
    status: 'Đang bảo trì',
    condition: 'Đang siết lại mối nối',
    light_count: 118,
    coordinates: [
      [108.4956, 15.55635],
      [108.49585, 15.55662],
      [108.49618, 15.55688],
      [108.49655, 15.55718],
      [108.49695, 15.55748],
    ],
  },
  {
    id: 'line-quang-trung-01',
    line_code: 'TD-QT-01',
    line_name: 'Tuyến dây Quang Trung 01',
    route_name: 'Đường Quang Trung',
    area_name: 'Dải phân cách Quang Trung',
    cabinet_code: 'TCS-QT-01',
    cabinet_name: 'Tủ chiếu sáng Quang Trung 01',
    total_length: 460,
    status: 'Mất nguồn',
    condition: 'Mất nguồn nhánh xuất tuyến',
    light_count: 41,
    coordinates: [
      [108.49472, 15.5560],
      [108.49445, 15.55625],
      [108.49418, 15.55648],
      [108.49392, 15.55672],
    ],
  },
]

export const cabinets: CabinetMock[] = [
  {
    id: 'cabinet-hung-vuong-01',
    cabinet_code: 'TCS-HV-01',
    cabinet_name: 'Tủ chiếu sáng Hùng Vương 01',
    route_name: 'Đường Hùng Vương',
    area_name: 'Khu vực Hùng Vương',
    management_unit: 'Đội quản lý chiếu sáng',
    status: 'Đang hoạt động',
    condition: 'Tốt',
    line_count: 2,
    light_count: 150,
    latitude: 15.55552,
    longitude: 108.49602,
    power_source: 'Lưới điện',
    capacity: '35 kVA',
  },
  {
    id: 'cabinet-nguyen-trac-01',
    cabinet_code: 'TCS-NT-01',
    cabinet_name: 'Tủ chiếu sáng Nguyễn Trác 01',
    route_name: 'Đường Nguyễn Trác',
    area_name: 'Khu vực Nguyễn Trác',
    management_unit: 'Đội vận hành Tam Kỳ',
    status: 'Có sự cố',
    condition: 'Cần kiểm tra CB nhánh',
    line_count: 1,
    light_count: 92,
    latitude: 15.55536,
    longitude: 108.49642,
    power_source: 'Lưới điện',
    capacity: '25 kVA',
  },
  {
    id: 'cabinet-trung-tam-01',
    cabinet_code: 'TCS-TT-01',
    cabinet_name: 'Tủ chiếu sáng trung tâm 01',
    route_name: 'Đường Tôn Đức Thắng',
    area_name: 'Khu vực trung tâm',
    management_unit: 'Ban quản lý điện đô thị',
    status: 'Đang bảo trì',
    condition: 'Đang bảo trì định kỳ',
    line_count: 1,
    light_count: 118,
    latitude: 15.55632,
    longitude: 108.49558,
    power_source: 'Lưới điện',
    capacity: '50 kVA',
  },
  {
    id: 'cabinet-quang-trung-01',
    cabinet_code: 'TCS-QT-01',
    cabinet_name: 'Tủ chiếu sáng Quang Trung 01',
    route_name: 'Đường Quang Trung',
    area_name: 'Dải phân cách Quang Trung',
    management_unit: 'Đội quản lý chiếu sáng',
    status: 'Mất nguồn',
    condition: 'Mất nguồn cấp vào tủ',
    line_count: 1,
    light_count: 41,
    latitude: 15.55598,
    longitude: 108.49472,
    power_source: 'Lưới điện',
    capacity: '20 kVA',
  },
]


type StreetlightPoint = {
  id: string
  code: string
  routeName: string
  areaName: string
  status: string
  coordinate: [number, number]
  branchCode?: string
  sequence?: number
  cabinetCode?: string
  cabinetName?: string
  cabinetCoordinate?: [number, number]
  cableHeight?: number
}

const UNKNOWN_ROUTE = 'Tuy\u1ebfn \u0111\u00e8n ch\u01b0a ph\u00e2n tuy\u1ebfn'
const UNKNOWN_AREA = 'Khu v\u1ef1c ch\u01b0a g\u00e1n'
const MAX_SEGMENT_GAP_METERS = 70

function decodeLabel(value: string) {
  return value.replace(/\\u([0-9a-fA-F]{4})/g, (_, code) => String.fromCharCode(Number.parseInt(code, 16)))
}

function pickNestedValue(source: any, keys: string[]) {
  const directSources = [
    source,
    source?.raw,
    source?.properties,
    source?.propertiesGeojson,
  ]

  for (const item of directSources) {
    if (!item || typeof item !== 'object') continue
    for (const key of keys) {
      const value = item[key]
      if (value !== undefined && value !== null && String(value).trim()) {
        return String(value).trim()
      }
    }
  }

  const rows = [
    ...(Array.isArray(source?.listProperties) ? source.listProperties : []),
    ...(Array.isArray(source?.properties?.listProperties) ? source.properties.listProperties : []),
    ...(Array.isArray(source?.propertiesGeojson?.listProperties) ? source.propertiesGeojson.listProperties : []),
  ]
  const loweredKeys = keys.map(key => key.toLowerCase())

  for (const row of rows) {
    const rowKeys = [
      row?.codeProperties,
      row?.nameProperties,
      row?.name,
      row?.label,
    ].map(value => String(value ?? '').toLowerCase())

    if (rowKeys.some(key => loweredKeys.includes(key))) {
      const value = row?.defalutValue ?? row?.defaultValue ?? row?.value
      if (value !== undefined && value !== null && String(value).trim()) {
        return String(value).trim()
      }
    }
  }

  return ''
}

function pickStreetlightCoordinate(streetlight: any): [number, number] | null {
  const coordinates = streetlight?.geometry?.coordinates
  if (Array.isArray(coordinates)) {
    if (Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1])) {
      return [coordinates[0], coordinates[1]]
    }

    const first = Array.isArray(coordinates[0]?.[0]) ? coordinates[0][0] : coordinates[0]
    if (Array.isArray(first) && Number.isFinite(first[0]) && Number.isFinite(first[1])) {
      return [first[0], first[1]]
    }
  }

  const longitude = Number.parseFloat(streetlight?.longitude ?? streetlight?.lng ?? streetlight?.lon)
  const latitude = Number.parseFloat(streetlight?.latitude ?? streetlight?.lat)
  if (Number.isFinite(longitude) && Number.isFinite(latitude)) return [longitude, latitude]

  return null
}

function toStreetlightPoint(streetlight: any): StreetlightPoint | null {
  const coordinate = pickStreetlightCoordinate(streetlight)
  if (!coordinate) return null

  const code = pickNestedValue(streetlight, [
    'light_code',
    'tree_code',
    'streetlightCode',
    'DCS',
    'MADEN',
    'ma_den',
    decodeLabel('m\\u00e3 \u0111\\u00e8n'),
    decodeLabel('m\\u00e3 \u0111\\u00e8n trang tr\\u00ed'),
  ]) || String(streetlight?.id ?? streetlight?.name ?? '')

  const routeName = pickNestedValue(streetlight, [
    'route_name',
    'road_name',
    'route',
    'road',
    'roadId',
    'IDROAD',
    decodeLabel('tuy\\u1ebfn \u0111\\u01b0\\u1eddng'),
  ]) || decodeLabel(UNKNOWN_ROUTE)

  const areaName = pickNestedValue(streetlight, [
    'area_name',
    'area',
    'area_code',
    'region_name',
    'IDAREA',
    decodeLabel('khu v\\u1ef1c'),
  ]) || decodeLabel(UNKNOWN_AREA)

  const status = pickNestedValue(streetlight, [
    'light_status',
    'status',
    decodeLabel('tr\\u1ea1ng th\\u00e1i s\\u1eed d\\u1ee5ng'),
    decodeLabel('t\\u00ecnh tr\\u1ea1ng'),
  ]) || decodeLabel('\\u0110ang ho\\u1ea1t \u0111\\u1ed9ng')

  const branchCode = pickNestedValue(streetlight, [
    'electrical_branch',
    'branch_code',
    'circuit_code',
    'ELECTRICAL_BRANCH',
    'nhánh điện',
  ])
  const sequenceValue = pickNestedValue(streetlight, [
    'connection_sequence',
    'sequence',
    'CONNECTION_SEQUENCE',
    'thứ tự đấu nối',
  ])
  const cabinetCode = pickNestedValue(streetlight, ['cabinet_code', 'CABINET_CODE', 'mã tủ điều khiển'])
  const cabinetName = pickNestedValue(streetlight, ['cabinet_name', 'CABINET_NAME', 'tên tủ điều khiển'])
  const cabinetLongitude = Number.parseFloat(pickNestedValue(streetlight, ['cabinet_longitude', 'CABINET_LONGITUDE', 'kinh độ tủ']))
  const cabinetLatitude = Number.parseFloat(pickNestedValue(streetlight, ['cabinet_latitude', 'CABINET_LATITUDE', 'vĩ độ tủ']))
  const cableHeightValue = Number.parseFloat(pickNestedValue(streetlight, ['cable_height', 'CABLE_HEIGHT', 'độ cao dây điện so với mặt đất']))
  const legacyBurialDepth = Number.parseFloat(pickNestedValue(streetlight, ['burial_depth', 'BURIAL_DEPTH', 'độ sâu dây điện']))
  const cableHeight = Number.isFinite(cableHeightValue)
    ? cableHeightValue
    : Number.isFinite(legacyBurialDepth)
      ? -Math.abs(legacyBurialDepth)
      : undefined
  const sequence = Number.parseInt(sequenceValue, 10)


  return {
    id: String(streetlight?.id ?? streetlight?.name ?? code),
    code,
    routeName,
    areaName,
    status,
    coordinate,
    branchCode: branchCode || undefined,
    sequence: Number.isFinite(sequence) && sequence > 0 ? sequence : undefined,
    cabinetCode: cabinetCode || undefined,
    cabinetName: cabinetName || undefined,
    cabinetCoordinate: Number.isFinite(cabinetLongitude) && Number.isFinite(cabinetLatitude)
      ? [cabinetLongitude, cabinetLatitude]
      : undefined,
    cableHeight,
  }
}

function haversineMeters(a: [number, number], b: [number, number]) {
  const radius = 6371000
  const lat1 = a[1] * Math.PI / 180
  const lat2 = b[1] * Math.PI / 180
  const deltaLat = (b[1] - a[1]) * Math.PI / 180
  const deltaLng = (b[0] - a[0]) * Math.PI / 180
  const value = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2

  return 2 * radius * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
}

type ProjectedStreetlightPoint = StreetlightPoint & {
  projectedX: number
  projectedY: number
}

function projectPoint(point: StreetlightPoint, origin: [number, number]): ProjectedStreetlightPoint {
  const metersPerDegreeLat = 111_320
  const metersPerDegreeLng = 111_320 * Math.cos(origin[1] * Math.PI / 180)

  return {
    ...point,
    projectedX: (point.coordinate[0] - origin[0]) * metersPerDegreeLng,
    projectedY: (point.coordinate[1] - origin[1]) * metersPerDegreeLat,
  }
}

function projectPoints(points: StreetlightPoint[]) {
  const origin: [number, number] = [
    points.reduce((total, point) => total + point.coordinate[0], 0) / points.length,
    points.reduce((total, point) => total + point.coordinate[1], 0) / points.length,
  ]

  return points.map(point => projectPoint(point, origin))
}

function routeAxes(points: ProjectedStreetlightPoint[]) {
  if (points.length <= 1) return { alongX: 1, alongY: 0, crossX: 0, crossY: 1 }

  const meanX = points.reduce((total, point) => total + point.projectedX, 0) / points.length
  const meanY = points.reduce((total, point) => total + point.projectedY, 0) / points.length
  let covXX = 0
  let covYY = 0
  let covXY = 0

  points.forEach(point => {
    const x = point.projectedX - meanX
    const y = point.projectedY - meanY
    covXX += x * x
    covYY += y * y
    covXY += x * y
  })

  const angle = 0.5 * Math.atan2(2 * covXY, covXX - covYY)
  const alongX = Math.cos(angle)
  const alongY = Math.sin(angle)

  return {
    alongX,
    alongY,
    crossX: -alongY,
    crossY: alongX,
  }
}

type UndergroundEdge = {
  from: string
  to: string
  distance: number
}

const LOCAL_AXIS_RADIUS_METERS = 95
const MAX_LOCAL_AXIS_NEIGHBORS = 8
const MAX_GRAPH_NEIGHBORS = 2
const MIN_LINE_ALIGNMENT = 0.7

function projectedDistance(a: ProjectedStreetlightPoint, b: ProjectedStreetlightPoint) {
  return Math.hypot(a.projectedX - b.projectedX, a.projectedY - b.projectedY)
}

function axisAlignment(
  a: ProjectedStreetlightPoint,
  b: ProjectedStreetlightPoint,
  axis: { x: number; y: number },
) {
  const distance = projectedDistance(a, b)
  if (distance <= 0) return 0
  const x = (b.projectedX - a.projectedX) / distance
  const y = (b.projectedY - a.projectedY) / distance

  return Math.abs(x * axis.x + y * axis.y)
}

function localRouteAxis(
  point: ProjectedStreetlightPoint,
  projected: ProjectedStreetlightPoint[],
  fallbackAxes: ReturnType<typeof routeAxes>,
) {
  const localPoints = projected
    .map(other => ({ other, distance: projectedDistance(point, other) }))
    .filter(item => item.distance > 0 && item.distance <= LOCAL_AXIS_RADIUS_METERS)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_LOCAL_AXIS_NEIGHBORS)
    .map(item => item.other)

  const axes = localPoints.length >= 2 ? routeAxes([point, ...localPoints]) : fallbackAxes
  return { x: axes.alongX, y: axes.alongY }
}

function edgeKey(a: string, b: string) {
  return a < b ? `${a}::${b}` : `${b}::${a}`
}

function otherEdgePoint(edge: UndergroundEdge, current: string) {
  return edge.from === current ? edge.to : edge.from
}

function splitIntoUndergroundFeedSegments(points: StreetlightPoint[]) {
  if (points.length < 2) return []

  const projected = projectPoints(points)
  const fallbackAxes = routeAxes(projected)
  const pointById = new Map(points.map(point => [point.id, point]))
  const projectedById = new Map(projected.map(point => [point.id, point]))
  const axisById = new Map(projected.map(point => [point.id, localRouteAxis(point, projected, fallbackAxes)]))
  const candidateEdgesById = new Map<string, UndergroundEdge[]>()

  projected.forEach(point => candidateEdgesById.set(point.id, []))

  for (let i = 0; i < projected.length; i += 1) {
    for (let j = i + 1; j < projected.length; j += 1) {
      const first = projected[i]
      const second = projected[j]
      const distance = projectedDistance(first, second)
      if (distance <= 0 || distance > MAX_SEGMENT_GAP_METERS) continue

      const firstAxis = axisById.get(first.id) ?? { x: fallbackAxes.alongX, y: fallbackAxes.alongY }
      const secondAxis = axisById.get(second.id) ?? { x: fallbackAxes.alongX, y: fallbackAxes.alongY }
      if (axisAlignment(first, second, firstAxis) < MIN_LINE_ALIGNMENT) continue
      if (axisAlignment(second, first, secondAxis) < MIN_LINE_ALIGNMENT) continue

      const edge = { from: first.id, to: second.id, distance }
      candidateEdgesById.get(first.id)?.push(edge)
      candidateEdgesById.get(second.id)?.push(edge)
    }
  }

  const selectedEdges = new Map<string, UndergroundEdge>()
  candidateEdgesById.forEach(edges => {
    edges
      .sort((a, b) => a.distance - b.distance)
      .slice(0, MAX_GRAPH_NEIGHBORS)
      .forEach(edge => selectedEdges.set(edgeKey(edge.from, edge.to), edge))
  })

  const adjacency = new Map<string, UndergroundEdge[]>()
  selectedEdges.forEach(edge => {
    adjacency.set(edge.from, [...(adjacency.get(edge.from) ?? []), edge])
    adjacency.set(edge.to, [...(adjacency.get(edge.to) ?? []), edge])
  })
  adjacency.forEach(edges => edges.sort((a, b) => a.distance - b.distance))

  const usedEdges = new Set<string>()
  const pathStartIds = [...adjacency.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .sort(([, aEdges], [, bEdges]) => aEdges.length - bEdges.length)
    .map(([id]) => id)

  const buildPath = (startId: string) => {
    const pathIds = [startId]
    let previousId = ''
    let currentId = startId

    while (true) {
      const currentPoint = projectedById.get(currentId)
      const previousPoint = previousId ? projectedById.get(previousId) : null
      const unused = (adjacency.get(currentId) ?? [])
        .filter(edge => !usedEdges.has(edgeKey(edge.from, edge.to)))
        .filter(edge => otherEdgePoint(edge, currentId) !== previousId || (adjacency.get(currentId) ?? []).length === 1)

      if (!currentPoint || unused.length === 0) break

      const nextEdge = unused.sort((a, b) => {
        if (!previousPoint) return a.distance - b.distance
        const aPoint = projectedById.get(otherEdgePoint(a, currentId))
        const bPoint = projectedById.get(otherEdgePoint(b, currentId))
        if (!aPoint || !bPoint) return a.distance - b.distance
        const previousAxis = {
          x: currentPoint.projectedX - previousPoint.projectedX,
          y: currentPoint.projectedY - previousPoint.projectedY,
        }
        const previousLength = Math.hypot(previousAxis.x, previousAxis.y) || 1
        const normalizedAxis = { x: previousAxis.x / previousLength, y: previousAxis.y / previousLength }
        const aAlignment = axisAlignment(currentPoint, aPoint, normalizedAxis)
        const bAlignment = axisAlignment(currentPoint, bPoint, normalizedAxis)
        return (bAlignment - aAlignment) || (a.distance - b.distance)
      })[0]

      const nextId = otherEdgePoint(nextEdge, currentId)
      usedEdges.add(edgeKey(nextEdge.from, nextEdge.to))
      if (pathIds.includes(nextId)) break
      pathIds.push(nextId)
      previousId = currentId
      currentId = nextId
    }

    return pathIds
      .map(id => pointById.get(id))
      .filter((point): point is StreetlightPoint => Boolean(point))
  }

  const paths: StreetlightPoint[][] = []
  pathStartIds.forEach(startId => {
    const hasUnusedEdge = (adjacency.get(startId) ?? []).some(edge => !usedEdges.has(edgeKey(edge.from, edge.to)))
    if (!hasUnusedEdge) return
    const path = buildPath(startId)
    if (path.length >= 2) paths.push(path)
  })

  selectedEdges.forEach(edge => {
    if (usedEdges.has(edgeKey(edge.from, edge.to))) return
    const first = pointById.get(edge.from)
    const second = pointById.get(edge.to)
    if (first && second) paths.push([first, second])
  })

  return paths
}

function normalizeKey(value: string) {
  return value.trim().toLowerCase() || decodeLabel(UNKNOWN_ROUTE).toLowerCase()
}

function lineStatus(points: StreetlightPoint[]): ElectricalLineStatus {
  const statusText = points.map(point => point.status.toLowerCase()).join(' ')
  if (statusText.includes(decodeLabel('m\\u1ea5t'))) return decodeLabel('M\\u1ea5t ngu\\u1ed3n') as ElectricalLineStatus
  if (statusText.includes(decodeLabel('h\\u1ecfng')) || statusText.includes(decodeLabel('s\\u1ef1 c\\u1ed1'))) return decodeLabel('C\\u00f3 s\\u1ef1 c\\u1ed1') as ElectricalLineStatus
  if (statusText.includes(decodeLabel('b\\u1ea3o tr\\u00ec')) || statusText.includes(decodeLabel('s\\u1eeda'))) return decodeLabel('\\u0110ang b\\u1ea3o tr\\u00ec') as ElectricalLineStatus
  if (statusText.includes(decodeLabel('ki\\u1ec3m tra'))) return decodeLabel('C\\u1ea7n ki\\u1ec3m tra') as ElectricalLineStatus
  return decodeLabel('B\\u00ecnh th\\u01b0\\u1eddng') as ElectricalLineStatus
}

function lineLengthMeters(points: StreetlightPoint[]) {
  return Math.round(points.reduce((total, point, index) => {
    if (index === 0) return total
    return total + haversineMeters(points[index - 1].coordinate, point.coordinate)
  }, 0))
}

function makeSafeCode(value: string, fallback: string) {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase()

  return normalized || fallback
}

function pickRouteCabinetAnchor(points: StreetlightPoint[]) {
  if (points.length <= 1) return points[0]

  const projected = projectPoints(points)
  const axes = routeAxes(projected)

  return projected.reduce((anchor, point) => {
    const anchorDistance = anchor.projectedX * axes.alongX + anchor.projectedY * axes.alongY
    const pointDistance = point.projectedX * axes.alongX + point.projectedY * axes.alongY
    return pointDistance < anchorDistance ? point : anchor
  })
}

function buildImportedElectricalInfrastructure(points: StreetlightPoint[]): {
  electricalLines: ElectricalLineMock[]
  cabinets: CabinetMock[]
} {
  const lineGroups = new Map<string, StreetlightPoint[]>()
  points.forEach(point => {
    const key = [normalizeKey(point.routeName), point.cabinetCode ?? 'TU-CHUA-GAN', point.branchCode].join('::')
    lineGroups.set(key, [...(lineGroups.get(key) ?? []), point])
  })

  const electricalLines: ElectricalLineMock[] = []
  const cabinetSources = new Map<string, StreetlightPoint[]>()

  Array.from(lineGroups.values()).forEach((linePoints, index) => {
    linePoints.sort((first, second) => (first.sequence ?? 0) - (second.sequence ?? 0))
    const first = linePoints[0]
    const cabinetCode = first.cabinetCode ?? `TU-${makeSafeCode(first.routeName, 'TUYEN')}`
    const cabinetCoordinate = linePoints.find(point => point.cabinetCoordinate)?.cabinetCoordinate
    const coordinates = cabinetCoordinate
      ? [cabinetCoordinate, ...linePoints.map(point => point.coordinate)]
      : linePoints.map(point => point.coordinate)
    const branchCode = first.branchCode ?? `NHANH-${index + 1}`

    electricalLines.push({
      id: `imported-line-${makeSafeCode(`${first.routeName}-${cabinetCode}-${branchCode}`, String(index + 1)).toLowerCase()}`,
      line_code: `${makeSafeCode(first.routeName, 'TUYEN')}-${makeSafeCode(branchCode, String(index + 1))}`,
      line_name: `${first.routeName} - ${branchCode}`,
      route_name: first.routeName,
      area_name: first.areaName,
      cabinet_code: cabinetCode,
      cabinet_name: first.cabinetName ?? `Tủ điều khiển ${first.routeName}`,
      total_length: lineLengthMeters(coordinates.map((coordinate, coordinateIndex) => ({
        ...first,
        id: `${first.id}-${coordinateIndex}`,
        coordinate,
      }))),
      status: lineStatus(linePoints),
      condition: `Nhập theo thứ tự đấu nối của ${linePoints.length} đèn`,
      light_count: linePoints.length,
      coordinates,
      height_offset: first.cableHeight,
    })
    cabinetSources.set(cabinetCode, [...(cabinetSources.get(cabinetCode) ?? []), ...linePoints])
  })

  const cabinets = Array.from(cabinetSources.entries()).map(([cabinetCode, cabinetPoints], index) => {
    const first = cabinetPoints[0]
    const coordinate = cabinetPoints.find(point => point.cabinetCoordinate)?.cabinetCoordinate ?? first.coordinate
    const lineCount = electricalLines.filter(line => line.cabinet_code === cabinetCode).length
    return {
      id: `imported-cabinet-${makeSafeCode(cabinetCode, String(index + 1)).toLowerCase()}`,
      cabinet_code: cabinetCode,
      cabinet_name: first.cabinetName ?? `Tủ điều khiển ${first.routeName}`,
      route_name: first.routeName,
      area_name: first.areaName,
      management_unit: 'Đơn vị quản lý chiếu sáng',
      status: lineStatus(cabinetPoints) === 'Mất nguồn' ? 'Mất nguồn' : 'Đang hoạt động',
      condition: `Cấp nguồn cho ${cabinetPoints.length} đèn`,
      line_count: lineCount,
      light_count: cabinetPoints.length,
      latitude: coordinate[1],
      longitude: coordinate[0],
      power_source: 'Lưới điện',
      capacity: 'Theo thiết kế',
    }
  })

  return { electricalLines, cabinets }
}

export function buildElectricalInfrastructureFromStreetlights(streetlights: any[]): {
  electricalLines: ElectricalLineMock[]
  cabinets: CabinetMock[]
} {
  const points = (Array.isArray(streetlights) ? streetlights : [])
    .map(toStreetlightPoint)
    .filter((point): point is StreetlightPoint => Boolean(point))

  const importedPoints = points.filter(point => point.branchCode && point.sequence)
  const inferredPoints = points.filter(point => !point.branchCode || !point.sequence)
  const importedInfrastructure = buildImportedElectricalInfrastructure(importedPoints)

  const groups = new Map<string, StreetlightPoint[]>()
  inferredPoints.forEach(point => {
    const key = normalizeKey(point.routeName)
    const current = groups.get(key) ?? []
    current.push(point)
    groups.set(key, current)
  })

  const generatedLines: ElectricalLineMock[] = [...importedInfrastructure.electricalLines]
  const generatedCabinets: CabinetMock[] = [...importedInfrastructure.cabinets]

  Array.from(groups.values()).forEach((routePoints, routeIndex) => {
    const segments = splitIntoUndergroundFeedSegments(routePoints)
    const cabinetAnchor = pickRouteCabinetAnchor(routePoints)
    if (!cabinetAnchor) return

    const routeCode = makeSafeCode(cabinetAnchor.routeName, 'TUYEN')
    const cabinetCode = `TCS-${routeCode}-${String(routeIndex + 1).padStart(2, '0')}`
    const routeStatus = lineStatus(routePoints)

    segments.forEach(segment => {
      const first = segment[0]
      const lineIndex = generatedLines.length + 1
      const paddedIndex = String(lineIndex).padStart(2, '0')

      generatedLines.push({
        id: `line-${lineIndex}`,
        line_code: `TD-${routeCode}-${paddedIndex}`,
        line_name: `${decodeLabel('Tuy\\u1ebfn d\\u00e2y')} ${first.routeName} ${lineIndex}`,
        route_name: first.routeName,
        area_name: first.areaName,
        cabinet_code: cabinetCode,
        cabinet_name: `${decodeLabel('T\\u1ee7 \\u0111i\\u1ec1u khi\\u1ec3n')} ${cabinetAnchor.routeName}`,
        total_length: lineLengthMeters(segment),
        status: lineStatus(segment),
        condition: `${decodeLabel('Sinh theo')} ${segment.length} ${decodeLabel('\\u0111\\u00e8n chi\\u1ebfu s\\u00e1ng tr\\u00ean tuy\\u1ebfn')}`,
        light_count: segment.length,
        coordinates: segment.map(point => point.coordinate),
      })
    })

    generatedCabinets.push({
      id: `cabinet-route-${routeIndex + 1}`,
      cabinet_code: cabinetCode,
      cabinet_name: `${decodeLabel('T\\u1ee7 \\u0111i\\u1ec1u khi\\u1ec3n')} ${cabinetAnchor.routeName}`,
      route_name: cabinetAnchor.routeName,
      area_name: cabinetAnchor.areaName,
      management_unit: decodeLabel('\\u0110\\u01a1n v\\u1ecb qu\\u1ea3n l\\u00fd chi\\u1ebfu s\\u00e1ng'),
      status: routeStatus === decodeLabel('M\\u1ea5t ngu\\u1ed3n') ? decodeLabel('M\\u1ea5t ngu\\u1ed3n') : decodeLabel('\\u0110ang ho\\u1ea1t \\u0111\\u1ed9ng'),
      condition: `${decodeLabel('C\\u1ea5p ngu\\u1ed3n cho')} ${routePoints.length} ${decodeLabel('\\u0111\\u00e8n tr\\u00ean tuy\\u1ebfn')}`,
      line_count: segments.length,
      light_count: routePoints.length,
      latitude: cabinetAnchor.coordinate[1],
      longitude: cabinetAnchor.coordinate[0],
      power_source: decodeLabel('L\\u01b0\\u1edbi \\u0111i\\u1ec7n'),
      capacity: decodeLabel('Theo thi\\u1ebft k\\u1ebf'),
    })
  })

  return { electricalLines: generatedLines, cabinets: generatedCabinets }
}
