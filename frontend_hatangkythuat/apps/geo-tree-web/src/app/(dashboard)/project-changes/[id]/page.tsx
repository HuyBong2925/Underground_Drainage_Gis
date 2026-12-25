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
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import Divider from '@mui/material/Divider';
import { projectChangeApi } from '@/lib/services/greenTreeApi';

const STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xử lý', color: 'warning' as const },
  { value: 'APPROVED', label: 'Đã duyệt', color: 'success' as const },
  { value: 'REJECTED', label: 'Từ chối', color: 'error' as const },
];

const TYPE_OPTIONS = [
  { value: 'UPDATE', label: 'Cập nhật' },
  { value: 'DELETE', label: 'Xóa' },
];

function StatusChip({ value }: { value: string }) {
  const opt = STATUS_OPTIONS.find(o => o.value === value);
  return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : <Chip size="small" label={value || '—'} />;
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Grid item xs={12} sm={6}>
      <Typography variant="caption" color="text.secondary" gutterBottom display="block">{label}</Typography>
      <Typography variant="body2">{value || '—'}</Typography>
    </Grid>
  );
}

export default function ProjectChangeDetailPage() {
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
      const result = await projectChangeApi.get(name);
      setData(result);
      setFormValues({ status: result.status || '', resolution_note: result.resolution_note || '' });
    } catch (err: any) {
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [name]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await projectChangeApi.update(name, formValues);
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
      await projectChangeApi.delete(name);
      showToast('Đã xóa');
      router.push('/project-changes');
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Box p={3}>
        <Skeleton variant="rectangular" height={40} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={300} />
      </Box>
    );
  }

  if (!data) {
    return (
      <Box p={3}>
        <Alert severity="error">Không tìm thấy yêu cầu &quot;{name}&quot;.</Alert>
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton size="small" onClick={() => router.push('/project-changes')}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/')}>Trang chủ</Link>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/project-changes')}>Yêu cầu thay đổi</Link>
          <Typography color="text.primary" sx={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>{name}</Typography>
        </Breadcrumbs>
      </Box>

      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="flex-start" mb={2}>
            <Box>
              <Typography variant="h6" fontWeight={700}>Chi tiết yêu cầu thay đổi</Typography>
              <Box display="flex" gap={1} mt={0.5}>
                <StatusChip value={data.status} />
                <Chip size="small" variant="outlined" label={TYPE_OPTIONS.find(t => t.value === data.type)?.label || data.type || '—'} />
              </Box>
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
                  <Button onClick={() => { setEditing(false); setFormValues({ status: data.status || '', resolution_note: data.resolution_note || '' }); }}>Hủy</Button>
                  <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
                </>
              )}
            </Box>
          </Box>

          <Divider sx={{ mb: 3 }} />

          <Grid container spacing={3}>
            <Field label="Mã yêu cầu" value={<code>{data.name}</code>} />
            <Field label="Dự án" value={data.project_id} />
            <Field label="Loại thao tác" value={TYPE_OPTIONS.find(t => t.value === data.type)?.label || data.type} />
            <Field label="Người tạo" value={data.created_by_user} />
            <Field label="Ngày xử lý" value={data.resolved_at ? new Date(data.resolved_at).toLocaleString('vi-VN') : null} />
            <Field label="Ngày tạo" value={data.creation ? new Date(data.creation).toLocaleString('vi-VN') : null} />

            {data.payload && (
              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary" gutterBottom display="block">Dữ liệu thay đổi (JSON)</Typography>
                <Box component="pre" sx={{ bgcolor: 'grey.100', p: 1.5, borderRadius: 1, fontSize: '0.75rem', overflow: 'auto', maxHeight: 240 }}>
                  {JSON.stringify(typeof data.payload === 'string' ? JSON.parse(data.payload) : data.payload, null, 2)}
                </Box>
              </Grid>
            )}

            <Grid item xs={12}>
              <Divider sx={{ mb: 2 }}><Typography variant="caption" color="text.secondary">Xử lý yêu cầu</Typography></Divider>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Typography variant="caption" color="text.secondary" gutterBottom display="block">Trạng thái *</Typography>
              {editing ? (
                <TextField
                  select
                  fullWidth
                  size="small"
                  value={formValues.status || ''}
                  onChange={e => setFormValues((p: any) => ({ ...p, status: e.target.value }))}
                >
                  {STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              ) : (
                <StatusChip value={data.status} />
              )}
            </Grid>

            <Grid item xs={12}>
              <Typography variant="caption" color="text.secondary" gutterBottom display="block">Ghi chú xử lý</Typography>
              {editing ? (
                <TextField
                  fullWidth
                  multiline
                  rows={4}
                  size="small"
                  value={formValues.resolution_note || ''}
                  onChange={e => setFormValues((p: any) => ({ ...p, resolution_note: e.target.value }))}
                  placeholder="Nhập ghi chú xử lý..."
                />
              ) : (
                <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{data.resolution_note || '—'}</Typography>
              )}
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa yêu cầu <strong>&quot;{name}&quot;</strong>? Thao tác này không thể hoàn tác.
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
