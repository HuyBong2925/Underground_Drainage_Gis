'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import { projectChangeApi } from '@/lib/services/greenTreeApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { useUser } from '@/lib/store/UserContext';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import { PROJECT_CHANGE_STATUS_OPTIONS, PROJECT_CHANGE_TYPE_OPTIONS } from '@/lib/constants/projectChange';
import ProjectChangeStatusChip from '@/components/projects/ProjectChangeStatusChip';
import type { ProjectChangeRequestRecord } from '@/lib/types/project';
import { formatDateTimeVN } from '@/utils/datetime'

export default function ProjectChangeDetailPage() {
  const params = useParams();
  const { hasPerm } = useUser();
  const router = useRouter();
  const name = decodeURIComponent(params?.id as string);

  const [data, setData] = useState<ProjectChangeRequestRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('edit') === 'true' &&
      hasPerm('projects:manage')
    ) {
      setEditing(true);
    }
  }, [hasPerm]);
  const [formValues, setFormValues] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb(data?.name || name);

  const showToast = (message: string, severity: 'success' | 'error' = 'success') =>
    setToast({ open: true, message, severity });

  const fetchData = useCallback(async (isCancelled: () => boolean = () => false) => {
    setLoading(true);
    try {
      const result = await projectChangeApi.get(name);
      if (isCancelled()) return;
      setData(result);
      setFormValues({ status: result.status || '', resolution_note: result.resolution_note || '' });
    } catch (err: any) {
      if (isCancelled()) return;
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, [name]);

  useEffect(() => {
    let cancelled = false;
    fetchData(() => cancelled);
    return () => { cancelled = true; };
  }, [fetchData]);

  const handleSave = async () => {
    if (!hasPerm('projects:manage')) return;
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
    if (!hasPerm('projects:manage')) return;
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
      <DetailPageHeader
        title={`Yêu cầu thay đổi ${data.name}`}
        icon="ri-git-pull-request-line"
        statusChips={
          <>
            <ProjectChangeStatusChip value={data.status} />
            <Chip size="small" variant="outlined" label={PROJECT_CHANGE_TYPE_OPTIONS.find(t => t.value === data.type)?.label || data.type || '—'} />
          </>
        }
        onBack={() => router.push('/project-changes')}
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
              <Button variant="outlined" onClick={() => { setEditing(false); setFormValues({ status: data.status || '', resolution_note: data.resolution_note || '' }); }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          )
        }
      />

      <DetailSection title="Chi tiết yêu cầu thay đổi" icon="ri-file-list-3-line">
        {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  select
                  fullWidth
                  size="small"
                  label="Trạng thái *"
                  value={formValues.status || ''}
                  onChange={e => setFormValues((p: any) => ({ ...p, status: e.target.value }))}
                >
                  {PROJECT_CHANGE_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  multiline
                  rows={4}
                  size="small"
                  label="Ghi chú xử lý"
                  value={formValues.resolution_note || ''}
                  onChange={e => setFormValues((p: any) => ({ ...p, resolution_note: e.target.value }))}
                  placeholder="Nhập ghi chú xử lý..."
                />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã yêu cầu', data.name],
                ['Dự án', data.project_id],
                ['Loại thao tác', PROJECT_CHANGE_TYPE_OPTIONS.find(t => t.value === data.type)?.label || data.type],
                ['Người tạo', data.created_by_user],
                ['Ngày tạo', data.creation ? formatDateTimeVN(data.creation) : null],
                ['Ngày xử lý', data.resolved_at ? formatDateTimeVN(data.resolved_at) : null],
                ['Trạng thái', data.status ? <ProjectChangeStatusChip value={data.status} /> : null],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              {data.resolution_note && <DetailField fullWidth label="Ghi chú xử lý" value={data.resolution_note} />}

              {data.payload && (() => {
                let payloadText: string;
                let payloadInvalid = false;
                try {
                  const parsed = typeof data.payload === 'string' ? JSON.parse(data.payload) : data.payload;
                  payloadText = JSON.stringify(parsed, null, 2);
                } catch {
                  payloadInvalid = true;
                  payloadText = String(data.payload);
                }
                return (
                  <DetailField
                    fullWidth
                    label="Dữ liệu thay đổi (JSON)"
                    value={
                      <>
                        {payloadInvalid && (
                          <Alert severity="warning" sx={{ mb: 1 }}>Dữ liệu JSON không hợp lệ, hiển thị dạng thô.</Alert>
                        )}
                        <Box component="pre" sx={{ bgcolor: 'grey.100', p: 1.5, borderRadius: 1, fontSize: '0.75rem', overflow: 'auto', maxHeight: 240, border: '1px solid #e0e0e0', mt: 0.5 }}>
                          {payloadText}
                        </Box>
                      </>
                    }
                  />
                );
              })()}
            </Grid>
          )}
      </DetailSection>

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
