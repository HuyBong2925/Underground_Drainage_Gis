'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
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
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Autocomplete from '@mui/material/Autocomplete';
import { validateDateRange } from '@/utils/validators';
import CircularProgress from '@mui/material/CircularProgress';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Tooltip from '@mui/material/Tooltip';
import { DRAIN_WORK_ORDER_STATUS_OPTIONS, TARGET_COMPONENT_OPTIONS, WATER_SUPPLY_TARGET_COMPONENT_OPTIONS, getInfrastructureTypeLabel, getOptionLabel, formatChangeHistoryNote } from '@/utils/undergroundOptions';
import {
  WO_LOCKED_EDIT_STATUSES,
  WO_DELETABLE_STATUSES,
  canBypassStatusLock,
  lockedMessage,
} from '@/utils/statusLock';
import { DetailPageHeader, DetailSection, DetailField, DetailTimeline, type DetailTimelineEvent } from '@/components/detail';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import type { UndergroundWorkOrder, UndergroundWorkOrderAsset } from '@/models/drainage-work-order';
import type { DrainageAsset } from '@/models/drainage-asset';
import type { Unit } from '@/models/unit';
import type { User } from '@/models/user';
import type { DrainageWorkLog } from '@/models/drainage-work-log';
import type { DrainageAcceptance } from '@/models/drainage-acceptance';
import { drainageAssetApi, drainageCategoryApi, drainageDirectoryApi, undergroundWorkOrderApi, undergroundIncidentApi, undergroundInspectionApi, drainageWorkLogApi, drainageAcceptanceApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetApi, waterSupplyDirectoryApi, waterSupplyGisApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi, electricCableGisApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi, telecomCableGisApi } from '@/lib/services/telecomCableApi';
import { userApi } from '@/lib/services/userApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { drainageApi } from '@/lib/services/api';
import { undergroundApi } from '@/lib/services/undergroundApi';
import { useUser } from '@/lib/store/UserContext';
import dynamic from 'next/dynamic';
import { formatDateVN, formatDateTimeVN } from '@/utils/datetime'

const assetApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetApi;
    case 'ELECTRIC_CABLE': return electricCableAssetApi;
    case 'TELECOM_CABLE': return telecomCableAssetApi;
    default: return drainageAssetApi;
  }
};

const gisAssetByInfraType = (infraType: string | undefined, gisId: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyGisApi.getAsset(gisId);
    case 'ELECTRIC_CABLE': return electricCableGisApi.getAsset(gisId);
    case 'TELECOM_CABLE': return telecomCableGisApi.getAsset(gisId);
    default: return drainageApi.getDrainageAsset(gisId);
  }
};

