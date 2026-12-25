'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import IconButton from '@mui/material/IconButton';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import Divider from '@mui/material/Divider';
import { projectDraftApi } from '@/lib/services/greenTreeApi';

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Nháp', color: 'default' as const },
  { value: 'SUBMITTED', label: 'Đã gửi', color: 'info' as const },
  { value: 'PENDING_APPROVAL', label: 'Chờ duyệt', color: 'warning' as const },
  { value: 'APPROVED', label: 'Đã duyệt', color: 'success' as const },
  { value: 'REJECTED', label: 'Từ chối', color: 'error' as const },
  { value: 'ACTIVE', label: 'Hoạt động', color: 'success' as const },
];

function StatusChip({ value }: { value: string }) {
  const opt = STATUS_OPTIONS.find(o => o.value === value);
  return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : <Chip size="small" label={value || '—'} />;
}

function ViewField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Grid item xs={12} sm={6}>
      <Typography variant="caption" color="text.secondary" gutterBottom display="block">{label}</Typography>
      <Typography variant="body2">{value ?? '—'}</Typography>
    </Grid>
  );
}

export default function ProjectDraftDetailPage() {
  const params = useParams();
  const router = useRouter();
  const name = decodeURIComponent(params?.id as string);

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [formValues, setFormValues] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const showToast = (message: string, severity: 'success' | 'error' = 'success') =>
    setToast({ open: true, message, severity });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await projectDraftApi.get(name);
      setData(result);
      setFormValues({
        title: result.title || '',
        description: result.description || '',
        address: result.address || '',
        latitude: result.latitude ?? '',
        longitude: result.longitude ?? '',
        trees_count: result.trees_count ?? '',
        status: result.status || '',
        external_project_id: result.external_project_id || '',
        rejection_reason: result.rejection_reason || '',
      });
    } catch (err: any) {
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [name]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSave = async () => {
    if (!formValues.title?.trim()) { showToast('Vui lòng nhập tiêu đề', 'error'); return; }
    setSaving(true);
    try {
      const payload: any = { ...formValues };
      if (payload.latitude !== '' && payload.latitude !== null) payload.latitude = parseFloat(payload.latitude);
      else delete payload.latitude;
      if (payload.longitude !== '' && payload.longitude !== null) payload.longitude = parseFloat(payload.longitude);
      else delete payload.longitude;
      if (payload.trees_count !== '' && payload.trees_count !== null) payload.trees_count = parseInt(payload.trees_count, 10);
      else delete payload.trees_count;
      await projectDraftApi.update(name, payload);
      showToast('Cập nhật thành công');
      setEditing(false);
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await projectDraftApi.delete(name);
      showToast('Đã xóa');
      router.push('/project-drafts');
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Box p={3}>
        <Skeleton variant="rectangular" height={40} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={400} />
      </Box>
    );
  }

  if (!data) {
    return (
      <Box p={3}>
        <Alert severity="error">Không tìm thấy dự án nháp &quot;{name}&quot;.</Alert>
      </Box>
    );
  }

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFormValues((p: any) => ({ ...p, [field]: e.target.value }));

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton size="small" onClick={() => router.push('/project-drafts')}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/')}>Trang chủ</Link>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/project-drafts')}>Dự án nháp</Link>
          <Typography color="text.primary">{data.title || name}</Typography>
        </Breadcrumbs>
      </Box>

      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2}>
            <Box>
              <Typography variant="h6" fontWeight={700}>{data.title || name}</Typography>
              <Box mt={0.5}><StatusChip value={data.status} /></Box>
            </Box>
            <Box display="flex" gap={1}>
              {!editing ? (
                <>
                  <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>
                    Chỉnh sửa
                  </Button>
                  <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>
                    Xóa
                  </Button>
                </>
              ) : (
                <>
                  <Button onClick={() => { setEditing(false); fetchData(); }}>Hủy</Button>
                  <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
                </>
              )}
            </Box>
          </Box>

          <Divider sx={{ mb: 3 }} />

          {editing ? (
            <Grid container spacing={3}>
              <Grid item xs={12}>
                <TextField fullWidth required label="Tiêu đề" value={formValues.title} onChange={set('title')} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={3} label="Mô tả" value={formValues.description} onChange={set('description')} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth label="Địa chỉ" value={formValues.address} onChange={set('address')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Vĩ độ (Latitude)" type="number" value={formValues.latitude} onChange={set('latitude')} inputProps={{ step: 'any' }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Kinh độ (Longitude)" type="number" value={formValues.longitude} onChange={set('longitude')} inputProps={{ step: 'any' }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Số lượng cây" type="number" value={formValues.trees_count} onChange={set('trees_count')} inputProps={{ min: 0 }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth select label="Trạng thái" value={formValues.status} onChange={set('status')}>
                  {STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Mã dự án bên ngoài" value={formValues.external_project_id} onChange={set('external_project_id')} />
              </Grid>
              {formValues.status === 'REJECTED' && (
                <Grid item xs={12}>
                  <TextField fullWidth multiline rows={3} label="Lý do từ chối" value={formValues.rejection_reason} onChange={set('rejection_reason')} />
                </Grid>
              )}
            </Grid>
          ) : (
            <Grid container spacing={3}>
              <ViewField label="Tiêu đề" value={data.title} />
              <ViewField label="Địa chỉ" value={data.address} />
              <ViewField label="Vĩ độ" value={data.latitude} />
              <ViewField label="Kinh độ" value={data.longitude} />
              <ViewField label="Số lượng cây" value={data.trees_count} />
              <ViewField label="Mã dự án bên ngoài" value={data.external_project_id} />
              <ViewField label="Ngày gửi" value={data.submitted_at ? new Date(data.submitted_at).toLocaleString('vi-VN') : null} />
              <ViewField label="Ngày duyệt" value={data.approved_at ? new Date(data.approved_at).toLocaleString('vi-VN') : null} />
              <ViewField label="Ngày từ chối" value={data.rejected_at ? new Date(data.rejected_at).toLocaleString('vi-VN') : null} />
              {data.description && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary" gutterBottom display="block">Mô tả</Typography>
                  <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{data.description}</Typography>
                </Grid>
              )}
              {data.rejection_reason && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary" gutterBottom display="block">Lý do từ chối</Typography>
                  <Typography variant="body2" color="error.main" sx={{ whiteSpace: 'pre-wrap' }}>{data.rejection_reason}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa dự án nháp <strong>&quot;{data.title || name}&quot;</strong>? Thao tác này không thể hoàn tác.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Đang xóa...' : 'Xóa'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
