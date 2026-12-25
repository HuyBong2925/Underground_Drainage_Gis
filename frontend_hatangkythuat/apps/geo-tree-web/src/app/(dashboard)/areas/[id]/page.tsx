'use client';
import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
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
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { areaApi } from '@/lib/services/greenTreeApi';
import { AREA_TYPE_OPTIONS, getOptionLabel } from '@/utils/greenTreeOptions';
import type { Area } from '@/models/greenTree';

// Leaflet phải load client-side
const AreaDrawMap = dynamic(() => import('@/components/area/AreaDrawMap'), {
  ssr: false,
  loading: () => <Skeleton variant="rectangular" height={400} sx={{ borderRadius: 2 }} />,
});

export default function AreaDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const [data, setData] = useState<Area | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useEffect(() => {
    if (!id) return;
    areaApi.get(id).then(r => { setData(r); setValues(r as any); setLoading(false); }).catch(() => setLoading(false));
  }, [id]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleMapChange = useCallback((geoJsonStr: string, areaM2: number) => {
    setValues(p => ({ ...p, geo_json: geoJsonStr, area_m2: areaM2 }));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await areaApi.update(id, { ...values , app_name: process.env.NEXT_PUBLIC_APP_NAME } as any);
      setData(updated); setValues(updated as any); setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await areaApi.delete(id);
      router.push('/areas');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={300} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy khu vực.</Alert></Box>;

  const displayAreaM2 = data.area_m2 || 0;

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/areas')}>Danh mục khu vực</Link>
            <Typography color="text.primary">{data.area_name || data.name}</Typography>
          </Breadcrumbs>
        </Box>
        <Box display="flex" gap={1}>
          {editing ? (
            <>
              <Button variant="outlined" onClick={() => { setEditing(false); setValues(data as any); }}>Hủy</Button>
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

      {/* Thông tin cơ bản */}
      <Card sx={{ mb: 3 }}>
        <CardHeader title="Thông tin khu vực" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Mã khu vực" value={values.area_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Tên khu vực" value={values.area_name || ''} onChange={e => set('area_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth select label="Loại khu vực" value={values.area_type || ''} onChange={e => set('area_type', e.target.value)}>
                <MenuItem value=""><em>-- Chọn --</em></MenuItem>
                {AREA_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={6} display="flex" alignItems="center">
                <FormControlLabel
                  control={
                    <Switch
                      checked={values.is_active !== false}
                      onChange={e => set('is_active', e.target.checked)}
                      color="success"
                    />
                  }
                  label={values.is_active !== false ? 'Đang hoạt động' : 'Ngưng hoạt động'}
                />
              </Grid>
              {/* <Grid item xs={12} sm={6}><TextField fullWidth label="Phường / Xã" value={values.ward_name || ''} onChange={e => set('ward_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth label="Tỉnh / Thành phố" value={values.province_name || ''} onChange={e => set('province_name', e.target.value)} /></Grid> */}
              <Grid item xs={12}><TextField fullWidth multiline rows={3} label="Mô tả" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              {([
                ['Mã khu vực', data.area_code],
                ['Tên khu vực', data.area_name],
                ['Loại khu vực', getOptionLabel(AREA_TYPE_OPTIONS, data.area_type || '')],
                // ['Phường / Xã', data.ward_name],
                // ['Tỉnh / Thành phố', data.province_name],
              ] as [string, any][]).map(([label, value]) => (
                <Grid item xs={12} sm={6} key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '— Chưa cập nhật'}</Typography>
                </Grid>
              ))}
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Trạng thái</Typography>
                <Box mt={0.5}>
                  <Chip
                    size="small"
                    label={data.is_active === false ? 'Ngưng hoạt động' : 'Đang hoạt động'}
                    color={data.is_active === false ? 'default' : 'success'}
                  />
                </Box>
              </Grid>
              {displayAreaM2 > 0 && (
                <Grid item xs={12} sm={6}>
                  <Typography variant="caption" color="text.secondary">Diện tích</Typography>
                  <Typography variant="body2" fontWeight={500}>
                    {displayAreaM2 >= 10000 ? (displayAreaM2 / 10000).toFixed(2) + ' ha' : displayAreaM2.toLocaleString('vi-VN') + ' m²'}
                  </Typography>
                </Grid>
              )}
              {data.description && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">Mô tả</Typography>
                  <Typography variant="body2">{data.description}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* Bản đồ ranh giới */}
      <Card sx={{ mb: 3 }}>
        <CardHeader
          title="Ranh giới khu vực trên bản đồ"
          subheader={editing ? 'Vẽ lại polygon để cập nhật ranh giới' : undefined}
          action={
            !editing && data.geo_json ? (
              <Chip size="small" label="Có ranh giới" color="success" variant="outlined" />
            ) : !editing && !data.geo_json ? (
              <Chip size="small" label="Chưa có ranh giới" color="default" variant="outlined" />
            ) : null
          }
        />
        <Divider />
        <CardContent>
          {editing ? (
            <AreaDrawMap
              key={`edit-${id}`}
              initialGeoJson={values.geo_json || data.geo_json}
              onChange={handleMapChange}
              height="450px"
            />
          ) : (
            <AreaDrawMap
              key={`view-${id}`}
              initialGeoJson={data.geo_json}
              onChange={() => {}}
              height="400px"
              readOnly
            />
          )}
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa khu vực &quot;{data.area_name}&quot;?</DialogContentText></DialogContent>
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
