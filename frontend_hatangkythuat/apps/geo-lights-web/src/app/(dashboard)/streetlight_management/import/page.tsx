'use client'

import React, { useEffect, useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { v4 as uuidv4 } from 'uuid'
import * as XLSX from 'xlsx'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import Grid from '@mui/material/Grid'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import Step from '@mui/material/Step'
import StepLabel from '@mui/material/StepLabel'
import Stepper from '@mui/material/Stepper'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { toast } from 'react-toastify'
import { api } from '@/lib/services/api'
import type { CabinetMock, ElectricalLineMock } from '@/lib/mock/electricalInfrastructureMock'
import {
  createStreetlightGeoJsonTemplate,
  createStreetlightImportTemplate,
  parseStreetlightGeoJson,
  parseStreetlightText,
  parseStreetlightWorkbook,
  type StreetlightImportRow,
  validateStreetlightImportRows,
} from '@/lib/import/streetlightRouteImport'

const StreetlightMap = dynamic(() => import('@/components/maps/StreetlightMap'), { ssr: false })

type Option = { id: string; name: string; type_code?: string; type_name?: string }

interface ImportForm {
  routeCode: string
  routeName: string
  roadId: string
  projectId: string
  areaCode: string
  cabinetCode: string
  cabinetName: string
  cabinetLongitude: number | ''
  cabinetLatitude: number | ''
  cableHeight: number
  idDirectory: string
  managementUnitId: string
  defaultStreetlightType: string
}

const STEPS = ['Import dữ liệu đèn', 'Cấu hình tuyến và chọn tủ', 'Xem trước và xác nhận']

const INITIAL_FORM: ImportForm = {
  routeCode: '',
  routeName: '',
  roadId: '',
  projectId: '',
  areaCode: '',
  cabinetCode: '',
  cabinetName: '',
  cabinetLongitude: '',
  cabinetLatitude: '',
  cableHeight: -0.7,
  idDirectory: '',
  managementUnitId: '',
  defaultStreetlightType: '',
}

function normalizeKey(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
}

function distanceMeters(first: [number, number], second: [number, number]): number {
  const radius = 6_371_000
  const lat1 = first[1] * Math.PI / 180
  const lat2 = second[1] * Math.PI / 180
  const deltaLat = (second[1] - first[1]) * Math.PI / 180
  const deltaLng = (second[0] - first[0]) * Math.PI / 180
  const value = Math.sin(deltaLat / 2) ** 2
    + Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2
  return 2 * radius * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
}

function lineLength(coordinates: [number, number][]): number {
  return Math.round(coordinates.reduce((total, coordinate, index) => (
    index === 0 ? total : total + distanceMeters(coordinates[index - 1], coordinate)
  ), 0))
}

function topologyProperties(form: ImportForm, row: StreetlightImportRow) {
  return [
    { codeProperties: 'LIGHT_CODE', nameProperties: 'Mã đèn', defalutValue: row.lightCode },
    { codeProperties: 'LIGHT_NAME', nameProperties: 'Tên đèn', defalutValue: row.lightName },
    { codeProperties: 'ROUTE_CODE', nameProperties: 'Mã tuyến chiếu sáng', defalutValue: form.routeCode },
    { codeProperties: 'ROUTE_NAME', nameProperties: 'Tên tuyến chiếu sáng', defalutValue: form.routeName },
    { codeProperties: 'CABINET_CODE', nameProperties: 'Mã tủ điều khiển', defalutValue: form.cabinetCode },
    { codeProperties: 'CABINET_NAME', nameProperties: 'Tên tủ điều khiển', defalutValue: form.cabinetName },
    { codeProperties: 'CABINET_LONGITUDE', nameProperties: 'Kinh độ tủ', defalutValue: String(form.cabinetLongitude) },
    { codeProperties: 'CABINET_LATITUDE', nameProperties: 'Vĩ độ tủ', defalutValue: String(form.cabinetLatitude) },
    { codeProperties: 'ELECTRICAL_BRANCH', nameProperties: 'Nhánh điện', defalutValue: row.branchCode },
    { codeProperties: 'CONNECTION_SEQUENCE', nameProperties: 'Thứ tự đấu nối', defalutValue: String(row.sequence) },
    { codeProperties: 'PLACEMENT', nameProperties: 'Vị trí bố trí', defalutValue: row.placement },
    { codeProperties: 'ARM_COUNT', nameProperties: 'Số cần đèn', defalutValue: String(row.armCount) },
    { codeProperties: 'WATTAGE', nameProperties: 'Công suất', defalutValue: row.wattage ? String(row.wattage) : '' },
    { codeProperties: 'CABLE_HEIGHT', nameProperties: 'Độ cao dây điện so với mặt đất', defalutValue: String(form.cableHeight) },
    { codeProperties: 'BEARING', nameProperties: 'Góc quay', defalutValue: row.bearing !== undefined ? String(row.bearing) : '' },
  ]
}

function schemaValue(fieldName: string, form: ImportForm, row: StreetlightImportRow): string {
  const key = normalizeKey(fieldName)
  const values: Record<string, string> = {
    light_code: row.lightCode,
    ma_den: row.lightCode,
    maden: row.lightCode,
    dcs: row.lightCode,
    light_name: row.lightName,
    ten_den: row.lightName,
    ten: row.lightName,
    name: row.lightName,
    route_code: form.routeCode,
    ma_tuyen: form.routeCode,
    route_name: form.routeName,
    ten_tuyen: form.routeName,
    cabinet_code: form.cabinetCode,
    ma_tu: form.cabinetCode,
    electrical_branch: row.branchCode,
    nhanh_dien: row.branchCode,
    connection_sequence: String(row.sequence),
    stt: String(row.sequence),
    placement: row.placement,
    vi_tri: row.placement,
    arm_count: String(row.armCount),
    so_can: String(row.armCount),
    wattage: row.wattage ? String(row.wattage) : '',
    cong_suat: row.wattage ? String(row.wattage) : '',
  }
  return values[key] ?? ''
}

export default function StreetlightRouteImportPage() {
  const router = useRouter()
  const [activeStep, setActiveStep] = useState(0)
  const [form, setForm] = useState<ImportForm>(INITIAL_FORM)
  const [rows, setRows] = useState<StreetlightImportRow[]>([])
  const [pasteValue, setPasteValue] = useState('')
  const [fileName, setFileName] = useState('')
  const [loadingOptions, setLoadingOptions] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [projects, setProjects] = useState<Option[]>([])
  const [roads, setRoads] = useState<Option[]>([])
  const [areas, setAreas] = useState<Option[]>([])
  const [directories, setDirectories] = useState<Option[]>([])
  const [types, setTypes] = useState<Option[]>([])
  const [managementUnits, setManagementUnits] = useState<Option[]>([])
  const [schemaFields, setSchemaFields] = useState<any[]>([])

  const setField = <K extends keyof ImportForm>(field: K, value: ImportForm[K]) => {
    setForm(current => ({ ...current, [field]: value }))
  }

  useEffect(() => {
    let cancelled = false
    const loadOptions = async () => {
      setLoadingOptions(true)
      const results = await Promise.allSettled([
        api.getProjects(),
        api.getRoads(),
        api.getRegions(),
        api.getDirectories(),
        api.getSpecies(),
        api.getManagementUnits(),
      ])
      if (cancelled) return
      const read = (index: number) => results[index].status === 'fulfilled' ? results[index].value : []
      setProjects(read(0))
      setRoads(read(1))
      setAreas(read(2))
      setDirectories(read(3))
      setTypes(read(4))
      setManagementUnits(read(5))
      setLoadingOptions(false)
    }
    void loadOptions()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!form.idDirectory) {
      setSchemaFields([])
      return
    }
    api.getSchema(form.idDirectory)
      .then(result => setSchemaFields((result?.fields ?? []).filter((field: any) => !['projectId', 'roadId', 'area_code', 'idDirectory'].includes(field.name))))
      .catch(() => setSchemaFields([]))
  }, [form.idDirectory])

  const issues = useMemo(() => validateStreetlightImportRows(rows), [rows])
  const branchGroups = useMemo(() => {
    const groups = new Map<string, StreetlightImportRow[]>()
    rows.forEach(row => groups.set(row.branchCode, [...(groups.get(row.branchCode) ?? []), row]))
    groups.forEach(branchRows => branchRows.sort((first, second) => first.sequence - second.sequence))
    return groups
  }, [rows])

  const previewTrees = useMemo(() => rows.map(row => ({
    id: row.lightCode,
    name: row.lightCode,
    nameObject: row.lightCode,
    light_code: row.lightCode,
    light_name: row.lightName,
    route_name: form.routeName,
    area_name: areas.find(area => area.id === form.areaCode)?.name ?? form.areaCode,
    geometry: { type: 'Point', coordinates: [row.longitude, row.latitude] },
    properties: {
      light_code: row.lightCode,
      light_name: row.lightName,
      route_name: form.routeName,
      electrical_branch: row.branchCode,
      connection_sequence: row.sequence,
      placement: row.placement,
      arm_count: row.armCount,
      bearing: row.bearing,
    },
  })), [areas, form.areaCode, form.routeName, rows])

  const previewLines = useMemo<ElectricalLineMock[]>(() => {
    const cabinetCoordinate: [number, number] | null = (
      typeof form.cabinetLongitude === 'number' && typeof form.cabinetLatitude === 'number'
    ) ? [form.cabinetLongitude, form.cabinetLatitude] : null

    return Array.from(branchGroups.entries()).map<ElectricalLineMock>(([branchCode, branchRows]) => {
      const lightCoordinates = branchRows.map(row => [row.longitude, row.latitude] as [number, number])
      const coordinates = cabinetCoordinate ? [cabinetCoordinate, ...lightCoordinates] : lightCoordinates
      return {
        id: `preview-line-${branchCode}`,
        line_code: `${form.routeCode || 'TUYEN'}-${branchCode}`,
        line_name: `${form.routeName || 'Tuyến chiếu sáng'} - ${branchCode}`,
        route_name: form.routeName,
        area_name: areas.find(area => area.id === form.areaCode)?.name ?? form.areaCode,
        cabinet_code: form.cabinetCode,
        cabinet_name: form.cabinetName,
        total_length: lineLength(coordinates),
        status: 'Bình thường',
        condition: `Xem trước ${branchRows.length} đèn`,
        light_count: branchRows.length,
        coordinates,
        height_offset: form.cableHeight,
      }
    }).filter(line => line.coordinates.length >= 2)
  }, [areas, branchGroups, form])

  const previewCabinets = useMemo<CabinetMock[]>(() => {
    if (typeof form.cabinetLongitude !== 'number' || typeof form.cabinetLatitude !== 'number') return []
    return [{
      id: `preview-cabinet-${form.cabinetCode || '01'}`,
      cabinet_code: form.cabinetCode,
      cabinet_name: form.cabinetName,
      route_name: form.routeName,
      area_name: areas.find(area => area.id === form.areaCode)?.name ?? form.areaCode,
      management_unit: managementUnits.find(unit => unit.id === form.managementUnitId)?.name ?? '',
      status: 'Đang hoạt động',
      condition: 'Dữ liệu xem trước',
      line_count: branchGroups.size,
      light_count: rows.length,
      latitude: form.cabinetLatitude,
      longitude: form.cabinetLongitude,
      power_source: 'Lưới điện',
      capacity: 'Chưa khai báo',
    }]
  }, [areas, branchGroups.size, form, managementUnits, rows.length])

  const previewInitialView = useMemo(() => {
    if (previewCabinets[0]) {
      return { lng: previewCabinets[0].longitude, lat: previewCabinets[0].latitude, height: 800, heading: 0, pitch: -45 }
    }
    const firstLight = rows.find(row => Number.isFinite(row.longitude) && Number.isFinite(row.latitude))
    return firstLight
      ? { lng: firstLight.longitude, lat: firstLight.latitude, height: 1200, heading: 0, pitch: -45 }
      : null
  }, [previewCabinets, rows])
  const routeErrors = useMemo(() => {
    const errors: string[] = []
    if (!form.routeCode.trim()) errors.push('Thiếu mã tuyến chiếu sáng')
    if (!form.routeName.trim()) errors.push('Thiếu tên tuyến chiếu sáng')
    if (!form.roadId) errors.push('Chưa chọn tuyến đường')
    if (!form.idDirectory) errors.push('Chưa chọn lớp đèn đường')
    if (!form.cabinetCode.trim()) errors.push('Thiếu mã tủ điều khiển')
    if (!form.cabinetName.trim()) errors.push('Thiếu tên tủ điều khiển')
    if (typeof form.cabinetLongitude !== 'number' || form.cabinetLongitude < -180 || form.cabinetLongitude > 180) errors.push('Kinh độ tủ không hợp lệ')
    if (typeof form.cabinetLatitude !== 'number' || form.cabinetLatitude < -90 || form.cabinetLatitude > 90) errors.push('Vĩ độ tủ không hợp lệ')
    if (!Number.isFinite(form.cableHeight)) errors.push('Độ cao dây phải là một số hợp lệ')
    return errors
  }, [form])

  const handleImportFile = async (file: File) => {
    try {
      const extension = file.name.split('.').pop()?.toLowerCase()
      const filePrefix = file.name.replace(/\.[^.]+$/, '')
      const parsed = extension === 'geojson' || extension === 'json'
        ? parseStreetlightGeoJson(await file.text(), form.routeCode || filePrefix)
        : extension === 'csv'
          ? { metadata: {}, rows: parseStreetlightText(await file.text()) }
          : parseStreetlightWorkbook(await file.arrayBuffer())

      setRows(parsed.rows)
      setFileName(file.name)
      setForm(current => ({
        ...current,
        routeCode: parsed.metadata.routeCode || current.routeCode || filePrefix.toUpperCase().replace(/[^A-Z0-9]+/g, '-'),
        routeName: parsed.metadata.routeName || current.routeName || filePrefix,
        roadId: parsed.metadata.roadId || current.roadId,
        projectId: parsed.metadata.projectId || current.projectId,
        areaCode: parsed.metadata.areaCode || current.areaCode,
        cableHeight: parsed.metadata.cableHeight ?? current.cableHeight,
      }))
      toast.success(`Đã đọc ${parsed.rows.length} đèn từ ${file.name}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không đọc được file dữ liệu')
    }
  }
  const handlePaste = () => {
    const parsed = parseStreetlightText(pasteValue)
    setRows(parsed)
    setFileName('Dữ liệu dán trực tiếp')
    if (parsed.length === 0) toast.warning('Không tìm thấy dữ liệu đèn hợp lệ')
    else toast.success(`Đã đọc ${parsed.length} đèn`)
  }

  const downloadTemplate = () => {
    XLSX.writeFile(createStreetlightImportTemplate(), 'mau_import_tuyen_chieu_sang.xlsx')
  }

  const downloadGeoJsonTemplate = () => {
    const blob = new Blob([JSON.stringify(createStreetlightGeoJsonTemplate(), null, 2)], { type: 'application/geo+json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'mau_tuyen_den_line_string.geojson'
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleNext = () => {
    if (activeStep === 0) {
      if (!form.routeCode.trim() || !form.routeName.trim()) {
        toast.error('Cần nhập mã tuyến và tên tuyến trước khi tiếp tục')
        return
      }
      if (rows.length === 0 || issues.length > 0) {
        toast.error(rows.length === 0 ? 'Chưa có danh sách đèn' : 'Danh sách đèn còn lỗi cần xử lý')
        return
      }
    }
    if (activeStep === 1 && routeErrors.length > 0) {
      toast.error(routeErrors[0])
      return
    }
    setActiveStep(step => Math.min(step + 1, STEPS.length - 1))
  }

  const resolveTypeId = (row: StreetlightImportRow): string => {
    const requested = normalizeKey(row.streetlightType)
    const matched = requested
      ? types.find(type => [type.id, type.name, type.type_code, type.type_name].some(value => normalizeKey(value) === requested))
      : undefined
    return matched?.id ?? form.defaultStreetlightType
  }

  const handleSubmit = async () => {
    if (routeErrors.length || issues.length || rows.length === 0) {
      toast.error('Dữ liệu import chưa hợp lệ')
      return
    }
    setSubmitting(true)
    try {
      const existing = await api.getTrees_v1({ page: 0, limit: 0, search: '' })
      const existingCodes = new Set(((existing as any)?.data ?? []).map((item: any) => normalizeKey(item.light_code ?? item.nameObject ?? item.id)))
      const duplicates = rows.filter(row => existingCodes.has(normalizeKey(row.lightCode)))
      if (duplicates.length > 0) {
        throw new Error(`Đã tồn tại ${duplicates.length} mã đèn: ${duplicates.slice(0, 5).map(row => row.lightCode).join(', ')}`)
      }

      const payloads = rows.map(row => {
        const topology = topologyProperties(form, row)
        const existingCodesInTopology = new Set(topology.map(property => normalizeKey(property.codeProperties)))
        const dynamicProperties = schemaFields
          .filter(field => field?.name && !existingCodesInTopology.has(normalizeKey(field.name)))
          .map(field => ({
            codeProperties: field.codeProperties ?? field.name,
            nameProperties: field.label ?? field.name,
            typeProperties: field.type ?? 'string',
            isRequest: Boolean(field.required),
            defalutValue: schemaValue(field.codeProperties ?? field.name, form, row),
          }))
        const listProperties = [...topology, ...dynamicProperties]
        return {
          id: uuidv4(),
          nameObject: row.lightCode,
          idDirectory: form.idDirectory,
          projectId: form.projectId || null,
          roadId: form.roadId || null,
          area_code: form.areaCode || null,
          species_id: resolveTypeId(row) || null,
          management_units_id: form.managementUnitId || null,
          execution_units_id: null,
          listProperties,
          properties: {
            light_code: row.lightCode,
            light_name: row.lightName,
            route_code: form.routeCode,
            route_name: form.routeName,
            cabinet_code: form.cabinetCode,
            cabinet_name: form.cabinetName,
            cabinet_longitude: form.cabinetLongitude,
            cabinet_latitude: form.cabinetLatitude,
            electrical_branch: row.branchCode,
            connection_sequence: row.sequence,
            placement: row.placement,
            arm_count: row.armCount,
            wattage: row.wattage,
            cable_height: form.cableHeight,
            bearing: row.bearing,
            listProperties,
          },
          propertiesGeojson: { listProperties },
          geometry: { type: 'Point', coordinates: [row.longitude, row.latitude] },
          object3D: null,
        }
      })

      await api.bulkCreateTrees(payloads)
      toast.success(`Đã import thành công ${rows.length} đèn thuộc ${form.routeName}`)
      router.push('/streetlight_management')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Import dữ liệu thất bại')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Box p={{ xs: 2, md: 3 }}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton onClick={() => activeStep > 0 ? setActiveStep(step => step - 1) : router.push('/streetlight_management')}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Box>
          <Typography variant="h4" fontWeight={700}>Import hạ tầng chiếu sáng</Typography>
          <Typography color="text.secondary">Nhập chuỗi tọa độ đèn, kiểm tra trên bản đồ và chọn vị trí tủ trước khi xác nhận</Typography>
        </Box>
      </Box>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stepper activeStep={activeStep} alternativeLabel>
            {STEPS.map(step => <Step key={step}><StepLabel>{step}</StepLabel></Step>)}
          </Stepper>
        </CardContent>
      </Card>

      {activeStep === 0 && (
        <Stack spacing={2}>
          <Card>
            <CardHeader title="Import danh sách và chuỗi tọa độ đèn" subheader="Hỗ trợ GeoJSON LineString/Point, Excel và CSV. Mỗi điểm trên LineString được hiểu là một vị trí đèn theo đúng thứ tự tọa độ." action={<Stack direction="row" spacing={1}><Button variant="outlined" startIcon={<i className="ri-braces-line" />} onClick={downloadGeoJsonTemplate}>GeoJSON mẫu</Button><Button variant="outlined" startIcon={<i className="ri-download-line" />} onClick={downloadTemplate}>Excel mẫu</Button></Stack>} />
            <Divider />
            <CardContent>
              <Grid container spacing={2} mb={2}>
                <Grid item xs={12} md={4}><TextField fullWidth required label="Mã tuyến chiếu sáng" value={form.routeCode} onChange={event => setField('routeCode', event.target.value)} placeholder="TCS-HV-01" helperText="Dùng làm tiền tố mã đèn nếu GeoJSON chưa có mã" /></Grid>
                <Grid item xs={12} md={8}><TextField fullWidth required label="Tên tuyến chiếu sáng" value={form.routeName} onChange={event => setField('routeName', event.target.value)} placeholder="Tuyến chiếu sáng Hùng Vương" /></Grid>
              </Grid>
              <Alert severity="info" sx={{ mb: 2 }}>
                GeoJSON giống công cụ trong ảnh có thể chứa một hoặc nhiều LineString. Hệ thống giữ nguyên thứ tự tọa độ để tạo nhánh dây, không tự nối chéo. Nếu file không có mã đèn, mã được sinh theo mã tuyến và số thứ tự.
              </Alert>
              <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
                <Button component="label" variant="contained" startIcon={<i className="ri-file-upload-line" />}>
                  Chọn file dữ liệu
                  <input hidden type="file" accept=".geojson,.json,.xlsx,.xls,.csv" onChange={event => {
                    const file = event.target.files?.[0]
                    if (file) void handleImportFile(file)
                    event.target.value = ''
                  }} />
                </Button>
                <Typography color="text.secondary">{fileName || 'Chưa chọn file GeoJSON, Excel hoặc CSV'}</Typography>
              </Stack>
              <Divider sx={{ my: 2 }}>Hoặc dán dữ liệu CSV/Excel</Divider>
              <TextField fullWidth multiline minRows={4} value={pasteValue} onChange={event => setPasteValue(event.target.value)} placeholder={'stt,ma_den,kinh_do,vi_do,nhanh_dien,vi_tri,loai_den\n1,DCS00001,108.4961,15.5557,NHANH-TRAI,Bên trái,LED'} />
              <Button sx={{ mt: 1 }} variant="outlined" onClick={handlePaste}>Đọc dữ liệu đã dán</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title={`Dữ liệu đèn (${rows.length})`} subheader={`${branchGroups.size} nhánh điện`} />
            <Divider />
            <TableContainer sx={{ maxHeight: 430 }}>
              <Table stickyHeader size="small">
                <TableHead><TableRow><TableCell>Dòng</TableCell><TableCell>STT</TableCell><TableCell>Mã đèn</TableCell><TableCell>Nhánh</TableCell><TableCell>Vị trí</TableCell><TableCell>Loại đèn</TableCell><TableCell>Số cần</TableCell><TableCell>Tọa độ</TableCell></TableRow></TableHead>
                <TableBody>
                  {rows.map(row => <TableRow key={`${row.rowNumber}-${row.lightCode}`} hover><TableCell>{row.rowNumber}</TableCell><TableCell>{row.sequence}</TableCell><TableCell>{row.lightCode || <Typography color="error">Thiếu mã</Typography>}</TableCell><TableCell>{row.branchCode}</TableCell><TableCell>{row.placement}</TableCell><TableCell>{row.streetlightType || 'Mặc định'}</TableCell><TableCell>{row.armCount}</TableCell><TableCell>{Number.isFinite(row.longitude) && Number.isFinite(row.latitude) ? `${row.longitude}, ${row.latitude}` : <Typography color="error">Không hợp lệ</Typography>}</TableCell></TableRow>)}
                  {rows.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 6 }}>Chưa có dữ liệu đèn</TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
            {issues.length > 0 && <Box p={2}><Alert severity="error">Có {issues.length} lỗi. {issues.slice(0, 5).map(issue => `Dòng ${issue.rowNumber}: ${issue.message}`).join('; ')}</Alert></Box>}
          </Card>
        </Stack>
      )}
      {activeStep === 1 && (
        <Stack spacing={2}>
          <Card>
            <CardHeader title="Cấu hình tuyến và tủ điều khiển" subheader="Tủ được chọn sau khi đã đọc dữ liệu đèn. Mỗi tuyến chỉ đặt một tủ trong lần import này." />
            <Divider />
            <CardContent>
              {loadingOptions && <Box display="flex" alignItems="center" gap={1} mb={2}><CircularProgress size={18} /><Typography>Đang tải danh mục...</Typography></Box>}
              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <TextField select fullWidth required label="Tuyến đường" value={form.roadId} onChange={event => setField('roadId', event.target.value)}>
                    <MenuItem value=""><em>-- Chọn tuyến đường --</em></MenuItem>
                    {roads.map(road => <MenuItem key={road.id} value={road.id}>{road.name}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} md={4}><TextField select fullWidth label="Dự án" value={form.projectId} onChange={event => setField('projectId', event.target.value)}><MenuItem value=""><em>-- Không chọn --</em></MenuItem>{projects.map(project => <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>)}</TextField></Grid>
                <Grid item xs={12} md={4}><TextField select fullWidth label="Khu vực" value={form.areaCode} onChange={event => setField('areaCode', event.target.value)}><MenuItem value=""><em>-- Không chọn --</em></MenuItem>{areas.map(area => <MenuItem key={area.id} value={area.id}>{area.name}</MenuItem>)}</TextField></Grid>
                <Grid item xs={12} md={4}><TextField select fullWidth required label="Lớp đèn đường" value={form.idDirectory} onChange={event => setField('idDirectory', event.target.value)}><MenuItem value=""><em>-- Chọn lớp dữ liệu --</em></MenuItem>{directories.map(directory => <MenuItem key={directory.id} value={directory.id}>{directory.name}</MenuItem>)}</TextField></Grid>
                <Grid item xs={12} md={4}><TextField select fullWidth label="Loại đèn mặc định" value={form.defaultStreetlightType} onChange={event => setField('defaultStreetlightType', event.target.value)}><MenuItem value=""><em>-- Theo từng dòng dữ liệu --</em></MenuItem>{types.map(type => <MenuItem key={type.id} value={type.id}>{type.name}</MenuItem>)}</TextField></Grid>
                <Grid item xs={12} md={4}><TextField select fullWidth label="Đơn vị quản lý" value={form.managementUnitId} onChange={event => setField('managementUnitId', event.target.value)}><MenuItem value=""><em>-- Không chọn --</em></MenuItem>{managementUnits.map(unit => <MenuItem key={unit.id} value={unit.id}>{unit.name}</MenuItem>)}</TextField></Grid>
                <Grid item xs={12}><Divider><Chip label="Tủ điều khiển" /></Divider></Grid>
                <Grid item xs={12} md={4}><TextField fullWidth required label="Mã tủ" value={form.cabinetCode} onChange={event => setField('cabinetCode', event.target.value)} placeholder="TU-HV-01" /></Grid>
                <Grid item xs={12} md={4}><TextField fullWidth required label="Tên tủ" value={form.cabinetName} onChange={event => setField('cabinetName', event.target.value)} /></Grid>
                <Grid item xs={12} md={4}><TextField fullWidth required type="number" label="Độ cao dây so với mặt đất (m)" value={form.cableHeight} onChange={event => setField('cableHeight', Number(event.target.value))} inputProps={{ step: 0.1 }} helperText="Ví dụ: -0,7 là ngầm sâu 0,7m; 0 là sát mặt đất; số dương là trên mặt đất" /></Grid>
              </Grid>
              {routeErrors.length > 0 && <Alert severity="info" sx={{ mt: 2 }}>Cần hoàn thiện: {routeErrors.join('; ')}</Alert>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Chọn vị trí tủ trên bản đồ" subheader="Phóng to bản đồ và click vào vị trí đặt tủ. Click marker đèn vẫn chỉ chọn đèn, không làm thay đổi vị trí tủ." action={previewCabinets.length > 0 ? <Button color="error" variant="outlined" onClick={() => setForm(current => ({ ...current, cabinetLongitude: '', cabinetLatitude: '' }))}>Xóa vị trí tủ</Button> : null} />
            <Divider />
            <Box sx={{ px: 2, pt: 2 }}>
              <Alert severity={previewCabinets.length > 0 ? 'success' : 'warning'}>
                {previewCabinets.length > 0
                  ? `Đã chọn tủ tại ${Number(form.cabinetLongitude).toFixed(6)}, ${Number(form.cabinetLatitude).toFixed(6)}. Có thể click vị trí khác để cập nhật.`
                  : 'Chưa chọn vị trí tủ. Hãy click một điểm trên bản đồ 2D.'}
              </Alert>
            </Box>
            <Box height={{ xs: 480, md: 620 }} minHeight={0} position="relative" m={2} mt={1} border="1px solid" borderColor="divider" borderRadius={1} overflow="hidden">
              <StreetlightMap
                trees={previewTrees}
                electricalLines={previewLines}
                cabinets={previewCabinets}
                showStreetlights
                showElectricalLines
                showCabinets
                initialViewState={previewInitialView}
                onMapClick={({ longitude, latitude }) => setForm(current => ({ ...current, cabinetLongitude: longitude, cabinetLatitude: latitude }))}
              />
            </Box>
          </Card>
        </Stack>
      )}
      {activeStep === 2 && (
        <Stack spacing={2}>
          <Alert severity="warning">Kiểm tra lần cuối vị trí từng đèn, hướng tuyến dây và tủ điều khiển trước khi import. Chỉ khi bấm Xác nhận import dữ liệu mới được gửi lên hệ thống.</Alert>
          <Card>
            <CardHeader title="Xem trước hạ tầng chiếu sáng" subheader={`${rows.length} đèn · ${branchGroups.size} nhánh · 1 tủ điều khiển`} />
            <Divider />
            <Box height={{ xs: 480, md: 650 }} minHeight={0} position="relative">
              <StreetlightMap
                trees={previewTrees}
                electricalLines={previewLines}
                cabinets={previewCabinets}
                showStreetlights
                showElectricalLines
                showCabinets
                initialViewState={previewInitialView}
              />
            </Box>
          </Card>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}><Paper variant="outlined" sx={{ p: 2, height: '100%' }}><Typography fontWeight={700}>Tuyến chiếu sáng</Typography><Typography>{form.routeCode} — {form.routeName}</Typography><Typography color="text.secondary">{rows.length} đèn, {branchGroups.size} nhánh</Typography></Paper></Grid>
            <Grid item xs={12} md={4}><Paper variant="outlined" sx={{ p: 2, height: '100%' }}><Typography fontWeight={700}>Tủ điều khiển</Typography><Typography>{form.cabinetCode} — {form.cabinetName}</Typography><Typography color="text.secondary">{form.cabinetLongitude}, {form.cabinetLatitude}</Typography></Paper></Grid>
            <Grid item xs={12} md={4}><Paper variant="outlined" sx={{ p: 2, height: '100%' }}><Typography fontWeight={700}>Tuyến dây điện</Typography><Typography>{branchGroups.size} tuyến dây</Typography><Typography color="text.secondary">{form.cableHeight < 0 ? `Ngầm sâu ${Math.abs(form.cableHeight)}m` : form.cableHeight === 0 ? 'Nằm sát mặt đất' : `Cao ${form.cableHeight}m so với mặt đất`}</Typography></Paper></Grid>
          </Grid>
        </Stack>
      )}
      <Box mt={2} display="flex" justifyContent="space-between">
        <Button variant="outlined" onClick={() => activeStep === 0 ? router.push('/streetlight_management') : setActiveStep(step => step - 1)}>{activeStep === 0 ? 'Hủy' : 'Quay lại'}</Button>
        {activeStep < STEPS.length - 1
          ? <Button variant="contained" onClick={handleNext}>Tiếp tục</Button>
          : <Button variant="contained" color="success" onClick={handleSubmit} disabled={submitting} startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <i className="ri-upload-cloud-2-line" />}>{submitting ? 'Đang import...' : `Xác nhận import ${rows.length} đèn`}</Button>}
      </Box>
    </Box>
  )
}
