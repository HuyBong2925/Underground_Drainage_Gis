'use client';
import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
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
import Tooltip from '@mui/material/Tooltip';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Skeleton from '@mui/material/Skeleton';
import LinearProgress from '@mui/material/LinearProgress';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import { workOrderApi, workLogApi, acceptanceApi, planApi, unitApi, treeMappingApi, incidentApi, inspectionApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import { WORK_ORDER_STATUS_OPTIONS, INCIDENT_STATUS_OPTIONS, INSPECTION_STATUS_OPTIONS, SAFETY_LEVEL_OPTIONS } from '@/utils/greenTreeOptions';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeWorkOrder } from '@/models/greenTree';
import type { GreenTreeWorkLog } from '@/models/green-tree-work-log';
import type { GreenTreeAcceptance } from '@/models/green-tree-acceptance';
import type { GreenTreePlan } from '@/models/green-tree-plan';
import type { GreenTreeInspection } from '@/models/green-tree-inspection';
import type { Unit } from '@/models/unit';
import type { User } from '@/models/user';
import type { TreeMapping } from '@/models/tree-mapping';

// ── Inner component (needs Suspense for useSearchParams) ──────────────────────
function WorkOrderDetailContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const id = decodeURIComponent(params?.id as string || '');
  const workActionTypeMap = useCategoryMap('Work Action Type', 'action_type_name');
  const acceptanceResultMap = useCategoryMap('Acceptance Result', 'result_name');
  const priorityLevelMap = useCategoryMap('Priority Level', 'priority_level_name');
  const incidentTypeMap = useCategoryMap('Incident Type', 'incident_type');
  const inspectionTypeMap = useCategoryMap('Inspection Type', 'inspection_type');

  const [data, setData] = useState<GreenTreeWorkOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(searchParams?.get('mode') === 'edit');
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const [workLogs, setWorkLogs] = useState<GreenTreeWorkLog[]>([]);
  const [acceptances, setAcceptances] = useState<GreenTreeAcceptance[]>([]);
  const [relatedIncidents, setRelatedIncidents] = useState<any[]>([]);
  const [relatedInspections, setRelatedInspections] = useState<any[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [selectedWorkLog, setSelectedWorkLog] = useState<GreenTreeWorkLog | null>(null);
  const [selectedAcceptance, setSelectedAcceptance] = useState<GreenTreeAcceptance | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [planDetail, setPlanDetail] = useState<GreenTreePlan | null>(null);
  const [unitDetail, setUnitDetail] = useState<Unit | null>(null);
  const [personDetail, setPersonDetail] = useState<User | null>(null);

  const [selectedTrees, setSelectedTrees] = useState<TreeMapping[]>([]);
  const [lockedTreeNames, setLockedTreeNames] = useState<Set<string>>(new Set());

  const [planOptions, setPlanOptions] = useState<GreenTreePlan[]>([]);
  const [planSearchText, setPlanSearchText] = useState('');
  const [planLoading, setPlanLoading] = useState(false);
  const [planPage, setPlanPage] = useState(0);
  const [hasMorePlans, setHasMorePlans] = useState(true);

  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [userSearchText, setUserSearchText] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userPage, setUserPage] = useState(0);
  const [hasMoreUsers, setHasMoreUsers] = useState(true);

  const [treeOptions, setTreeOptions] = useState<TreeMapping[]>([]);
  const [treeSearchText, setTreeSearchText] = useState('');
  const [treeLoading, setTreeLoading] = useState(false);
  const [treePage, setTreePage] = useState(0);
  const [hasMoreTrees, setHasMoreTrees] = useState(true);

  const loadLockedTreesFromPlan = async (planName: string) => {
    if (!planName) { setLockedTreeNames(new Set()); return; }
    try {
      const plan = await planApi.get(planName);
      const treeNames = new Set<string>();
      (plan.plan_items || []).forEach(item => {
        if (item.tree_mapping) treeNames.add(item.tree_mapping);
      });
      const inspectionNames = (plan.related_inspections || []).map(r => r.inspection).filter(Boolean);
      for (const insName of inspectionNames) {
        try {
          const ins = await inspectionApi.get(insName);
          (ins.tree_mappings || []).forEach((t: any) => {
            if (t.tree_mapping) treeNames.add(t.tree_mapping);
          });
        } catch { /* ignore */ }
      }
      const incidentNames = (plan.related_incidents || []).map(r => r.incident).filter(Boolean);
      for (const incName of incidentNames) {
        try {
          const inc = await incidentApi.get(incName);
          (inc.tree_mappings || []).forEach((t: any) => {
            if (t.tree_mapping) treeNames.add(t.tree_mapping);
          });
        } catch { /* ignore */ }
      }
      setLockedTreeNames(treeNames);
      if (treeNames.size > 0) {
        const treeDetails = await Promise.all(
          Array.from(treeNames).map(name => treeMappingApi.get(name).catch(() => null))
        );
        const validTrees = treeDetails.filter((t): t is TreeMapping => !!t);
        setSelectedTrees(prev => {
          const existingNames = new Set(prev.map(x => x.name));
          return [...prev, ...validTrees.filter(x => x.name && !existingNames.has(x.name))];
        });
        setTreeOptions(prev => {
          const existing = new Set(prev.map(x => x.name));
          return [...prev, ...validTrees.filter(x => x.name && !existing.has(x.name))];
        });
      }
    } catch { /* ignore */ }
  };

  const formatUserName = (user?: User | null) => {
    if (!user) return '';
    const full = [user.last_name, user.middle_name, user.first_name].filter(Boolean).join(' ').trim();
    return full || user.full_name || user.email || user.name;
  };

  const mergeByName = <T extends { name?: string }>(prev: T[], next: T[]) => {
    const existing = new Set(prev.map(x => x.name));
    return [...prev, ...next.filter(x => x.name && !existing.has(x.name))];
  };

  const fetchPlans = async (search: string, start: number) => {
    setPlanLoading(true);
    try {
      const filters: any = {};
      if (search) filters.plan_name = ['like', `%${search}%`];
      const result = await planApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'plan_code', 'plan_name'],
      });
      setHasMorePlans(result.length === 10);
      setPlanOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setPlanLoading(false);
    }
  };

  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) filters.unit_name = ['like', `%${search}%`];
      const result = await unitApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'unit_name'],
      });
      setHasMoreUnits(result.length === 50);
      setUnitOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setUnitLoading(false);
    }
  };

  const fetchUsers = async (search: string, start: number) => {
    setUserLoading(true);
    try {
      const filters: any = {};
      if (search) filters.full_name = ['like', `%${search}%`];
      const result = await userApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'email', 'first_name', 'middle_name', 'last_name', 'full_name'],
      });
      setHasMoreUsers(result.length === 50);
      setUserOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setUserLoading(false);
    }
  };

  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const filters: any = {};
      if (search) filters.name = ['like', `%${search}%`];
      const result = await treeMappingApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'name1', 'tree_id'],
      });
      setHasMoreTrees(result.length === 10);
      setTreeOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setTreeLoading(false);
    }
  };

  const getScrollHandler = (
    loading: boolean,
    hasMore: boolean,
    page: number,
    setPageState: (v: number) => void,
    fetcher: (search: string, start: number) => Promise<void>,
    search: string,
  ) => (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget as HTMLElement;
    const atBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    if (atBottom && !loading && hasMore) {
      const nextPage = page + 1;
      setPageState(nextPage);
      fetcher(search, nextPage * 10);
    }
  };

  useEffect(() => {
    if (!id) return;
    workOrderApi.get(id)
      .then(async r => {
        setData(r);
        setValues(r as any);

        const currentTrees = (r.work_order_trees || [])
          .map(row => row.tree_mapping)
          .filter((name): name is string => !!name);
        if (currentTrees.length) {
          const treeDetails = await Promise.all(
            currentTrees.map(name => treeMappingApi.get(name).catch(() => null)),
          );
          const validTrees = treeDetails.filter((tree): tree is TreeMapping => !!tree);
          setSelectedTrees(validTrees);
          setTreeOptions(validTrees);
        } else {
          setSelectedTrees([]);
        }

        if (r.plan) {
          const pd = await planApi.get(r.plan).catch(() => null);
          if (pd) {
            setPlanDetail(pd);
            setPlanOptions(prev => mergeByName(prev, [pd]));

            const incidentNames = (pd.related_incidents || []).map(ri => ri.incident).filter(Boolean);
            const inspectionNames = (pd.related_inspections || []).map(ri => ri.inspection).filter(Boolean);
            const [incidents, inspections] = await Promise.all([
              Promise.all(incidentNames.map(name => incidentApi.get(name).catch(() => null))),
              Promise.all(inspectionNames.map(name => inspectionApi.get(name).catch(() => null))),
            ]);
            setRelatedIncidents(incidents.filter(Boolean));
            setRelatedInspections(inspections.filter(Boolean));
          }
          loadLockedTreesFromPlan(r.plan);
        }
        if (r.assigned_unit) {
          const ud = await unitApi.get(r.assigned_unit).catch(() => null);
          if (ud) {
            setUnitDetail(ud);
            setUnitOptions(prev => mergeByName(prev, [ud]));
          }
        }
        if (r.assigned_person) {
          const person = await userApi.get(r.assigned_person).catch(() => null);
          if (person) {
            setPersonDetail(person);
            setUserOptions(prev => mergeByName(prev, [person]));
          }
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      setPlanPage(0);
      fetchPlans(planSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [planSearchText, editing]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      setUnitPage(0);
      fetchUnits(unitSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [unitSearchText, editing]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      setUserPage(0);
      fetchUsers(userSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText, editing]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      setTreePage(0);
      fetchTrees(treeSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [treeSearchText, editing]);

  const loadSubData = useCallback(async () => {
    if (!id) return;
    setSubLoading(true);
    try {
      const [logs, accs] = await Promise.all([
        workLogApi.list({
          filters: [['work_order', '=', id]],
          fields: ['name', 'work_log_code', 'work_order', 'log_datetime', 'action_type', 'executor_name', 'execution_team', 'work_result', 'progress_percent', 'issue_found'],
          limit_page_length: 50,
        }).catch(() => []),
        acceptanceApi.list({
          filters: [['work_order', '=', id]],
          fields: ['name', 'acceptance_code', 'work_order', 'acceptance_date', 'accepted_by', 'acceptance_unit', 'acceptance_result', 'acceptance_note', 'rework_required', 'rework_note', 'close_work_order'],
          limit_page_length: 50,
        }).catch(() => []),
      ]);
      setWorkLogs(logs);
      setAcceptances(accs);
    } finally { setSubLoading(false); }
  }, [id]);

  const loadRelatedData = useCallback(async (planName?: string) => {
    const plan_name = planName || data?.plan;
    if (!plan_name) return;
    setSubLoading(true);
    try {
      const plan = await planApi.get(plan_name).catch(() => null);
      if (!plan) return;

      const incidentNames = (plan.related_incidents || []).map(r => r.incident).filter(Boolean);
      const incidents = await Promise.all(
        incidentNames.map(name => incidentApi.get(name).catch(() => null))
      );
      setRelatedIncidents(incidents.filter(Boolean));

      const inspectionNames = (plan.related_inspections || []).map(r => r.inspection).filter(Boolean);
      const inspections = await Promise.all(
        inspectionNames.map(name => inspectionApi.get(name).catch(() => null))
      );
      setRelatedInspections(inspections.filter(Boolean));
    } catch { /* ignore */ }
    finally { setSubLoading(false); }
  }, [data?.plan]);

  useEffect(() => {
    if (tab === 1 || tab === 2) loadSubData();
    if (tab === 3 || tab === 4) loadRelatedData();
  }, [tab, loadSubData, loadRelatedData]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        work_order_trees: selectedTrees.map(tree => ({
          tree_mapping: tree.name,
          planned_action: values.work_type || undefined,
        })),
      };
      const updated = await workOrderApi.update(id, payload);
      setData(updated);
      setValues(updated as any);

      if (values.plan) {
        const pd = await planApi.get(values.plan).catch(() => null);
        if (pd) setPlanDetail(pd);
      } else {
        setPlanDetail(null);
      }
      if (values.assigned_unit) {
        const ud = await unitApi.get(values.assigned_unit).catch(() => null);
        if (ud) setUnitDetail(ud);
      } else {
        setUnitDetail(null);
      }
      if (values.assigned_person) {
        const person = await userApi.get(values.assigned_person).catch(() => null);
        if (person) setPersonDetail(person);
      } else {
        setPersonDetail(null);
      }

      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await workOrderApi.delete(id);
      router.push('/work-orders');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant='rectangular' height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity='error'>Không tìm thấy phiếu công việc.</Alert></Box>;

  const statusOpt = WORK_ORDER_STATUS_OPTIONS.find(o => o.value === data.status);
  const selectedPlanOption = planOptions.find(opt => opt.name === values.plan) || (planDetail?.name === values.plan ? planDetail : null);
  const selectedUnitOption = unitOptions.find(opt => opt.name === values.assigned_unit) || (unitDetail?.name === values.assigned_unit ? unitDetail : null);
  const selectedUserOption = userOptions.find(opt => opt.name === values.assigned_person) || (personDetail?.name === values.assigned_person ? personDetail : null);

  return (
    <Box p={3}>
      {/* Header */}
      <Box display='flex' alignItems='center' justifyContent='space-between' mb={2}>
        <Box display='flex' alignItems='center' gap={1} flexWrap='wrap'>
          <IconButton size='small' onClick={() => router.back()}><i className='ri-arrow-left-line' /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color='inherit' onClick={() => router.push('/work-orders')}>Phiếu công việc</Link>
            <Typography color='text.primary'>{data.work_order_code || data.name}</Typography>
          </Breadcrumbs>
          {statusOpt && !editing && <Chip size='small' label={statusOpt.label} color={statusOpt.color} />}
          {data.priority_level && !editing && <Chip size='small' label={priorityLevelMap[data.priority_level] || data.priority_level} variant='outlined' />}
        </Box>
        <Box display='flex' gap={1}>
          {editing ? (
            <>
              <Button variant='outlined' onClick={() => { setEditing(false); setValues(data as any); }}>Hủy</Button>
              <Button variant='contained' onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant='outlined' startIcon={<i className='ri-edit-line' />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant='outlined' color='error' startIcon={<i className='ri-delete-bin-line' />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )}
        </Box>
      </Box>

      {/* Tabs */}
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label='Thông tin phiếu CV' />
        <Tab label='Nhật ký thi công' />
        <Tab label='Biên bản nghiệm thu' />
        <Tab label='Danh sách sự cố' />
        <Tab label='Phiếu kiểm tra' />
      </Tabs>

      {/* Tab 0 – Work order info */}
      {tab === 0 && (
        <Card>
          <CardHeader title='Thông tin phiếu công việc' />
          <Divider />
          <CardContent>
            {editing ? (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField fullWidth   label='Mã phiếu CV' value={values.work_order_code || ''} onChange={e => set('work_order_code', e.target.value)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <Autocomplete
                     
                    fullWidth
                    options={planOptions}
                    value={selectedPlanOption}
                    getOptionLabel={(option) => option.plan_name || option.plan_code || option.name || ''}
                    isOptionEqualToValue={(option, value) => option.name === value.name}
                    onInputChange={(_e, value, reason) => {
                      if (reason === 'input' || reason === 'clear') setPlanSearchText(value);
                    }}
                    onChange={(_e, value) => { set('plan', value?.name || ''); if (value?.name) loadLockedTreesFromPlan(value.name); else { setLockedTreeNames(new Set()); } }}
                    loading={planLoading}
                    ListboxProps={{ onScroll: getScrollHandler(planLoading, hasMorePlans, planPage, setPlanPage, fetchPlans, planSearchText), style: { maxHeight: 250 } }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label='Kế hoạch'
                        InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <React.Fragment>
                              {planLoading ? <CircularProgress color='inherit' size={20} /> : null}
                              {params.InputProps.endAdornment}
                            </React.Fragment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={4}><CategorySelect doctype="Work Action Type" labelField="action_type_name" label="Loại CV" value={values.work_type || ''} onChange={v => set('work_type', v)} /></Grid>
                <Grid item xs={12} sm={4}>
                  <Autocomplete
                     
                    fullWidth
                    options={unitOptions}
                    value={selectedUnitOption}
                    getOptionLabel={(option) => option.unit_name || option.name || ''}
                    isOptionEqualToValue={(option, value) => option.name === value.name}
                    onInputChange={(_e, value, reason) => {
                      if (reason === 'input' || reason === 'clear') setUnitSearchText(value);
                    }}
                    onChange={(_e, value) => set('assigned_unit', value?.name || '')}
                    loading={unitLoading}
                    ListboxProps={{ onScroll: getScrollHandler(unitLoading, hasMoreUnits, unitPage, setUnitPage, fetchUnits, unitSearchText), style: { maxHeight: 250 } }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label='Đơn vị thực hiện'
                        InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <React.Fragment>
                              {unitLoading ? <CircularProgress color='inherit' size={20} /> : null}
                              {params.InputProps.endAdornment}
                            </React.Fragment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Autocomplete
                     
                    fullWidth
                    options={userOptions}
                    value={selectedUserOption}
                    getOptionLabel={(option) => formatUserName(option)}
                    isOptionEqualToValue={(option, value) => option.name === value.name}
                    onInputChange={(_e, value, reason) => {
                      if (reason === 'input' || reason === 'clear') setUserSearchText(value);
                    }}
                    onChange={(_e, value) => set('assigned_person', value?.name || '')}
                    loading={userLoading}
                    ListboxProps={{ onScroll: getScrollHandler(userLoading, hasMoreUsers, userPage, setUserPage, fetchUsers, userSearchText), style: { maxHeight: 250 } }}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label='Người thực hiện'
                        InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <React.Fragment>
                              {userLoading ? <CircularProgress color='inherit' size={20} /> : null}
                              {params.InputProps.endAdornment}
                            </React.Fragment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth   select label='Trạng thái' value={values.status || ''} onChange={e => set('status', e.target.value)}>
                  {WORK_ORDER_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField></Grid>
                <Grid item xs={12} sm={4}><CategorySelect doctype="Priority Level" labelField="priority_level_name" label="Ưu tiên" value={values.priority_level || ''} onChange={v => set('priority_level', v)} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth   label='Ngày phát hành' type='date' value={values.issue_date || ''} onChange={e => set('issue_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth   label='Bắt đầu dự kiến' type='date' value={values.expected_start_date || ''} onChange={e => set('expected_start_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth   label='Kết thúc dự kiến' type='date' value={values.expected_end_date || ''} onChange={e => set('expected_end_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12}>
                  <Autocomplete
                     
                    multiple
                    fullWidth
                    options={treeOptions}
                    value={selectedTrees}
                    getOptionLabel={(option) => option.name1 || option.tree_id || option.name || ''}
                    isOptionEqualToValue={(option, value) => option.name === value.name}
                    filterSelectedOptions
                    onInputChange={(_e, value, reason) => {
                      if (reason === 'input' || reason === 'clear') setTreeSearchText(value);
                    }}
                    onChange={(_e, value) => {
                      const kept = selectedTrees.filter(t => t.name && lockedTreeNames.has(t.name));
                      const newSelection = [...kept, ...value.filter(t => !t.name || !lockedTreeNames.has(t.name))];
                      setSelectedTrees(newSelection);
                    }}
                    loading={treeLoading}
                    ListboxProps={{ onScroll: getScrollHandler(treeLoading, hasMoreTrees, treePage, setTreePage, fetchTrees, treeSearchText), style: { maxHeight: 250 } }}
                    renderTags={(selected, getTagProps) => selected.map((option, index) => {
                      const isLocked = option.name && lockedTreeNames.has(option.name);
                      const tagProps = getTagProps({ index });
                      return (
                        <Chip
                          {...tagProps}
                          key={option.name || index}
                          label={option.name1 || option.name}
                          size="small"
                          onDelete={isLocked ? undefined : tagProps.onDelete}
                          color={isLocked ? 'primary' : 'default'}
                          variant={isLocked ? 'filled' : 'outlined'}
                        />
                      );
                    })}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label='Cây xanh'
                        placeholder='Chọn một hoặc nhiều cây'
                        InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <React.Fragment>
                              {treeLoading ? <CircularProgress color='inherit' size={20} /> : null}
                              {params.InputProps.endAdornment}
                            </React.Fragment>
                          ),
                        }}
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}><TextField fullWidth   multiline rows={3} label='Mô tả / Hướng dẫn' value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              </Grid>
            ) : (
              <Grid container spacing={2}>
                {([
                  ['Mã phiếu CV', data.work_order_code],
                  ['Kế hoạch', planDetail?.plan_name || data.plan],
                  ['Loại CV', workActionTypeMap[data.work_type] || data.work_type],
                  ['Đơn vị thực hiện', unitDetail?.unit_name || data.assigned_unit],
                  ['Người thực hiện', formatUserName(personDetail) || data.assigned_person],
                  ['Ngày phát hành', data.issue_date ? new Date(data.issue_date).toLocaleDateString('vi-VN') : null],
                  ['Bắt đầu DK', data.expected_start_date ? new Date(data.expected_start_date).toLocaleDateString('vi-VN') : null],
                  ['Kết thúc DK', data.expected_end_date ? new Date(data.expected_end_date).toLocaleDateString('vi-VN') : null],
                ] as [string, any][]).map(([label, value]) => (
                  <Grid item xs={12} sm={4} key={label}>
                    <Typography variant='caption' color='text.secondary'>{label}</Typography>
                    <Typography variant='body2' fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                  </Grid>
                ))}
                <Grid item xs={12}>
                  <Typography variant='caption' color='text.secondary'>Cây xanh</Typography>
                  <Box display='flex' flexWrap='wrap' gap={0.5} mt={0.5}>
                    {selectedTrees.length > 0
                      ? selectedTrees.map(tree => (
                          <Chip
                            key={tree.name}
                            label={tree.name1 || tree.tree_id || tree.name}
                            size='small'
                            variant='outlined'
                            onClick={() => router.push('/tree_management/details/' + encodeURIComponent(tree.name || ''))}
                            sx={{ cursor: 'pointer' }}
                          />
                        ))
                      : <Typography variant='body2' color='text.disabled'>—</Typography>
                    }
                  </Box>
                </Grid>
                {data.description && (
                  <Grid item xs={12}>
                    <Typography variant='caption' color='text.secondary'>Mô tả</Typography>
                    <Typography variant='body2'>{data.description}</Typography>
                  </Grid>
                )}
              </Grid>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tab 1 – Work logs */}
      {tab === 1 && (
        <Card>
          <CardHeader title='Nhật ký thi công' action={
            <Button variant='outlined' size='small' onClick={loadSubData}>Làm mới</Button>
          } />
          <Divider />
          <CardContent sx={{ p: 0 }}>
            <TableContainer>
              <Table size='small'>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell><strong>Mã NKT</strong></TableCell>
                    <TableCell><strong>Ngày ghi</strong></TableCell>
                    <TableCell><strong>Loại hành động</strong></TableCell>
                    <TableCell><strong>Người TH</strong></TableCell>
                    <TableCell sx={{ minWidth: 120 }}><strong>Tiến độ</strong></TableCell>
                    <TableCell align='center'><strong>Xem</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {subLoading
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <TableRow key={i}>{Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton /></TableCell>)}</TableRow>
                      ))
                    : workLogs.length === 0
                      ? <TableRow><TableCell colSpan={6} align='center' sx={{ py: 4, color: 'text.secondary' }}>Chưa có nhật ký thi công.</TableCell></TableRow>
                      : workLogs.map(log => (
                          <TableRow key={log.name} hover>
                            <TableCell>{log.work_log_code || '—'}</TableCell>
                            <TableCell>{log.log_datetime ? new Date(log.log_datetime).toLocaleDateString('vi-VN') : '—'}</TableCell>
                            <TableCell>{log.action_type ? (workActionTypeMap[log.action_type] || log.action_type) : '—'}</TableCell>
                            <TableCell>{log.executor_name || '—'}</TableCell>
                            <TableCell>
                              <Box display='flex' alignItems='center' gap={1}>
                                <LinearProgress variant='determinate' value={log.progress_percent ?? 0} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                                <Typography variant='caption'>{log.progress_percent ?? 0}%</Typography>
                              </Box>
                            </TableCell>
                            <TableCell align='center'>
                              <Tooltip title='Xem chi tiết'>
                                <IconButton size='small' color='info' onClick={() => setSelectedWorkLog(log)}>
                                  <i className='ri-eye-line' />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))
                  }
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Tab 2 – Acceptances */}
      {tab === 2 && (
        <Card>
          <CardHeader title='Biên bản nghiệm thu' action={
            <Button variant='outlined' size='small' onClick={loadSubData}>Làm mới</Button>
          } />
          <Divider />
          <CardContent sx={{ p: 0 }}>
            <TableContainer>
              <Table size='small'>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell><strong>Mã NT</strong></TableCell>
                    <TableCell><strong>Ngày NT</strong></TableCell>
                    <TableCell><strong>Người NT</strong></TableCell>
                    <TableCell align='center'><strong>Kết quả</strong></TableCell>
                    <TableCell align='center'><strong>Làm lại</strong></TableCell>
                    <TableCell align='center'><strong>Xem</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {subLoading
                    ? Array.from({ length: 2 }).map((_, i) => (
                        <TableRow key={i}>{Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton /></TableCell>)}</TableRow>
                      ))
                    : acceptances.length === 0
                      ? <TableRow><TableCell colSpan={6} align='center' sx={{ py: 4, color: 'text.secondary' }}>Chưa có biên bản nghiệm thu.</TableCell></TableRow>
                      : acceptances.map(acc => (
                          <TableRow key={acc.name} hover>
                            <TableCell>{acc.acceptance_code || '—'}</TableCell>
                            <TableCell>{acc.acceptance_date ? new Date(acc.acceptance_date).toLocaleDateString('vi-VN') : '—'}</TableCell>
                            <TableCell>{acc.accepted_by || '—'}</TableCell>
                            <TableCell align='center'>
                              {acc.acceptance_result ? <Chip size='small' label={acceptanceResultMap[acc.acceptance_result] || acc.acceptance_result} /> : '—'}
                            </TableCell>
                            <TableCell align='center'>
                              {acc.rework_required
                                ? <Chip size='small' label='Có' color='warning' />
                                : <Chip size='small' label='Không' variant='outlined' />}
                            </TableCell>
                            <TableCell align='center'>
                              <Tooltip title='Xem chi tiết'>
                                <IconButton size='small' color='info' onClick={() => setSelectedAcceptance(acc)}>
                                  <i className='ri-eye-line' />
                                </IconButton>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))
                  }
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Tab 3 – Related incidents */}
      {tab === 3 && (
        <Card>
          <CardHeader title='Danh sách sự cố liên quan' action={
            <Button variant='outlined' size='small' onClick={() => loadRelatedData()}>Làm mới</Button>
          } />
          <Divider />
          <CardContent sx={{ p: 0 }}>
            <TableContainer>
              <Table size='small'>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell><strong>Mã SC</strong></TableCell>
                    <TableCell><strong>Thời gian</strong></TableCell>
                    <TableCell><strong>Loại SC</strong></TableCell>
                    <TableCell align='center'><strong>Mức độ</strong></TableCell>
                    <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                    <TableCell><strong>Người báo</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {subLoading
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <TableRow key={i}>{Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton /></TableCell>)}</TableRow>
                      ))
                    : relatedIncidents.length === 0
                      ? <TableRow><TableCell colSpan={6} align='center' sx={{ py: 4, color: 'text.secondary' }}>Chưa có sự cố liên quan.</TableCell></TableRow>
                      : relatedIncidents.map(inc => (
                          <TableRow key={inc.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/incidents/' + encodeURIComponent(inc.name || ''))}>
                            <TableCell>{inc.incident_code || '—'}</TableCell>
                            <TableCell>{inc.incident_datetime ? new Date(inc.incident_datetime).toLocaleString('vi-VN') : '—'}</TableCell>
                            <TableCell>{inc.incident_type ? (incidentTypeMap[inc.incident_type] || inc.incident_type) : '—'}</TableCell>
                            <TableCell align='center'>
                              {(() => { const opt = [{ value: 'Normal', label: 'Thông thường', color: 'info' as const }, { value: 'High', label: 'Mức cao', color: 'warning' as const }, { value: 'Emergency', label: 'Khẩn cấp', color: 'error' as const }].find(o => o.value === inc.incident_level); return opt ? <Chip size='small' label={opt.label} color={opt.color} /> : inc.incident_level || '—'; })()}
                            </TableCell>
                            <TableCell align='center'>
                              {(() => { const opt = INCIDENT_STATUS_OPTIONS.find(o => o.value === inc.status); return opt ? <Chip size='small' label={opt.label} color={opt.color} /> : inc.status || '—'; })()}
                            </TableCell>
                            <TableCell>{inc.reporter_name || '—'}</TableCell>
                          </TableRow>
                        ))
                  }
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* Tab 4 – Related inspections */}
      {tab === 4 && (
        <Card>
          <CardHeader title='Phiếu kiểm tra liên quan' action={
            <Button variant='outlined' size='small' onClick={() => loadRelatedData()}>Làm mới</Button>
          } />
          <Divider />
          <CardContent sx={{ p: 0 }}>
            <TableContainer>
              <Table size='small'>
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell><strong>Mã phiếu</strong></TableCell>
                    <TableCell><strong>Ngày KT</strong></TableCell>
                    <TableCell><strong>Loại KT</strong></TableCell>
                    <TableCell align='center'><strong>An toàn</strong></TableCell>
                    <TableCell><strong>Đề xuất</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {subLoading
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <TableRow key={i}>{Array.from({ length: 5 }).map((_, j) => <TableCell key={j}><Skeleton /></TableCell>)}</TableRow>
                      ))
                    : relatedInspections.length === 0
                      ? <TableRow><TableCell colSpan={5} align='center' sx={{ py: 4, color: 'text.secondary' }}>Chưa có phiếu kiểm tra liên quan.</TableCell></TableRow>
                      : relatedInspections.map(ins => (
                          <TableRow key={ins.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/inspections/' + encodeURIComponent(ins.name || ''))}>
                            <TableCell>{ins.inspection_code || '—'}</TableCell>
                            <TableCell>{ins.inspection_date ? new Date(ins.inspection_date).toLocaleString('vi-VN') : '—'}</TableCell>
                            <TableCell>{ins.inspection_type ? (inspectionTypeMap[ins.inspection_type] || ins.inspection_type) : '—'}</TableCell>
                            <TableCell align='center'>
                              {(() => { const opt = SAFETY_LEVEL_OPTIONS.find(o => o.value === ins.safety_level); return opt ? <Chip size='small' label={opt.label} color={opt.color} /> : ins.safety_level || '—'; })()}
                            </TableCell>
                            <TableCell>{ins.recommended_action ? (workActionTypeMap[ins.recommended_action] || ins.recommended_action) : '—'}</TableCell>
                          </TableRow>
                        ))
                  }
                </TableBody>
              </Table>
            </TableContainer>
          </CardContent>
        </Card>
      )}

      {/* ── Dialogs ─────────────────────────────────────────────────────── */}

      {/* Delete confirm */}
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu công việc &quot;{data.work_order_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant='contained' color='error' onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>

      {/* Work log detail view */}
      <Dialog open={!!selectedWorkLog} onClose={() => setSelectedWorkLog(null)} maxWidth='sm' fullWidth>
        <DialogTitle>Chi tiết nhật ký – {selectedWorkLog?.work_log_code}</DialogTitle>
        <DialogContent>
          {selectedWorkLog && (
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              {([
                ['Mã nhật ký', selectedWorkLog.work_log_code],
                ['Phiếu CV', selectedWorkLog.work_order],
                ['Ngày giờ ghi', selectedWorkLog.log_datetime ? new Date(selectedWorkLog.log_datetime).toLocaleString('vi-VN') : null],
                ['Loại hành động', workActionTypeMap[selectedWorkLog.action_type] || selectedWorkLog.action_type || null],
                ['Người thực hiện', selectedWorkLog.executor_name],
                ['Tổ/Đội', selectedWorkLog.execution_team],
              ] as [string, any][]).map(([label, value]) => (
                <Grid item xs={12} sm={6} key={label}>
                  <Typography variant='caption' color='text.secondary'>{label}</Typography>
                  <Typography variant='body2' fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                </Grid>
              ))}
              <Grid item xs={12}>
                <Typography variant='caption' color='text.secondary'>Tiến độ: {selectedWorkLog.progress_percent ?? 0}%</Typography>
                <LinearProgress variant='determinate' value={selectedWorkLog.progress_percent ?? 0} sx={{ height: 8, borderRadius: 3, mt: 0.5 }} />
              </Grid>
              {selectedWorkLog.work_result && (
                <Grid item xs={12}>
                  <Typography variant='caption' color='text.secondary'>Kết quả công việc</Typography>
                  <Typography variant='body2'>{selectedWorkLog.work_result}</Typography>
                </Grid>
              )}
              {selectedWorkLog.issue_found && (
                <Grid item xs={12}>
                  <Typography variant='caption' color='text.secondary'>Vấn đề phát sinh</Typography>
                  <Typography variant='body2'>{selectedWorkLog.issue_found}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedWorkLog(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>

      {/* Acceptance detail view */}
      <Dialog open={!!selectedAcceptance} onClose={() => setSelectedAcceptance(null)} maxWidth='sm' fullWidth>
        <DialogTitle>Chi tiết nghiệm thu – {selectedAcceptance?.acceptance_code}</DialogTitle>
        <DialogContent>
          {selectedAcceptance && (
            <Grid container spacing={2} sx={{ mt: 0.5 }}>
              {([
                ['Mã nghiệm thu', selectedAcceptance.acceptance_code],
                ['Phiếu CV', selectedAcceptance.work_order],
                ['Ngày nghiệm thu', selectedAcceptance.acceptance_date ? new Date(selectedAcceptance.acceptance_date).toLocaleDateString('vi-VN') : null],
                ['Người nghiệm thu', selectedAcceptance.accepted_by],
                ['Đơn vị nghiệm thu', selectedAcceptance.acceptance_unit],
              ] as [string, any][]).map(([label, value]) => (
                <Grid item xs={12} sm={6} key={label}>
                  <Typography variant='caption' color='text.secondary'>{label}</Typography>
                  <Typography variant='body2' fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                </Grid>
              ))}
              <Grid item xs={12} sm={6}>
                <Typography variant='caption' color='text.secondary'>Kết quả</Typography>
                <Box mt={0.5}>
                  {selectedAcceptance.acceptance_result ? <Chip size='small' label={acceptanceResultMap[selectedAcceptance.acceptance_result] || selectedAcceptance.acceptance_result} /> : <Typography variant='body2' color='text.disabled'>—</Typography>}
                </Box>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant='caption' color='text.secondary'>Yêu cầu làm lại</Typography>
                <Box mt={0.5}>
                  {selectedAcceptance.rework_required ? <Chip size='small' label='Có' color='warning' /> : <Chip size='small' label='Không' variant='outlined' />}
                </Box>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant='caption' color='text.secondary'>Đóng phiếu CV</Typography>
                <Box mt={0.5}>
                  {selectedAcceptance.close_work_order ? <Chip size='small' label='Có' color='success' /> : <Chip size='small' label='Không' variant='outlined' />}
                </Box>
              </Grid>
              {selectedAcceptance.acceptance_note && (
                <Grid item xs={12}>
                  <Typography variant='caption' color='text.secondary'>Ghi chú nghiệm thu</Typography>
                  <Typography variant='body2'>{selectedAcceptance.acceptance_note}</Typography>
                </Grid>
              )}
              {selectedAcceptance.rework_note && (
                <Grid item xs={12}>
                  <Typography variant='caption' color='text.secondary'>Ghi chú làm lại</Typography>
                  <Typography variant='body2'>{selectedAcceptance.rework_note}</Typography>
                </Grid>
              )}
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSelectedAcceptance(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant='filled'>{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}

// ── Page wrapper (Suspense required for useSearchParams) ──────────────────────
export default function WorkOrderDetailPage() {
  return (
    <Suspense fallback={<Box p={3}><Skeleton variant='rectangular' height={400} /></Box>}>
      <WorkOrderDetailContent />
    </Suspense>
  );
}
