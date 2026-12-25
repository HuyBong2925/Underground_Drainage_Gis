'use client';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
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
import Slider from '@mui/material/Slider';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { drainageWorkLogApi, undergroundWorkOrderApi, drainageCategoryApi } from '@/lib/services/drainageApi';

export default function DrainageWorkLogCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({
    log_datetime: new Date().toISOString().slice(0, 16),
    progress_percent: 0,
  });
  const [saving, setSaving] = useState(false);
  const [beforeImages, setBeforeImages] = useState<InspectionImageRow[]>([]);
  const [afterImages, setAfterImages] = useState<InspectionImageRow[]>([]);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // Reference data
  const [workOrders, setWorkOrders] = useState<{ name: string; work_order_code: string; status?: string }[]>([]);
  const [actionTypes, setActionTypes] = useState<{ name: string; label: string }[]>([]);
  const [loadingWO, setLoadingWO] = useState(false);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  // Load action types on mount
  useEffect(() => {
    drainageCategoryApi.list('Drain Maintenance Action', { fields: ['name', 'action_type_name', 'display_name_vi'], limit_page_length: 200 })
      .then((r: any) => setActionTypes(r.map((d: any) => ({ name: d.name, label: d.display_name_vi || d.action_type_name || d.name }))))
      .catch(() => {});
  }, []);

  // Load work orders
  useEffect(() => {
    setLoadingWO(true);
    undergroundWorkOrderApi.list({ fields: ['name', 'work_order_code', 'status'], order_by: 'work_order_code desc', limit_page_length: 200 })
      .then((r: any) => setWorkOrders(r)).catch(() => {}).finally(() => setLoadingWO(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const created = await drainageWorkLogApi.create({
        ...values,
        component_replaced_type: values.component_replaced ? 'Underground Replaced Component' : undefined,
        before_images: beforeImages,
        after_images: afterImages,
      }) as any;
      if (values.work_order) {
        const newStatus = (values.progress_percent ?? 0) >= 100
          ? 'Completed Pending Acceptance'
          : 'In Progress';
        await undergroundWorkOrderApi.update(values.work_order, { status: newStatus });
      }
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      setTimeout(() => router.push('/work-logs/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push('/work-logs')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h5" fontWeight="600">Nhật ký thi công thoát nước</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push('/work-logs')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Tạo nhật ký'}</Button>
          </Box>
        </Box>
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={2}>
              {/* Lệnh công việc */}
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Lệnh công việc *" value={values.work_order || ''}
                  onChange={e => set('work_order', e.target.value)} disabled={loadingWO}
                  helperText={loadingWO ? 'Đang tải...' : undefined}>
                  <MenuItem value=""><em>Chọn lệnh công việc</em></MenuItem>
                  {workOrders.map(wo => (
                    <MenuItem key={wo.name} value={wo.name}>
                      {wo.work_order_code}
                      {wo.status && <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>({wo.status})</Typography>}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>

              {/* Ngày thi công */}
              <Grid item xs={12} sm={4}>
                <TextField fullWidth label="Ngày thi công *" type="datetime-local" value={values.log_datetime || ''}
                  onChange={e => set('log_datetime', e.target.value)} InputLabelProps={{ shrink: true }} required />
              </Grid>

              {/* Loại công tác / Tình trạng */}
              <Grid item xs={12} sm={4}>
                <TextField fullWidth select label="Loại công tác (tình trạng)" value={values.action_type || ''}
                  onChange={e => set('action_type', e.target.value)}>
                  <MenuItem value=""><em>Chọn</em></MenuItem>
                  {actionTypes.map(a => <MenuItem key={a.name} value={a.name}>{a.label}</MenuItem>)}
                </TextField>
              </Grid>

              {/* Thành phần thay thế */}
              <Grid item xs={12} sm={4}>
                <DrainageCategorySelect
                  fullWidth
                  doctype="Underground Replaced Component"
                  labelField="component_name"
                  label="Thành phần thay thế"
                  value={values.component_replaced || ''}
                  onChange={v => set('component_replaced', v)}
                />
              </Grid>

              {/* Người thực hiện */}
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Người thực hiện" value={values.executor_name || ''}
                  onChange={e => set('executor_name', e.target.value)} />
              </Grid>

              {/* Đơn vị thực hiện */}
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Đơn vị thực hiện" value={values.execution_team || ''}
                  onChange={e => set('execution_team', e.target.value)} />
              </Grid>

              {/* Tiến độ – Slider */}
              <Grid item xs={12}>
                <Typography variant="body2" fontWeight={500} gutterBottom>
                  Tiến độ thi công:&nbsp;<strong style={{ color: '#1976d2' }}>{values.progress_percent ?? 0}%</strong>
                </Typography>
                <Box px={1}>
                  <Slider
                    value={values.progress_percent ?? 0}
                    onChange={(_, v) => set('progress_percent', v as number)}
                    min={0} max={100} step={1}
                    marks={[{ value: 0, label: '0%' }, { value: 25, label: '25%' }, { value: 50, label: '50%' }, { value: 75, label: '75%' }, { value: 100, label: '100%' }]}
                    valueLabelDisplay="auto"
                  />
                </Box>
              </Grid>

              {/* Bùn nạo vét */}
              <Grid item xs={12} sm={4}>
                <TextField fullWidth label="Bùn nạo vét (m³)" type="number" value={values.sediment_volume_m3 || ''}
                  onChange={e => set('sediment_volume_m3', e.target.value)} />
              </Grid>

              {/* Vật tư */}
              <Grid item xs={12} sm={8}>
                <TextField fullWidth label="Vật tư sử dụng" value={values.material_used || ''}
                  onChange={e => set('material_used', e.target.value)} />
              </Grid>

              {/* Mô tả */}
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={3} label="Mô tả / kết quả công việc" value={values.work_result || ''}
                  onChange={e => set('work_result', e.target.value)} />
              </Grid>

              {/* Ghi chú */}
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={2} label="Ghi chú / phát sinh" value={values.issue_found || ''}
                  onChange={e => set('issue_found', e.target.value)} />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Ảnh trước thi công" />
          <Divider />
          <CardContent>
            <MediaPickerMulti label="Ảnh trước thi công" value={beforeImages} onChange={setBeforeImages} accept={['image']} sourceDoctype="Drainage Work Log" />
          </CardContent>
        </Card>
        <Card sx={{ mb: 2 }}>
          <CardHeader title="Ảnh sau thi công" />
          <Divider />
          <CardContent>
            <MediaPickerMulti label="Ảnh sau thi công" value={afterImages} onChange={setAfterImages} accept={['image']} sourceDoctype="Drainage Work Log" />
          </CardContent>
        </Card>

        {/* Buttons moved to top */}
      </form>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
