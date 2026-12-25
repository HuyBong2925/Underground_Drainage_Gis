'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import { generateCode } from '@/utils/undergroundOptions';
import { validateDateRange } from '@/utils/validators';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import {
  drainageCategoryApi,
  undergroundWorkOrderApi,
  undergroundIncidentApi,
  undergroundInspectionApi,
  drainageAssetApi,
  workOrderSourceApi,
  drainageDirectoryApi,
} from '@/lib/services/drainageApi';
import { waterSupplyAssetApi, waterSupplyDirectoryApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi } from '@/lib/services/telecomCableApi';
import { userApi } from '@/lib/services/userApi';
import type { Unit } from '@/models/unit';
import type { User } from '@/models/user';
import { useUser } from '@/lib/store/UserContext';
import { TARGET_COMPONENT_OPTIONS, WATER_SUPPLY_TARGET_COMPONENT_OPTIONS } from '@/utils/undergroundOptions';

const assetApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetApi;
    case 'ELECTRIC_CABLE': return electricCableAssetApi;
    case 'TELECOM_CABLE': return telecomCableAssetApi;
    default: return drainageAssetApi;
  }
};

type SourceOption = { name: string; code: string; infrastructure_type?: string };
type AssetAssignment = { assigned_person?: string; assigned_unit?: string; work_order_code?: string; status?: string };
type SourceAssetRow = {
  name: string;
  label: string;
  planned_action: string;
  target_component: string;
  note: string;
  source_incident?: string;
  source_inspection?: string;
  assignment?: AssetAssignment;
};


