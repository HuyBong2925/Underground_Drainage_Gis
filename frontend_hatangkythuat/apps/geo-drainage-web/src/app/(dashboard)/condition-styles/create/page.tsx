'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import ColorPickerField from '@/components/ColorPickerField';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import { drainageConditionStyleApi } from '@/lib/services/drainageApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

export default function ConditionStyleCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({ is_active: true, blink: false, z_index: 10 });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb('Thêm mới');

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await drainageConditionStyleApi.create(values) as any;
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      setTimeout(() => router.push('/condition-styles/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push('/condition-styles')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h6" fontWeight="bold">Thêm cấu hình kiểu hiển thị mới</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push('/condition-styles')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
          </Box>
        </Box>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Thông tin cơ bản" />
          <Divider />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <DrainageCategorySelect
                  doctype="Drain Condition Level"
                  labelField="condition_level_name"
                  label="Cấp tình trạng *"
                  size="small"
                  value={values.condition_level || ''}
                  onChange={v => set('condition_level', v)}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth size="small" label="Tên hiển thị" value={values.display_name || ''} onChange={e => set('display_name', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth size="small" label="Badge Text" value={values.badge_text || ''} onChange={e => set('badge_text', e.target.value)} helperText="Ví dụ: !, !!, !!!" />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth size="small" label="Z-Index" type="number" value={values.z_index ?? 10} onChange={e => set('z_index', Number(e.target.value))} helperText="Thứ tự hiển thị trên bản đồ" />
              </Grid>
              <Grid item xs={12} sm={2}>
                <FormControlLabel control={<Switch size="small" checked={!!values.blink} onChange={e => set('blink', e.target.checked)} />} label="Nhấp nháy" />
              </Grid>
              <Grid item xs={12} sm={2}>
                <FormControlLabel control={<Switch size="small" checked={!!values.is_active} onChange={e => set('is_active', e.target.checked)} />} label="Kích hoạt" />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Màu chung" subheader="Áp dụng cho tất cả loại hình học" />
          <Divider />
          <CardContent>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={3}>
                <ColorPickerField label="Màu chính" value={values.color || ''} onChange={v => set('color', v)} />
              </Grid>
              <Grid item xs={12} sm={3}>
                <ColorPickerField label="Màu đường / viền (Stroke)" value={values.line_color || ''} onChange={v => set('line_color', v)} />
              </Grid>
              <Grid item xs={12} sm={3}>
                <ColorPickerField label="Màu icon" value={values.icon_color || ''} onChange={v => set('icon_color', v)} />
              </Grid>
              <Grid item xs={12} sm={3}>
                <ColorPickerField label="Màu Badge" value={values.badge_color || ''} onChange={v => set('badge_color', v)} />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Màu đa giác (Polygon)" subheader="Ghi đè màu riêng cho hình học dạng vùng" />
          <Divider />
          <CardContent>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={4}>
                <ColorPickerField label="Màu nền (Polygon Fill)" value={values.polygon_fill_color || ''} onChange={v => set('polygon_fill_color', v)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <ColorPickerField label="Màu viền (Polygon Stroke)" value={values.polygon_stroke_color || ''} onChange={v => set('polygon_stroke_color', v)} />
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </form>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
