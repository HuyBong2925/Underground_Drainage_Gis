'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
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
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import ColorPickerField from '@/components/ColorPickerField';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import { drainageConditionStyleApi } from '@/lib/services/drainageApi';
import type { DrainageConditionStyle } from '@/models/drainage-asset';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

export default function ConditionStyleDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const [data, setData] = useState<DrainageConditionStyle | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb(data?.display_name || data?.condition_level || data?.name || id);

  useEffect(() => {
    if (!id) return;
    drainageConditionStyleApi.get(id).then((r: any) => {
      setData(r); setValues(r); setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await drainageConditionStyleApi.update(id, values) as any;
      setData(updated); setValues(updated); setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    if (data) setValues(data as any);
  };

  const handleDelete = async () => {
    try {
      await drainageConditionStyleApi.delete(id);
      router.push('/condition-styles');
    } catch (err: any) {
      setToast({ open: true, message: err.message, severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={500} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy kiểu hiển thị.</Alert></Box>;

  const commonColorFields: [keyof DrainageConditionStyle, string][] = [
    ['color', 'Màu chính'],
    ['line_color', 'Màu đường / viền (Stroke)'],
    ['icon_color', 'Màu icon'],
    ['badge_color', 'Màu Badge'],
  ];

  const polygonColorFields: [keyof DrainageConditionStyle, string][] = [
    ['polygon_fill_color', 'Màu nền (Polygon Fill)'],
    ['polygon_stroke_color', 'Màu viền (Polygon Stroke)'],
  ];

  const colorSwatch = (value?: string) => value ? (
    <Box display="flex" alignItems="center" gap={1}>
      <Box sx={{ width: 18, height: 18, borderRadius: '4px', bgcolor: value, border: '1px solid #ccc', flexShrink: 0 }} />
      <span style={{ fontFamily: 'monospace' }}>{value}</span>
    </Box>
  ) : undefined;

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.display_name || data.condition_level || data.name}
        icon="ri-palette-line"
        actions={
          editing ? (
            <>
              <Button variant="outlined" onClick={handleCancelEdit}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )
        }
      />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <DetailSection title="Thông tin cơ bản" icon="ri-information-line">
          {editing ? (
            <Grid container spacing={2} mb={3}>
              <Grid item xs={12} sm={6}>
                <DrainageCategorySelect
                  size="small"
                  doctype="Drain Condition Level"
                  labelField="condition_level_name"
                  label="Cấp tình trạng *"
                  value={values.condition_level || ''}
                  onChange={v => set('condition_level', v)}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Tên hiển thị" value={values.display_name || ''} onChange={e => set('display_name', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth label="Badge Text" value={values.badge_text || ''} onChange={e => set('badge_text', e.target.value)} helperText="Ví dụ: !, !!, !!!" />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth label="Z-Index" type="number" value={values.z_index ?? 10} onChange={e => set('z_index', Number(e.target.value))} />
              </Grid>
              <Grid item xs={12} sm={2} display="flex" alignItems="center">
                <FormControlLabel control={<Switch size="small" checked={!!values.blink} onChange={e => set('blink', e.target.checked)} />} label="Nhấp nháy" sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }} />
              </Grid>
              <Grid item xs={12} sm={2} display="flex" alignItems="center">
                <FormControlLabel control={<Switch size="small" checked={!!values.is_active} onChange={e => set('is_active', e.target.checked)} />} label="Kích hoạt" sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }} />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Cấp tình trạng', data.condition_level],
                ['Tên hiển thị', data.display_name],
                ['Badge Text', data.badge_text],
                ['Z-Index', data.z_index],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              <DetailField label="Nhấp nháy" value={<Chip label={data.blink ? 'Có' : 'Không'} size="small" color={data.blink ? 'warning' : 'default'} />} />
              <DetailField label="Kích hoạt" value={<Chip label={data.is_active ? 'Hoạt động' : 'Tắt'} size="small" color={data.is_active ? 'success' : 'default'} />} />
            </Grid>
          )}
        </DetailSection>

        <DetailSection title="Màu chung (Áp dụng cho tất cả loại hình học)" icon="ri-paint-brush-line">
          {editing ? (
            <Grid container spacing={2}>
              {commonColorFields.map(([field, label]) => (
                <Grid item xs={12} sm={3} key={field}>
                  <ColorPickerField
                    label={label}
                    value={values[field] as string || ''}
                    onChange={v => set(field as string, v)}
                  />
                </Grid>
              ))}
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {commonColorFields.map(([field, label]) => (
                <DetailField key={field} label={label} value={colorSwatch(data[field] as string)} />
              ))}
            </Grid>
          )}
        </DetailSection>

        <DetailSection title="Màu đa giác (Polygon - Ghi đè màu riêng cho hình học dạng vùng)" icon="ri-shape-line">
          {editing ? (
            <Grid container spacing={2}>
              {polygonColorFields.map(([field, label]) => (
                <Grid item xs={12} sm={6} key={field}>
                  <ColorPickerField
                    label={label}
                    value={values[field] as string || ''}
                    onChange={v => set(field as string, v)}
                  />
                </Grid>
              ))}
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {polygonColorFields.map(([field, label]) => (
                <DetailField key={field} label={label} value={colorSwatch(data[field] as string)} />
              ))}
            </Grid>
          )}
        </DetailSection>
      </Box>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa kiểu hiển thị &quot;{data.display_name || data.condition_level}&quot;?
          </DialogContentText>
        </DialogContent>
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