export default function UndergroundWorkOrderCreatePage() {
  const router = useRouter();
  const { roles } = useUser();
  const [values, setValues] = useState<Record<string, any>>({
    work_order_code: generateCode('WO'),
    work_type: '',
    assigned_unit: '',
    assigned_person: '',
    status: 'New',
    priority_level: 'Medium',
    issue_date: new Date().toISOString().slice(0, 10),
    expected_start_date: '',
    expected_end_date: '',
    description: '',
    infrastructure_type: 'DRAINAGE',
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [userSearchText, setUserSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [userLoading, setUserLoading] = useState(false);

  // Sự cố / Phiếu kiểm tra liên quan — có thể chọn nhiều cái cùng lúc để gộp tài sản
  const [incidentOptions, setIncidentOptions] = useState<SourceOption[]>([]);
  const [incidentSearchText, setIncidentSearchText] = useState('');
  const [incidentLoading, setIncidentLoading] = useState(false);
  const [selectedIncidents, setSelectedIncidents] = useState<SourceOption[]>([]);

  const [inspectionOptions, setInspectionOptions] = useState<SourceOption[]>([]);
  const [inspectionSearchText, setInspectionSearchText] = useState('');
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [selectedInspections, setSelectedInspections] = useState<SourceOption[]>([]);

  const [sourceAssets, setSourceAssets] = useState<SourceAssetRow[]>([]);
  const [sourceAssetsLoading, setSourceAssetsLoading] = useState(false);
  const [selectedAssetNames, setSelectedAssetNames] = useState<Set<string>>(new Set());



  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const formatUserName = (user?: User | null) => {
    if (!user) return '';
    const full = [user.last_name, user.first_name].filter(Boolean).join(' ').trim();
    return full || user.full_name || user.email || user.name;
  };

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

  const mergeByName = <T extends { name?: string }>(prev: T[], next: T[]) => {
    const existing = new Set(prev.map(x => x.name));
    return [...prev, ...next.filter(x => x.name && !existing.has(x.name))];
  };

  useEffect(() => {
    if (roles && roles.length > 0) {
      const allowedTypes = [
        showDrainageOptions && 'DRAINAGE',
        showWaterOptions && 'WATER_SUPPLY',
        showElectricCableOptions && 'ELECTRIC_CABLE',
        showTelecomCableOptions && 'TELECOM_CABLE',
      ].filter(Boolean) as string[];
      if (allowedTypes.length === 1) {
        set('infrastructure_type', allowedTypes[0]);
      }
    }
  }, [roles, showDrainageOptions, showWaterOptions, showElectricCableOptions, showTelecomCableOptions]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setUnitLoading(true);
      try {
        const filters: any = unitSearchText ? [['unit_name', 'like', `%${unitSearchText}%`]] : undefined;
        const result = await drainageCategoryApi.list('Unit', { fields: ['name', 'unit_name', 'unit_code'], filters, limit_page_length: 50 });
        setUnitOptions(result as Unit[]);
      } finally { setUnitLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [unitSearchText]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setUserLoading(true);
      try {
        const result = await userApi.list({ fields: ['name', 'email', 'first_name', 'last_name', 'full_name'], limit_page_length: 50 });
        setUserOptions(result);
      } finally { setUserLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText]);

  const selectedUnitOption = useMemo(() => unitOptions.find(opt => opt.name === values.assigned_unit) || null, [unitOptions, values.assigned_unit]);
  const selectedUserOption = useMemo(() => userOptions.find(opt => opt.name === values.assigned_person) || null, [userOptions, values.assigned_person]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setIncidentLoading(true);
      try {
        const currentType = values.infrastructure_type || 'DRAINAGE';
        const filters: any = [['infrastructure_type', '=', currentType]];
        if (incidentSearchText) {
          filters.push(['incident_code', 'like', `%${incidentSearchText}%`]);
        }
        const result = await undergroundIncidentApi.list({
          fields: ['name', 'incident_code', 'infrastructure_type'],
          filters, order_by: 'creation desc', limit_page_length: 20,
        }) as any[];
        setIncidentOptions(result.map(r => ({ name: r.name, code: r.incident_code || r.name, infrastructure_type: r.infrastructure_type })));
      } finally { setIncidentLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [incidentSearchText, values.infrastructure_type]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      setInspectionLoading(true);
      try {
        const currentType = values.infrastructure_type || 'DRAINAGE';
        const filters: any = [['infrastructure_type', '=', currentType]];
        if (inspectionSearchText) {
          filters.push(['inspection_code', 'like', `%${inspectionSearchText}%`]);
        }
        const result = await undergroundInspectionApi.list({
          fields: ['name', 'inspection_code', 'infrastructure_type'],
          filters, order_by: 'creation desc', limit_page_length: 20,
        }) as any[];
        setInspectionOptions(result.map(r => ({ name: r.name, code: r.inspection_code || r.name, infrastructure_type: r.infrastructure_type })));
      } finally { setInspectionLoading(false); }
    }, 400);
    return () => clearTimeout(timer);
  }, [inspectionSearchText, values.infrastructure_type]);



  // Khi chọn (các) sự cố và/hoặc phiếu kiểm tra -> gộp danh sách tài sản + tra cứu
  // tài sản nào đã được giao qua Work Order khác, để không cho chọn lại (tránh giao trùng).
  useEffect(() => {
    if (selectedIncidents.length === 0 && selectedInspections.length === 0) {
      setSourceAssets([]);
      setSelectedAssetNames(new Set());
      return;
    }
    setSourceAssetsLoading(true);
    (async () => {
      try {
        const incidentDocs = await Promise.all(selectedIncidents.map(s => undergroundIncidentApi.get(s.name).catch(() => null)));
        const inspectionDocs = await Promise.all(selectedInspections.map(s => undergroundInspectionApi.get(s.name).catch(() => null)));
        const allDocs = [...incidentDocs, ...inspectionDocs].filter(Boolean) as any[];
        const firstDoc = allDocs[0];
        const isWater = firstDoc?.infrastructure_type === 'WATER_SUPPLY';
        set('infrastructure_type', firstDoc?.infrastructure_type || 'DRAINAGE');
        const assetField = isWater ? 'water_supply_asset' : 'drainage_asset';

        const assetNames: string[] = [];
        const assetSourceIncidentMap: Record<string, string> = {};
        const assetSourceInspectionMap: Record<string, string> = {};

        for (const doc of allDocs) {
          const isIncident = !!doc.incident_code;
          for (const item of doc.asset_list || []) {
            const n = item.asset || item[assetField];
            if (n) {
              if (!assetNames.includes(n)) assetNames.push(n);
              if (isIncident) {
                assetSourceIncidentMap[n] = doc.name;
              } else {
                assetSourceInspectionMap[n] = doc.name;
              }
            }
          }
        }

        // Gộp thông tin "đã giao" từ tất cả nguồn đã chọn
        const assignmentResults = await Promise.all([
          ...selectedIncidents.map(s => workOrderSourceApi.getAssignmentOverview('incident', s.name).catch(() => null)),
          ...selectedInspections.map(s => workOrderSourceApi.getAssignmentOverview('inspection', s.name).catch(() => null)),
        ]);
        const assignmentMap: Record<string, AssetAssignment> = {};
        assignmentResults.forEach(res => {
          if (!res) return;
          Object.entries((res as any).assignments || {}).forEach(([assetName, info]: [string, any]) => {
            assignmentMap[assetName] = {
              assigned_person: info.assigned_person,
              assigned_unit: info.assigned_unit,
              work_order_code: info.work_order_code,
              status: info.status,
            };
          });
        });

        if (assetNames.length === 0) {
          setSourceAssets([]);
          setSelectedAssetNames(new Set());
          return;
        }
        const assetApi = assetApiByInfraType(firstDoc?.infrastructure_type);
        const fetched = await assetApi.list({
          fields: ['name', 'asset_name', 'asset_code'],
          filters: [['name', 'in', assetNames]],
          limit_page_length: 500,
        }).catch(() => []);
        const nameMap: Record<string, string> = {};
        (fetched as any[]).forEach(a => { nameMap[a.name] = a.asset_name || a.asset_code || a.name; });

        // Đổi tên người đã giao (email) sang tên đầy đủ nếu tra được
        const assignedEmails = Array.from(new Set(Object.values(assignmentMap).map(a => a.assigned_person).filter(Boolean))) as string[];
        const personNameMap: Record<string, string> = {};
        if (assignedEmails.length > 0) {
          const persons = await userApi.list({ fields: ['name', 'first_name', 'last_name', 'full_name'], filters: [['name', 'in', assignedEmails]], limit_page_length: 100 }).catch(() => []);
          (persons as any[]).forEach(p => { personNameMap[p.name] = formatUserName(p) || p.name; });
        }

        setSourceAssets(assetNames.map(n => {
          const assignment = assignmentMap[n];
          return {
            name: n,
            label: nameMap[n] || n,
            planned_action: '',
            target_component: 'Toàn bộ',
            note: '',
            source_incident: assetSourceIncidentMap[n],
            source_inspection: assetSourceInspectionMap[n],
            assignment: assignment
              ? { ...assignment, assigned_person: assignment.assigned_person ? (personNameMap[assignment.assigned_person] || assignment.assigned_person) : undefined }
              : undefined,
          };
        }));
        // Mặc định chưa chọn tài sản nào — người dùng tự tick cái cần giao.
        setSelectedAssetNames(new Set());
      } catch {
        setToast({ open: true, message: 'Không tải được tài sản của nguồn đã chọn', severity: 'error' });
      } finally {
        setSourceAssetsLoading(false);
      }
    })();
  }, [selectedIncidents, selectedInspections]);

  const toggleSourceAsset = (assetName: string) => {
    setSelectedAssetNames(prev => {
      const next = new Set(prev);
      if (next.has(assetName)) next.delete(assetName);
      else next.add(assetName);
      return next;
    });
  };

  const selectAllUnassigned = () => {
    setSelectedAssetNames(new Set(sourceAssets.filter(a => !a.assignment).map(a => a.name)));
  };

  const updateSourceAsset = (assetName: string, patch: Partial<SourceAssetRow>) => {
    setSourceAssets(prev => prev.map(a => (a.name === assetName ? { ...a, ...patch } : a)));
  };



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const dateError = validateDateRange(values.expected_start_date, values.expected_end_date);
    if (dateError) {
      setToast({ open: true, message: dateError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = { ...values };
      // WO chỉ có 1 field source_incident/source_inspection — gắn cái đầu tiên làm nguồn chính
      if (selectedIncidents[0]) payload.source_incident = selectedIncidents[0].name;
      if (selectedInspections[0]) payload.source_inspection = selectedInspections[0].name;

      const itemsList: any[] = [];

      // Add selected source assets
      sourceAssets
        .filter(a => selectedAssetNames.has(a.name))
        .forEach(a => {
          itemsList.push({
            asset: a.name,
            planned_action: a.planned_action || values.work_type || '',
            target_component: a.target_component || 'Toàn bộ',
            note: a.note || '',
            source_incident: a.source_incident || undefined,
            source_inspection: a.source_inspection || undefined,
          });
        });



      if (itemsList.length > 0) {
        payload.asset_list = itemsList;
      }

      const created = await undergroundWorkOrderApi.create(payload) as any;
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      setTimeout(() => router.push('/work-orders/' + encodeURIComponent(created.name || '')), 700);
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  const isWater = values.infrastructure_type === 'WATER_SUPPLY';
  const targetComponentOptions = isWater ? WATER_SUPPLY_TARGET_COMPONENT_OPTIONS : TARGET_COMPONENT_OPTIONS;

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => router.push('/work-orders')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h5" fontWeight="600">Tạo phiếu công việc hạ tầng kỹ thuật</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => router.push('/work-orders')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
          </Box>
        </Box>

        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Mã phiếu CV *" value={values.work_order_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  size="small"
                  select
                  label="Phân hệ *"
                  value={values.infrastructure_type || 'DRAINAGE'}
                  onChange={e => {
                    set('infrastructure_type', e.target.value);
                    setSelectedIncidents([]);
                    setSelectedInspections([]);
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
              <Grid item xs={12} sm={4}>
                <Autocomplete fullWidth size="small" options={unitOptions} value={selectedUnitOption} getOptionLabel={o => o.unit_name || o.unit_code || o.name || ''} isOptionEqualToValue={(o, v) => o.name === v.name} onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUnitSearchText(v); }} onChange={(_, v) => set('assigned_unit', v?.name || '')} loading={unitLoading} renderInput={params => <TextField {...params} size="small" label="Đơn vị thực hiện" InputProps={{ ...params.InputProps, endAdornment: <>{unitLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }} />} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <Autocomplete fullWidth size="small" options={userOptions} value={selectedUserOption} getOptionLabel={formatUserName} isOptionEqualToValue={(o, v) => o.name === v.name} onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUserSearchText(v); }} onChange={(_, v) => set('assigned_person', v?.name || '')} loading={userLoading} renderInput={params => <TextField {...params} size="small" label="Người thực hiện" InputProps={{ ...params.InputProps, endAdornment: <>{userLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }} />} />
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Trạng thái" value="Chưa xử lý" InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><DrainageCategorySelect size="small" doctype="Drain Priority Level" labelField="priority_level_name" label="Mức ưu tiên" value={values.priority_level || ''} onChange={v => set('priority_level', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Ngày phát hành" type="date" value={values.issue_date || ''} onChange={e => set('issue_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Ngày bắt đầu dự kiến" type="date" value={values.expected_start_date || ''} onChange={e => set('expected_start_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Ngày kết thúc dự kiến" type="date" value={values.expected_end_date || ''} onChange={e => set('expected_end_date', e.target.value)} InputLabelProps={{ shrink: true }} error={!!validateDateRange(values.expected_start_date, values.expected_end_date)} helperText={validateDateRange(values.expected_start_date, values.expected_end_date)} /></Grid>
              <Grid item xs={12}><TextField fullWidth size="small" multiline rows={3} label="Mô tả / Hướng dẫn" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Nguồn liên quan */}
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Typography variant="subtitle2" sx={{ mb: 2 }}>Sự cố / Phiếu kiểm tra liên quan</Typography>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Autocomplete
                  multiple
                  fullWidth
                  size="small"
                  options={incidentOptions}
                  value={selectedIncidents}
                  getOptionLabel={o => o.code}
                  isOptionEqualToValue={(o, v) => o.name === v.name}
                  onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setIncidentSearchText(v); }}
                  onChange={(_, v) => setSelectedIncidents(v)}
                  loading={incidentLoading}
                  renderTags={(tagValue, getTagProps) => tagValue.map((o, i) => <Chip size="small" label={o.code} {...getTagProps({ index: i })} key={o.name} />)}
                  renderInput={params => (
                    <TextField
                      {...params}
                      size="small"
                      label="Sự cố liên quan"
                      placeholder={selectedIncidents.length === 0 ? 'Nhập mã sự cố để tìm...' : ''}
                      InputProps={{ ...params.InputProps, endAdornment: <>{incidentLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }}
                    />
                  )}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <Autocomplete
                  multiple
                  fullWidth
                  size="small"
                  options={inspectionOptions}
                  value={selectedInspections}
                  getOptionLabel={o => o.code}
                  isOptionEqualToValue={(o, v) => o.name === v.name}
                  onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setInspectionSearchText(v); }}
                  onChange={(_, v) => setSelectedInspections(v)}
                  loading={inspectionLoading}
                  renderTags={(tagValue, getTagProps) => tagValue.map((o, i) => <Chip size="small" label={o.code} {...getTagProps({ index: i })} key={o.name} />)}
                  renderInput={params => (
                    <TextField
                      {...params}
                      size="small"
                      label="Phiếu kiểm tra liên quan"
                      placeholder={selectedInspections.length === 0 ? 'Nhập mã phiếu kiểm tra để tìm...' : ''}
                      InputProps={{ ...params.InputProps, endAdornment: <>{inspectionLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }}
                    />
                  )}
                />
              </Grid>
            </Grid>

            {/* Danh sách tài sản từ nguồn liên quan */}
            {(selectedIncidents.length > 0 || selectedInspections.length > 0) && (
              <Box mt={2}>
                <Box display="flex" alignItems="center" justifyContent="space-between" mb={0.5}>
                  <Typography variant="subtitle2">Chọn công trình từ nguồn để giao việc</Typography>
                  <Link component="button" type="button" variant="body2" underline="hover" onClick={selectAllUnassigned}>
                    Chọn tất cả việc chưa giao
                  </Link>
                </Box>
                <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, maxHeight: 300, mb: 1 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell padding="checkbox" />
                        <TableCell><strong>Công trình</strong></TableCell>
                        <TableCell><strong>Nguồn</strong></TableCell>
                        <TableCell><strong>Hành động</strong></TableCell>
                        <TableCell><strong>Người thực hiện</strong></TableCell>
                        <TableCell><strong>Trạng thái</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sourceAssetsLoading ? (
                        <TableRow><TableCell colSpan={6} align="center" sx={{ py: 2 }}><CircularProgress size={20} /></TableCell></TableRow>
                      ) : sourceAssets.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} align="center" sx={{ color: 'text.secondary', py: 2 }}>
                            Sự cố/phiếu kiểm tra đã chọn chưa có tài sản liên quan.
                          </TableCell>
                        </TableRow>
                      ) : (
                        sourceAssets.map(asset => {
                          const srcLabel = asset.source_incident
                            ? `Sự cố: ${incidentOptions.find(o => o.name === asset.source_incident)?.code || asset.source_incident}`
                            : asset.source_inspection
                            ? `Kiểm tra: ${inspectionOptions.find(o => o.name === asset.source_inspection)?.code || asset.source_inspection}`
                            : 'Không xác định';

                          return (
                            <TableRow key={asset.name} hover>
                              <TableCell padding="checkbox">
                                <Checkbox
                                  size="small"
                                  checked={selectedAssetNames.has(asset.name)}
                                  disabled={!!asset.assignment}
                                  onChange={() => toggleSourceAsset(asset.name)}
                                />
                              </TableCell>
                              <TableCell>{asset.label}</TableCell>
                              <TableCell><Chip size="small" variant="outlined" label={srcLabel} /></TableCell>
                              <TableCell>
                                <DrainageCategorySelect
                                  size="small"
                                  doctype="Drain Maintenance Action"
                                  labelField="action_type_name"
                                  label=""
                                  value={asset.planned_action}
                                  onChange={v => updateSourceAsset(asset.name, { planned_action: v })}
                                />
                              </TableCell>
                              <TableCell>
                                {asset.assignment?.assigned_person ? (
                                  <Chip
                                    size="small"
                                    variant="outlined"
                                    color="default"
                                    label={asset.assignment.assigned_person}
                                  />
                                ) : (
                                  '—'
                                )}
                              </TableCell>
                              <TableCell>
                                {asset.assignment ? (
                                  <Chip
                                    size="small"
                                    color={
                                      asset.assignment.status === 'Accepted' ? 'success' :
                                      asset.assignment.status === 'Completed' ? 'success' :
                                      asset.assignment.status === 'In Progress' ? 'primary' :
                                      asset.assignment.status === 'Assigned' ? 'info' : 'default'
                                    }
                                    variant={asset.assignment.status === 'Accepted' ? 'filled' : 'outlined'}
                                    label={
                                      asset.assignment.status === 'Assigned' ? 'Đã giao' :
                                      asset.assignment.status === 'In Progress' ? 'Đang thực hiện' :
                                      asset.assignment.status === 'Completed' ? 'Đã xong' :
                                      asset.assignment.status === 'Accepted' ? 'Đã nghiệm thu' :
                                      asset.assignment.status || 'Chưa giao'
                                    }
                                  />
                                ) : (
                                  <Chip size="small" variant="outlined" label="Chưa giao" />
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            )}
          </CardContent>
        </Card>


      </form>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
