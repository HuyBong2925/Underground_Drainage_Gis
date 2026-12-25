'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import Switch from '@mui/material/Switch';
import { DRAIN_CONDITION_LEVEL_OPTIONS, URGENCY_LEVEL_OPTIONS, BLOCKAGE_TYPE_OPTIONS } from '@/utils/undergroundOptions';
import CategorySelect from '@/components/CategorySelect';
import UndergroundAssetInspectionSelect from '@/components/UndergroundAssetInspectionSelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { undergroundInspectionApi, undergroundIncidentApi } from '@/lib/services/drainageApi';
import { generateCode } from '@/utils/undergroundOptions';
import { useUser } from '@/lib/store/UserContext';
import CircularProgress from '@mui/material/CircularProgress';
import dynamic from 'next/dynamic';

const AssetSelectionMap = dynamic(
  () => import('@/components/maps/AssetSelectionMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

function mapConditionToIncidentLevel(condition: string, urgency: string): string {
  if (condition === 'Emergency' || urgency === 'Khẩn cấp') return 'Emergency';
  if (['Severely Blocked', 'Structurally Damaged'].includes(condition)) return 'High';
  return 'Normal';
}

function mapConditionToDefect(condition: string): string {
  if (['Needs Cleaning', 'Partially Blocked', 'Severely Blocked'].includes(condition)) return 'Tắc nghẽn';
  if (condition === 'Structurally Damaged') return 'Hư hỏng kết cấu';
  return 'Khác';
}

const getCodePrefix = (type: string) => {
  if (type === 'WATER_SUPPLY') return 'KT-CN';
  if (type === 'ELECTRIC_CABLE') return 'KT-CD';
  if (type === 'TELECOM_CABLE') return 'KT-CVT';
  return 'KT-TN';
}

export default function DrainageInspectionCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEmbedded = searchParams.get('embedded') === '1';
  const { roles } = useUser();

  const exitPage = (type: 'saved' | 'cancelled') => {
    if (isEmbedded && typeof window !== 'undefined') {
      window.parent.postMessage({ type: `inspection-${type}` }, '*');
    } else {
      router.push('/inspections');
    }
  };

  const [values, setValues] = useState<Record<string, any>>({
    inspection_code: generateCode('KT-TN'),
    inspection_date: new Date().toISOString().slice(0, 16),
    condition_level: '',
    status: 'New',
    infrastructure_type: 'DRAINAGE',
    generate_incident: false,
  });
  const [saving, setSaving] = useState(false);
  const [inspectionImages, setInspectionImages] = useState<InspectionImageRow[]>([]);
  const [selectedAssets, setSelectedAssets] = useState<any[]>([]);
  const [mapOpen, setMapOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // Load pre-selected asset from URL parameters
  useEffect(() => {
    const assetId = searchParams.get('drainageAsset') || searchParams.get('waterSupplyAsset') || searchParams.get('assetId') || searchParams.get('drainage_asset') || searchParams.get('water_supply_asset');
    if (assetId) {
      const fetchAsset = async () => {
        try {
          const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/api/frappe/resource/Underground Asset/${encodeURIComponent(assetId)}`);
          if (res.ok) {
            const json = await res.json();
            const asset = json.data;
            if (asset) {
              setSelectedAssets([asset]);
              const type = asset.infrastructure_type || 'DRAINAGE';
              const codePrefix = type === 'WATER_SUPPLY' ? 'KT-CN' : type === 'ELECTRIC_CABLE' ? 'KT-CD' : type === 'TELECOM_CABLE' ? 'KT-VT' : 'KT-TN';
              setValues(p => ({
                ...p,
                infrastructure_type: type,
                inspection_code: generateCode(codePrefix),
              }));
            }
          }
        } catch (e) {
          console.error('Failed to load pre-selected asset details:', e);
        }
      };
      fetchAsset();
    }
  }, [searchParams]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const showDrainageOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Drainage') || role.startsWith('Underground'));

  const showWaterOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Water Supply'));

  const showElectricOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Electric Cable'));

  const showTelecomOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Telecom Cable'));

  const permittedOptions = useMemo(() => {
    const list = [];
    if (showDrainageOptions) list.push({ value: 'DRAINAGE', label: 'Thoát nước' });
    if (showWaterOptions) list.push({ value: 'WATER_SUPPLY', label: 'Cấp nước' });
    if (showElectricOptions) list.push({ value: 'ELECTRIC_CABLE', label: 'Cáp điện ngầm' });
    if (showTelecomOptions) list.push({ value: 'TELECOM_CABLE', label: 'Cáp viễn thông' });
    return list;
  }, [showDrainageOptions, showWaterOptions, showElectricOptions, showTelecomOptions]);

  useEffect(() => {
    if (roles && roles.length > 0) {
      if (permittedOptions.length === 1) {
        const type = permittedOptions[0].value;
        setValues(p => ({
          ...p,
          infrastructure_type: type,
          inspection_code: generateCode(getCodePrefix(type)),
        }));
      }
    }
  }, [roles, permittedOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAssets.length === 0) {
      setToast({
        open: true,
        message: values.infrastructure_type === 'WATER_SUPPLY'
          ? 'Vui lòng chọn ít nhất một đối tượng cấp nước để kiểm tra'
          : values.infrastructure_type === 'ELECTRIC_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp điện để kiểm tra'
          : values.infrastructure_type === 'TELECOM_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp viễn thông để kiểm tra'
          : 'Vui lòng chọn ít nhất một đối tượng thoát nước để kiểm tra',
        severity: 'error'
      });
      return;
    }
    if (!values.condition_level) {
      setToast({ open: true, message: 'Vui lòng chọn Tình trạng công trình', severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const firstAsset = selectedAssets[0];
      const basePayload: Record<string, any> = {
        inspection_code: values.inspection_code,
        inspection_date: values.inspection_date,
        condition_level: values.condition_level,
        urgency_level: values.urgency_level,
        status: values.status,
        inspection_type: values.inspection_type,
        inspection_unit: values.inspection_unit,
        inspector_name: values.inspector_name,
        catchment_zone: values.catchment_zone || firstAsset?.catchment_zone || '',
        subzone: values.subzone || firstAsset?.drainage_subzone || '',
        description: values.description,
        next_inspection_date: values.next_inspection_date,
        infrastructure_type: values.infrastructure_type || 'DRAINAGE',
        inspection_images: inspectionImages,
      };

      if (values.infrastructure_type === 'WATER_SUPPLY') {
        basePayload.inspection_details = JSON.stringify({
          pipe_pressure_bar: values.pipe_pressure_bar ? Number(values.pipe_pressure_bar) : null,
          water_flow_m3h: values.water_flow_m3h ? Number(values.water_flow_m3h) : null,
          turbidity_ntu: values.turbidity_ntu ? Number(values.turbidity_ntu) : null,
          chlorine_residual_mg_l: values.chlorine_residual_mg_l ? Number(values.chlorine_residual_mg_l) : null,
          ph_level: values.ph_level ? Number(values.ph_level) : null,
          leakage_detected: !!values.leakage_detected,
          valve_operation_status: values.valve_operation_status || null,
        });
        basePayload.asset_list = selectedAssets.map(asset => ({
          asset: asset.name,
          asset_subtype: asset.asset_subtype || '',
        }));
      } else if (values.infrastructure_type === 'ELECTRIC_CABLE') {
        basePayload.inspection_details = JSON.stringify({
          insulation_resistance_mohm: values.insulation_resistance_mohm ? Number(values.insulation_resistance_mohm) : null,
          load_current_a: values.load_current_a ? Number(values.load_current_a) : null,
          cable_temperature_c: values.cable_temperature_c ? Number(values.cable_temperature_c) : null,
          cabinet_condition: values.cabinet_condition || null,
        });
        basePayload.asset_list = selectedAssets.map(asset => ({
          asset: asset.name,
          asset_subtype: asset.asset_subtype || '',
        }));
      } else if (values.infrastructure_type === 'TELECOM_CABLE') {
        basePayload.inspection_details = JSON.stringify({
          optical_loss_db: values.optical_loss_db ? Number(values.optical_loss_db) : null,
          splice_box_status: values.splice_box_status || null,
          available_ports: values.available_ports ? Number(values.available_ports) : null,
        });
        basePayload.asset_list = selectedAssets.map(asset => ({
          asset: asset.name,
          asset_subtype: asset.asset_subtype || '',
        }));
      } else {
        basePayload.blockage_type = values.blockage_type || null;
        basePayload.blockage_percent = values.blockage_percent ? Number(values.blockage_percent) : null;
        basePayload.sediment_depth_cm = values.sediment_depth_cm ? Number(values.sediment_depth_cm) : null;
        basePayload.sediment_fill_percent = values.sediment_fill_percent ? Number(values.sediment_fill_percent) : null;
        basePayload.flow_velocity_ms = values.flow_velocity_ms ? Number(values.flow_velocity_ms) : null;
        basePayload.measured_flow_m3s = values.measured_flow_m3s ? Number(values.measured_flow_m3s) : null;
        basePayload.water_level_m = values.water_level_m ? Number(values.water_level_m) : null;
        basePayload.rainfall_prior_24h_mm = values.rainfall_prior_24h_mm ? Number(values.rainfall_prior_24h_mm) : null;
        basePayload.pipe_condition = values.pipe_condition || null;
        basePayload.joint_condition = values.joint_condition || null;
        basePayload.cover_condition = values.cover_condition || null;
        basePayload.inlet_condition = values.inlet_condition || null;
        basePayload.erosion_condition = values.erosion_condition || null;

        basePayload.asset_list = selectedAssets.map(asset => ({
          asset: asset.name,
          asset_subtype: asset.asset_subtype || '',
        }));
      }

      const created = await undergroundInspectionApi.create(basePayload) as any;

      if (values.generate_incident) {
        try {
          const scPayload: Record<string, any> = {
            incident_code: 'SC-' + values.inspection_code,
            incident_datetime: values.inspection_date,
            incident_source: 'Field Inspection',
            incident_level: mapConditionToIncidentLevel(values.condition_level, values.urgency_level),
            incident_type: values.blockage_type || values.recommended_action || 'Other',
            affected_subzone: values.subzone || firstAsset?.drainage_subzone || '',
            affected_catchment: values.catchment_zone || firstAsset?.catchment_zone || '',
            assigned_unit: values.inspection_unit || '',
            status: 'New',
            description: values.description || '',
            infrastructure_type: values.infrastructure_type || 'DRAINAGE',
          };

          if (values.infrastructure_type === 'WATER_SUPPLY') {
            scPayload.incident_details = JSON.stringify({
              leakage_level: values.condition_level === 'Emergency' ? 'HEAVY' : 'MEDIUM',
              pipe_diameter_dn: null,
            });
          } else if (values.infrastructure_type === 'ELECTRIC_CABLE') {
            scPayload.incident_details = JSON.stringify({
              power_cut: values.condition_level === 'Emergency',
            });
          } else if (values.infrastructure_type === 'TELECOM_CABLE') {
            scPayload.incident_details = JSON.stringify({
              service_disrupted: values.condition_level === 'Emergency',
            });
          }

          scPayload.asset_list = selectedAssets.map(asset => ({
            asset: asset.name,
            asset_subtype: asset.asset_subtype || '',
            defect_description: mapConditionToDefect(values.condition_level),
          }));
          await undergroundIncidentApi.create(scPayload);
        } catch (err) {
          console.error('Tạo sự cố tự động thất bại:', err);
        }
      }

      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      if (isEmbedded && typeof window !== 'undefined') {
        window.parent.postMessage({ type: 'inspection-saved' }, '*');
      } else {
        setTimeout(() => router.push('/inspections/' + encodeURIComponent(created.name || '')), 1000);
      }
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => exitPage('cancelled')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h5" fontWeight="600">Thêm phiếu kiểm tra mới</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => exitPage('cancelled')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Tạo phiếu kiểm tra'}</Button>
          </Box>
        </Box>
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={2}>
              {permittedOptions.length > 1 && (
                <Grid item xs={12} sm={4}>
                  <TextField
                    size="small"
                    fullWidth
                    select
                    label="Loại hạ tầng"
                    value={values.infrastructure_type || permittedOptions[0].value}
                    onChange={(e) => {
                      const newType = e.target.value;
                      setValues((p) => {
                        const next = {
                          ...p,
                          infrastructure_type: newType,
                          inspection_code: generateCode(getCodePrefix(newType)),
                        };
                        return next;
                      });
                      setSelectedAssets([]);
                    }}
                  >
                    {permittedOptions.map(opt => (
                      <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
              )}

              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã phiếu KT" value={values.inspection_code || ''} InputProps={{ readOnly: true }} required /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày kiểm tra" type="datetime-local" value={values.inspection_date || ''} onChange={e => set('inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} required /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Trạng thái xử lý" value="Mới tiếp nhận" InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Inspection Type" labelField="inspection_type" label="Loại kiểm tra" value={values.inspection_type || ''} onChange={v => set('inspection_type', v)} /></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Unit" labelField="unit_name" label="Đơn vị kiểm tra" value={values.inspection_unit || ''} onChange={v => set('inspection_unit', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Kiểm tra viên" value={values.inspector_name || ''} onChange={e => set('inspector_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth select required label="Tình trạng" value={values.condition_level || ''} onChange={e => set('condition_level', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{DRAIN_CONDITION_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth select label="Mức khẩn cấp" value={values.urgency_level || ''} onChange={e => set('urgency_level', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{URGENCY_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Maintenance Action" labelField="action_type_name" label="Đề xuất xử lý" value={values.recommended_action || ''} onChange={v => set('recommended_action', v)} /></Grid>
            </Grid>
          </CardContent>
        </Card>
        
        <Card sx={{ mb: 2 }}>
          <CardHeader
            title="Kết quả kiểm tra"
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }}
            sx={{ px: 2, py: 1.5 }}
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            {values.infrastructure_type === 'WATER_SUPPLY' && (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Áp suất đường ống (Bar)" type="number" value={values.pipe_pressure_bar || ''} onChange={e => set('pipe_pressure_bar', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Lưu lượng nước (m³/h)" type="number" value={values.water_flow_m3h || ''} onChange={e => set('water_flow_m3h', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ đục nước (NTU)" type="number" value={values.turbidity_ntu || ''} onChange={e => set('turbidity_ntu', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Clo dư (mg/l)" type="number" value={values.chlorine_residual_mg_l || ''} onChange={e => set('chlorine_residual_mg_l', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ pH" type="number" inputProps={{ min: 0, max: 14, step: 0.1 }} value={values.ph_level || ''} onChange={e => set('ph_level', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    size="small"
                    fullWidth
                    select
                    label="Hoạt động van"
                    value={values.valve_operation_status || ''}
                    onChange={e => set('valve_operation_status', e.target.value)}
                  >
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    <MenuItem value="Good">Tốt</MenuItem>
                    <MenuItem value="Stiff">Cứng/Kẹt nhẹ</MenuItem>
                    <MenuItem value="Leaking">Rò rỉ nước ở van</MenuItem>
                    <MenuItem value="Stuck">Kẹt hoàn toàn</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4} display="flex" alignItems="center">
                  <FormControlLabel control={<Switch size="small" checked={!!values.leakage_detected} onChange={e => set('leakage_detected', e.target.checked)} />} label="Phát hiện rò rỉ rác/nước" />
                </Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date || ''} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12}><TextField size="small" fullWidth multiline rows={3} label="Ghi chú" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              </Grid>
            )}

            {values.infrastructure_type === 'ELECTRIC_CABLE' && (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Điện trở cách điện (MΩ)" type="number" value={values.insulation_resistance_mohm || ''} onChange={e => set('insulation_resistance_mohm', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Dòng tải đo được (A)" type="number" value={values.load_current_a || ''} onChange={e => set('load_current_a', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Nhiệt độ cáp (°C)" type="number" value={values.cable_temperature_c || ''} onChange={e => set('cable_temperature_c', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    size="small"
                    fullWidth
                    select
                    label="Tình trạng vỏ/tủ điện"
                    value={values.cabinet_condition || ''}
                    onChange={e => set('cabinet_condition', e.target.value)}
                  >
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    <MenuItem value="Bình thường">Bình thường</MenuItem>
                    <MenuItem value="Rỉ sét">Rỉ sét</MenuItem>
                    <MenuItem value="Hở nắp">Hở nắp</MenuItem>
                    <MenuItem value="Có nước vạt vào">Có nước vạt vào</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date || ''} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12}><TextField size="small" fullWidth multiline rows={3} label="Ghi chú" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              </Grid>
            )}

            {values.infrastructure_type === 'TELECOM_CABLE' && (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Suy hao quang (dB)" type="number" value={values.optical_loss_db || ''} onChange={e => set('optical_loss_db', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Số cổng quang trống" type="number" value={values.available_ports || ''} onChange={e => set('available_ports', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField
                    size="small"
                    fullWidth
                    select
                    label="Tình trạng măng xông"
                    value={values.splice_box_status || ''}
                    onChange={e => set('splice_box_status', e.target.value)}
                  >
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    <MenuItem value="Bình thường">Bình thường</MenuItem>
                    <MenuItem value="Nứt/Vỡ">Nứt/Vỡ</MenuItem>
                    <MenuItem value="Ngập nước">Ngập nước</MenuItem>
                    <MenuItem value="Hở cáp">Hở cáp</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date || ''} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12}><TextField size="small" fullWidth multiline rows={3} label="Ghi chú" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              </Grid>
            )}

            {(!values.infrastructure_type || values.infrastructure_type === 'DRAINAGE') && (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth select label="Loại tắc nghẽn" value={values.blockage_type || ''} onChange={e => set('blockage_type', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{BLOCKAGE_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tỷ lệ tắc nghẽn (%)" type="number" inputProps={{ min: 0, max: 100 }} value={values.blockage_percent || ''} onChange={e => set('blockage_percent', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ sâu bùn cặn (cm)" type="number" inputProps={{ min: 0 }} value={values.sediment_depth_cm || ''} onChange={e => set('sediment_depth_cm', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tỷ lệ bùn lấp (%)" type="number" inputProps={{ min: 0, max: 100 }} value={values.sediment_fill_percent || ''} onChange={e => set('sediment_fill_percent', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Vận tốc dòng chảy (m/s)" type="number" value={values.flow_velocity_ms || ''} onChange={e => set('flow_velocity_ms', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Lưu lượng đo (m³/s)" type="number" value={values.measured_flow_m3s || ''} onChange={e => set('measured_flow_m3s', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mực nước (m)" type="number" value={values.water_level_m || ''} onChange={e => set('water_level_m', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mưa 24h trước (mm)" type="number" value={values.rainfall_prior_24h_mm || ''} onChange={e => set('rainfall_prior_24h_mm', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng thân cống" value={values.pipe_condition || ''} onChange={v => set('pipe_condition', v)} /></Grid>
                <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng mối nối" value={values.joint_condition || ''} onChange={v => set('joint_condition', v)} /></Grid>
                <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng nắp hố ga" value={values.cover_condition || ''} onChange={v => set('cover_condition', v)} /></Grid>
                <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng miệng thu" value={values.inlet_condition || ''} onChange={v => set('inlet_condition', v)} /></Grid>
                <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng xói mòn" value={values.erosion_condition || ''} onChange={v => set('erosion_condition', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date || ''} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12}><TextField size="small" fullWidth multiline rows={3} label="Ghi chú" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              </Grid>
            )}
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader
            title="Ảnh kiểm tra"
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }}
            sx={{ px: 2, py: 1.5 }}
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <MediaPickerMulti
              label="Hình ảnh kiểm tra"
              value={inspectionImages}
              onChange={setInspectionImages}
              accept={['image']}
              sourceDoctype="Underground Inspection"
            />
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader
            title="Tùy chọn"
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }}
            sx={{ px: 2, py: 1.5 }}
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormControlLabel control={<Checkbox checked={!!values.generate_incident} onChange={e => set('generate_incident', e.target.checked)} />} label="Tạo sự cố tự động" />
                {values.generate_incident && <Typography variant="caption" color="text.secondary" display="block" sx={{ ml: 4 }}>Sẽ tạo 1 sự cố cho {selectedAssets.length} đối tượng đã chọn</Typography>}
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader
            title={
              values.infrastructure_type === 'WATER_SUPPLY'
                ? 'Đối tượng cấp nước kiểm tra liên quan'
                : values.infrastructure_type === 'ELECTRIC_CABLE'
                ? 'Đối tượng cáp điện kiểm tra liên quan'
                : values.infrastructure_type === 'TELECOM_CABLE'
                ? 'Đối tượng cáp viễn thông kiểm tra liên quan'
                : 'Đối tượng thoát nước kiểm tra liên quan'
            }
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }}
            sx={{ px: 2, py: 1.5 }}
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Box mb={2}>
              <UndergroundAssetInspectionSelect
                infrastructureType={values.infrastructure_type || 'DRAINAGE'}
                value={selectedAssets}
                onChange={setSelectedAssets}
              />
            </Box>
            <Box display="flex" alignItems="center" gap={2} mt={2}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<i className="ri-map-pin-line" />}
                onClick={() => setMapOpen(true)}
              >
                Chọn trên bản đồ
              </Button>
              {selectedAssets.length > 0 && (
                <Typography variant="body2" color="text.secondary">
                  Đã chọn {selectedAssets.length} tài sản
                </Typography>
              )}
            </Box>
          </CardContent>
        </Card>
      </form>

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title="Chọn tài sản trên bản đồ"
        mode="select"
        count={selectedAssets.length}
        countLabel={`Đã chọn ${selectedAssets.length}`}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Xác nhận</Button>
        }
      >
        <AssetSelectionMap
          infrastructureType={values.infrastructure_type || 'DRAINAGE'}
          selectedAssets={selectedAssets}
          onChange={setSelectedAssets}
          height="100%"
        />
      </MapPickerDialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
