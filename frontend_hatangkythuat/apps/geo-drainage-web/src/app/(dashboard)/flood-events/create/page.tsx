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
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import MenuItem from '@mui/material/MenuItem';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import dynamic from 'next/dynamic';
import { floodEventApi, drainageAssetApi, drainageDirectoryApi } from '@/lib/services/drainageApi';
import { FLOOD_EVENT_STATUS_OPTIONS, ASSET_STATUS_DURING_FLOOD_OPTIONS, generateCode } from '@/utils/undergroundOptions';
import { validateDateRange } from '@/utils/validators';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';

const AssetSelectionMap = dynamic(
  () => import('@/components/maps/AssetSelectionMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

const assetLabel = (asset?: any | null) => asset ? (asset.asset_name || asset.asset_code || asset.name || '') : '';

export default function FloodEventCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({ status: 'Active', event_code: generateCode('FE') });
  const [affectedAssets, setAffectedAssets] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const [layerOptions, setLayerOptions] = useState<{ id: string; name: string }[]>([]);
  const [selectedLayer, setSelectedLayer] = useState('');
  const [layerLoading, setLayerLoading] = useState(false);
  const [assetOptions, setAssetOptions] = useState<any[]>([]);
  const [assetSearchText, setAssetSearchText] = useState('');
  const [assetLoading, setAssetLoading] = useState(false);
  const [assetDetails, setAssetDetails] = useState<Record<string, any>>({});
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [pickerAssets, setPickerAssets] = useState<any[]>([]);

  useEffect(() => {
    setLayerLoading(true);
    drainageDirectoryApi.list()
      .then(setLayerOptions)
      .catch(console.error)
      .finally(() => setLayerLoading(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!selectedLayer) { setAssetOptions([]); setAssetLoading(false); return; }
      setAssetLoading(true);
      try {
        const filters: any[][] = [['id_directory', '=', selectedLayer]];
        if (assetSearchText) filters.push(['asset_name', 'like', `%${assetSearchText}%`]);
        const result = await drainageAssetApi.list({ fields: ['name', 'id_directory', 'asset_name', 'asset_code', 'gis_id'], filters, limit_page_length: 20 });
        setAssetOptions(result);
        setAssetDetails(prev => {
          const next = { ...prev };
          result.forEach((r: any) => { next[r.name] = r; });
          return next;
        });
      } finally { setAssetLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [assetSearchText, selectedLayer]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dateError = validateDateRange(values.start_datetime, values.end_datetime);
    if (dateError) {
      setToast({ open: true, message: dateError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const payload = { ...values, affected_assets: affectedAssets.filter(a => a.drainage_asset) };
      const created = await floodEventApi.create(payload) as any;
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      setTimeout(() => router.push('/flood-events/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); }
    finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push('/flood-events')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h6" fontWeight="bold">Thêm sự kiện ngập mới</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push('/flood-events')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
          </Box>
        </Box>
        <Card sx={{ mb: 2 }}>
          <CardHeader title="Sự kiện ngập" />
          <Divider />
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Mã sự kiện" value={values.event_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField select fullWidth size="small" label="Trạng thái" value={values.status || ''} onChange={e => set('status', e.target.value)}>{FLOOD_EVENT_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><DrainageCategorySelect doctype="Catchment Zone" size="small" labelField="zone_name" label="Vùng thu nước" value={values.catchment_zone || ''} onChange={v => set('catchment_zone', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Bắt đầu" type="datetime-local" value={values.start_datetime || ''} onChange={e => set('start_datetime', e.target.value)} InputLabelProps={{ shrink: true }} required /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Kết thúc" type="datetime-local" value={values.end_datetime || ''} onChange={e => set('end_datetime', e.target.value)} InputLabelProps={{ shrink: true }} error={!!validateDateRange(values.start_datetime, values.end_datetime)} helperText={validateDateRange(values.start_datetime, values.end_datetime)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Độ sâu tối đa (cm)" type="number" inputProps={{ min: 0 }} value={values.max_flood_depth_cm || ''} onChange={e => set('max_flood_depth_cm', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Lượng mưa kích hoạt (mm)" type="number" inputProps={{ min: 0 }} value={values.triggering_rainfall_mm || ''} onChange={e => set('triggering_rainfall_mm', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth size="small" multiline rows={2} label="Mô tả" value={values.flood_description || ''} onChange={e => set('flood_description', e.target.value)} /></Grid>
              <Grid item xs={12}><TextField fullWidth size="small" multiline rows={2} label="Biện pháp ứng phó" value={values.response_notes || ''} onChange={e => set('response_notes', e.target.value)} /></Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader
            title="Tài sản bị ảnh hưởng"
            action={
              <Box display="flex" gap={1}>
                <Button size="small" variant="outlined" startIcon={<i className="ri-map-pin-line" />} onClick={openMapPicker}>
                  Chọn trên bản đồ
                </Button>
                <Button size="small" startIcon={<i className="ri-add-line" />} onClick={() => setAffectedAssets(p => [...p, { drainage_asset: '', asset_status_during_flood: '' }])}>
                  Thêm tài sản
                </Button>
              </Box>
            }
          />
          <Divider />
          <CardContent>
            <Grid container spacing={2} mb={2}>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth select size="small" label="Lớp thoát nước" value={selectedLayer} onChange={e => { setSelectedLayer(e.target.value); setAssetSearchText(''); }} disabled={layerLoading}>
                  <MenuItem value=""><em>Chọn lớp</em></MenuItem>
                  {layerOptions.map(layer => <MenuItem key={layer.id} value={layer.id}>{layer.name}</MenuItem>)}
                </TextField>
              </Grid>
            </Grid>

            {affectedAssets.length === 0 ? (
              <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa chọn tài sản nào.</Typography>
            ) : (
              <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                <Table size="small">
                  <TableHead><TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Tài sản</strong></TableCell>
                    <TableCell><strong>Tình trạng</strong></TableCell>
                    <TableCell sx={{ width: 60 }} />
                  </TableRow></TableHead>
                  <TableBody>
                    {affectedAssets.map((row, i) => (
                      <TableRow key={i}>
                        <TableCell>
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
                        </TableCell>
                        <TableCell>
                          <TextField select size="small" fullWidth value={row.asset_status_during_flood || ''} onChange={e => updAsset(i, 'asset_status_during_flood', e.target.value)}>
                            <MenuItem value="">—</MenuItem>
                            {ASSET_STATUS_DURING_FLOOD_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                          </TextField>
                        </TableCell>
                        <TableCell align="center">
                          <IconButton size="small" color="error" onClick={() => setAffectedAssets(p => p.filter((_, j) => j !== i))}><i className="ri-delete-bin-line" /></IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </form>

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

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
