'use client';
import React, { useState, useMemo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import { drainageAssetSpecApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetSpecApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetSpecApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetSpecApi } from '@/lib/services/telecomCableApi';
import { DRAIN_ASSET_SUBTYPE_OPTIONS, WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS, ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS, TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS, TREATMENT_TECHNOLOGY_OPTIONS, DISCHARGE_STANDARD_OPTIONS, SLUDGE_TREATMENT_OPTIONS, AUTOMATION_LEVEL_OPTIONS, generateCode } from '@/utils/undergroundOptions';
import { getInfrastructureConfig } from '@/config/infrastructure';
import ColorPickerField from '@/components/ColorPickerField';
import Model3DViewerPanel from '@/components/green-tree/Model3DViewerPanel';

const RENDER_GEOMETRY_OPTIONS = ['Point', 'LineString', 'Polygon'];
const LINE_DASH_OPTIONS = ['solid', 'dashed', 'dotted'];

interface UIState {
  saving: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

const SPEC_PAGE_CONFIG: Record<string, { specApi: any; options: any; basePath: string; label: string }> = {
  ELECTRIC_CABLE: { specApi: electricCableAssetSpecApi, options: ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS, basePath: '/cable-asset-specs', label: 'cáp điện ngầm' },
  TELECOM_CABLE: { specApi: telecomCableAssetSpecApi, options: TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS, basePath: '/telecom-asset-specs', label: 'cáp viễn thông' },
};

export default function AssetSpecCreatePage() {
  const router = useRouter();
  const pathname = usePathname();
  const config = getInfrastructureConfig(pathname);
  const newTypeSpec = SPEC_PAGE_CONFIG[config.type];
  const isWaterSupply = !newTypeSpec && config.type === 'WATER_SUPPLY';
  const specApi = newTypeSpec ? newTypeSpec.specApi : isWaterSupply ? waterSupplyAssetSpecApi : drainageAssetSpecApi;
  const assetTypeOptions = newTypeSpec ? newTypeSpec.options : isWaterSupply ? WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS : DRAIN_ASSET_SUBTYPE_OPTIONS;
  const basePath = newTypeSpec ? newTypeSpec.basePath : isWaterSupply ? '/water-asset-specs' : '/asset-specs';
  const typeLabel = newTypeSpec ? newTypeSpec.label : isWaterSupply ? 'cấp nước' : 'thoát nước';

  const [values, setValues] = useState<Record<string, any>>({ is_active: true, spec_code: generateCode('SPEC') });

  const [uiState, setUiState] = useState<UIState>({
    saving: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { saving, toast } = uiState;
  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  const props3d = useMemo(() => {
    try {
      return JSON.parse(values.default_3d_properties || '{}');
    } catch {
      return {};
    }
  }, [values.default_3d_properties]);

  const set3d = (k: string, v: number) => {
    const next = { ...props3d, [k]: v };
    set('default_3d_properties', JSON.stringify(next));
  };

  const geomType = values.render_geometry_type || '';
  const isChannel = values.asset_subtype === 'Drainage Channel';
  const isTreatmentPlant = values.asset_subtype === 'Water Treatment Plant' || values.asset_subtype === 'Wastewater Treatment Station';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUi({ saving: true });
    try {
      const created = await specApi.create(values) as any;
      setUi({ toast: { open: true, message: 'Tạo thành công', severity: 'success' } });
      setTimeout(() => router.push(basePath + '/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) {
      setUi({ toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' } });
    } finally {
      setUi({ saving: false });
    }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push(basePath)}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h6" fontWeight="bold">Thêm thông số kỹ thuật {typeLabel} mới</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push(basePath)}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
          </Box>
        </Box>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Thông số kỹ thuật tài sản" />
          <Divider />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Mã thông số" value={values.spec_code || ''} InputProps={{ readOnly: true }} helperText="Mã tự động sinh" required /></Grid>
              <Grid item xs={12} sm={8}><TextField fullWidth size="small" label="Tên thông số" value={values.spec_name || ''} onChange={e => set('spec_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField select fullWidth size="small" label="Loại tài sản" value={values.asset_subtype || ''} onChange={e => set('asset_subtype', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{assetTypeOptions.map(o => <MenuItem key={o.value + '-' + o.label} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Nhà sản xuất" value={values.manufacturer || ''} onChange={e => set('manufacturer', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Tiêu chuẩn" value={values.standard_code || ''} onChange={e => set('standard_code', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Kích thước danh nghĩa" value={values.nominal_size || ''} onChange={e => set('nominal_size', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Công suất định mức" type="number" value={values.rated_capacity || ''} onChange={e => set('rated_capacity', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Tuổi thọ thiết kế (năm)" type="number" value={values.design_lifespan_years || ''} onChange={e => set('design_lifespan_years', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Đơn giá" type="number" value={values.unit_cost || ''} onChange={e => set('unit_cost', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><FormControlLabel control={<Switch size="small" checked={!!values.is_active} onChange={e => set('is_active', e.target.checked)} />} label="Đang hoạt động" /></Grid>
              <Grid item xs={12}><TextField fullWidth size="small" multiline rows={2} label="Ghi chú" value={values.notes || ''} onChange={e => set('notes', e.target.value)} /></Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Cấu hình Style bản đồ" />
          <Divider />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField select fullWidth size="small" label="Loại hình học" value={geomType} onChange={e => set('render_geometry_type', e.target.value)}>
                  <MenuItem value=""><em>Chọn</em></MenuItem>
                  {RENDER_GEOMETRY_OPTIONS.map(o => <MenuItem key={o} value={o}>{o}</MenuItem>)}
                </TextField>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {geomType === 'Point' && (
          <Card sx={{ mb: 2 }}>
            <CardHeader title="Biểu tượng 2D & Mô hình 3D (Point)" />
            <Divider />
            <CardContent>
              <Model3DViewerPanel
                modelUrl={values.default_model_3d_url || ''}
                bearing={props3d.bearing ?? 0}
                scale={props3d.scale ?? 1.0}
                height={props3d.height ?? 0}
                onBearingChange={v => set3d('bearing', v)}
                onScaleChange={v => set3d('scale', v)}
                onHeightChange={v => set3d('height', v)}
                onModelUrlChange={(url) => set('default_model_3d_url', url)}
                imageUrl={values.default_2d || ''}
                onImageUrlChange={(url) => set('default_2d', url)}
              />
            </CardContent>
          </Card>
        )}

        {geomType === 'LineString' && (
          <Card sx={{ mb: 2 }}>
            <CardHeader title="Style 2D — LineString" />
            <Divider />
            <CardContent>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu đường" value={values.line_color || '#0000FF'} onChange={v => set('line_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Độ rộng đường (px)" type="number" value={values.line_width || ''} onChange={e => set('line_width', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField select fullWidth label="Kiểu nét" value={values.line_dash || ''} onChange={e => set('line_dash', e.target.value)}>
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    {LINE_DASH_OPTIONS.map(o => <MenuItem key={o} value={o}>{o}</MenuItem>)}
                  </TextField>
                </Grid>
              </Grid>
            </CardContent>
            <Divider />

            {/* Mương/kênh: chỉ hiện Open Channel */}
            {isChannel ? (
              <>
                <CardHeader
                  title="3D Open Channel — Mương hở"
                  subheader="Tiết diện hình thang, lộ thiên trên mặt đất"
                />
                <CardContent>
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={4}><ColorPickerField label="Màu mương" value={values.channel_color || '#29B6F6'} onChange={v => set('channel_color', v)} /></Grid>
                    <Grid item xs={12} sm={4}><TextField fullWidth label="Chiều rộng đáy mương (m)" type="number" inputProps={{ min: 0.1, step: 0.1 }} value={values.channel_width_m || ''} onChange={e => set('channel_width_m', e.target.value)} helperText="Mặc định: 1.2 m" /></Grid>
                    <Grid item xs={12} sm={4}><TextField fullWidth label="Chiều sâu mương (m)" type="number" inputProps={{ min: 0.1, step: 0.1 }} value={values.channel_depth_m || ''} onChange={e => set('channel_depth_m', e.target.value)} helperText="Mặc định: 0.8 m" /></Grid>
                    <Grid item xs={12} sm={4}><TextField fullWidth label="Hệ số mái dốc (ngang:đứng)" type="number" inputProps={{ min: 0, step: 0.1 }} value={values.channel_slope || ''} onChange={e => set('channel_slope', e.target.value)} helperText="VD: 0.5 = mái 1:2. Mặc định: 0.5" /></Grid>
                  </Grid>
                </CardContent>
              </>
            ) : (
              <>
                <CardHeader title="3D Pipe — Cống ngầm" />
                <CardContent>
                  <Grid container spacing={2}>
                    <Grid item xs={12} sm={4}><TextField fullWidth label="Đường kính ống (m)" type="number" value={values.pipe_diameter_m || ''} onChange={e => set('pipe_diameter_m', e.target.value)} /></Grid>
                    <Grid item xs={12} sm={4}><TextField fullWidth label="Độ sâu mặc định (m)" type="number" value={values.default_depth_m || ''} onChange={e => set('default_depth_m', e.target.value)} /></Grid>
                    <Grid item xs={12} sm={4}><ColorPickerField label="Màu cống 3D" value={values.pipe_3d_color || '#808080'} onChange={v => set('pipe_3d_color', v)} /></Grid>
                    <Grid item xs={12} sm={4}><TextField fullWidth label="Độ trong suốt ống" type="number" inputProps={{ min: 0, max: 1, step: 0.1 }} value={values.pipe_3d_opacity ?? ''} onChange={e => set('pipe_3d_opacity', e.target.value)} /></Grid>
                  </Grid>
                </CardContent>
              </>
            )}
          </Card>
        )}

        {geomType === 'Polygon' && (
          <Card sx={{ mb: 2 }}>
            <CardHeader title="Style Polygon (Retention Pond)" />
            <Divider />
            <CardContent>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu nền polygon" value={values.polygon_fill_color || '#00FF00'} onChange={v => set('polygon_fill_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu viền polygon" value={values.polygon_stroke_color || '#000000'} onChange={v => set('polygon_stroke_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Độ trong suốt nền" type="number" inputProps={{ min: 0, max: 1, step: 0.1 }} value={values.polygon_fill_opacity ?? ''} onChange={e => set('polygon_fill_opacity', e.target.value)} /></Grid>
              </Grid>
            </CardContent>
          </Card>
        )}

        {isTreatmentPlant && (
          <Card sx={{ mb: 2 }}>
            <CardHeader
              title="Thông số nhà máy / trạm xử lý nước thải"
              subheader={values.asset_subtype === 'Water Treatment Plant' ? 'Nhà máy xử lý nước thải tập trung' : 'Trạm xử lý nước thải cục bộ / phân tán'}
            />
            <Divider />
            <CardContent>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Công suất xử lý (m³/ngày)" type="number" inputProps={{ min: 0, step: 1 }} value={values.treatment_capacity_m3d || ''} onChange={e => set('treatment_capacity_m3d', e.target.value)} helperText="VD: 5000 m³/ngày" /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField select fullWidth label="Công nghệ xử lý" value={values.treatment_technology || ''} onChange={e => set('treatment_technology', e.target.value)}>
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    {TREATMENT_TECHNOLOGY_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <TextField select fullWidth label="Tiêu chuẩn xả thải" value={values.discharge_standard || ''} onChange={e => set('discharge_standard', e.target.value)}>
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    {DISCHARGE_STANDARD_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Diện tích mặt bằng (m²)" type="number" inputProps={{ min: 0, step: 1 }} value={values.plant_area_m2 || ''} onChange={e => set('plant_area_m2', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Nguồn tiếp nhận" value={values.receiving_water_body || ''} onChange={e => set('receiving_water_body', e.target.value)} helperText="VD: Sông Hàn, Biển Đông" /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField select fullWidth label="Phương pháp xử lý bùn" value={values.sludge_treatment_method || ''} onChange={e => set('sludge_treatment_method', e.target.value)}>
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    {SLUDGE_TREATMENT_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Tiêu thụ điện (kWh/m³)" type="number" inputProps={{ min: 0, step: 0.01 }} value={values.power_consumption_kwh_m3 || ''} onChange={e => set('power_consumption_kwh_m3', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Hóa chất sử dụng" value={values.chemical_dosing || ''} onChange={e => set('chemical_dosing', e.target.value)} helperText="VD: PAC, Polymer, Chlorine" /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField select fullWidth label="Mức tự động hóa" value={values.automation_level || ''} onChange={e => set('automation_level', e.target.value)}>
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    {AUTOMATION_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}><FormControlLabel control={<Switch checked={!!values.scada_integrated} onChange={e => set('scada_integrated', e.target.checked)} />} label="Tích hợp SCADA" /></Grid>
              </Grid>
            </CardContent>
          </Card>
        )}

      </form>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setUi({ toast: { ...toast, open: false } })} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setUi({ toast: { ...toast, open: false } })} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
