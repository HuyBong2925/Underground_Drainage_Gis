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
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import {
  drainageCategoryApi,
  undergroundIncidentApi,
  undergroundInspectionApi,
  undergroundWorkOrderApi,
  drainageAssetApi,
  type WorkOrderAssignmentGroup,
} from '@/lib/services/drainageApi';
import { waterSupplyAssetApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi } from '@/lib/services/telecomCableApi';
import { userApi } from '@/lib/services/userApi';
import type { Unit } from '@/models/unit';

const assetApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetApi;
    case 'ELECTRIC_CABLE': return electricCableAssetApi;
    case 'TELECOM_CABLE': return telecomCableAssetApi;
    default: return drainageAssetApi;
  }
};
import type { User } from '@/models/user';

interface AssignmentGroup {
  id: string;
  assigned_person: string;
  assigned_unit: string;
  planned_action: string;
  expected_end_date: string;
}

export default function CreateWorkOrdersFromSourcePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sourceType = (searchParams.get('type') === 'inspection' ? 'inspection' : 'incident') as 'incident' | 'inspection';
  const sourceName = searchParams.get('source') || '';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sourceDoc, setSourceDoc] = useState<any>(null);
  const [assets, setAssets] = useState<Array<{ name: string; label: string }>>([]);
  
  // Danh sách các nhóm giao việc
  const [groups, setGroups] = useState<AssignmentGroup[]>([
    { id: 'group-0', assigned_person: '', assigned_unit: '', planned_action: '', expected_end_date: '' }
  ]);
  
  // Bản đồ phân phối tài sản: assetName -> groupId
  const [assetAssignments, setAssetAssignments] = useState<Record<string, string>>({});

  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [userSearchText, setUserSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [userLoading, setUserLoading] = useState(false);

  const formatUserName = (user?: User | null) => {
    if (!user) return '';
    const full = [user.last_name, user.first_name].filter(Boolean).join(' ').trim();
    return full || user.full_name || user.email || user.name;
  };

  const addGroup = () => {
    const newId = `group-${Date.now()}`;
    setGroups(prev => [
      ...prev,
      { id: newId, assigned_person: '', assigned_unit: '', planned_action: '', expected_end_date: '' }
    ]);
  };

  const removeGroup = (groupId: string) => {
    if (groups.length <= 1) return;
    setGroups(prev => prev.filter(g => g.id !== groupId));
    // Reset các tài sản thuộc nhóm bị xoá về chưa giao
    setAssetAssignments(prev => {
      const next = { ...prev };
      Object.keys(next).forEach(k => {
        if (next[k] === groupId) delete next[k];
      });
      return next;
    });
  };

  const updateGroup = (groupId: string, patch: Partial<AssignmentGroup>) => {
    setGroups(prev => prev.map(g => g.id === groupId ? { ...g, ...patch } : g));
  };

  useEffect(() => {
    if (!sourceName) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const api = sourceType === 'incident' ? undergroundIncidentApi : undergroundInspectionApi;
    api.get(sourceName).then(async (doc: any) => {
      setSourceDoc(doc);
      const isWater = doc.infrastructure_type === 'WATER_SUPPLY';
      const assetField = isWater ? 'water_supply_asset' : 'drainage_asset';
      const assetNames: string[] = [];
      for (const item of doc.asset_list || []) {
        const n = item.asset || item[assetField];
        if (n && !assetNames.includes(n)) assetNames.push(n);
      }
      if (assetNames.length === 0) {
        setAssets([]);
        return;
      }
      const assetApi = assetApiByInfraType(doc.infrastructure_type);
      const fetched = await assetApi.list({
        fields: ['name', 'asset_name', 'asset_code'],
        filters: [['name', 'in', assetNames]],
        limit_page_length: 500,
      }).catch(() => []);
      const nameMap: Record<string, string> = {};
      (fetched as any[]).forEach(a => { nameMap[a.name] = a.asset_name || a.asset_code || a.name; });
      setAssets(assetNames.map(n => ({ name: n, label: nameMap[n] || n })));
      
      // Mặc định phân phối toàn bộ tài sản cho nhóm đầu tiên
      const initialMap: Record<string, string> = {};
      assetNames.forEach(n => { initialMap[n] = 'group-0'; });
      setAssetAssignments(initialMap);
    }).catch(() => {
      setToast({ open: true, message: 'Không tải được dữ liệu nguồn', severity: 'error' });
    }).finally(() => setLoading(false));
  }, [sourceType, sourceName]);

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

  const handleSubmit = async () => {
    // Thu thập các tài sản của từng nhóm
    const groupAssetsMap: Record<string, string[]> = {};
    Object.entries(assetAssignments).forEach(([assetName, groupId]) => {
      if (groupId) {
        if (!groupAssetsMap[groupId]) groupAssetsMap[groupId] = [];
        groupAssetsMap[groupId].push(assetName);
      }
    });

    const activeGroups = groups.filter(g => groupAssetsMap[g.id] && groupAssetsMap[g.id].length > 0);

    if (activeGroups.length === 0) {
      setToast({ open: true, message: 'Cần phân công ít nhất một tài sản cho một nhóm bất kỳ', severity: 'error' });
      return;
    }

    setSaving(true);
    try {
      const payload: WorkOrderAssignmentGroup[] = activeGroups.map(g => ({
        assigned_person: g.assigned_person || undefined,
        assigned_unit: g.assigned_unit || undefined,
        asset_names: groupAssetsMap[g.id],
        planned_action: g.planned_action || undefined,
        expected_end_date: g.expected_end_date || undefined,
      }));

      const result = await undergroundWorkOrderApi.createFromSource(sourceType, sourceName, payload);
      setToast({ open: true, message: `Đã tạo thành công ${result.work_orders.length} phiếu công việc`, severity: 'success' });
      setTimeout(() => {
        if (result.work_orders.length === 1) {
          router.push(`/work-orders/${encodeURIComponent(result.work_orders[0])}`);
        } else {
          router.push(`/work-orders`);
        }
      }, 1200);
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  }

  if (!sourceDoc) {
    return <Box p={3}><Alert severity="error">Không tìm thấy {sourceType === 'incident' ? 'sự cố' : 'phiếu kiểm tra'} nguồn.</Alert></Box>;
  }

  const sourceCode = sourceDoc.incident_code || sourceDoc.inspection_code || sourceName;

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Typography variant="h5" fontWeight="600">
            Giao việc từ {sourceType === 'incident' ? 'sự cố' : 'phiếu kiểm tra'} {sourceCode}
          </Typography>
        </Box>
        <Box display="flex" gap={1}>
          <Button variant="outlined" size="small" onClick={() => router.back()}>Hủy</Button>
          <Button variant="contained" size="small" onClick={handleSubmit} disabled={saving}>
            {saving ? 'Đang tạo...' : 'Tạo phiếu giao việc'}
          </Button>
        </Box>
      </Box>

      {/* Danh sách các nhóm phân công */}
      {groups.map((group, index) => {
        const selectedUser = userOptions.find(u => u.name === group.assigned_person) || null;
        const selectedUnit = unitOptions.find(u => u.name === group.assigned_unit) || null;
        const assignedAssetsCount = Object.values(assetAssignments).filter(gid => gid === group.id).length;

        return (
          <Card key={group.id} sx={{ mb: 3, borderLeft: '4px solid', borderLeftColor: 'primary.main' }}>
            <CardHeader
              title={
                <Box display="flex" alignItems="center" justifyContent="space-between">
                  <Typography variant="subtitle1" fontWeight="600" color="primary.main">
                    Nhóm giao việc #{index + 1} {assignedAssetsCount > 0 ? `(${assignedAssetsCount} công trình)` : '(Chưa chọn công trình)'}
                  </Typography>
                  {groups.length > 1 && (
                    <Button color="error" size="small" startIcon={<i className="ri-delete-bin-line" />} onClick={() => removeGroup(group.id)}>
                      Xóa nhóm
                    </Button>
                  )}
                </Box>
              }
            />
            <Divider />
            <CardContent>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={3}>
                  <Autocomplete
                    size="small"
                    options={userOptions}
                    value={selectedUser}
                    getOptionLabel={formatUserName}
                    isOptionEqualToValue={(o, v) => o.name === v.name}
                    onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUserSearchText(v); }}
                    onChange={(_, v) => updateGroup(group.id, { assigned_person: v?.name || '' })}
                    loading={userLoading}
                    renderInput={params => <TextField {...params} size="small" label="Người thực hiện" InputProps={{ ...params.InputProps, endAdornment: <>{userLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }} />}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <Autocomplete
                    size="small"
                    options={unitOptions}
                    value={selectedUnit}
                    getOptionLabel={o => o.unit_name || o.unit_code || o.name || ''}
                    isOptionEqualToValue={(o, v) => o.name === v.name}
                    onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUnitSearchText(v); }}
                    onChange={(_, v) => updateGroup(group.id, { assigned_unit: v?.name || '' })}
                    loading={unitLoading}
                    renderInput={params => <TextField {...params} size="small" label="Đơn vị thực hiện" InputProps={{ ...params.InputProps, endAdornment: <>{unitLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</> }} />}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <DrainageCategorySelect
                    size="small"
                    doctype="Drain Maintenance Action"
                    labelField="action_type_name"
                    label="Loại hành động"
                    value={group.planned_action}
                    onChange={v => updateGroup(group.id, { planned_action: v })}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <TextField
                    size="small"
                    fullWidth
                    type="date"
                    label="Ngày dự kiến hoàn thành"
                    value={group.expected_end_date}
                    onChange={e => updateGroup(group.id, { expected_end_date: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        );
      })}

      <Box display="flex" justifyContent="flex-start" mb={3}>
        <Button variant="outlined" startIcon={<i className="ri-add-line" />} onClick={addGroup}>
          Thêm nhóm giao việc
        </Button>
      </Box>

      {/* Bảng phân chia tài sản */}
      <Card>
        <CardHeader title="Phân chia tài sản" subheader="Chọn nhóm nhận việc cho từng công trình bên dưới để tạo các phiếu tương ứng." />
        <Divider />
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Công trình</strong></TableCell>
                  <TableCell><strong>Giao cho nhóm</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {assets.map(asset => {
                  const currentGroupId = assetAssignments[asset.name] || '';
                  return (
                    <TableRow key={asset.name} hover>
                      <TableCell>{asset.label}</TableCell>
                      <TableCell>
                        <TextField
                          select
                          size="small"
                          value={currentGroupId}
                          onChange={e => setAssetAssignments(p => ({ ...p, [asset.name]: e.target.value }))}
                          sx={{ minWidth: 200 }}
                        >
                          <MenuItem value=""><em>-- Chưa giao (Bỏ qua) --</em></MenuItem>
                          {groups.map((g, idx) => {
                            const u = userOptions.find(opt => opt.name === g.assigned_person);
                            const name = u ? formatUserName(u) : `Nhóm ${idx + 1} (Chưa chọn người)`;
                            return (
                              <MenuItem key={g.id} value={g.id}>
                                Nhóm {idx + 1}: {name}
                              </MenuItem>
                            );
                          })}
                        </TextField>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {assets.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={2} align="center" sx={{ color: 'text.secondary', py: 4 }}>
                      Nguồn này chưa có tài sản liên quan.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
