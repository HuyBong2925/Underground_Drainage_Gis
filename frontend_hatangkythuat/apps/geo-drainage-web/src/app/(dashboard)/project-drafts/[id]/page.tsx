'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import { projectDraftApi } from '@/lib/services/greenTreeApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { useUser } from '@/lib/store/UserContext';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import { formatDateTimeVN } from '@/utils/datetime'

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

export default function ProjectDraftDetailPage() {
  const params = useParams();
  const { hasPerm } = useUser();
  const router = useRouter();
  const name = decodeURIComponent(params?.id as string);

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);
  const [formValues, setFormValues] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb(data?.title || name);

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
      <DetailPageHeader
        title={data.title || name}
        icon="ri-draft-line"
        onBack={() => router.push('/project-drafts')}
        statusChips={<StatusChip value={data.status} />}
        actions={
          !editing ? (
            <>
              {hasPerm('projects:manage') && (
                <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>
                  Chỉnh sửa
                </Button>
              )}
              {hasPerm('projects:manage') && (
                <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>
                  Xóa
                </Button>
              )}
            </>
          ) : (
            <>
              <Button variant="outlined" onClick={() => { setEditing(false); fetchData(); }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          )
        }
      />

      <DetailSection title="Thông tin dự án nháp" icon="ri-file-list-3-line">
        {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField size="small" fullWidth required label="Tiêu đề" value={formValues.title} onChange={set('title')} />
              </Grid>
              <Grid item xs={12}>
                <TextField size="small" fullWidth multiline rows={3} label="Mô tả" value={formValues.description} onChange={set('description')} />
              </Grid>
              <Grid item xs={12}>
                <TextField size="small" fullWidth label="Địa chỉ" value={formValues.address} onChange={set('address')} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Vĩ độ (Latitude)" type="number" value={formValues.latitude} onChange={set('latitude')} inputProps={{ step: 'any', min: -90, max: 90 }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Kinh độ (Longitude)" type="number" value={formValues.longitude} onChange={set('longitude')} inputProps={{ step: 'any', min: -180, max: 180 }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Số lượng cây" type="number" value={formValues.trees_count} onChange={set('trees_count')} inputProps={{ min: 0 }} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth select label="Trạng thái" value={formValues.status} onChange={set('status')}>
                  {STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Mã dự án bên ngoài" value={formValues.external_project_id} onChange={set('external_project_id')} />
              </Grid>
              {formValues.status === 'REJECTED' && (
                <Grid item xs={12}>
                  <TextField size="small" fullWidth multiline rows={3} label="Lý do từ chối" value={formValues.rejection_reason} onChange={set('rejection_reason')} />
                </Grid>
              )}
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Tiêu đề', data.title],
                ['Địa chỉ', data.address],
                ['Vĩ độ', data.latitude],
                ['Kinh độ', data.longitude],
                ['Số lượng cây', data.trees_count],
                ['Mã dự án bên ngoài', data.external_project_id],
                ['Ngày gửi', data.submitted_at ? formatDateTimeVN(data.submitted_at) : null],
                ['Ngày duyệt', data.approved_at ? formatDateTimeVN(data.approved_at) : null],
                ['Ngày từ chối', data.rejected_at ? formatDateTimeVN(data.rejected_at) : null],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              {data.rejection_reason && (
                <DetailField
                  fullWidth
                  label="Lý do từ chối"
                  value={<Box component="span" sx={{ color: 'error.main' }}>{data.rejection_reason}</Box>}
                />
              )}
              {data.description && <DetailField fullWidth label="Mô tả" value={data.description} />}
            </Grid>
          )}
      </DetailSection>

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
