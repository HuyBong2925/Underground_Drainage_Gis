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
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import CategorySelect from '@/components/CategorySelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { drainageAcceptanceApi, undergroundWorkOrderApi } from '@/lib/services/drainageApi';
import { generateCode } from '@/utils/undergroundOptions';
import { useUser } from '@/lib/store/UserContext';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

export default function DrainageAcceptanceCreatePage() {
  const router = useRouter();
  const { full_name } = useUser();
  const [values, setValues] = useState<Record<string, any>>({
    acceptance_date: new Date().toISOString().slice(0, 10),
    rework_required: false,
    close_work_order: false,
    acceptance_code: generateCode('NT'),
    flow_test_passed: false,
    blockage_percent_after: 0,
    sediment_depth_after_cm: 0,
    rework_note: ''
  });
  const [acceptanceImages, setAcceptanceImages] = useState<InspectionImageRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [workOrders, setWorkOrders] = useState<{ name: string; work_order_code: string; status?: string; description?: string; infrastructure_type?: string }[]>([]);
  const [loadingWO, setLoadingWO] = useState(false);
  const selectedWO = workOrders.find(wo => wo.name === values.work_order);
  const isDrainage = !values.work_order || !selectedWO?.infrastructure_type || selectedWO.infrastructure_type === 'DRAINAGE';
  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  useBreadcrumb('Thêm mới');

  useEffect(() => {
    if (full_name) set('accepted_by', full_name);
  }, [full_name]);

  useEffect(() => {
    setLoadingWO(true);
    undergroundWorkOrderApi.list({
      fields: ['name', 'work_order_code', 'status', 'description', 'infrastructure_type'],
      filters: [['status', 'in', ['Completed Pending Acceptance', 'Failed']]],
      order_by: 'work_order_code desc',
      limit_page_length: 200,
    }).then(r => setWorkOrders(r as any)).catch(() => {}).finally(() => setLoadingWO(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const created = await drainageAcceptanceApi.create({ ...values, acceptance_images: acceptanceImages }) as any;
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      setTimeout(() => router.push('/acceptances/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push('/acceptances')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h5" fontWeight="600">Thêm phiếu nghiệm thu mới</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push('/acceptances')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Tạo phiếu'}</Button>
          </Box>
        </Box>
        <Card sx={{ mb: 2 }}>
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Mã nghiệm thu" value={values.acceptance_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth select label="Phiếu công việc *" value={values.work_order || ''} onChange={e => set('work_order', e.target.value)} disabled={loadingWO} helperText={loadingWO ? 'Đang tải...' : 'Chỉ hiển thị phiếu "Chờ nghiệm thu" và "Không đạt"'}>
                  <MenuItem value=""><em>Chọn phiếu công việc</em></MenuItem>
                  {workOrders.map(wo => (
                    <MenuItem key={wo.name} value={wo.name}>
                      {wo.description || wo.work_order_code}
                      {wo.status && <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>({wo.status === 'Completed Pending Acceptance' ? 'Chờ nghiệm thu' : wo.status === 'Failed' ? 'Không đạt' : wo.status})</Typography>}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Ngày nghiệm thu" type="date" value={values.acceptance_date || ''} onChange={e => set('acceptance_date', e.target.value)} InputLabelProps={{ shrink: true }} required /></Grid>
              <Grid item xs={12} sm={4}><CategorySelect doctype="Drain Acceptance Result" labelField="result_name" label="Kết quả" value={values.acceptance_result || ''} onChange={v => set('acceptance_result', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Người nghiệm thu" value={values.accepted_by || ''} InputProps={{ readOnly: true }} /></Grid>
              {isDrainage && (
                <>
                  <Grid item xs={12} sm={4}><FormControlLabel control={<Switch checked={!!values.flow_test_passed} onChange={e => set('flow_test_passed', e.target.checked)} />} label="Thử nước đạt" /></Grid>
                  <Grid item xs={12} sm={4}><TextField fullWidth type="number" label="Tỷ lệ tắc nghẽn sau NT (%)" value={values.blockage_percent_after ?? ''} onChange={e => set('blockage_percent_after', e.target.value === '' ? '' : parseFloat(e.target.value))} inputProps={{ min: 0, max: 100, step: 0.1 }} /></Grid>
                  <Grid item xs={12} sm={4}><TextField fullWidth type="number" label="Bùn lắng sau NT (cm)" value={values.sediment_depth_after_cm ?? ''} onChange={e => set('sediment_depth_after_cm', e.target.value === '' ? '' : parseFloat(e.target.value))} inputProps={{ min: 0, step: 0.1 }} /></Grid>
                </>
              )}
              <Grid item xs={12} sm={4}><FormControlLabel control={<Switch checked={!!values.rework_required} onChange={e => set('rework_required', e.target.checked)} />} label="Cần làm lại" /></Grid>
              <Grid item xs={12} sm={4}><FormControlLabel control={<Switch checked={!!values.close_work_order} onChange={e => set('close_work_order', e.target.checked)} />} label="Đóng phiếu công việc" /></Grid>
              {values.rework_required && (
                <Grid item xs={12}>
                  <TextField fullWidth multiline rows={2} label="Lý do cần làm lại *" value={values.rework_note || ''} onChange={e => set('rework_note', e.target.value)} required={values.rework_required} />
                </Grid>
              )}
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Ghi chú" value={values.acceptance_note || ''} onChange={e => set('acceptance_note', e.target.value)} /></Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader title="Ảnh nghiệm thu" />
          <Divider />
          <CardContent>
            <MediaPickerMulti label="Ảnh nghiệm thu" value={acceptanceImages} onChange={setAcceptanceImages} accept={['image']} sourceDoctype="Drainage Acceptance" />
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
