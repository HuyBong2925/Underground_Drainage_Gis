'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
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
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import {
  INCIDENT_STATUS_OPTIONS,
  INCIDENT_ACTION_STATUS_OPTIONS,
  INCIDENT_SOURCE_OPTIONS,
  INCIDENT_SEVERITY_OPTIONS,
  getOptionLabel,
} from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeIncident, GreenTreeIncidentAction } from '@/models/greenTree';
import { incidentApi, treeMappingApi, treeAssetApi, unitApi } from '@/lib/services/greenTreeApi';
import type { Unit } from '@/models/unit';
import type { StreetlightMapping } from '@/models/streetlight-mapping';

const isInternalStreetlightCode = (value: any) =>
  /^(DTG|ST)-LIGHT-\d+$/i.test(String(value || '').trim());

const formatInternalStreetlightCode = (value: any) => {
  const match = String(value || '').trim().match(/^(?:DTG|ST)-LIGHT-(\d+)$/i);
  return match ? `Đèn đường ${match[1]}` : '';
};

const getStreetlightLabel = (item: any) => {
  const lightCode = item?.light_code;
  const docName = item?.name;

  if (lightCode && !isInternalStreetlightCode(lightCode)) return lightCode;
  if (item?.light_name) return item.light_name;
  return formatInternalStreetlightCode(lightCode || docName) || 'Chưa có mã đèn';
};

const hasStreetlightIdentity = (item: any) =>
  Boolean(String(item?.light_code || item?.light_name || item?.name || '').trim());

async function ensureStreetlightMapping(item: any) {
  // Item từ search đã có `name` (PK Streetlight Mapping). Tránh GET theo
  // Dùng `name` làm link thật, `light_code/light_name` chỉ để hiển thị.
  if (item?.name) return item;
  const lightCode = getStreetlightLabel(item);
  if (!lightCode) throw new Error('Không xác định được mã đèn chiếu sáng');
  return await treeAssetApi.get(lightCode);
}

