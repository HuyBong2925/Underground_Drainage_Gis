'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams, usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import { drainageAssetSpecApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetSpecApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetSpecApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetSpecApi } from '@/lib/services/telecomCableApi';
import { DRAIN_ASSET_SUBTYPE_OPTIONS, WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS, ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS, TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS } from '@/utils/undergroundOptions';
import { getInfrastructureConfig } from '@/config/infrastructure';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import ColorPickerField from '@/components/ColorPickerField';
import Model3DViewerPanel from '@/components/green-tree/Model3DViewerPanel';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

const RENDER_GEOMETRY_OPTIONS = ['Point', 'LineString', 'Polygon'];
const LINE_DASH_OPTIONS = ['solid', 'dashed', 'dotted'];

interface UIState {
  saving: boolean;
  deleteOpen: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

const SPEC_PAGE_CONFIG: Record<string, { specApi: any; options: any; basePath: string; label: string }> = {
  ELECTRIC_CABLE: { specApi: electricCableAssetSpecApi, options: ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS, basePath: '/cable-asset-specs', label: 'cáp điện ngầm' },
  TELECOM_CABLE: { specApi: telecomCableAssetSpecApi, options: TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS, basePath: '/telecom-asset-specs', label: 'cáp viễn thông' },
};

export default function AssetSpecDetailPage() {
  const router = useRouter();
  const params = useParams();
  const pathname = usePathname();
  const config = getInfrastructureConfig(pathname);
  const newTypeSpec = SPEC_PAGE_CONFIG[config.type];
  const isWaterSupply = !newTypeSpec && config.type === 'WATER_SUPPLY';
  const specApi = newTypeSpec ? newTypeSpec.specApi : isWaterSupply ? waterSupplyAssetSpecApi : drainageAssetSpecApi;
  const assetTypeOptions = newTypeSpec ? newTypeSpec.options : isWaterSupply ? WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS : DRAIN_ASSET_SUBTYPE_OPTIONS;
  const basePath = newTypeSpec ? newTypeSpec.basePath : isWaterSupply ? '/water-asset-specs' : '/asset-specs';
  const typeLabel = newTypeSpec ? newTypeSpec.label : isWaterSupply ? 'cấp nước' : 'thoát nước';

  const id = decodeURIComponent((params?.id as string) || '');

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);
  const [values, setValues] = useState<Record<string, any>>({});

