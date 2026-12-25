'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import MenuItem from '@mui/material/MenuItem';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TableContainer from '@mui/material/TableContainer';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import dynamic from 'next/dynamic';
import { floodEventApi, drainageAssetApi, drainageDirectoryApi, undergroundIncidentApi, pumpOperationLogApi } from '@/lib/services/drainageApi';
import { drainageApi } from '@/lib/services/api';
import Tooltip from '@mui/material/Tooltip';
import { FLOOD_EVENT_STATUS_OPTIONS, ASSET_STATUS_DURING_FLOOD_OPTIONS, DRAIN_INCIDENT_STATUS_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import { FLOOD_EVENT_LOCKED_STATUSES, canBypassStatusLock, lockedMessage } from '@/utils/statusLock';
import { useUser } from '@/lib/store/UserContext';
import { validateDateRange } from '@/utils/validators';
import { DetailPageHeader, DetailSection, DetailField } from '@/components/detail';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import type { FloodEvent } from '@/models/flood-event';
import type { UndergroundIncident } from '@/models/drainage-incident';
import type { PumpOperationLog } from '@/models/pump-operation-log';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { formatDateTimeVN } from '@/utils/datetime'

const AssetViewMap = dynamic(
  () => import('@/components/maps/AssetViewMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);
const AssetSelectionMap = dynamic(
  () => import('@/components/maps/AssetSelectionMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

const assetLabel = (asset?: any | null, fallback?: string) =>
  asset ? (asset.asset_name || asset.asset_code || asset.name || '') : (fallback || '');

export default function FloodEventDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const { roles } = useUser();
  const [data, setData] = useState<FloodEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);

  const statusLocked = !canBypassStatusLock(roles) && FLOOD_EVENT_LOCKED_STATUSES.includes(data?.status || '');
  const canModify = !statusLocked;
  const lockTooltip = statusLocked
    ? lockedMessage(getOptionLabel(FLOOD_EVENT_STATUS_OPTIONS, data?.status) || data?.status || '')
    : '';

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  // Đang ở edit mode (kể cả vào bằng ?edit=true) mà dữ liệu tải về cho thấy đã
  // khóa -> thoát edit mode.
  useEffect(() => {
    if (editing && data && !canModify) setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, canModify]);
  const [values, setValues] = useState<Record<string, any>>({});
  const [affectedAssets, setAffectedAssets] = useState<any[]>([]);
  const [assetDetails, setAssetDetails] = useState<Record<string, any>>({});
  const [relatedIncidents, setRelatedIncidents] = useState<UndergroundIncident[]>([]);
  const [relatedPumpLogs, setRelatedPumpLogs] = useState<PumpOperationLog[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // Chọn tài sản khi chỉnh sửa (layer + tìm kiếm theo tên).
  const [layerOptions, setLayerOptions] = useState<{ id: string; name: string }[]>([]);
  const [selectedLayer, setSelectedLayer] = useState('');
  const [layerLoading, setLayerLoading] = useState(false);
  const [assetOptions, setAssetOptions] = useState<any[]>([]);
  const [assetSearchText, setAssetSearchText] = useState('');
  const [assetLoading, setAssetLoading] = useState(false);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [pickerAssets, setPickerAssets] = useState<any[]>([]);

  useBreadcrumb(data?.event_code || data?.name || id);

  const fetchAssetDetails = async (assets: any[]) => {
    const names: string[] = assets.map(a => a.drainage_asset).filter(Boolean);
    const details = await Promise.all(names.map(async (name: string) => {
      const doc = await drainageAssetApi.get(name).catch(() => null);
      if (doc && doc.gis_id) {
        const gisDoc = await drainageApi.getDrainageAsset(doc.gis_id).catch(() => null);
        if (gisDoc && (gisDoc as any).geometry) {
          return { ...doc, geometry: (gisDoc as any).geometry };
        }
      }
      return doc;
    }));
    setAssetDetails(prev => {
      const next = { ...prev };
      details.filter(Boolean).forEach((d: any) => { next[d.name] = d; });
      return next;
    });
  };

  useEffect(() => {
    if (!id) return;
    floodEventApi.get(id).then((r: any) => {
      setData(r); setValues(r);
      const assets = r.affected_assets || [];
      setAffectedAssets(assets);
      fetchAssetDetails(assets);
      setLoading(false);
    }).catch(() => setLoading(false));

    undergroundIncidentApi.list({
      filters: [['related_flood_event', '=', id]],
      fields: ['name', 'incident_code', 'incident_type', 'incident_level', 'status', 'incident_datetime'],
      order_by: 'incident_datetime desc',
      limit_page_length: 50,
    }).then(rows => setRelatedIncidents(rows as any)).catch(() => {});

    pumpOperationLogApi.list({
      filters: [['related_flood_event', '=', id]],
      fields: ['name', 'log_code', 'pumping_station', 'operation_start', 'operation_end', 'duration_hours', 'trigger_type', 'total_flow_m3'],
      order_by: 'operation_start desc',
      limit_page_length: 50,
    }).then(rows => setRelatedPumpLogs(rows as any)).catch(() => {});
  }, [id]);

  useEffect(() => {
    setLayerLoading(true);
    drainageDirectoryApi.list()
      .then(setLayerOptions)
      .catch(console.error)
      .finally(() => setLayerLoading(false));
  }, []);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(async () => {
      if (!selectedLayer) {
        setAssetOptions(Object.values(assetDetails));
        setAssetLoading(false);
        return;
      }
      setAssetLoading(true);
      try {
        const filters: any[][] = [['id_directory', '=', selectedLayer]];
        if (assetSearchText) filters.push(['asset_name', 'like', `%${assetSearchText}%`]);
        const result = await drainageAssetApi.list({ fields: ['name', 'id_directory', 'asset_name', 'asset_code', 'gis_id'], filters, limit_page_length: 20 });
        setAssetOptions(prev => {
          const existing = new Set(result.map((r: any) => r.name));
          return [...result, ...prev.filter((p: any) => !existing.has(p.name))];
        });
      } finally { setAssetLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [assetSearchText, editing, selectedLayer, assetDetails]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const updAsset = (i: number, f: string, v: any) => setAffectedAssets(p => p.map((r, j) => j === i ? { ...r, [f]: v } : r));

  const openMapPicker = () => {
    setPickerAssets(affectedAssets.map(r => assetDetails[r.drainage_asset]).filter(Boolean));
    setMapPickerOpen(true);
  };

  const confirmMapPicker = () => {
    const pickedNames = new Set(pickerAssets.map(a => a.name));
    const keptRows = affectedAssets.filter(r => pickedNames.has(r.drainage_asset));
    const keptNames = new Set(keptRows.map(r => r.drainage_asset));
    const newRows = pickerAssets
      .filter(a => !keptNames.has(a.name))
      .map(a => ({ drainage_asset: a.name, asset_status_during_flood: '' }));
    setAffectedAssets([...keptRows, ...newRows]);
    setAssetDetails(prev => {
      const next = { ...prev };
      pickerAssets.forEach(a => { next[a.name] = a; });
      return next;
    });
    setMapPickerOpen(false);
  };

  const handleSave = async () => {
    const dateError = validateDateRange(values.start_datetime, values.end_datetime);
    if (dateError) {
      setToast({ open: true, message: dateError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const payload = { ...values, affected_assets: affectedAssets };
      const updated = await floodEventApi.update(id, payload) as any;
      const assets = updated.affected_assets || [];
      setData(updated); setValues(updated); setAffectedAssets(assets);
      fetchAssetDetails(assets);
      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); }
    finally { setSaving(false); }
  };
  const handleDelete = async () => {
    try { await floodEventApi.delete(id); router.push('/flood-events'); }
    catch (err: any) { setToast({ open: true, message: err.message, severity: 'error' }); setDeleteOpen(false); }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={500} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy sự kiện ngập.</Alert></Box>;

  const mapAssets = Object.values(assetDetails);

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.event_code || data.name}
        icon="ri-flood-line"
        actions={
          editing ? (
            <><Button variant="outlined" onClick={() => { setEditing(false); if (data) { setValues(data as any); setAffectedAssets((data as any).affected_assets || []); } }}>Hủy</Button><Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button></>
          ) : (
            <>
              <Tooltip title={lockTooltip} disableHoverListener={canModify}>
                <span>
                  <Button variant="outlined" disabled={!canModify} startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
                </span>
              </Tooltip>
              <Tooltip title={lockTooltip} disableHoverListener={!statusLocked}>
                <span>
                  <Button variant="outlined" color="error" disabled={statusLocked} onClick={() => setDeleteOpen(true)}>Xóa</Button>
                </span>
              </Tooltip>
            </>
          )
        }
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label="Thông tin sự kiện ngập" />
        <Tab label={`Tài sản bị ảnh hưởng (${affectedAssets.length})`} />
        <Tab label={`Liên quan (${relatedIncidents.length + relatedPumpLogs.length})`} />
      </Tabs>

      {tab === 0 && (
        <DetailSection title="Thông tin sự kiện ngập" icon="ri-file-list-3-line">
          {editing ? (
            <Grid container spacing={2} mb={3}>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã sự kiện" value={values.event_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" select fullWidth label="Trạng thái" value={values.status || ''} onChange={e => set('status', e.target.value)}><MenuItem value="">—</MenuItem>{FLOOD_EVENT_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><DrainageCategorySelect size="small" doctype="Catchment Zone" labelField="zone_name" label="Vùng thu nước" value={values.catchment_zone || ''} onChange={v => set('catchment_zone', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Bắt đầu" type="datetime-local" value={values.start_datetime || ''} onChange={e => set('start_datetime', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Kết thúc" type="datetime-local" value={values.end_datetime || ''} onChange={e => set('end_datetime', e.target.value)} InputLabelProps={{ shrink: true }} error={!!validateDateRange(values.start_datetime, values.end_datetime)} helperText={validateDateRange(values.start_datetime, values.end_datetime)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ sâu tối đa (cm)" type="number" inputProps={{ min: 0 }} value={values.max_flood_depth_cm || ''} onChange={e => set('max_flood_depth_cm', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Lượng mưa kích hoạt (mm)" type="number" inputProps={{ min: 0 }} value={values.triggering_rainfall_mm || ''} onChange={e => set('triggering_rainfall_mm', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={2} label="Mô tả" value={values.flood_description || ''} onChange={e => set('flood_description', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={2} label="Biện pháp ứng phó" value={values.response_notes || ''} onChange={e => set('response_notes', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã sự kiện', data.event_code],
                ['Trạng thái', FLOOD_EVENT_STATUS_OPTIONS.find(o => o.value === data.status)?.label || data.status],
                ['Vùng thu nước', data.catchment_zone],
                ['Bắt đầu', data.start_datetime ? formatDateTimeVN(data.start_datetime) : null],
                ['Kết thúc', data.end_datetime ? formatDateTimeVN(data.end_datetime) : null],
                ['Độ sâu tối đa', data.max_flooding_depth_cm ? `${data.max_flooding_depth_cm} cm` : null],
                ['Lượng mưa kích hoạt', data.triggering_rainfall_mm ? `${data.triggering_rainfall_mm} mm` : null]
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              {data.flood_description && <DetailField fullWidth label="Mô tả" value={data.flood_description} />}
              {data.response_notes && <DetailField fullWidth label="Biện pháp ứng phó" value={data.response_notes} />}
            </Grid>
          )}
        </DetailSection>
      )}

      {tab === 1 && (
        <DetailSection
          title="Tài sản bị ảnh hưởng"
          icon="ri-building-2-line"
          noPadding
          actions={
            <Box display="flex" gap={1}>
              {!editing && mapAssets.length > 0 && (
                <Button size="small" variant="outlined" startIcon={<i className="ri-map-2-line" />} onClick={() => setMapOpen(true)}>
                  Xem trên bản đồ
                </Button>
              )}
              {editing && (
                <>
                  <Button size="small" variant="outlined" startIcon={<i className="ri-map-pin-line" />} onClick={openMapPicker}>
                    Chọn trên bản đồ
                  </Button>
                  <Button size="small" startIcon={<i className="ri-add-line" />} onClick={() => setAffectedAssets(p => [...p, { drainage_asset: '', asset_status_during_flood: '' }])}>
                    Thêm tài sản
                  </Button>
                </>
              )}
            </Box>
          }
        >
          {editing && (
            <Box px={3} pt={2.5}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField fullWidth select size="small" label="Lớp thoát nước" value={selectedLayer} onChange={e => { setSelectedLayer(e.target.value); setAssetOptions([]); setAssetSearchText(''); }} disabled={layerLoading}>
                    <MenuItem value=""><em>Chọn lớp</em></MenuItem>
                    {layerOptions.map(layer => <MenuItem key={layer.id} value={layer.id}>{layer.name}</MenuItem>)}
                  </TextField>
                </Grid>
              </Grid>
            </Box>
          )}
          <TableContainer>
            <Table size="small">
              <TableHead><TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell><strong>Tài sản</strong></TableCell>
                <TableCell><strong>Tình trạng</strong></TableCell>
                {editing && <TableCell sx={{ width: 60 }} />}
              </TableRow></TableHead>
              <TableBody>
                {affectedAssets.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={editing ? 3 : 2} align="center" sx={{ color: 'text.secondary', py: 2 }}>
                      Chưa có thông tin tài sản bị ảnh hưởng.
                    </TableCell>
                  </TableRow>
                ) : affectedAssets.map((row, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      {editing ? (
                        <Autocomplete
                          size="small"
                          disabled={!selectedLayer}
                          options={assetOptions}
                          value={assetOptions.find(opt => opt.name === row.drainage_asset) || (row.drainage_asset ? assetDetails[row.drainage_asset] || null : null)}
                          getOptionLabel={opt => assetLabel(opt)}
                          isOptionEqualToValue={(o, v) => o.name === v.name}
                          onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setAssetSearchText(v); }}
                          onChange={(_, v) => updAsset(i, 'drainage_asset', v?.name || '')}
                          loading={assetLoading}
                          sx={{ minWidth: 220 }}
                          renderInput={params => <TextField {...params} placeholder={selectedLayer ? 'Chọn tài sản' : 'Chọn lớp trước'} InputProps={{ ...params.InputProps, endAdornment: <>{assetLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }} />}
                        />
                      ) : (
                        assetLabel(assetDetails[row.drainage_asset || ''], row.drainage_asset) || '—'
                      )}
                    </TableCell>
                    <TableCell>{editing ? <TextField select size="small" fullWidth value={row.asset_status_during_flood || ''} onChange={e => updAsset(i, 'asset_status_during_flood', e.target.value)}><MenuItem value="">—</MenuItem>{ASSET_STATUS_DURING_FLOOD_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField> : ASSET_STATUS_DURING_FLOOD_OPTIONS.find(o => o.value === row.asset_status_during_flood)?.label || row.asset_status_during_flood || '—'}</TableCell>
                    {editing && <TableCell align="center"><IconButton size="small" color="error" onClick={() => setAffectedAssets(p => p.filter((_, j) => j !== i))}><i className="ri-delete-bin-line" /></IconButton></TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </DetailSection>
      )}

      {tab === 2 && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          <DetailSection title={`Sự cố liên quan (${relatedIncidents.length})`} icon="ri-alarm-warning-line" noPadding>
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã sự cố</strong></TableCell>
                  <TableCell><strong>Thời gian</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell><strong>Mức độ</strong></TableCell>
                  <TableCell><strong>Trạng thái</strong></TableCell>
                </TableRow></TableHead>
                <TableBody>
                  {relatedIncidents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ color: 'text.secondary', py: 2 }}>
                        Chưa có sự cố nào gắn với sự kiện ngập này.
                      </TableCell>
                    </TableRow>
                  ) : relatedIncidents.map(inc => {
                    const status = DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === inc.status);
                    return (
                      <TableRow key={inc.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/incidents/${encodeURIComponent(inc.name)}`)}>
                        <TableCell sx={{ fontFamily: 'monospace' }}>{inc.incident_code}</TableCell>
                        <TableCell>{inc.incident_datetime ? formatDateTimeVN(inc.incident_datetime) : '—'}</TableCell>
                        <TableCell>{inc.incident_type || '—'}</TableCell>
                        <TableCell>{inc.incident_level || '—'}</TableCell>
                        <TableCell>{status ? <Chip size="small" label={status.label} color={status.color} /> : (inc.status || '—')}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </DetailSection>

          <DetailSection
            title={`Nhật ký bơm liên quan (${relatedPumpLogs.length})`}
            icon="ri-drop-line"
            noPadding
            actions={
              <Button size="small" startIcon={<i className="ri-add-line" />} onClick={() => router.push(`/pump-logs/create?flood_event=${encodeURIComponent(id)}`)}>
                Tạo nhật ký bơm
              </Button>
            }
          >
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã NKB</strong></TableCell>
                  <TableCell><strong>Trạm bơm</strong></TableCell>
                  <TableCell><strong>Bắt đầu</strong></TableCell>
                  <TableCell><strong>Thời lượng</strong></TableCell>
                  <TableCell><strong>Kích hoạt</strong></TableCell>
                  <TableCell><strong>Tổng lưu lượng</strong></TableCell>
                </TableRow></TableHead>
                <TableBody>
                  {relatedPumpLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ color: 'text.secondary', py: 2 }}>
                        Chưa có nhật ký bơm nào gắn với sự kiện ngập này.
                      </TableCell>
                    </TableRow>
                  ) : relatedPumpLogs.map(log => (
                    <TableRow key={log.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/pump-logs/${encodeURIComponent(log.name)}`)}>
                      <TableCell sx={{ fontFamily: 'monospace' }}>{log.log_code}</TableCell>
                      <TableCell>{log.pumping_station}</TableCell>
                      <TableCell>{log.operation_start ? formatDateTimeVN(log.operation_start) : '—'}</TableCell>
                      <TableCell>{log.duration_hours != null ? `${log.duration_hours} giờ` : '—'}</TableCell>
                      <TableCell>{log.trigger_type || '—'}</TableCell>
                      <TableCell>{log.total_flow_m3 != null ? `${log.total_flow_m3} m³` : '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </DetailSection>
        </Box>
      )}

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title="Bản đồ tài sản bị ảnh hưởng"
        count={mapAssets.length}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Đóng</Button>
        }
      >
        <AssetViewMap assets={mapAssets} height="100%" />
      </MapPickerDialog>

      <MapPickerDialog
        open={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        title="Chọn tài sản bị ảnh hưởng trên bản đồ"
        mode="select"
        count={pickerAssets.length}
        countLabel={`Đã chọn ${pickerAssets.length}`}
        actions={
          <>
            <Button onClick={() => setMapPickerOpen(false)}>Hủy</Button>
            <Button onClick={confirmMapPicker} variant="contained" size="small">Xong</Button>
          </>
        }
      >
        <AssetSelectionMap
          infrastructureType="DRAINAGE"
          selectedAssets={pickerAssets}
          onChange={setPickerAssets}
          height="100%"
        />
      </MapPickerDialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa sự kiện &quot;{data.event_code}&quot;?</DialogContentText></DialogContent>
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