export default function IncidentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const incidentTypeMap = useCategoryMap('Incident Type Light', 'incident_type');
  const incidentLevelMap = useCategoryMap('Incident Level Light', 'incident_level');
  const incidentSourceMap = useCategoryMap('Incident Source Light', 'incident_source');

  const [data, setData] = useState<GreenTreeIncident | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // ── Streetlight Mappings (child table) ──────────────────────
  const [selectedTrees, setSelectedTrees] = useState<StreetlightMapping[]>([]);
  const [treeOptions, setTreeOptions] = useState<StreetlightMapping[]>([]);
  const [treeSearchText, setTreeSearchText] = useState('');
  const [treeLoading, setTreeLoading] = useState(false);
  const [treePage, setTreePage] = useState(0);
  const [hasMoreTrees, setHasMoreTrees] = useState(true);

  // ── Assigned Unit ─────────────────────────────────────────
  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);
  const [assignedUnitObj, setAssignedUnitObj] = useState<any>(null);

  // ── Incident Actions (child table) ────────────────────────
  const [actions, setActions] = useState<GreenTreeIncidentAction[]>([]);

  // ── Load dữ liệu ban đầu ──────────────────────────────────
  useEffect(() => {
    if (!id) return;
    incidentApi.get(id).then(async (r: any) => {
      setData(r);
      setValues(r);
      setActions(r.incident_actions || []);

      if (r.tree_mappings && r.tree_mappings.length > 0) {
        try {
          const details = await Promise.all(
            r.tree_mappings
              .map((row: any) => row.streetlight_mapping || row.tree_mapping)
              .filter(Boolean)
              .map((assetName: string) => treeAssetApi.get(assetName))
          );
          const streetlights = details.filter(hasStreetlightIdentity);
          setSelectedTrees(streetlights);
          setTreeOptions(streetlights);
        } catch (e) { console.error('Không lấy được chi tiết đèn chiếu sáng', e); }
      }

      if (r.assigned_unit) {
        try {
          const unitDetail = await unitApi.get(r.assigned_unit);
          setAssignedUnitObj(unitDetail);
          setUnitOptions([unitDetail]);
        } catch (e) { console.error('Không lấy được chi tiết đơn vị', e); }
      }

      setLoading(false);
    }).catch(() => setLoading(false));
  }, [id]);

  // ── Fetch Streetlights ────────────────────────────────────
  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const filters: any[][] = [];
      if (search) {
        filters.push(['or', ['name', 'like', `%${search}%`]]);
        filters.push(['or', ['light_code', 'like', `%${search}%`]]);
        filters.push(['or', ['light_name', 'like', `%${search}%`]]);
      }
      const res = await treeMappingApi.list({
        limit_start: start,
        limit_page_length: 50,
        filters,
        fields: ['name', 'light_code', 'light_name'],
      });
      const streetlights = res.filter(hasStreetlightIdentity);
      setHasMoreTrees(res.length === 50);
      if (start === 0) setTreeOptions(streetlights);
      else setTreeOptions((prev) => { const ex = new Set(prev.map((p) => p.name)); return [...prev, ...streetlights.filter((r) => !ex.has(r.name))]; });
    } catch (err) { console.error(err); } finally { setTreeLoading(false); }
  };

  useEffect(() => {
    if (!editing) return;
    setTreePage(0);
    const t = setTimeout(() => fetchTrees(treeSearchText, 0), 500);
    return () => clearTimeout(t);
  }, [treeSearchText, editing]);

  const handleTreeScroll = (e: React.SyntheticEvent) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10 && !treeLoading && hasMoreTrees) {
      const next = treePage + 1; setTreePage(next); fetchTrees(treeSearchText, next * 10);
    }
  };

  const handleAddTree = (opt: any) => {
    if (!opt || selectedTrees.find((t: any) => t.name === opt.name)) return;
    setSelectedTrees((prev) => [...prev, opt]);
  };

  const handleRemoveTree = (name: string) => setSelectedTrees((prev) => prev.filter((t: any) => t.name !== name));

  // ── Fetch Units ───────────────────────────────────────────
  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) filters.unit_name = ['like', `%${search}%`];
      const res = await unitApi.list({ limit_start: start, limit_page_length: 10, filters, fields: ['name', 'unit_name'] });
      setHasMoreUnits(res.length === 10);
      if (start === 0) setUnitOptions(res);
      else setUnitOptions((prev) => { const ex = new Set(prev.map((p: any) => p.name)); return [...prev, ...res.filter((r: any) => !ex.has(r.name))]; });
    } catch (err) { console.error(err); } finally { setUnitLoading(false); }
  };

  useEffect(() => {
    if (!editing) return;
    setUnitPage(0);
    const t = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
    return () => clearTimeout(t);
  }, [unitSearchText, editing]);

  const handleUnitScroll = (e: React.SyntheticEvent) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10 && !unitLoading && hasMoreUnits) {
      const next = unitPage + 1; setUnitPage(next); fetchUnits(unitSearchText, next * 10);
    }
  };

  const selectedUnitOption = unitOptions.find((u: any) => u.name === values.assigned_unit) || null;

  // ── Incident Actions helpers ──────────────────────────────
  const addAction = () =>
    setActions((prev) => [...prev, { action_datetime: new Date().toISOString().slice(0, 16), action_by: '', action_note: '', action_status: 'Received' }]);

  const updateAction = (idx: number, field: string, value: any) =>
    setActions((prev) => prev.map((a, i) => (i === idx ? { ...a, [field]: value } : a)));

  const removeAction = (idx: number) => setActions((prev) => prev.filter((_, i) => i !== idx));

  // ── Save ─────────────────────────────────────────────────
  const set = (field: string, value: any) => setValues((p) => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const assets = await Promise.all(selectedTrees.map(ensureStreetlightMapping));
      const payload: Partial<GreenTreeIncident> = {
        ...values,
        tree_mappings: assets.map((t) => ({ tree_mapping: t.name || '' })),
        incident_actions: actions,
      };
      const updated = await incidentApi.update(id, payload);
      setData(updated);
      setValues(updated as any);
      setActions((updated as any).incident_actions || []);
      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    if (data) { setValues(data as any); setActions(data.incident_actions || []); }
  };

  const handleDelete = async () => {
    try {
      await incidentApi.delete(id);
      router.push('/incidents');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy sự cố.</Alert></Box>;

  const statusOpt = INCIDENT_STATUS_OPTIONS.find((o) => o.value === data.status);

  return (
    <Box p={3}>
      {/* ── Header ── */}
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/incidents')}>Quản lý sự cố</Link>
            <Typography color="text.primary">{data.incident_code || data.name}</Typography>
          </Breadcrumbs>
          {data.incident_level && !editing && <Chip size="small" label={getOptionLabel(INCIDENT_SEVERITY_OPTIONS, data.incident_level)} sx={{ ml: 1 }} />}
          {statusOpt && !editing && <Chip size="small" label={statusOpt.label} color={statusOpt.color} variant="outlined" />}
        </Box>
        <Box display="flex" gap={1}>
          {editing ? (
            <>
              <Button variant="outlined" onClick={handleCancelEdit}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )}
        </Box>
      </Box>

      {/* ── Thông tin sự cố ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin sự cố" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth label="Mã sự cố" value={values.incident_code || ''} onChange={(e) => set('incident_code', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth label="Thời gian xảy ra" type="datetime-local" value={values.incident_datetime || ''} onChange={(e) => set('incident_datetime', e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth select label="Nguồn báo" value={values.incident_source || ''} onChange={e => set('incident_source', e.target.value)}>
                  {INCIDENT_SOURCE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}>
                <CategorySelect doctype="Incident Type Light" labelField="incident_type" label="Loại sự cố" value={values.incident_type || ''} onChange={v => set('incident_type', v)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth select label="Mức độ" value={values.incident_level || ''} onChange={e => set('incident_level', e.target.value)}>
                  {INCIDENT_SEVERITY_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth select label="Trạng thái" value={values.status || ''} onChange={(e) => set('status', e.target.value)}>
                  {INCIDENT_STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}>
                <Autocomplete
                  fullWidth
                  options={unitOptions}
                  getOptionLabel={(opt: any) => opt.unit_name || opt.name || ''}
                  isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                  value={selectedUnitOption}
                  onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUnitSearchText(v); }}
                  onChange={(_, newVal: any) => { set('assigned_unit', newVal ? newVal.name : ''); setAssignedUnitObj(newVal); }}
                  ListboxProps={{ onScroll: handleUnitScroll, style: { maxHeight: 250 } }}
                  loading={unitLoading}
                  renderInput={(params) => (
                    <TextField {...params} label="Đơn vị xử lý"
                      InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{unitLoading ? <CircularProgress color="inherit" size={20} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={3} label="Mô tả sự cố" value={values.description || ''} onChange={(e) => set('description', e.target.value)} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth label="Mô tả vị trí" value={values.location_description || ''} onChange={(e) => set('location_description', e.target.value)} />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              {(
                [
                  ['Mã sự cố', data.incident_code],
                  ['Thời gian', data.incident_datetime ? new Date(data.incident_datetime).toLocaleString('vi-VN') : null],
                  ['Nguồn báo', getOptionLabel(INCIDENT_SOURCE_OPTIONS, data.incident_source)],
                  ['Loại sự cố', data.incident_type],
                  ['Mức độ', getOptionLabel(INCIDENT_SEVERITY_OPTIONS, data.incident_level)],
                  ['Trạng thái', INCIDENT_STATUS_OPTIONS.find(o => o.value === data.status)?.label || data.status],
                  ['Đơn vị xử lý', assignedUnitObj?.unit_name || data.assigned_unit],
                ] as [string, any][]
              ).map(([label, value]) => (
                <Grid item xs={12} sm={4} key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                </Grid>
              ))}
              {data.description && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">Mô tả sự cố</Typography>
                  <Typography variant="body2">{data.description}</Typography>
                </Grid>
              )}
              {data.location_description && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">Mô tả vị trí</Typography>
                  <Typography variant="body2">{data.location_description}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* ── Thông tin người báo ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin người báo sự cố" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Họ tên" value={values.reporter_name || ''} onChange={(e) => set('reporter_name', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Số điện thoại" value={values.reporter_phone || ''} onChange={(e) => set('reporter_phone', e.target.value)} />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Họ tên</Typography>
                <Typography variant="body2">{data.reporter_name || '—'}</Typography>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Số điện thoại</Typography>
                <Typography variant="body2">{data.reporter_phone || '—'}</Typography>
              </Grid>
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* ── Đèn chiếu sáng liên quan ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader
          title="Đèn chiếu sáng liên quan"
          action={
            editing ? (
              <Autocomplete
                sx={{ width: 280 }}
                options={treeOptions.filter((t: any) => !selectedTrees.find((s: any) => s.name === t.name))}
                getOptionLabel={(opt: any) => getStreetlightLabel(opt) || opt.name || ''}
                isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                value={null}
                inputValue={treeSearchText}
                onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setTreeSearchText(v); }}
                onChange={(_, newVal: any) => { if (newVal) { handleAddTree(newVal); setTreeSearchText(''); } }}
                ListboxProps={{ onScroll: handleTreeScroll, style: { maxHeight: 250 } }}
                loading={treeLoading}
                renderInput={(params) => (
                  <TextField {...params} size="small" placeholder="Thêm đèn..."
                    InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{treeLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                  />
                )}
              />
            ) : null
          }
        />
        <Divider />
        <CardContent>
          {selectedTrees.length === 0 ? (
            <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có đèn chiếu sáng liên quan.</Typography>
          ) : (
            <Box display="flex" flexWrap="wrap" gap={1}>
              {selectedTrees.map((t: any) => (
                <Chip key={t.name} label={getStreetlightLabel(t) || t.name} size="small" color="primary" variant="outlined"
                  onDelete={editing ? () => handleRemoveTree(t.name) : undefined}
                />
              ))}
            </Box>
          )}
        </CardContent>
      </Card>

      {/* ── Kết quả xử lý ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Kết quả xử lý" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField fullWidth label="Thời gian giải quyết" type="datetime-local" value={values.resolved_datetime || ''} onChange={(e) => set('resolved_datetime', e.target.value)} InputLabelProps={{ shrink: true }} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={3} label="Ghi chú giải quyết" value={values.resolution_note || ''} onChange={(e) => set('resolution_note', e.target.value)} />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Thời gian giải quyết</Typography>
                <Typography variant="body2">{data.resolved_datetime ? new Date(data.resolved_datetime).toLocaleString('vi-VN') : '—'}</Typography>
              </Grid>
              {data.resolution_note && (
                <Grid item xs={12}>
                  <Typography variant="caption" color="text.secondary">Ghi chú giải quyết</Typography>
                  <Typography variant="body2">{data.resolution_note}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </CardContent>
      </Card>

      {/* ── Lịch sử xử lý (Incident Actions) ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader
          title="Lịch sử xử lý"
          action={editing ? <Button size="small" startIcon={<i className="ri-add-line" />} onClick={addAction}>Thêm bước</Button> : null}
        />
        <Divider />
        <CardContent sx={{ p: 0 }}>
          {actions.length === 0 ? (
            <Box px={2} py={3}>
              <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có bước xử lý nào.</Typography>
            </Box>
          ) : editing ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell><strong>Thời gian</strong></TableCell>
                    <TableCell><strong>Người xử lý</strong></TableCell>
                    <TableCell><strong>Ghi chú</strong></TableCell>
                    <TableCell><strong>Trạng thái</strong></TableCell>
                    <TableCell align="center"><strong>Xóa</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {actions.map((action, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <TextField size="small" type="datetime-local" value={action.action_datetime || ''} onChange={(e) => updateAction(i, 'action_datetime', e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 190 }} />
                      </TableCell>
                      <TableCell>
                        <TextField size="small" placeholder="Người xử lý" value={action.action_by || ''} onChange={(e) => updateAction(i, 'action_by', e.target.value)} sx={{ minWidth: 140 }} />
                      </TableCell>
                      <TableCell>
                        <TextField size="small" placeholder="Ghi chú" value={action.action_note || ''} onChange={(e) => updateAction(i, 'action_note', e.target.value)} sx={{ minWidth: 200 }} />
                      </TableCell>
                      <TableCell>
                        <TextField size="small" select value={action.action_status || ''} onChange={(e) => updateAction(i, 'action_status', e.target.value)} sx={{ minWidth: 140 }}>
                          {INCIDENT_ACTION_STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                        </TextField>
                      </TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="error" onClick={() => removeAction(i)}><i className="ri-delete-bin-line" /></IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Box>
              {actions.map((action, i) => {
                const aOpt = INCIDENT_ACTION_STATUS_OPTIONS.find((o) => o.value === action.action_status);
                return (
                  <Box key={i} sx={{ px: 2, py: 1.5, borderBottom: i < actions.length - 1 ? '1px solid #f0f0f0' : 'none', display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                    <Box sx={{ minWidth: 140 }}>
                      <Typography variant="caption" color="text.secondary">
                        {action.action_datetime ? new Date(action.action_datetime).toLocaleString('vi-VN') : '—'}
                      </Typography>
                      <Typography variant="body2" fontWeight={500}>{action.action_by || '—'}</Typography>
                    </Box>
                    <Box flex={1}>
                      <Typography variant="body2">{action.action_note || '—'}</Typography>
                    </Box>
                    {aOpt && <Chip size="small" label={aOpt.label} color={aOpt.color} sx={{ flexShrink: 0 }} />}
                  </Box>
                );
              })}
            </Box>
          )}
        </CardContent>
      </Card>

      {/* ── Dialogs ── */}
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa sự cố &quot;{data.incident_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast((p) => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast((p) => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
