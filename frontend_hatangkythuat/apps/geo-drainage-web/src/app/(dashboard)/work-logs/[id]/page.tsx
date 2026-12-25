'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Slider from '@mui/material/Slider';
import LinearProgress from '@mui/material/LinearProgress';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Tooltip from '@mui/material/Tooltip';
import { WO_TERMINAL_STATUSES, canBypassStatusLock, canEditRecord, notOwnerMessage, canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import { useUser } from '@/lib/store/UserContext';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import type { DrainageWorkLog } from '@/models/drainage-work-log';
import { drainageWorkLogApi, undergroundWorkOrderApi, drainageCategoryApi } from '@/lib/services/drainageApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { formatDateTimeVN } from '@/utils/datetime'

export default function DrainageWorkLogDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const [data, setData] = useState<DrainageWorkLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [beforeImages, setBeforeImages] = useState<InspectionImageRow[]>([]);
  const [afterImages, setAfterImages] = useState<InspectionImageRow[]>([]);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb(data?.work_log_code || data?.name || id);

  // Reference data
  const [workOrders, setWorkOrders] = useState<{ name: string; work_order_code: string; status?: string }[]>([]);
  const [actionTypes, setActionTypes] = useState<{ name: string; label: string }[]>([]);

  const { roles, user } = useUser();
  const parentWoStatus = workOrders.find(wo => wo.name === data?.work_order)?.status || '';
  const statusLocked = !canBypassStatusLock(roles) && WO_TERMINAL_STATUSES.includes(parentWoStatus);
  const ownerEditable = canEditRecord(roles, user, (data as any)?.owner);
  const canModify = !statusLocked && ownerEditable;
  const lockTooltip = statusLocked
    ? 'Đã khóa — phiếu công việc liên quan đã nghiệm thu xong/đã đóng, không cho phép sửa nhật ký thi công.'
    : !ownerEditable ? notOwnerMessage : '';

  const deleteAllowed = canDeleteRecord(roles, user, (data as any)?.owner);
  const canDelete = !statusLocked && deleteAllowed;
  const deleteTooltip = statusLocked
    ? 'Đã khóa — phiếu công việc liên quan đã nghiệm thu xong/đã đóng, không cho phép xóa nhật ký thi công.'
    : !deleteAllowed ? noDeleteMessage : '';

  // Đang ở edit mode (kể cả vào bằng ?edit=true) mà dữ liệu tải về cho thấy đã
  // khóa -> thoát edit mode.
  useEffect(() => {
    if (editing && data && !canModify) setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, workOrders, canModify]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  // Load record
  useEffect(() => {
    if (!id) return;
    drainageWorkLogApi.get(id).then((r: any) => {
      setData(r); setValues(r);
      setBeforeImages(r.before_images || []);
      setAfterImages(r.after_images || []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  // Load action types and work orders on mount
  useEffect(() => {
    drainageCategoryApi.list('Drain Maintenance Action', { fields: ['name', 'action_type_name', 'display_name_vi'], limit_page_length: 200 })
      .then((r: any) => setActionTypes(r.map((d: any) => ({ name: d.name, label: d.display_name_vi || d.action_type_name || d.name }))))
      .catch(() => {});
    undergroundWorkOrderApi.list({ fields: ['name', 'work_order_code', 'status'], order_by: 'work_order_code desc', limit_page_length: 200 })
      .then((r: any) => setWorkOrders(r)).catch(() => {});
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await drainageWorkLogApi.update(id, {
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
      setData(updated); setValues(updated);
      setBeforeImages(updated.before_images || []); setAfterImages(updated.after_images || []);
      setEditing(false); setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    if (data) { setValues(data as any); setBeforeImages((data as any).before_images || []); setAfterImages((data as any).after_images || []); }
  };
  const handleDelete = async () => {
    try { await drainageWorkLogApi.delete(id); router.push('/work-logs'); }
    catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); setDeleteOpen(false); }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy nhật ký.</Alert></Box>;

  const workOrderCodeDisplay = workOrders.find(wo => wo.name === data.work_order)?.work_order_code || data.work_order;
  const actionTypeLabel = actionTypes.find(a => a.name === data.action_type)?.label || data.action_type;

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.work_log_code || data.name}
        icon="ri-file-list-2-line"
        actions={
          editing ? (
            <><Button variant="outlined" onClick={handleCancelEdit}>Hủy</Button><Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button></>
          ) : (
            <>
              <Tooltip title={lockTooltip} disableHoverListener={canModify}>
                <span>
                  <Button variant="outlined" disabled={!canModify} startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
                </span>
              </Tooltip>
              <Tooltip title={deleteTooltip} disableHoverListener={canDelete}>
                <span>
                  <Button variant="outlined" color="error" disabled={!canDelete} onClick={() => setDeleteOpen(true)}>Xóa</Button>
                </span>
              </Tooltip>
            </>
          )
        }
      />

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <DetailSection title="Thông tin nhật ký thi công" icon="ri-file-list-3-line">
          {editing ? (
            <Grid container spacing={2} mb={3}>
              {/* Mã nhật ký (readonly) */}
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth label="Mã nhật ký" value={values.work_log_code || ''} InputProps={{ readOnly: true }} />
              </Grid>

              {/* Lệnh công việc */}
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth select label="Lệnh công việc" value={values.work_order || ''}
                  onChange={e => set('work_order', e.target.value)}>
                  <MenuItem value=""><em>Chọn</em></MenuItem>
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
                <TextField size="small" fullWidth label="Ngày thi công" type="datetime-local" value={values.log_datetime || ''}
                  onChange={e => set('log_datetime', e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>

              {/* Loại công tác */}
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth select label="Loại công tác (tình trạng)" value={values.action_type || ''}
                  onChange={e => set('action_type', e.target.value)}>
                  <MenuItem value=""><em>Chọn</em></MenuItem>
                  {actionTypes.map(a => <MenuItem key={a.name} value={a.name}>{a.label}</MenuItem>)}
                </TextField>
              </Grid>

              {/* Thành phần thay thế */}
              <Grid item xs={12} sm={4}>
                <DrainageCategorySelect
                  size="small"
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
                <TextField size="small" fullWidth label="Người thực hiện" value={values.executor_name || ''}
                  onChange={e => set('executor_name', e.target.value)} />
              </Grid>

              {/* Đơn vị thực hiện */}
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Đơn vị thực hiện" value={values.execution_team || ''}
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
                <TextField size="small" fullWidth label="Bùn nạo vét (m³)" type="number" value={values.sediment_volume_m3 || ''}
                  onChange={e => set('sediment_volume_m3', e.target.value)} />
              </Grid>

              {/* Vật tư */}
              <Grid item xs={12} sm={8}>
                <TextField size="small" fullWidth label="Vật tư sử dụng" value={values.material_used || ''}
                  onChange={e => set('material_used', e.target.value)} />
              </Grid>

              {/* Mô tả */}
              <Grid item xs={12}>
                <TextField size="small" fullWidth multiline rows={3} label="Mô tả / kết quả công việc" value={values.work_result || ''}
                  onChange={e => set('work_result', e.target.value)} />
              </Grid>

              {/* Ghi chú */}
              <Grid item xs={12}>
                <TextField size="small" fullWidth multiline rows={2} label="Ghi chú / phát sinh" value={values.issue_found || ''}
                  onChange={e => set('issue_found', e.target.value)} />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã nhật ký', data.work_log_code],
                ['Lệnh công việc', workOrderCodeDisplay],
                ['Ngày thi công', data.log_datetime ? formatDateTimeVN(data.log_datetime) : null],
                ['Loại công tác', actionTypeLabel],
                ['Người thực hiện', data.executor_name],
                ['Đơn vị thực hiện', data.execution_team],
                ['Bùn nạo vét', data.sediment_volume_m3 ? `${data.sediment_volume_m3} m³` : null],
                ['Thành phần thay thế', data.component_replaced || null],
                ['Vật tư sử dụng', data.material_used],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}

              <DetailField
                label="Tiến độ thi công"
                value={
                  data.progress_percent != null ? (
                    <Box display="flex" alignItems="center" gap={1}>
                      <LinearProgress variant="determinate" value={Math.round(data.progress_percent)} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                      <span>{Math.round(data.progress_percent)}%</span>
                    </Box>
                  ) : undefined
                }
              />

              {data.work_result && <DetailField fullWidth label="Mô tả / kết quả công việc" value={data.work_result} />}
              {data.issue_found && <DetailField fullWidth label="Ghi chú / phát sinh" value={data.issue_found} />}
            </Grid>
          )}
        </DetailSection>

        <DetailSection title="Ảnh trước thi công" icon="ri-image-line">
          <MediaPickerMulti label="Ảnh trước thi công" value={beforeImages} onChange={setBeforeImages} accept={['image']} sourceDoctype="Drainage Work Log" sourceName={id} disabled={!editing} />
        </DetailSection>

        <DetailSection title="Ảnh sau thi công" icon="ri-image-2-line">
          <MediaPickerMulti label="Ảnh sau thi công" value={afterImages} onChange={setAfterImages} accept={['image']} sourceDoctype="Drainage Work Log" sourceName={id} disabled={!editing} />
        </DetailSection>
      </Box>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa nhật ký &quot;{data.work_log_code}&quot;?</DialogContentText></DialogContent>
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
