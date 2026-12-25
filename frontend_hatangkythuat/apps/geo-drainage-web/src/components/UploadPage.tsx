'use client'

import React, { useState, useMemo, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import Grid from '@mui/material/Grid'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import ExcelJS from 'exceljs'
import GeoJsonUploader from '@/components/GeoJsonUploader'
import DynamicForm from '@/components/DynamicForm'
import { normalizeToGeoJSON } from '@/utils/geoJsonNormalizer'
import { drainageApi } from '@/lib/services/api' 
import { toast } from 'react-toastify'

type InfrastructureTypeCode = 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';

interface UploadPageProps {
  onClose?: () => void;
  // Lưu vực / Tiểu vùng chỉ tồn tại với hạ tầng thoát nước
  isDrainage?: boolean;
  // Loại hạ tầng đang mở — dùng để gọi đúng API bulk-create (trước đây bị hardcode luôn
  // gọi API của Thoát nước dù đang import ở trang khác). Mặc định DRAINAGE để không phá vỡ
  // nơi gọi cũ (nếu có) chưa kịp truyền prop này.
  infrastructureType?: InfrastructureTypeCode;
  options: {
    projects: any[];
    roads: any[];
    regions: any[];
    directories: any[];
    species?: any[];
    specs?: any[];
    catchmentZones?: any[];
    drainageSubzones?: any[];
    managementUnits: any[];
    executionUnits: any[];
  }
}

export default function UploadPage({ onClose, options, isDrainage = false, infrastructureType = 'DRAINAGE' }: UploadPageProps) {
  const [features, setFeatures] = useState<GeoJSON.Feature[]>([])
  const [fileName, setFileName] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [syncLogs, setSyncLogs] = useState<any[]>([])

  // State lưu các giá trị context
  const [projectId, setProjectId] = useState<string>('')
  const [roadId, setRoadId] = useState<string>('')
  const [area_code, setRegionId] = useState<string>('')
  const [idDirectory, setIdDirectory] = useState<string>('')
  const [catchmentZoneId, setCatchmentZoneId] = useState<string>('')
  const [drainageSubzoneId, setDrainageSubzoneId] = useState<string>('')
  const [speciesId, setSpeciesId] = useState<string>('')
  const [specId, setSpecId] = useState<string>('')
  const [managementUnitsId, setManagementUnitsId] = useState<string>('')
  const [executionUnitsId, setExecutionUnitsId] = useState<string>('')

  // Schema fetch riêng cho trang này dựa trên idDirectory
  const [localSchema, setLocalSchema] = useState<any>(null)

  // Tự động fetch schema khi user chọn Directory
  useEffect(() => {
    if (idDirectory) {
      drainageApi.getSchema(idDirectory)
        .then(schema => {
          // Lưu vực/Tiểu vùng chỉ áp dụng cho hạ tầng thoát nước — loại field này
          // khỏi form ánh xạ khi đang import cho cáp điện/nước sạch/viễn thông.
          if (!isDrainage) {
            setLocalSchema({
              ...schema,
              fields: (schema.fields || []).filter((f: any) => f.name !== 'catchment_zone' && f.name !== 'drainage_subzone'),
            })
          } else {
            setLocalSchema(schema)
          }
        })
        .catch(err => console.error("Lỗi fetch schema:", err))
    } else {
      setLocalSchema(null)
      // Reset data nếu bỏ chọn directory
      setFeatures([])
      setFileName('')
    }
  }, [idDirectory])

  // Tải file mẫu Excel — dòng header đúng tên field của schema đang chọn (idDirectory),
  // để cột người dùng điền khớp 100% với bước ánh xạ ngay sau đó (geoJsonKeys lấy từ tên cột).
  const handleDownloadTemplate = async () => {
    if (!localSchema) return
    const wb = new ExcelJS.Workbook()
    const sheet = wb.addWorksheet('Import')
    const fieldLabels = (localSchema.fields || []).map((f: any) => f.label || f.name)
    const headers = [...fieldLabels, 'Vĩ độ (lat)', 'Kinh độ (lng)']
    sheet.addRow(headers)
    sheet.getRow(1).font = { bold: true }
    sheet.columns = headers.map(() => ({ width: 22 }))

    const buffer = await wb.xlsx.writeBuffer()
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `Mau_Import_${idDirectory || 'TaiSan'}.xlsx`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleDataLoaded = (content: string, name: string) => {
    setFileName(name)
    const normalizedData = normalizeToGeoJSON(content)
    const flattenedFeatures = normalizedData.features.map(feat => {
      // Copy lại toàn bộ properties hiện tại (id, nameObject, listProperties...)
      const props = { ...feat.properties }
      
      // Nếu tồn tại listProperties, tiến hành bóc tách
      if (props.listProperties) {
        const lp = props.listProperties
        
        if (Array.isArray(lp)) {
          // Trích xuất các thuộc tính từ mảng (dựa theo cấu trúc API của bạn)
          lp.forEach(item => {
            // Ưu tiên lấy mã code, nếu không có thì lấy tên
            const key = item.codeProperties || item.nameProperties || item.name || item.key;
            
            // Lấy value (lưu ý: API của bạn đang dùng key là 'defalutValue' bị sai chính tả)
            const val = item.defalutValue ?? item.value ?? item.val;
            
            if (key) {
              props[key] = val !== undefined ? val : "";
            }
          })
        } else if (typeof lp === 'object') {
          // Nếu listProperties là dạng key-value object bình thường
          Object.assign(props, lp)
        }
        
        // Xóa trường gốc đi để Dropdown không hiện chữ "listProperties" vô nghĩa nữa
        delete props.listProperties
      }
      
      return { ...feat, properties: props }
    })
    setFeatures(flattenedFeatures)
    setSyncLogs([])
  }

  // Lưu vực chỉ hiển thị theo Khu vực đã chọn; Tiểu vùng chỉ hiển thị theo Lưu vực đã chọn
  const filteredCatchmentZones = useMemo(() => {
    if (!area_code) return options.catchmentZones ?? []
    return (options.catchmentZones ?? []).filter((cz: any) => cz.area_code === area_code)
  }, [options.catchmentZones, area_code])

  const filteredDrainageSubzones = useMemo(() => {
    if (!catchmentZoneId) return []
    return (options.drainageSubzones ?? []).filter((sz: any) => sz.catchment_zone === catchmentZoneId)
  }, [options.drainageSubzones, catchmentZoneId])

  useEffect(() => {
    if (catchmentZoneId && !filteredCatchmentZones.some((cz: any) => cz.id === catchmentZoneId)) {
      setCatchmentZoneId('')
    }
  }, [filteredCatchmentZones, catchmentZoneId])

  useEffect(() => {
    if (drainageSubzoneId && !filteredDrainageSubzones.some((sz: any) => sz.id === drainageSubzoneId)) {
      setDrainageSubzoneId('')
    }
  }, [filteredDrainageSubzones, drainageSubzoneId])

  const geoJsonKeys = useMemo(() => {
    if (!features.length) return []
    const keys = new Set<string>()
    features.forEach(f => {
      if (f.properties) {
        Object.keys(f.properties).forEach(k => keys.add(k))
      }
    })
    return Array.from(keys)
  }, [features])

  const handleExecuteSync = async (mappingData: any) => {
    if (features.length === 0 || !localSchema) return
    setIsUploading(true)

    const storeSchemaTemplate = JSON.parse(localStorage.getItem(`drainage_schema_${idDirectory}`) || '[]')

    const payloadsToUpload = features.map((feat, index) => {
      const featureProps = feat.properties || {}
      let nameObject = `Object_Sync_${index}`

      // Hàm lấy giá trị: ưu tiên giá trị mapped từ file, fallback về dropdown
      const getMappedOrDropdown = (fieldCode: string, dropdownValue: string): string => {
        const geoKey = mappingData[fieldCode];
        if (geoKey && featureProps[geoKey] !== undefined) return String(featureProps[geoKey]);
        return dropdownValue || '';
      };

      const resolvedSpeciesId        = getMappedOrDropdown('SPECIESID', speciesId);
      const resolvedSpecId            = getMappedOrDropdown('IDSPEC', specId);  // schema code là IDSPEC
      const resolvedManagementUnitsId = getMappedOrDropdown('MANAGEMENTUNITSID', managementUnitsId);
      const resolvedExecutionUnitsId  = getMappedOrDropdown('EXECUTIONUNITSID', executionUnitsId);
      const resolvedCatchmentZoneId   = getMappedOrDropdown('catchment_zone', catchmentZoneId);
      const resolvedDrainageSubzoneId = getMappedOrDropdown('drainage_subzone', drainageSubzoneId);

      const mappedListProperties = storeSchemaTemplate.map((schemaField: any) => {
        const formFieldName = schemaField.codeProperties || schemaField.name;
        const selectedGeoJsonKey = mappingData[formFieldName];

        let finalValue = schemaField.defalutValue;

        // LẤY DỮ LIỆU TỪ FILE UPLOAD (Nếu user có chọn map và dữ liệu tồn tại)
        if (selectedGeoJsonKey && featureProps[selectedGeoJsonKey] !== undefined) {
          finalValue = String(featureProps[selectedGeoJsonKey]);
        }

        // SPECIES / SPEC / UNITS: ưu tiên mapping từ file, fallback dropdown
        if (formFieldName === "SPECIESID") finalValue = resolvedSpeciesId;
        if (formFieldName === "IDSPEC" || formFieldName === "SPEC_ID" || formFieldName === "spec_id") finalValue = resolvedSpecId;
        if (formFieldName === "MANAGEMENTUNITSID") finalValue = resolvedManagementUnitsId;
        if (formFieldName === "EXECUTIONUNITSID") finalValue = resolvedExecutionUnitsId;

        // Tự động gán tên cây nếu field đó là "Tên"
        if (schemaField.nameProperties === "Tên") {
          nameObject = finalValue;
        }
        return { ...schemaField, defalutValue: finalValue }
      })

      return {
        id: uuidv4(),
        nameObject: nameObject,
        idDirectory: idDirectory,
        projectId: projectId || null,
        roadId: roadId || null,
        area_code: area_code || null,
        catchment_zone: isDrainage ? (resolvedCatchmentZoneId || null) : null,
        drainage_subzone: isDrainage ? (resolvedDrainageSubzoneId || null) : null,
        species_id: resolvedSpeciesId || null,
        spec_id: resolvedSpecId || null,
        management_units_id: resolvedManagementUnitsId || null,
        execution_units_id: resolvedExecutionUnitsId || null,
        listProperties: mappedListProperties,
        geometry: feat.geometry || { type: "Point", coordinates: [0, 0] },
        object3D: null,
      }
    })


    try {
      await drainageApi.bulkCreateTrees(payloadsToUpload, infrastructureType)
      setSyncLogs(prev => [...prev, `✅ Đã upload thành công ${payloadsToUpload.length} đối tượng.`])
      toast.success(`✅ Đã upload thành công ${payloadsToUpload.length} đối tượng.`)
      if (onClose) onClose()
    } catch (error) {
      setSyncLogs(prev => [...prev, `❌ Lỗi upload: ${error}`])
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <Typography variant="h5" fontWeight={700}>📡 Upload dữ liệu </Typography>
      </div>

      {/* DROPDOWN CONTEXT */}
      <Card variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Dự án</InputLabel>
              <Select value={projectId} label="Project ID" onChange={(e) => setProjectId(e.target.value)}>
                <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                {options.projects.map(p => <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Tuyến đường</InputLabel>
              <Select value={roadId} label="Road ID" onChange={(e) => setRoadId(e.target.value)}>
                <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                {options.roads.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth>
              <InputLabel>Khu vực</InputLabel>
              <Select value={area_code} label="Region ID" onChange={(e) => setRegionId(e.target.value)}>
                <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                {options.regions.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          {isDrainage && (
            <>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Lưu vực</InputLabel>
                  <Select value={catchmentZoneId} label="Lưu vực" onChange={(e) => setCatchmentZoneId(e.target.value)}>
                    <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                    {filteredCatchmentZones.map((cz: any) => <MenuItem key={cz.id} value={cz.id}>{cz.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Tiểu vùng</InputLabel>
                  <Select value={drainageSubzoneId} label="Tiểu vùng" onChange={(e) => setDrainageSubzoneId(e.target.value)} disabled={!catchmentZoneId}>
                    <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                    {filteredDrainageSubzones.map((sz: any) => <MenuItem key={sz.id} value={sz.id}>{sz.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
            </>
          )}
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth error={!idDirectory}>
              <InputLabel>Lớp thoát nước (*)</InputLabel>
              <Select value={idDirectory} label="Directory ID (*)" onChange={(e) => setIdDirectory(e.target.value)}>
                <MenuItem value=""><em>-- Chọn lớp thoát nước --</em></MenuItem>
                {options.directories.map(d => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          {options.specs && options.specs.length > 0 && (
            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth>
                <InputLabel>Thông số kỹ thuật (Spec)</InputLabel>
                <Select value={specId} label="Thông số kỹ thuật (Spec)" onChange={(e) => setSpecId(e.target.value)}>
                  <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                  {options.specs.map(s => <MenuItem key={s.name} value={s.name}>{s.spec_name || s.spec_code || s.name}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
        {!idDirectory && (
          <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
            ⚠️ Bạn bắt buộc phải chọn "Lớp thoát nước" để kích hoạt chức năng upload và ánh xạ.
          </Typography>
        )}
      </Card>

      {/* COMPONENT UPLOAD BỊ KHÓA NẾU CHƯA CÓ idDirectory */}
      {idDirectory && localSchema && (
        <Box display="flex" justifyContent="flex-end" mb={1}>
          <Button
            size="small"
            variant="text"
            startIcon={<span>📥</span>}
            onClick={handleDownloadTemplate}
          >
            Tải file mẫu Excel
          </Button>
        </Box>
      )}
      <GeoJsonUploader
        onFileLoaded={handleDataLoaded}
        currentFileName={fileName}
        disabled={!idDirectory || isUploading}
      />

      {/* FORM ÁNH XẠ */}
      {features.length > 0 && localSchema && (
        <Card sx={{ p: 4, mt: 4, bgcolor: 'background.paper' }} variant="outlined">
          <Typography variant="h6" mb={1} color="primary">🔀 Ánh xạ thuộc tính ({features.length} bản ghi tìm thấy)</Typography>
          <Typography variant="body2" mb={3} color="text.secondary">
            Vui lòng chọn trường dữ liệu từ file upload tương ứng với Schema hệ thống.
          </Typography>

          {/* Dùng thủ thuật để chèn schema cục bộ vào DynamicForm mà không cần sửa Core */}
          <div className="dynamic-form-wrapper">
             <DynamicForm 
               onSubmit={handleExecuteSync}
               options={options} 
               isMappingMode={true}
               geoJsonProperties={geoJsonKeys}
               initialValues={localSchema.fields}
             />
          </div>
          
          <Box mt={3} display="flex" justifyContent="flex-end">
             <Button type="submit" form="tree-form" variant="contained" color="success" size="large" disabled={isUploading}>
                {isUploading ? "Đang xử lý..." : "Bắt đầu Upload"}
             </Button>
          </Box>
        </Card>
      )}
    </div>
  )
}