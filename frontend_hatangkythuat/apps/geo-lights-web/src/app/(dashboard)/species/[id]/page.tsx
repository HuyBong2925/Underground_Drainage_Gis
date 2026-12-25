'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import { speciesApi } from '@/lib/services/greenTreeApi';
import type { StreetlightType } from '@/models';
import Model3DViewerPanel from '@/components/green-tree/Model3DViewerPanel';

const LAMP_TYPE_OPTIONS = ['LED', 'HPS', 'MH', 'CFL', 'Other'];

function parse3DProperties(raw: unknown) {
  if (!raw) return { bearing: 0, scale: 1, height: 0 };
  try {
    const props = typeof raw === 'string' ? JSON.parse(raw) : raw as Record<string, number>;
    return {
      bearing: props.bearing ?? 0,
      scale: props.scale ?? 1,
      height: props.elevation ?? 0,
    };
  } catch {
    return { bearing: 0, scale: 1, height: 0 };
  }
}

export default function StreetlightTypeDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const [data, setData] = useState<StreetlightType | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [customModelUrl, setCustomModelUrl] = useState<string>('');
  const [default2dUrl, setDefault2dUrl] = useState<string>('');
  const [bearing3D, setBearing3D] = useState<number>(0);
  const [scale3D, setScale3D] = useState<number>(1);
  const [height3D, setHeight3D] = useState<number>(0);

  useEffect(() => {
    if (!id) return;
    speciesApi.get(id).then(r => {
      setData(r as unknown as StreetlightType);
      setValues(r as any);
      setCustomModelUrl((r as any).default_model_3d_url || '');
      setDefault2dUrl((r as any).default_2d || '');
      const props = parse3DProperties((r as any).default_3d_properties);
      setBearing3D(props.bearing);
      setScale3D(props.scale);
      setHeight3D(props.height);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await speciesApi.update(id, {
        ...values,
        default_3d_properties: JSON.stringify({ scale: scale3D, bearing: bearing3D, elevation: height3D }),
        default_model_3d_url: customModelUrl,
        default_2d: default2dUrl,
      });
      setData(updated as unknown as StreetlightType);
      setValues(updated as any);
      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await speciesApi.delete(id);
      router.push('/types');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={300} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy loại thiết bị.</Alert></Box>;

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/types')}>Danh mục loại thiết bị điện</Link>
            <Typography color="text.primary">{(data as any).type_name || data.name}</Typography>
          </Breadcrumbs>
        </Box>
        <Box display="flex" gap={1}>
          {editing ? (
            <>
              <Button variant="outlined" onClick={() => {
                setEditing(false);
                setValues(data as any);
                setCustomModelUrl((data as any).default_model_3d_url || '');
                setDefault2dUrl((data as any).default_2d || '');
                const props = parse3DProperties((data as any).default_3d_properties);
                setBearing3D(props.bearing);
                setScale3D(props.scale);
                setHeight3D(props.height);
              }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )}
        </Box>
      </Box>
      <Card>
        <CardHeader title="Thông tin loại thiết bị điện" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Mã loại" value={values.type_code || ''} onChange={e => set('type_code', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Tên loại đèn" value={values.type_name || ''} onChange={e => set('type_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Danh mục chiếu sáng" value={values.lighting_category || ''} onChange={e => set('lighting_category', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Loại bóng đèn" value={values.lamp_type || ''} onChange={e => set('lamp_type', e.target.value)}>
                  {LAMP_TYPE_OPTIONS.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Công suất (W)" value={values.wattage || ''} onChange={e => set('wattage', parseFloat(e.target.value) || '')} inputProps={{ step: 1, min: 0 }} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Chiều cao cột (m)" value={values.pole_height || ''} onChange={e => set('pole_height', parseFloat(e.target.value) || '')} inputProps={{ step: 0.1, min: 0 }} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Quang thông (lm)" value={values.luminous_flux || ''} onChange={e => set('luminous_flux', parseFloat(e.target.value) || '')} inputProps={{ step: 1, min: 0 }} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Nhiệt độ màu (K)" value={values.color_temperature || ''} onChange={e => set('color_temperature', parseInt(e.target.value, 10) || '')} inputProps={{ step: 100, min: 0 }} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Tuổi thọ TB (giờ)" value={values.average_lifespan || ''} onChange={e => set('average_lifespan', parseFloat(e.target.value) || '')} inputProps={{ step: 100, min: 0 }} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Mô tả" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Ghi chú vận hành/bảo trì" value={values.maintenance_notes || ''} onChange={e => set('maintenance_notes', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Ghi chú rủi ro" value={values.risk_notes || ''} onChange={e => set('risk_notes', e.target.value)} /></Grid>
              <Grid item xs={12}>
                <FormControlLabel
                  control={<Switch checked={!!values.is_active} onChange={e => set('is_active', e.target.checked ? 1 : 0)} />}
                  label="Đang hoạt động"
                />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              {([
                ['Mã loại', (data as any).type_code],
                ['Tên loại đèn', (data as any).type_name],
                ['Danh mục chiếu sáng', (data as any).lighting_category],
                ['Loại bóng đèn', (data as any).lamp_type],
                ['Công suất (W)', (data as any).wattage],
                ['Chiều cao cột (m)', (data as any).pole_height],
                ['Quang thông (lm)', (data as any).luminous_flux],
                ['Nhiệt độ màu (K)', (data as any).color_temperature],
                ['Tuổi thọ TB (giờ)', (data as any).average_lifespan],
              ] as [string, any][]).map(([label, value]) => (
                <Grid item xs={12} sm={6} key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value ?? '— Chưa cập nhật'}</Typography>
                </Grid>
              ))}
              {(data as any).description && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Mô tả</Typography><Typography variant="body2">{(data as any).description}</Typography></Grid>}
              {(data as any).maintenance_notes && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Ghi chú vận hành/bảo trì</Typography><Typography variant="body2">{(data as any).maintenance_notes}</Typography></Grid>}
              {(data as any).risk_notes && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Ghi chú rủi ro</Typography><Typography variant="body2">{(data as any).risk_notes}</Typography></Grid>}
              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary">Trạng thái</Typography>
                <Typography variant="body2" fontWeight={500} color={(data as any).is_active ? 'success.main' : 'text.disabled'}>{(data as any).is_active ? 'Đang hoạt động' : 'Ngưng hoạt động'}</Typography>
              </Grid>
            </Grid>
          )}
        </CardContent>
      </Card>

      <Card sx={{ mt: 3 }}>
        <CardHeader title="Mô hình 3D & Hình ảnh 2D" />
        <Divider />
        <CardContent>
          <Model3DViewerPanel
            modelUrl={editing ? customModelUrl : ((data as any).default_model_3d_url || '')}
            bearing={bearing3D}
            scale={scale3D}
            height={height3D}
            onBearingChange={editing ? setBearing3D : () => {}}
            onScaleChange={editing ? setScale3D : () => {}}
            onHeightChange={editing ? setHeight3D : () => {}}
            onModelUrlChange={editing ? setCustomModelUrl : () => {}}
            imageUrl={editing ? default2dUrl : ((data as any).default_2d || '')}
            onImageUrlChange={editing ? setDefault2dUrl : () => {}}
            readOnly={!editing}
          />
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa loại đèn &quot;{(data as any).type_name}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