const AssetViewMap = dynamic(
  () => import('@/components/maps/AssetViewMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

type DrainageLayer = { id: string; name: string };

const ImageThumbnails = ({ images }: { images?: Array<{ file_url?: string; image_label?: string }> }) => {
  if (!images?.length) return <>—</>;
  return (
    <Box display="flex" gap={0.5} flexWrap="wrap">
      {images.map((img, idx) => (
        <a key={idx} href={img.file_url} target="_blank" rel="noopener noreferrer" title={img.image_label || ''}>
          <Box
            component="img"
            src={img.file_url}
            alt={img.image_label || ''}
            sx={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}
          />
        </a>
      ))}
    </Box>
  );
};

export default function UndergroundWorkOrderDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const workTypeMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name');
  const priorityMap = useDrainageCategoryMap('Drain Priority Level', 'priority_level_name');
  const [data, setData] = useState<UndergroundWorkOrder | null>(null);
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
  const [assetList, setAssetList] = useState<UndergroundWorkOrderAsset[]>([]);
  const [mapOpen, setMapOpen] = useState(false);
  const [sourceDetail, setSourceDetail] = useState<{ type: 'incident' | 'inspection'; name: string; code: string } | null>(null);
  const [unitDetail, setUnitDetail] = useState<Unit | null>(null);
  const [personDetail, setPersonDetail] = useState<User | null>(null);
  const [assetDetails, setAssetDetails] = useState<Record<string, any>>({});
  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [layerOptions, setLayerOptions] = useState<DrainageLayer[]>([]);
  const [assetOptions, setAssetOptions] = useState<any[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [userSearchText, setUserSearchText] = useState('');
  const [selectedLayer, setSelectedLayer] = useState('');
  const [assetSearchText, setAssetSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [userLoading, setUserLoading] = useState(false);
  const [layerLoading, setLayerLoading] = useState(false);
  const [assetLoading, setAssetLoading] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [workLogs, setWorkLogs] = useState<DrainageWorkLog[]>([]);
  const [acceptances, setAcceptances] = useState<DrainageAcceptance[]>([]);
  const [tab, setTab] = useState(0);
  const [changeHistory, setChangeHistory] = useState<DetailTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    if (!data?.name) return;
    setHistoryLoading(true);
    undergroundApi.getChangeHistory('Underground Work Order', data.name)
      .then((result) => setChangeHistory(result.map((r) => ({
        datetime: r.datetime,
        by: r.by,
        note: formatChangeHistoryNote('Underground Work Order', r.changes),
      }))))
      .catch((e) => console.error('Failed to fetch change history', e))
      .finally(() => setHistoryLoading(false));
  }, [data?.name]);

  const { roles } = useUser();

  const bypassLock = canBypassStatusLock(roles);
  const statusLocked = !bypassLock && WO_LOCKED_EDIT_STATUSES.includes(data?.status || '');
  const canDelete = bypassLock || WO_DELETABLE_STATUSES.includes(data?.status || '');
  const canModify = !statusLocked;
  const lockTooltip = statusLocked
    ? lockedMessage(getOptionLabel(DRAIN_WORK_ORDER_STATUS_OPTIONS, data?.status) || data?.status || '')
    : '';
  const deleteTooltip = !canDelete
    ? lockedMessage(getOptionLabel(DRAIN_WORK_ORDER_STATUS_OPTIONS, data?.status) || data?.status || '')
    : '';

  // Đang ở edit mode (kể cả vào bằng ?edit=true) mà dữ liệu tải về cho thấy đã
  // khóa -> thoát edit mode.
  useEffect(() => {
    if (editing && data && !canModify) setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, canModify]);

  const showDrainageOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Drainage') || role.startsWith('Underground'));

  const showWaterOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Water Supply'));

  const showElectricCableOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Electric Cable'));

  const showTelecomCableOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Telecom Cable'));

  useBreadcrumb(data?.work_order_code || data?.name || id);

  useEffect(() => {
    if (!id) return;
    const fetchWorkOrder = async () => {
      let resolvedId = id;
      if (id.startsWith('WO-')) {
        try {
          const list = await undergroundWorkOrderApi.list({
            filters: [['work_order_code', '=', id]],
            fields: ['name'],
            limit_page_length: 1
          });
          if (list && list.length > 0) {
            resolvedId = list[0].name;
          }
        } catch (e) {
          console.error("Failed to resolve work_order_code", e);
        }
      }
      undergroundWorkOrderApi.get(resolvedId).then(async (r: any) => {
        setData(r); setValues(r); setAssetList(r.asset_list || []);
        const [unit, person] = await Promise.all([
          r.assigned_unit ? drainageCategoryApi.get('Unit', r.assigned_unit).catch(() => null) : Promise.resolve(null),
          r.assigned_person ? userApi.get(r.assigned_person).catch(() => null) : Promise.resolve(null),
        ]);
        if (unit) { setUnitDetail(unit as Unit); setUnitOptions(prev => mergeByName(prev, [unit as Unit])); }
        if (person) { setPersonDetail(person); setUserOptions(prev => mergeByName(prev, [person])); }
        if (r.source_incident) {
          const incident = await undergroundIncidentApi.get(r.source_incident).catch(() => null);
          setSourceDetail(incident ? { type: 'incident', name: r.source_incident, code: incident.incident_code || r.source_incident } : null);
        } else if (r.source_inspection) {
          const inspection = await undergroundInspectionApi.get(r.source_inspection).catch(() => null);
          setSourceDetail(inspection ? { type: 'inspection', name: r.source_inspection, code: inspection.inspection_code || r.source_inspection } : null);
        } else {
          setSourceDetail(null);
        }
        const assetNames = (r.asset_list || []).map((a: UndergroundWorkOrderAsset) => a.asset || a.drainage_asset || a.water_supply_asset).filter(Boolean);
        const api = assetApiByInfraType(r.infrastructure_type);
        const assets = await Promise.all(assetNames.map(async (name: string) => {
          const doc = await api.get(name).catch(() => null);
          if (doc && doc.gis_id) {
            const gisDoc = await gisAssetByInfraType(r.infrastructure_type, doc.gis_id).catch(() => null);
            if (gisDoc && gisDoc.geometry) {
              return { ...doc, geometry: gisDoc.geometry };
            }
          }
          return doc;
        }));
        const validAssets = assets.filter((asset): asset is any => !!asset);
        setAssetDetails(Object.fromEntries(validAssets.map(asset => [asset.name, asset])));
        setAssetOptions(validAssets);
        const firstLayer = validAssets.find(asset => asset.id_directory)?.id_directory;
        if (firstLayer) setSelectedLayer(firstLayer);
        setLoading(false);
      }).catch((e) => {
        console.error(e);
        setData(null);
        setLoading(false);
      });
    };
    fetchWorkOrder();
  }, [id]);

  useEffect(() => {
    if (!id) return;
    drainageWorkLogApi.list({ filters: [['work_order', '=', id]], fields: ['name'], order_by: 'creation desc', limit_page_length: 50 })
      .then(rows => Promise.all(rows.map(r => drainageWorkLogApi.get(r.name))))
      .then(setWorkLogs)
      .catch(() => { });
    drainageAcceptanceApi.list({ filters: [['work_order', '=', id]], fields: ['name'], order_by: 'creation desc', limit_page_length: 50 })
      .then(rows => Promise.all(rows.map(r => drainageAcceptanceApi.get(r.name))))
      .then(setAcceptances)
      .catch(() => { });
  }, [id]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const mergeByName = <T extends { name?: string }>(prev: T[], next: T[]) => {
    const existing = new Set(prev.map(x => x.name));
    return [...prev, ...next.filter(x => x.name && !existing.has(x.name))];
  };
  const formatUserName = (user?: User | null) => {
    if (!user) return '';
    const full = [user.last_name, user.first_name].filter(Boolean).join(' ').trim();
    return full || user.full_name || user.email || user.name;
  };
  const assetLabel = (asset?: any | null, fallback?: string) =>
    asset ? asset.asset_name || asset.asset_code || asset.name || '' : fallback || '';
  const addAsset = () => setAssetList(p => [...p, values.infrastructure_type === 'WATER_SUPPLY' ? { asset: '', water_supply_asset: '', target_component: undefined as any, planned_action: '', note: '' } : { asset: '', drainage_asset: '', target_component: undefined as any, planned_action: '', note: '' }]);
  const updAsset = (i: number, f: string, v: any) => setAssetList(p => p.map((a, idx) => idx === i ? { ...a, [f]: v } : a));
  const rmAsset = (i: number) => setAssetList(p => p.filter((_, idx) => idx !== i));

  useEffect(() => {
    const isWater = values.infrastructure_type === 'WATER_SUPPLY';
    setLayerLoading(true);
    const api = isWater ? waterSupplyDirectoryApi : drainageDirectoryApi;
    api.list()
      .then(setLayerOptions)
      .catch(console.error)
      .finally(() => setLayerLoading(false));
  }, [values.infrastructure_type]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(async () => {
      setUnitLoading(true);
      try {
        const filters: any = unitSearchText ? [['unit_name', 'like', `%${unitSearchText}%`]] : undefined;
        const result = await drainageCategoryApi.list('Unit', { fields: ['name', 'unit_name', 'unit_code'], filters, limit_page_length: 50 });
        setUnitOptions(prev => mergeByName(prev, result as Unit[]));
      } finally { setUnitLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [unitSearchText, editing]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(async () => {
      setUserLoading(true);
      try {
        const result = await userApi.list({ fields: ['name', 'email', 'first_name', 'last_name', 'full_name'], limit_page_length: 50 });
        setUserOptions(prev => mergeByName(prev, result));
      } finally { setUserLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText, editing]);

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
        const api = assetApiByInfraType(values.infrastructure_type);
        const filters: any[][] = [['id_directory', '=', selectedLayer]];
        if (assetSearchText) filters.push(['asset_name', 'like', `%${assetSearchText}%`]);
        const result = await api.list({ fields: ['name', 'id_directory', 'asset_name'], filters, limit_page_length: 10 });
        setAssetOptions(prev => mergeByName(prev, result));
      } finally { setAssetLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [assetSearchText, assetDetails, editing, selectedLayer, values.infrastructure_type]);

  const handleSave = async () => {
    const dateError = validateDateRange(values.expected_start_date, values.expected_end_date);
    if (dateError) {
      setToast({ open: true, message: dateError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const formattedAssetList = assetList.map(a => ({
        ...a,
        asset: a.asset || a.water_supply_asset || a.drainage_asset,
      }));
      const updated = await undergroundWorkOrderApi.update(id, { ...values, asset_list: formattedAssetList }) as any;
      setData(updated); setValues(updated); setAssetList(updated.asset_list || []);
      const [unit, person] = await Promise.all([
        updated.assigned_unit ? drainageCategoryApi.get('Unit', updated.assigned_unit).catch(() => null) : Promise.resolve(null),
        updated.assigned_person ? userApi.get(updated.assigned_person).catch(() => null) : Promise.resolve(null),
      ]);
      setUnitDetail(unit as Unit | null);
      setPersonDetail(person);
      setEditing(false); setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => { setEditing(false); if (data) { setValues(data as any); setAssetList((data as any).asset_list || []); } };
  const handleDelete = async () => {
    try { await undergroundWorkOrderApi.delete(id); router.push('/work-orders'); }
    catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); setDeleteOpen(false); }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy lệnh công việc.</Alert></Box>;
  const status = DRAIN_WORK_ORDER_STATUS_OPTIONS.find(o => o.value === data.status);
  const selectedUnitOption = unitOptions.find(opt => opt.name === values.assigned_unit) || (unitDetail?.name === values.assigned_unit ? unitDetail : null);
  const selectedUserOption = userOptions.find(opt => opt.name === values.assigned_person) || (personDetail?.name === values.assigned_person ? personDetail : null);

  return (
    <div>
      <DetailPageHeader
        title={data.work_order_code || data.name}
        icon="ri-file-list-3-line"
        statusChips={status && !editing ? <Chip size="small" label={status.label} color={status.color} /> : undefined}
        actions={
          editing ? (
            <>
              <Button size="small" variant="outlined" onClick={handleCancelEdit}>Hủy</Button>
              <Button size="small" variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Tooltip title={lockTooltip} disableHoverListener={canModify}>
                <span>
                  <Button size="small" variant="outlined" disabled={!canModify} startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
                </span>
              </Tooltip>
              <Tooltip title={deleteTooltip} disableHoverListener={canDelete}>
                <span>
                  <Button size="small" variant="outlined" color="error" disabled={!canDelete} startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
                </span>
              </Tooltip>
            </>
          )
        }
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label="Thông tin phiếu CV" />
        <Tab label={`Nhật ký thi công (${workLogs.length})`} />
        <Tab label={`Biên bản nghiệm thu (${acceptances.length})`} />
        <Tab label="Lịch sử thay đổi" />
      </Tabs>

      {tab === 0 && (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <DetailSection title="Thông tin phiếu công việc" icon="ri-information-line">
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã lệnh" value={values.work_order_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  size="small"
                  select
                  label="Phân hệ *"
                  value={values.infrastructure_type || 'DRAINAGE'}
                  onChange={e => {
                    const val = e.target.value;
                    set('infrastructure_type', val);
                    setSelectedLayer('');
                    setAssetList([]);
                    setAssetOptions([]);
                  }}
                  disabled={[showDrainageOptions, showWaterOptions, showElectricCableOptions, showTelecomCableOptions].filter(Boolean).length <= 1}
                >
                  {showDrainageOptions && <MenuItem value="DRAINAGE">Thoát nước</MenuItem>}
                  {showWaterOptions && <MenuItem value="WATER_SUPPLY">Cấp nước</MenuItem>}
                  {showElectricCableOptions && <MenuItem value="ELECTRIC_CABLE">Cáp điện ngầm</MenuItem>}
                  {showTelecomCableOptions && <MenuItem value="TELECOM_CABLE">Cáp viễn thông</MenuItem>}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><DrainageCategorySelect size="small" doctype="Drain Maintenance Action" labelField="action_type_name" label="Loại công việc" value={values.work_type || ''} onChange={v => set('work_type', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth select label="Trạng thái" value={values.status || ''} onChange={e => set('status', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{DRAIN_WORK_ORDER_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><DrainageCategorySelect size="small" doctype="Drain Priority Level" labelField="priority_level_name" label="Mức độ ưu tiên" value={values.priority_level || ''} onChange={v => set('priority_level', v)} /></Grid>
              <Grid item xs={12} sm={4}>
                <Autocomplete size="small" fullWidth options={unitOptions} value={selectedUnitOption} getOptionLabel={o => o.unit_name || o.unit_code || o.name || ''} isOptionEqualToValue={(o, v) => o.name === v.name} onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUnitSearchText(v); }} onChange={(_, v) => set('assigned_unit', v?.name || '')} loading={unitLoading} renderInput={params => <TextField {...params} size="small" label="Đơn vị thực hiện" InputProps={{ ...params.InputProps, endAdornment: <>{unitLoading ? <CircularProgress color="inherit" size={20} /> : null}{params.InputProps.endAdornment}</> }} />} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <Autocomplete size="small" fullWidth options={userOptions} value={selectedUserOption} getOptionLabel={formatUserName} isOptionEqualToValue={(o, v) => o.name === v.name} onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUserSearchText(v); }} onChange={(_, v) => set('assigned_person', v?.name || '')} loading={userLoading} renderInput={params => <TextField {...params} size="small" label="Người thực hiện" InputProps={{ ...params.InputProps, endAdornment: <>{userLoading ? <CircularProgress color="inherit" size={20} /> : null}{params.InputProps.endAdornment}</> }} />} />
              </Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày phát hành" type="date" value={values.issue_date || ''} onChange={e => set('issue_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày bắt đầu KH" type="date" value={values.expected_start_date || ''} onChange={e => set('expected_start_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày kết thúc KH" type="date" value={values.expected_end_date || ''} onChange={e => set('expected_end_date', e.target.value)} InputLabelProps={{ shrink: true }} error={!!validateDateRange(values.expected_start_date, values.expected_end_date)} helperText={validateDateRange(values.expected_start_date, values.expected_end_date)} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={2} label="Mô tả" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã lệnh', data.work_order_code],
                ['Phân hệ', getInfrastructureTypeLabel(data.infrastructure_type)],
                ['Loại công việc', data.work_type ? (workTypeMap[data.work_type] || data.work_type) : null],
                ['Trạng thái', status?.label || data.status],
                ['Mức ưu tiên', data.priority_level ? (priorityMap[data.priority_level] || data.priority_level) : null],
                ['Đơn vị thực hiện', unitDetail?.unit_name || data.assigned_unit],
                ['Người thực hiện', formatUserName(personDetail) || data.assigned_person],
                ['Ngày phát hành', data.issue_date ? formatDateVN(data.issue_date) : null],
                ['Bắt đầu KH', data.expected_start_date ? formatDateVN(data.expected_start_date) : null],
                ['Kết thúc KH', data.expected_end_date ? formatDateVN(data.expected_end_date) : null],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              <DetailField
                label={sourceDetail?.type === 'inspection' ? 'Phiếu kiểm tra nguồn' : 'Sự cố nguồn'}
                value={
                  sourceDetail ? (
                    <Chip
                      size="small"
                      clickable
                      onClick={() => router.push(`/${sourceDetail.type === 'incident' ? 'incidents' : 'inspections'}/${encodeURIComponent(sourceDetail.name)}`)}
                      label={sourceDetail.code}
                      variant="outlined"
                    />
                  ) : (
                    <Typography variant="body2" color="text.disabled" fontStyle="italic">Không gắn nguồn</Typography>
                  )
                }
              />
              {data.description && <DetailField fullWidth label="Mô tả" value={data.description} />}
            </Grid>
          )}
        </DetailSection>

        <DetailSection
          title="Danh sách công trình"
          icon="ri-building-2-line"
          actions={
            editing ? (
              <Button size="small" startIcon={<i className="ri-add-line" />} onClick={addAsset} disabled={!selectedLayer}>
                Thêm công trình
              </Button>
            ) : (
              Object.values(assetDetails).length > 0 && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<i className="ri-map-2-line" />}
                  onClick={() => setMapOpen(true)}
                >
                  Xem trên bản đồ
                </Button>
              )
            )
          }
        >
          {editing && (
            <Box mb={2}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <TextField fullWidth select label={values.infrastructure_type === 'WATER_SUPPLY' ? "Layer cấp nước" : "Layer thoát nước"} value={selectedLayer} onChange={e => { setSelectedLayer(e.target.value); setAssetOptions([]); setAssetSearchText(''); }} disabled={layerLoading}>
                    <MenuItem value=""><em>Chọn layer</em></MenuItem>
                    {layerOptions.map(layer => <MenuItem key={layer.id} value={layer.id}>{layer.name}</MenuItem>)}
                  </TextField>
                </Grid>
              </Grid>
            </Box>
          )}

          {assetList.length === 0 ? <Box py={2}><Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có công trình.</Typography></Box> : (
            <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}><Table size="small">
              <TableHead><TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell><strong>Công trình</strong></TableCell>
                <TableCell><strong>Nguồn</strong></TableCell>
                <TableCell><strong>Thành phần</strong></TableCell>
                <TableCell><strong>Loại công tác</strong></TableCell>
                <TableCell><strong>Trạng thái</strong></TableCell>
                <TableCell><strong>Ghi chú</strong></TableCell>
                {editing && <TableCell />}
              </TableRow></TableHead>
              <TableBody>
                {assetList.map((a, i) => {
                  const isWater = values.infrastructure_type === 'WATER_SUPPLY';
                  const currentAssetKey = a.asset || (isWater ? a.water_supply_asset : a.drainage_asset);
                  const componentOptions = isWater ? WATER_SUPPLY_TARGET_COMPONENT_OPTIONS : TARGET_COMPONENT_OPTIONS;
                  return (
                    <TableRow key={i}>
                      <TableCell>{editing ? (
                        <Autocomplete size="small" disabled={!selectedLayer} options={assetOptions} value={assetOptions.find(opt => opt.name === currentAssetKey) || (currentAssetKey ? assetDetails[currentAssetKey] || null : null)} getOptionLabel={opt => assetLabel(opt)} isOptionEqualToValue={(o, v) => o.name === v.name} onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setAssetSearchText(v); }} onChange={(_, v) => { updAsset(i, 'asset', v?.name || ''); updAsset(i, isWater ? 'water_supply_asset' : 'drainage_asset', v?.name || ''); }} loading={assetLoading} sx={{ minWidth: 220 }} renderInput={params => <TextField {...params} placeholder={selectedLayer ? 'Chọn công trình' : 'Chọn layer trước'} InputProps={{ ...params.InputProps, endAdornment: <>{assetLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }} />} />
                      ) : assetLabel(assetDetails[a.asset || a.drainage_asset || a.water_supply_asset || ''], a.asset || a.drainage_asset || a.water_supply_asset) || '—'}</TableCell>
                      
                      <TableCell>
                        {editing ? (
                          <TextField
                            select
                            size="small"
                            value={a.source_incident ? `incident:${a.source_incident}` : a.source_inspection ? `inspection:${a.source_inspection}` : ''}
                            onChange={e => {
                              const val = e.target.value;
                              if (val.startsWith('incident:')) {
                                updAsset(i, 'source_incident', val.split(':')[1]);
                                updAsset(i, 'source_inspection', '');
                              } else if (val.startsWith('inspection:')) {
                                updAsset(i, 'source_inspection', val.split(':')[1]);
                                updAsset(i, 'source_incident', '');
                              } else {
                                updAsset(i, 'source_incident', '');
                                updAsset(i, 'source_inspection', '');
                              }
                            }}
                            sx={{ minWidth: 150 }}
                          >
                            <MenuItem value=""><em>Không gắn</em></MenuItem>
                            {data.source_incident && <MenuItem value={`incident:${data.source_incident}`}>Sự cố: {data.source_incident}</MenuItem>}
                            {data.source_inspection && <MenuItem value={`inspection:${data.source_inspection}`}>Kiểm tra: {data.source_inspection}</MenuItem>}
                          </TextField>
                        ) : (
                          <>
                            {a.source_incident ? (
                              <Chip
                                size="small"
                                clickable
                                color="error"
                                variant="outlined"
                                onClick={() => router.push(`/incidents/${encodeURIComponent(a.source_incident || '')}`)}
                                label={`Sự cố: ${a.source_incident}`}
                              />
                            ) : a.source_inspection ? (
                              <Chip
                                size="small"
                                clickable
                                color="info"
                                variant="outlined"
                                onClick={() => router.push(`/inspections/${encodeURIComponent(a.source_inspection || '')}`)}
                                label={`Kiểm tra: ${a.source_inspection}`}
                              />
                            ) : (
                              '—'
                            )}
                          </>
                        )}
                      </TableCell>

                      <TableCell>{editing ? <TextField size="small" select value={a.target_component || ''} onChange={e => updAsset(i, 'target_component', e.target.value)} sx={{ minWidth: 160 }}><MenuItem value=""><em>Chọn</em></MenuItem>{componentOptions.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField> : (componentOptions.find(o => o.value === a.target_component)?.label || a.target_component || '—')}</TableCell>
                      <TableCell>{editing ? <TextField size="small" value={a.planned_action || ''} onChange={e => updAsset(i, 'planned_action', e.target.value)} sx={{ minWidth: 140 }} /> : (workTypeMap[a.planned_action || ''] || a.planned_action || '—')}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={
                            a.work_status === 'Accepted' ? 'success' :
                            a.work_status === 'Completed' ? 'success' :
                            a.work_status === 'In Progress' ? 'primary' :
                            a.work_status === 'Assigned' ? 'info' : 'default'
                          }
                          variant={a.work_status === 'Accepted' ? 'filled' : 'outlined'}
                          label={
                            a.work_status === 'Assigned' ? 'Đã giao' :
                            a.work_status === 'In Progress' ? 'Đang thực hiện' :
                            a.work_status === 'Completed' ? 'Đã xong' :
                            a.work_status === 'Accepted' ? 'Đã nghiệm thu' :
                            a.work_status === 'Not Assigned' ? 'Chưa giao' :
                            a.work_status || 'Chưa giao'
                          }
                        />
                      </TableCell>
                      <TableCell>{editing ? <TextField size="small" value={a.note || ''} onChange={e => updAsset(i, 'note', e.target.value)} sx={{ minWidth: 180 }} /> : a.note || '—'}</TableCell>
                      {editing && <TableCell align="center"><IconButton size="small" color="error" onClick={() => rmAsset(i)}><i className="ri-delete-bin-line" /></IconButton></TableCell>}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table></TableContainer>
          )}
        </DetailSection>
      </Box>
      )}

      {tab === 1 && (
      <DetailSection title={`Nhật ký thi công (${workLogs.length})`} icon="ri-file-text-line" noPadding>
          <TableContainer><Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell><strong>Mã NKT</strong></TableCell>
                <TableCell><strong>Ngày ghi</strong></TableCell>
                <TableCell><strong>Người TH</strong></TableCell>
                <TableCell><strong>Tiến độ</strong></TableCell>
                <TableCell><strong>Linh kiện thay thế</strong></TableCell>
                <TableCell><strong>Vật tư</strong></TableCell>
                <TableCell><strong>Kết quả</strong></TableCell>
                <TableCell><strong>Vấn đề</strong></TableCell>
                <TableCell><strong>Ảnh</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {workLogs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    Chưa có nhật ký thi công.
                  </TableCell>
                </TableRow>
              ) : (
                workLogs.map(l => (
                  <TableRow key={l.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/work-logs/${encodeURIComponent(l.name)}`)}>
                    <TableCell>{l.work_log_code || '—'}</TableCell>
                    <TableCell>{l.log_datetime ? formatDateTimeVN(l.log_datetime) : '—'}</TableCell>
                    <TableCell>{l.executor_name || '—'}</TableCell>
                    <TableCell>{l.progress_percent != null ? `${Math.round(l.progress_percent)}%` : '—'}</TableCell>
                    <TableCell>{l.component_replaced || '—'}</TableCell>
                    <TableCell>{l.material_used || '—'}</TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {l.work_result || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      {l.issue_found ? <Typography variant="caption" color="error.main">{l.issue_found}</Typography> : '—'}
                    </TableCell>
                    <TableCell onClick={e => e.stopPropagation()}>
                      <ImageThumbnails images={[...(l.before_images || []), ...(l.after_images || [])]} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table></TableContainer>
      </DetailSection>
      )}

      {tab === 2 && (
      <DetailSection title={`Biên bản nghiệm thu (${acceptances.length})`} icon="ri-checkbox-circle-line" noPadding>
          <TableContainer><Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell><strong>Mã NT</strong></TableCell>
                <TableCell><strong>Ngày NT</strong></TableCell>
                <TableCell><strong>Người NT</strong></TableCell>
                <TableCell><strong>Đơn vị NT</strong></TableCell>
                <TableCell align="center"><strong>Kết quả</strong></TableCell>
                <TableCell align="center"><strong>Làm lại</strong></TableCell>
                <TableCell><strong>Ghi chú</strong></TableCell>
                <TableCell><strong>Ảnh</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {acceptances.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    Chưa có biên bản nghiệm thu.
                  </TableCell>
                </TableRow>
              ) : (
                acceptances.map(acc => (
                  <TableRow key={acc.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/acceptances/${encodeURIComponent(acc.name)}`)}>
                    <TableCell>{acc.acceptance_code || '—'}</TableCell>
                    <TableCell>{acc.acceptance_date ? formatDateVN(acc.acceptance_date) : '—'}</TableCell>
                    <TableCell>{acc.accepted_by || '—'}</TableCell>
                    <TableCell>{acc.acceptance_unit || '—'}</TableCell>
                    <TableCell align="center">
                      {acc.acceptance_result ? <Chip size="small" label={acc.acceptance_result} /> : '—'}
                    </TableCell>
                    <TableCell align="center">
                      {acc.rework_required
                        ? <Chip size="small" label="Có" color="warning" />
                        : <Chip size="small" label="Không" variant="outlined" />}
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ maxWidth: 200, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {acc.acceptance_note || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell onClick={e => e.stopPropagation()}>
                      <ImageThumbnails images={acc.acceptance_images} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table></TableContainer>
      </DetailSection>
      )}

      {tab === 3 && (
        <DetailSection title="Lịch sử thay đổi" icon="ri-history-line">
          <DetailTimeline events={changeHistory} loading={historyLoading} emptyText="Chưa có thay đổi nào được ghi nhận." />
        </DetailSection>
      )}

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title="Bản đồ tài sản liên quan"
        count={Object.values(assetDetails).length}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Đóng</Button>
        }
      >
        <AssetViewMap assets={Object.values(assetDetails)} height="100%" />
      </MapPickerDialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa lệnh &quot;{data.work_order_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