  const [uiState, setUiState] = useState<UIState>({
    saving: false,
    deleteOpen: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { saving, deleteOpen, toast } = uiState;

  useBreadcrumb(data?.spec_name || data?.spec_code || id);

  useEffect(() => {
    if (!id) return;
    specApi.get(id)
      .then((r: any) => {
        setData(r);
        setValues(r);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id, specApi]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  const props3d = useMemo(() => {
    try {
      const raw = editing ? values.default_3d_properties : data?.default_3d_properties;
      return typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
    } catch { return {}; }
  }, [editing, values.default_3d_properties, data?.default_3d_properties]);

  const set3d = (k: string, v: number) => {
    const next = { ...props3d, [k]: v };
    set('default_3d_properties', JSON.stringify(next));
  };

  const geomType = (editing ? values.render_geometry_type : data?.render_geometry_type) || '';
  const isChannel = ((editing ? values.asset_subtype : data?.asset_subtype) || '') === 'Drainage Channel';

  const handleSave = async () => {
    setUi({ saving: true });
    try {
      const updated = await specApi.update(id, values) as any;
      setData(updated);
      setValues(updated);
      setEditing(false);
      setUi({ toast: { open: true, message: 'Cập nhật thành công', severity: 'success' } });
    } catch (err: any) {
      setUi({ toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' } });
    } finally {
      setUi({ saving: false });
    }
  };

  const handleDelete = async () => {
    try {
      await specApi.delete(id);
      router.push(basePath);
    } catch (err: any) {
      setUi({
        toast: { open: true, message: err.message, severity: 'error' },
        deleteOpen: false
      });
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={300} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy thông số kỹ thuật.</Alert></Box>;

  const colorSwatch = (value?: string) => value ? (
    <Box display="flex" alignItems="center" gap={1}>
      <Box sx={{ width: 18, height: 18, borderRadius: 1, bgcolor: value, border: '1px solid #ccc' }} />
      <span>{value}</span>
    </Box>
  ) : undefined;

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.spec_name || data.spec_code || data.name}
        icon="ri-settings-3-line"
        actions={
          editing ? (
            <>
              <Button variant="outlined" onClick={() => { setEditing(false); setValues(data); }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" onClick={() => setUi({ deleteOpen: true })}>Xóa</Button>
            </>
          )
        }
      />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <DetailSection title="Thông số kỹ thuật tài sản" icon="ri-file-list-3-line">
          {editing ? (
            <Grid container spacing={2} mb={3}>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã thông số" value={values.spec_code || ''} InputProps={{ readOnly: true }} helperText="Mã không được thay đổi" /></Grid>
              <Grid item xs={12} sm={8}><TextField size="small" fullWidth label="Tên thông số" value={values.spec_name || ''} onChange={e => set('spec_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" select fullWidth label="Loại tài sản" value={values.asset_subtype || ''} onChange={e => set('asset_subtype', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{assetTypeOptions.map(o => <MenuItem key={o.value + '-' + o.label} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Nhà sản xuất" value={values.manufacturer || ''} onChange={e => set('manufacturer', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tiêu chuẩn" value={values.standard_code || ''} onChange={e => set('standard_code', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Kích thước danh nghĩa" value={values.nominal_size || ''} onChange={e => set('nominal_size', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Công suất định mức" type="number" value={values.rated_capacity || ''} onChange={e => set('rated_capacity', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tuổi thọ thiết kế (năm)" type="number" value={values.design_lifespan_years || ''} onChange={e => set('design_lifespan_years', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Đơn giá" type="number" value={values.unit_cost || ''} onChange={e => set('unit_cost', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4} display="flex" alignItems="center"><FormControlLabel control={<Switch size="small" checked={!!values.is_active} onChange={e => set('is_active', e.target.checked)} />} label="Đang hoạt động" sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={2} label="Ghi chú" value={values.notes || ''} onChange={e => set('notes', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã thông số', data.spec_code],
                ['Tên thông số', data.spec_name],
                ['Loại tài sản', assetTypeOptions.find(o => o.value === data.asset_subtype)?.label || data.asset_subtype],
                ['Nhà sản xuất', data.manufacturer],
                ['Tiêu chuẩn', data.standard_code],
                ['Kích thước danh nghĩa', data.nominal_size],
                ['Công suất định mức', data.rated_capacity],
                ['Tuổi thọ (năm)', data.design_lifespan_years],
                ['Đơn giá', data.unit_cost ? data.unit_cost.toLocaleString('vi-VN') + ' đ' : null],
                ['Đang hoạt động', data.is_active ? 'Có' : 'Không']
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              {data.notes && <DetailField fullWidth label="Ghi chú" value={data.notes} />}
            </Grid>
          )}
        </DetailSection>

        <DetailSection title="Cấu hình Style bản đồ" icon="ri-map-2-line">
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField select size="small" fullWidth label="Loại hình học" value={values.render_geometry_type || ''} onChange={e => set('render_geometry_type', e.target.value)}>
                  <MenuItem value=""><em>Chọn</em></MenuItem>
                  {RENDER_GEOMETRY_OPTIONS.map(o => <MenuItem key={o} value={o}>{o}</MenuItem>)}
                </TextField>
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              <DetailField label="Loại hình học" value={data?.render_geometry_type} />
            </Grid>
          )}
        </DetailSection>

        {geomType === 'Point' && (
          <DetailSection title="Biểu tượng 2D & Mô hình 3D (Point)" icon="ri-shape-2-line">
            <Model3DViewerPanel
              modelUrl={(editing ? values.default_model_3d_url : data?.default_model_3d_url) || ''}
              bearing={props3d.bearing ?? 0}
              scale={props3d.scale ?? 1}
              height={props3d.height ?? 0}
              onBearingChange={v => set3d('bearing', v)}
              onScaleChange={v => set3d('scale', v)}
              onHeightChange={v => set3d('height', v)}
              onModelUrlChange={(url) => set('default_model_3d_url', url)}
              imageUrl={(editing ? values.default_2d : data?.default_2d) || ''}
              onImageUrlChange={(url) => set('default_2d', url)}
              readOnly={!editing}
            />
          </DetailSection>
        )}

        {geomType === 'LineString' && (
          <DetailSection title="Style 2D — LineString" icon="ri-paint-brush-line">
            {editing ? (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu đường" value={values.line_color || '#0000FF'} onChange={v => set('line_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ rộng đường (px)" type="number" value={values.line_width || ''} onChange={e => set('line_width', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <TextField select size="small" fullWidth label="Kiểu nét" value={values.line_dash || ''} onChange={e => set('line_dash', e.target.value)}>
                    <MenuItem value=""><em>Chọn</em></MenuItem>
                    {LINE_DASH_OPTIONS.map(o => <MenuItem key={o} value={o}>{o}</MenuItem>)}
                  </TextField>
                </Grid>
              </Grid>
            ) : (
              <Grid container spacing={3}>
                <DetailField label="Màu đường" value={colorSwatch(data?.line_color || '#0000FF')} />
                <DetailField label="Độ rộng" value={data?.line_width != null ? `${data.line_width} px` : undefined} />
                <DetailField label="Kiểu nét" value={data?.line_dash} />
              </Grid>
            )}
          </DetailSection>
        )}

        {geomType === 'LineString' && isChannel && (
          <DetailSection title="3D Open Channel — Mương hở (Tiết diện hình thang, lộ thiên trên mặt đất)" icon="ri-water-flash-line">
            {editing ? (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu mương" value={values.channel_color || '#29B6F6'} onChange={v => set('channel_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Chiều rộng đáy mương (m)" type="number" inputProps={{ min: 0.1, step: 0.1 }} value={values.channel_width_m || ''} onChange={e => set('channel_width_m', e.target.value)} helperText="Mặc định: 1.2 m" /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Chiều sâu mương (m)" type="number" inputProps={{ min: 0.1, step: 0.1 }} value={values.channel_depth_m || ''} onChange={e => set('channel_depth_m', e.target.value)} helperText="Mặc định: 0.8 m" /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Hệ số mái dốc (ngang:đứng)" type="number" inputProps={{ min: 0, step: 0.1 }} value={values.channel_slope || ''} onChange={e => set('channel_slope', e.target.value)} helperText="VD: 0.5 = mái 1:2. Mặc định: 0.5" /></Grid>
              </Grid>
            ) : (
              <Grid container spacing={3}>
                <DetailField label="Màu mương" value={colorSwatch(data?.channel_color || '#29B6F6')} />
                <DetailField label="Rộng đáy mương" value={data?.channel_width_m ? `${data.channel_width_m} m` : undefined} />
                <DetailField label="Chiều sâu mương" value={data?.channel_depth_m ? `${data.channel_depth_m} m` : undefined} />
                <DetailField label="Hệ số mái dốc" value={data?.channel_slope} />
              </Grid>
            )}
          </DetailSection>
        )}

        {geomType === 'LineString' && !isChannel && (
          <DetailSection title="3D Pipe — Cống ngầm" icon="ri-pipe-line">
            {editing ? (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Đường kính ống (m)" type="number" value={values.pipe_diameter_m || ''} onChange={e => set('pipe_diameter_m', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ sâu mặc định (m)" type="number" value={values.default_depth_m || ''} onChange={e => set('default_depth_m', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu ống 3D" value={values.pipe_3d_color || '#808080'} onChange={v => set('pipe_3d_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ trong suốt ống" type="number" inputProps={{ min: 0, max: 1, step: 0.1 }} value={values.pipe_3d_opacity ?? ''} onChange={e => set('pipe_3d_opacity', e.target.value)} /></Grid>
              </Grid>
            ) : (
              <Grid container spacing={3}>
                <DetailField label="Đường kính ống" value={data?.pipe_diameter_m ? `${data.pipe_diameter_m} m` : undefined} />
                <DetailField label="Độ sâu mặc định" value={data?.default_depth_m ? `${data.default_depth_m} m` : undefined} />
                <DetailField label="Màu ống 3D" value={colorSwatch(data?.pipe_3d_color || '#808080')} />
                <DetailField label="Opacity" value={data?.pipe_3d_opacity} />
              </Grid>
            )}
          </DetailSection>
        )}

        {geomType === 'Polygon' && (
          <DetailSection title="Style Polygon (Retention Pond)" icon="ri-shape-line">
            {editing ? (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu nền polygon" value={values.polygon_fill_color || '#00FF00'} onChange={v => set('polygon_fill_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><ColorPickerField label="Màu viền polygon" value={values.polygon_stroke_color || '#000000'} onChange={v => set('polygon_stroke_color', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ trong suốt nền" type="number" inputProps={{ min: 0, max: 1, step: 0.1 }} value={values.polygon_fill_opacity ?? ''} onChange={e => set('polygon_fill_opacity', e.target.value)} /></Grid>
              </Grid>
            ) : (
              <Grid container spacing={3}>
                <DetailField label="Màu nền" value={colorSwatch(data?.polygon_fill_color || '#00FF00')} />
                <DetailField label="Màu viền" value={colorSwatch(data?.polygon_stroke_color || '#000000')} />
                <DetailField label="Opacity" value={data?.polygon_fill_opacity} />
              </Grid>
            )}
          </DetailSection>
        )}
      </Box>

      <Dialog open={deleteOpen} onClose={() => setUi({ deleteOpen: false })}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa thông số này?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setUi({ deleteOpen: false })}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setUi({ toast: { ...toast, open: false } })} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setUi({ toast: { ...toast, open: false } })} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
