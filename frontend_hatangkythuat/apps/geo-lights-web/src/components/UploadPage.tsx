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
import GeoJsonUploader from '@/components/GeoJsonUploader'
import DynamicForm from '@/components/DynamicForm'
import { normalizeToGeoJSON } from '@/utils/geoJsonNormalizer'
import { api } from '@/lib/services/api' 
import { toast } from 'react-toastify'

interface UploadPageProps {
  onClose?: () => void;
  options: {
    projects: any[];
    roads: any[];
    regions: any[];
    directories: any[];
    species: any[];
    managementUnits: any[];
    executionUnits: any[];
  }
}

export default function UploadPage({ onClose, options }: UploadPageProps) {
  const [features, setFeatures] = useState<GeoJSON.Feature[]>([])
  const [fileName, setFileName] = useState('')
  const [isUploading, setIsUploading] = useState(false)
  const [syncLogs, setSyncLogs] = useState<any[]>([])

  // State lưu các giá trị context
  const [projectId, setProjectId] = useState<string>('')
  const [roadId, setRoadId] = useState<string>('')
  const [area_code, setRegionId] = useState<string>('')
  const [idDirectory, setIdDirectory] = useState<string>('')
  const [speciesId, setSpeciesId] = useState<string>('')
  const [managementUnitsId, setManagementUnitsId] = useState<string>('')
  const [executionUnitsId, setExecutionUnitsId] = useState<string>('')

  // Schema fetch riêng cho trang này dựa trên idDirectory
  const [localSchema, setLocalSchema] = useState<any>(null)

  // Tự động fetch schema khi user chọn Directory
  useEffect(() => {
    if (idDirectory) {
      api.getSchema(idDirectory)
        .then(schema => setLocalSchema(schema))
        .catch(err => console.error("Lỗi fetch schema:", err))
    } else {
      setLocalSchema(null)
      // Reset data nếu bỏ chọn directory
      setFeatures([])
      setFileName('')
    }
  }, [idDirectory])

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

    const storeSchemaTemplate = JSON.parse(localStorage.getItem(`schema_${idDirectory}`) || '[]')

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
      const resolvedManagementUnitsId = getMappedOrDropdown('MANAGEMENTUNITSID', managementUnitsId);
      const resolvedExecutionUnitsId  = getMappedOrDropdown('EXECUTIONUNITSID', executionUnitsId);

      const mappedListProperties = storeSchemaTemplate.map((schemaField: any) => {
        const formFieldName = schemaField.codeProperties || schemaField.name;
        const selectedGeoJsonKey = mappingData[formFieldName];
        
        let finalValue = schemaField.defalutValue;
        
        // LẤY DỮ LIỆU TỪ FILE UPLOAD (Nếu user có chọn map và dữ liệu tồn tại)
        if (selectedGeoJsonKey && featureProps[selectedGeoJsonKey] !== undefined) {
          finalValue = String(featureProps[selectedGeoJsonKey]);
        }

        // TỰ ĐỘNG GHI ĐÈ CÁC TRƯỜNG CONTEXT CỐ ĐỊNH (dropdown luôn thắng)
        if (formFieldName === "IDPROJECT" || formFieldName === "projectId") finalValue = String(projectId || "");
        if (formFieldName === "IDROAD" || formFieldName === "roadId") finalValue = String(roadId || "");
        if (formFieldName === "IDREGION" || formFieldName === "IDAREA" || formFieldName === "area_code") finalValue = String(area_code || "");

        // SPECIES / UNITS: ưu tiên mapping từ file, fallback dropdown
        if (formFieldName === "SPECIESID") finalValue = resolvedSpeciesId;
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
        species_id: resolvedSpeciesId || null,
        management_units_id: resolvedManagementUnitsId || null,
        execution_units_id: resolvedExecutionUnitsId || null,
        listProperties: mappedListProperties,
        geometry: feat.geometry || { type: "Point", coordinates: [0, 0] },
        object3D: null,
      }
    })

    console.log("Payload Chuẩn bị bắn lên Server:", payloadsToUpload)

    try {
      await api.bulkCreateTrees(payloadsToUpload) 
      setSyncLogs(prev => [...prev, `✅ Đã upload thành công ${payloadsToUpload.length} đối tượng.`])
      //alert("Đồng bộ lên Database thành công!")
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
      <Card variant="outlined" sx={{ p: 2, bgcolor: '#fafafa' }}>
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
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth error={!idDirectory}>
              <InputLabel>Lớp đèn đường (*)</InputLabel>
              <Select value={idDirectory} label="Directory ID (*)" onChange={(e) => setIdDirectory(e.target.value)}>
                <MenuItem value=""><em>-- Chọn lớp đèn đường --</em></MenuItem>
                {options.directories.map(d => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
        {!idDirectory && (
          <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
            ⚠️ Bạn bắt buộc phải chọn "Lớp đèn đường" để kích hoạt chức năng upload và ánh xạ.
          </Typography>
        )}
      </Card>

      {/* COMPONENT UPLOAD BỊ KHÓA NẾU CHƯA CÓ idDirectory */}
      <GeoJsonUploader 
        onFileLoaded={handleDataLoaded} 
        currentFileName={fileName} 
        disabled={!idDirectory || isUploading} 
      />

      {/* FORM ÁNH XẠ */}
      {features.length > 0 && localSchema && (
        <Card sx={{ p: 4, mt: 4, bgcolor: '#fff' }} variant="outlined">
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