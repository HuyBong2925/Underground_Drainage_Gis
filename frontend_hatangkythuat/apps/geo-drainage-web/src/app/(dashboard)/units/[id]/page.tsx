'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import { unitApi } from '@/lib/services/greenTreeApi';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import { UNIT_TYPE_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import { validatePhone } from '@/utils/validators';
import type { Unit } from '@/models/unit';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

export default function UnitDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const [data, setData] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb(data?.unit_name || data?.name || id);

  useEffect(() => {
    if (!id) return;
    unitApi.get(id).then(r => { setData(r); setValues(r as any); setLoading(false); }).catch(() => setLoading(false));
  }, [id]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    const phoneError = validatePhone(values.phone);
    if (phoneError) {
      setToast({ open: true, message: phoneError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const updated = await unitApi.update(id, { ...values, app_name: process.env.NEXT_PUBLIC_APP_NAME } as any);
      setData(updated); setValues(updated as any); setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await unitApi.delete(id);
      router.push('/units');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={300} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy đơn vị.</Alert></Box>;

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.unit_name || data.name}
        icon="ri-building-line"
        actions={
          editing ? (
            <>
              <Button variant="outlined" onClick={() => { setEditing(false); setValues(data as any); }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )
        }
      />

      <DetailSection title="Thông tin đơn vị" icon="ri-file-list-3-line">
        {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Mã đơn vị" value={values.unit_code || ''} onChange={e => set('unit_code', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Tên đơn vị" value={values.unit_name || ''} onChange={e => set('unit_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField size="small" fullWidth select label="Loại đơn vị" value={values.unit_type || ''} onChange={e => set('unit_type', e.target.value)}>
                <MenuItem value=""><em>-- Chọn --</em></MenuItem>
                {UNIT_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Số điện thoại" value={values.phone || ''} onChange={e => set('phone', e.target.value)} error={!!validatePhone(values.phone)} helperText={validatePhone(values.phone)} /></Grid>
              <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Email" type="email" value={values.email || ''} onChange={e => set('email', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Địa chỉ" value={values.address || ''} onChange={e => set('address', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={3} label="Mô tả" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã đơn vị', data.unit_code],
                ['Tên đơn vị', data.unit_name],
                ['Loại đơn vị', getOptionLabel(UNIT_TYPE_OPTIONS, data.unit_type)],
                ['Số điện thoại', data.phone_number],
                ['Email', data.email],
                ['Địa chỉ', data.address]
              ] as [string, any][]).map(([label, value]) => (
                <DetailField key={label} label={label} value={value} />
              ))}
              {data.description && <DetailField fullWidth label="Mô tả" value={data.description} />}
            </Grid>
          )}
      </DetailSection>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa đơn vị &quot;{data.unit_name}&quot;?</DialogContentText></DialogContent>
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
