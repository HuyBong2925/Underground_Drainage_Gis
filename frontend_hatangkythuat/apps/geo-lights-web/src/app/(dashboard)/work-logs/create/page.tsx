'use client';
import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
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
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Slider from '@mui/material/Slider';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import { workLogApi, workOrderApi, planApi, treeMappingApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import { generateCode } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import type { GreenTreePlan } from '@/models/green-tree-plan';
import type { GreenTreeWorkOrder } from '@/models/green-tree-work-order';
import type { User } from '@/models/user';
import type { TreeMapping } from '@/models/tree-mapping';

export default function WorkLogCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({ progress_percent: 0, work_log_code: generateCode('WL') });
  const [beforeImages, setBeforeImages] = useState<InspectionImageRow[]>([]);
  const [afterImages, setAfterImages] = useState<InspectionImageRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [selectedPlan, setSelectedPlan] = useState<GreenTreePlan | null>(null);
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<GreenTreeWorkOrder | null>(null);
  const [workOrderTrees, setWorkOrderTrees] = useState<TreeMapping[]>([]);

  const [planOptions, setPlanOptions] = useState<GreenTreePlan[]>([]);
  const [planSearchText, setPlanSearchText] = useState('');
  const [planLoading, setPlanLoading] = useState(false);
  const [planPage, setPlanPage] = useState(0);
  const [hasMorePlans, setHasMorePlans] = useState(true);

  const [workOrderOptions, setWorkOrderOptions] = useState<GreenTreeWorkOrder[]>([]);
  const [workOrderSearchText, setWorkOrderSearchText] = useState('');
  const [workOrderLoading, setWorkOrderLoading] = useState(false);
  const [workOrderPage, setWorkOrderPage] = useState(0);
  const [hasMoreWorkOrders, setHasMoreWorkOrders] = useState(true);

  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [userSearchText, setUserSearchText] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userPage, setUserPage] = useState(0);
  const [hasMoreUsers, setHasMoreUsers] = useState(true);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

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

  const fetchWorkOrders = async (search: string, start: number) => {
    setWorkOrderLoading(true);
    try {
      const filters: any = {};
      if (search) filters.work_order_code = ['like', `%${search}%`];
      if (selectedPlan?.name) filters.plan = selectedPlan.name;
      const result = await workOrderApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'work_order_code', 'plan'],
      });
      setHasMoreWorkOrders(result.length === 10);
      setWorkOrderOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setWorkOrderLoading(false);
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
      setHasMoreUsers(result.length === 10);
      setUserOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setUserLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setPlanPage(0);
      fetchPlans(planSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [planSearchText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setWorkOrderPage(0);
      fetchWorkOrders(workOrderSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [workOrderSearchText, selectedPlan?.name]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setUserPage(0);
      fetchUsers(userSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText]);

  useEffect(() => {
    const loadTreesForWorkOrder = async () => {
      if (!selectedWorkOrder?.name) {
        setWorkOrderTrees([]);
        return;
      }
      const detail = await workOrderApi.get(selectedWorkOrder.name).catch(() => null);
      if (!detail?.work_order_trees?.length) {
        setWorkOrderTrees([]);
        return;
      }
      const treeNames = detail.work_order_trees.map(row => row.tree_mapping).filter((x): x is string => !!x);
      const trees = await Promise.all(treeNames.map(name => treeMappingApi.get(name).catch(() => null)));
      setWorkOrderTrees(trees.filter((t): t is TreeMapping => !!t));
    };
    loadTreesForWorkOrder();
  }, [selectedWorkOrder?.name]);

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

  const selectedUserOption = useMemo(() => userOptions.find(x => x.name === values.executor_name) || null, [userOptions, values.executor_name]);

  const handleSave = async () => {
    //if (!values.work_log_code) { setToast({ open: true, message: 'Vui lòng nhập mã nhật ký', severity: 'error' }); return; }
    if (!values.work_order) { setToast({ open: true, message: 'Vui lòng chọn phiếu công việc', severity: 'error' }); return; }
    setSaving(true);
    try {
      await workLogApi.create({
        ...values,
        before_images: beforeImages,
        after_images: afterImages,
      });
      setToast({ open: true, message: 'Tạo nhật ký thành công', severity: 'success' });
      setTimeout(() => router.push('/work-logs'), 1200);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box>
      <Box display='flex' alignItems='center' gap={1} mb={2}>
        <IconButton size='small' onClick={() => router.push('/work-logs')}><i className='ri-arrow-left-line' /></IconButton>
        <Breadcrumbs>
          <Link underline='hover' color='inherit' onClick={() => router.push('/work-logs')} sx={{ cursor: 'pointer' }}>Nhật ký thi công</Link>
          <Typography color='text.primary'>Thêm mới</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title='Thêm nhật ký thi công' />
        <Divider />
        <CardContent>
          <Grid container spacing={3}>
            {/* <Grid item xs={12} sm={6}>
              <TextField fullWidth label='Mã nhật ký *' value={values.work_log_code || ''} InputProps={{ readOnly: true }} />
            </Grid> */}
            <Grid item xs={12} sm={6}>
              <Autocomplete
                 
                fullWidth
                options={planOptions}
                value={selectedPlan}
                getOptionLabel={(option) => option.plan_name || option.plan_code || option.name || ''}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                onInputChange={(_e, value, reason) => {
                  if (reason === 'input' || reason === 'clear') setPlanSearchText(value);
                }}
                onChange={(_e, value) => {
                  setSelectedPlan(value);
                  setSelectedWorkOrder(null);
                  set('work_order', '');
                }}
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
            <Grid item xs={12} sm={6}>
              <Autocomplete
                 
                fullWidth
                options={workOrderOptions}
                value={selectedWorkOrder}
                getOptionLabel={(option) => option.work_order_code || option.name || ''}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                onInputChange={(_e, value, reason) => {
                  if (reason === 'input' || reason === 'clear') setWorkOrderSearchText(value);
                }}
                onChange={(_e, value) => {
                  setSelectedWorkOrder(value);
                  set('work_order', value?.name || '');
                  if (value?.plan && value.plan !== selectedPlan?.name) {
                    planApi.get(value.plan)
                      .then(plan => {
                        setSelectedPlan(plan);
                        setPlanOptions(prev => mergeByName(prev, [plan]));
                      })
                      .catch(() => null);
                  }
                }}
                loading={workOrderLoading}
                ListboxProps={{ onScroll: getScrollHandler(workOrderLoading, hasMoreWorkOrders, workOrderPage, setWorkOrderPage, fetchWorkOrders, workOrderSearchText), style: { maxHeight: 250 } }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label='Phiếu công việc *'
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {workOrderLoading ? <CircularProgress color='inherit' size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type='datetime-local' label='Ngày giờ ghi nhận' InputLabelProps={{ shrink: true }} value={values.log_datetime || ''} onChange={e => set('log_datetime', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <CategorySelect doctype="Work Action Type Light" labelField="action_type_name" label="Loại hành động" value={values.action_type || ''} onChange={v => set('action_type', v)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                 
                fullWidth
                options={userOptions}
                value={selectedUserOption}
                getOptionLabel={(option) => formatUserName(option)}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                onInputChange={(_e, value, reason) => {
                  if (reason === 'input' || reason === 'clear') setUserSearchText(value);
                }}
                onChange={(_e, value) => set('executor_name', value?.name || '')}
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
            <Grid item xs={12} sm={6}>
              <TextField fullWidth   label='Tổ/Đội thực hiện' value={values.execution_team || ''} onChange={e => set('execution_team', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <Typography variant='caption' color='text.secondary'>Đèn đường thuộc phiếu công việc</Typography>
              <Box mt={1} display='flex' flexWrap='wrap' gap={1}>
                {workOrderTrees.length ? workOrderTrees.map(tree => (
                  <Chip key={tree.name} size='small' label={tree.name1 || tree.tree_id || tree.name} />
                )) : <Typography variant='body2' color='text.secondary'>Chưa có đèn đường liên kết.</Typography>}
              </Box>
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label='Kết quả công việc' value={values.work_result || ''} onChange={e => set('work_result', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <MediaPickerMulti
                label='Ảnh trước thi công'
                value={beforeImages}
                onChange={setBeforeImages}
                accept={['image']}
                sourceDoctype='Streetlight Work Log'
              />
            </Grid>
            <Grid item xs={12}>
              <MediaPickerMulti
                label='Ảnh sau thi công'
                value={afterImages}
                onChange={setAfterImages}
                accept={['image']}
                sourceDoctype='Streetlight Work Log'
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Typography variant='body2' gutterBottom>Tiến độ: {values.progress_percent || 0}%</Typography>
              <Slider value={values.progress_percent || 0} onChange={(_, v) => set('progress_percent', v)} min={0} max={100} step={5} marks valueLabelDisplay='auto' />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth multiline rows={3} label='Vấn đề phát sinh' value={values.issue_found || ''} onChange={e => set('issue_found', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <Box display='flex' gap={2} justifyContent='flex-end'>
                <Button variant='outlined' onClick={() => router.push('/work-logs')}>Hủy</Button>
                <Button variant='contained' onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu nhật ký'}</Button>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant='filled'>{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
