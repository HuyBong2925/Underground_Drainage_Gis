'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import MenuItem from '@mui/material/MenuItem';
import PumpStationSelect from '@/components/PumpStationSelect';
import { floodEventApi, pumpOperationLogApi } from '@/lib/services/drainageApi';
import { PUMP_TRIGGER_TYPE_OPTIONS, generateCode } from '@/utils/undergroundOptions';
import type { FloodEvent } from '@/models/flood-event';

const toNumberOrNull = (value: any) => value === '' || value === undefined || value === null ? null : Number(value);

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

export default function PumpLogCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const presetFloodEvent = searchParams?.get('flood_event') || '';
  const [values, setValues] = useState<Record<string, any>>({ log_code: generateCode('PL'), related_flood_event: presetFloodEvent });
  const [floodEvents, setFloodEvents] = useState<FloodEvent[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  useEffect(() => {
    floodEventApi.list({
      fields: ['name', 'event_code', 'event_name', 'start_datetime', 'status'],
      order_by: 'start_datetime desc',
      limit_page_length: 100,
    }).then(setFloodEvents).catch(err => console.error('Lỗi tải sự kiện ngập:', err));
  }, []);

  const backHref = presetFloodEvent ? `/flood-events/${encodeURIComponent(presetFloodEvent)}` : '/pump-logs';

  const durationHours = useMemo(() => {
    if (!values.operation_start || !values.operation_end) return '';
    const start = new Date(values.operation_start).getTime();
    const end = new Date(values.operation_end).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '';
    return Number(((end - start) / 36e5).toFixed(2));
  }, [values.operation_start, values.operation_end]);

  useEffect(() => {
    setValues(prev => prev.duration_hours === durationHours ? prev : { ...prev, duration_hours: durationHours });
  }, [durationHours]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      const created = await pumpOperationLogApi.create(buildPayload(values)) as any;
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      const target = presetFloodEvent ? backHref : '/pump-logs/' + encodeURIComponent(created.name || '');
      setTimeout(() => router.push(target), 1000);
    } catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); }
    finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push(backHref)}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h5" fontWeight="600">Thêm nhật ký vận hành bơm</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push(backHref)}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Thêm nhật ký'}</Button>
          </Box>
        </Box>
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={2}>
              <Grid item xs={12} ><PumpStationSelect value={values.pumping_station || ''} onChange={value => set('pumping_station', value)} required /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Mã nhật ký" value={values.log_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField select fullWidth label="Loại kích hoạt" value={values.trigger_type || ''} onChange={e => set('trigger_type', e.target.value)}><MenuItem value="">—</MenuItem>{PUMP_TRIGGER_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Bắt đầu" type="datetime-local" value={values.operation_start || ''} onChange={e => set('operation_start', e.target.value)} InputLabelProps={{ shrink: true }} required /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Kết thúc" type="datetime-local" value={values.operation_end || ''} onChange={e => set('operation_end', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Thời gian vận hành (giờ)" type="number" value={values.duration_hours ?? ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Mực nước kích hoạt (m)" type="number" value={values.trigger_water_level_m ?? ''} onChange={e => set('trigger_water_level_m', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Số bơm kích hoạt" type="number" value={values.pumps_activated ?? ''} onChange={e => set('pumps_activated', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Tổng lưu lượng (m³)" type="number" value={values.total_flow_m3 ?? ''} onChange={e => set('total_flow_m3', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField select fullWidth label="Sự kiện ngập liên quan" value={values.related_flood_event || ''} onChange={e => set('related_flood_event', e.target.value)}>
                  <MenuItem value="">—</MenuItem>
                  {floodEvents.map(event => (
                    <MenuItem key={event.name} value={event.name}>
                      {[event.event_code || event.name, event.event_name, event.status].filter(Boolean).join(' - ')}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Người vận hành" value={values.operator_name || ''} onChange={e => set('operator_name', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Sự cố trong vận hành" value={values.issues_during_operation || ''} onChange={e => set('issues_during_operation', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={2} label="Ghi chú vận hành" value={values.operation_notes || ''} onChange={e => set('operation_notes', e.target.value)} /></Grid>
            </Grid>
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
