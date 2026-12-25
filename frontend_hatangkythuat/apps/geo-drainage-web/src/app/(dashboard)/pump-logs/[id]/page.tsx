'use client';
import React, { useMemo, useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import PumpStationSelect from '@/components/PumpStationSelect';
import { drainageAssetApi, floodEventApi, pumpOperationLogApi } from '@/lib/services/drainageApi';
import { PUMP_TRIGGER_TYPE_OPTIONS } from '@/utils/undergroundOptions';
import type { FloodEvent } from '@/models/flood-event';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { useUser } from '@/lib/store/UserContext';
import { canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import { formatDateTimeVN } from '@/utils/datetime'

const toDatetimeLocal = (value?: string | null) => value ? value.slice(0, 16).replace(' ', 'T') : '';
const toNumberOrNull = (value: any) => value === '' || value === undefined || value === null ? null : Number(value);
const formatFloodEvent = (event?: FloodEvent) =>
  event ? [event.event_code || event.name, event.event_name, event.status].filter(Boolean).join(' - ') : '';

const buildPayload = (values: Record<string, any>): any => ({
  log_code: values.log_code,
  pumping_station: values.pumping_station,
  operation_start: values.operation_start || null,
  operation_end: values.operation_end || null,
  duration_hours: toNumberOrNull(values.duration_hours) as any,
  trigger_type: values.trigger_type || '',
  trigger_water_level_m: toNumberOrNull(values.trigger_water_level_m) as any,
  pumps_activated: toNumberOrNull(values.pumps_activated) as any,
  total_flow_m3: toNumberOrNull(values.total_flow_m3) as any,
  related_flood_event: values.related_flood_event || null,
  operator_name: values.operator_name || '',
  operation_notes: values.operation_notes || '',
  issues_during_operation: values.issues_during_operation || '',
});

export default function PumpLogDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const { roles, user } = useUser();
  const deleteAllowed = canDeleteRecord(roles, user, (data as any)?.owner);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  const [values, setValues] = useState<Record<string, any>>({});
  const [floodEvents, setFloodEvents] = useState<FloodEvent[]>([]);
  const [pumpStationName, setPumpStationName] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  useBreadcrumb(data?.log_code || data?.name || id);

  useEffect(() => {
    if (!id) return;
    pumpOperationLogApi.get(id).then((r: any) => {
      setData(r); setValues(r); setLoading(false);
      if (r?.pumping_station) {
        drainageAssetApi.get(r.pumping_station)
          .then((a: any) => setPumpStationName(a.asset_name || a.asset_code || r.pumping_station))
          .catch(() => setPumpStationName(r.pumping_station));
      }
    }).catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    floodEventApi.list({
      fields: ['name', 'event_code', 'event_name', 'start_datetime', 'status'],
      order_by: 'start_datetime desc',
      limit_page_length: 100,
    }).then(setFloodEvents).catch(err => console.error('Lỗi tải sự kiện ngập:', err));
  }, []);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const durationHours = useMemo(() => {
    if (!values.operation_start || !values.operation_end) return '';
    const start = new Date(values.operation_start).getTime();
    const end = new Date(values.operation_end).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '';
    return Number(((end - start) / 36e5).toFixed(2));
  }, [values.operation_start, values.operation_end]);

  useEffect(() => {
    if (!editing) return;
    setValues(prev => prev.duration_hours === durationHours ? prev : { ...prev, duration_hours: durationHours });
  }, [durationHours, editing]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await pumpOperationLogApi.update(id, buildPayload(values)) as any;
      setData(updated); setValues(updated); setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); }
    finally { setSaving(false); }
  };
  const handleDelete = async () => {
    try { await pumpOperationLogApi.delete(id); router.push('/pump-logs'); }
    catch (err: any) { setToast({ open: true, message: err.message, severity: 'error' }); setDeleteOpen(false); }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy nhật ký bơm.</Alert></Box>;

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.log_code || data.name}
        icon="ri-water-flash-line"
        actions={
          editing ? (
            <><Button variant="outlined" onClick={() => { setEditing(false); setValues(data); }}>Hủy</Button><Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button></>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Tooltip title={deleteAllowed ? '' : noDeleteMessage} disableHoverListener={deleteAllowed}>
                <span>
                  <Button variant="outlined" color="error" disabled={!deleteAllowed} onClick={() => setDeleteOpen(true)}>Xóa</Button>
                </span>
              </Tooltip>
            </>
          )
        }
      />

      <DetailSection title="Nhật ký vận hành bơm" icon="ri-file-list-3-line">
        {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã nhật ký" value={values.log_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12}><PumpStationSelect value={values.pumping_station || ''} onChange={value => set('pumping_station', value)} required /></Grid>
              <Grid item xs={12} sm={4}><TextField select size="small" fullWidth label="Loại kích hoạt" value={values.trigger_type || ''} onChange={e => set('trigger_type', e.target.value)}><MenuItem value="">—</MenuItem>{PUMP_TRIGGER_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Bắt đầu" type="datetime-local" value={toDatetimeLocal(values.operation_start)} onChange={e => set('operation_start', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Kết thúc" type="datetime-local" value={toDatetimeLocal(values.operation_end)} onChange={e => set('operation_end', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Thời gian vận hành (giờ)" type="number" value={values.duration_hours ?? ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mực nước kích hoạt (m)" type="number" value={values.trigger_water_level_m ?? ''} onChange={e => set('trigger_water_level_m', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Số bơm kích hoạt" type="number" value={values.pumps_activated ?? ''} onChange={e => set('pumps_activated', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tổng lưu lượng (m³)" type="number" value={values.total_flow_m3 ?? ''} onChange={e => set('total_flow_m3', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField select size="small" fullWidth label="Sự kiện ngập liên quan" value={values.related_flood_event || ''} onChange={e => set('related_flood_event', e.target.value)}>
                  <MenuItem value="">—</MenuItem>
                  {floodEvents.map(event => <MenuItem key={event.name} value={event.name}>{formatFloodEvent(event)}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Người vận hành" value={values.operator_name || ''} onChange={e => set('operator_name', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={2} label="Sự cố trong vận hành" value={values.issues_during_operation || ''} onChange={e => set('issues_during_operation', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={2} label="Ghi chú vận hành" value={values.operation_notes || ''} onChange={e => set('operation_notes', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã nhật ký', data.log_code],
                ['Trạm bơm', pumpStationName || data.pumping_station],
                ['Loại kích hoạt', PUMP_TRIGGER_TYPE_OPTIONS.find((o: any) => o.value === data.trigger_type)?.label || data.trigger_type],
                ['Bắt đầu', data.operation_start ? formatDateTimeVN(data.operation_start) : null],
                ['Kết thúc', data.operation_end ? formatDateTimeVN(data.operation_end) : null],
                ['Thời gian vận hành', data.duration_hours !== undefined && data.duration_hours !== null ? `${data.duration_hours} giờ` : null],
                ['Mực nước kích hoạt', data.trigger_water_level_m !== undefined && data.trigger_water_level_m !== null ? `${data.trigger_water_level_m} m` : null],
                ['Số bơm kích hoạt', data.pumps_activated],
                ['Tổng lưu lượng', data.total_flow_m3 !== undefined && data.total_flow_m3 !== null ? `${data.total_flow_m3} m³` : null],
                ['Sự kiện ngập liên quan', formatFloodEvent(floodEvents.find(event => event.name === data.related_flood_event)) || data.related_flood_event],
                ['Người vận hành', data.operator_name]
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              {data.issues_during_operation && <DetailField fullWidth label="Sự cố" value={data.issues_during_operation} />}
              {data.operation_notes && <DetailField fullWidth label="Ghi chú" value={data.operation_notes} />}
            </Grid>
          )}
      </DetailSection>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa nhật ký &quot;{data.log_code}&quot;?</DialogContentText></DialogContent>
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
