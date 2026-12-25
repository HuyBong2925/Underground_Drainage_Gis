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
import CategorySelect from '@/components/CategorySelect';
import type { GreenTreeSpecies } from '@/models/greenTree';
import Model3DViewerPanel from '@/components/green-tree/Model3DViewerPanel';

export default function SpeciesDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const [data, setData] = useState<GreenTreeSpecies | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // 3D / 2D upload states
  const [customModelUrl, setCustomModelUrl] = useState<string>('');
  const [default2dUrl, setDefault2dUrl] = useState<string>('');
  const [bearing3D, setBearing3D] = useState<number>(0);
  const [scale3D, setScale3D] = useState<number>(1);
  const [height3D, setHeight3D] = useState<number>(0);

  useEffect(() => {
    if (!id) return;
    speciesApi.get(id).then(r => {
      setData(r); setValues(r as any);
      setCustomModelUrl((r as any).default_model_3d_url || '');
      setDefault2dUrl((r as any).default_2d || '');
      if ((r as any).default_3d_properties) {
        try {
          const props = JSON.parse((r as any).default_3d_properties);
          setBearing3D(props.bearing ?? 0);
          setScale3D(props.scale ?? 1);
          setHeight3D(props.elevation ?? 0);
        } catch {}
      }
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const default3dProperties = JSON.stringify({ scale: scale3D, bearing: bearing3D, elevation: height3D });
      const updated = await speciesApi.update(id, {
        ...values,
        default_3d_properties: default3dProperties,
        default_model_3d_url: customModelUrl,
        default_2d: default2dUrl,
      });
      setData(updated); setValues(updated as any); setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await speciesApi.delete(id);
      router.push('/species');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={300} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy loại cây.</Alert></Box>;

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/species')}>Danh mục loại cây</Link>
            <Typography color="text.primary">{data.species_name || data.name}</Typography>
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
            if ((data as any).default_3d_properties) {
              try {
                const props = JSON.parse((data as any).default_3d_properties);
                setBearing3D(props.bearing ?? 0);
                setScale3D(props.scale ?? 1);
                setHeight3D(props.elevation ?? 0);
              } catch {}
            }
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
        <CardHeader title="Thông tin loại cây" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Mã loài" value={values.species_code || ''} onChange={e => set('species_code', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Tên loại cây" value={values.species_name || ''} onChange={e => set('species_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><CategorySelect doctype="Tree Group" labelField="tree_group_name" label="Nhóm cây" value={values.tree_group || ''} onChange={v => set('tree_group', v)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Tên khoa học" value={values.scientific_name || ''} onChange={e => set('scientific_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Chiều cao TB (m)" value={values.average_height || ''} onChange={e => set('average_height', parseFloat(e.target.value) || '')} inputProps={{ step: 0.1, min: 0 }} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth type="number" label="Đường kính tán TB (m)" value={values.average_canopy_diameter || ''} onChange={e => set('average_canopy_diameter', parseFloat(e.target.value) || '')} inputProps={{ step: 0.1, min: 0 }} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Đặc điểm sinh trưởng" value={values.growth_characteristics || ''} onChange={e => set('growth_characteristics', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Đặc điểm rễ" value={values.root_characteristics || ''} onChange={e => set('root_characteristics', e.target.value)} /></Grid>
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
                ['Mã loài', data.species_code],
                ['Tên loại cây', data.species_name],
                ['Nhóm cây', data.tree_group],
                ['Tên khoa học', data.scientific_name],
                ['Chiều cao TB (m)', data.average_height],
                ['Đường kính tán TB (m)', data.average_canopy_diameter],
              ] as [string, any][]).map(([label, value]) => (
                <Grid item xs={12} sm={6} key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value ?? '— Chưa cập nhật'}</Typography>
                </Grid>
              ))}
              {data.growth_characteristics && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Đặc điểm sinh trưởng</Typography><Typography variant="body2">{data.growth_characteristics}</Typography></Grid>}
              {data.root_characteristics && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Đặc điểm rễ</Typography><Typography variant="body2">{data.root_characteristics}</Typography></Grid>}
              {data.risk_notes && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Ghi chú rủi ro</Typography><Typography variant="body2">{data.risk_notes}</Typography></Grid>}
              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary">Trạng thái</Typography>
                <Typography variant="body2" fontWeight={500} color={data.is_active ? 'success.main' : 'text.disabled'}>{data.is_active ? 'Đang hoạt động' : 'Ngưng hoạt động'}</Typography>
              </Grid>
            </Grid>
          )}
        </CardContent>
      </Card>
      {/* 3D Model & 2D Image Section — always visible, controls active in edit mode */}
      <Card sx={{ mt: 3 }}>
        <CardHeader title="Mô hình 3D & Hình ảnh 2D" />
        <Divider />
        <CardContent>
          {editing ? (
            <Model3DViewerPanel
              modelUrl={customModelUrl}
              bearing={bearing3D}
              scale={scale3D}
              height={height3D}
              onBearingChange={setBearing3D}
              onScaleChange={setScale3D}
              onHeightChange={setHeight3D}
              onModelUrlChange={(url) => setCustomModelUrl(url)}
              imageUrl={default2dUrl}
              onImageUrlChange={(url) => setDefault2dUrl(url)}
            />
          ) : (
            <Model3DViewerPanel
              modelUrl={(data as any).default_model_3d_url || ''}
              bearing={bearing3D}
              scale={scale3D}
              height={height3D}
              onBearingChange={() => {}}
              onScaleChange={() => {}}
              onHeightChange={() => {}}
              onModelUrlChange={() => {}}
              imageUrl={(data as any).default_2d || ''}
              onImageUrlChange={() => {}}
              readOnly
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa loại cây &quot;{data.species_name}&quot;?</DialogContentText></DialogContent>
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
