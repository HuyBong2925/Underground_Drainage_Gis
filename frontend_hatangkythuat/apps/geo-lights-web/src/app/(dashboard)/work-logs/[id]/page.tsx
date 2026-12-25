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
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Slider from '@mui/material/Slider';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import { workLogApi, workOrderApi, planApi, treeMappingApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import type { GreenTreeWorkLog } from '@/models/greenTree';
import type { GreenTreePlan } from '@/models/green-tree-plan';
import type { GreenTreeWorkOrder } from '@/models/green-tree-work-order';
import type { TreeMapping } from '@/models/tree-mapping';
import type { User } from '@/models/user';

export default function WorkLogDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const workActionTypeMap = useCategoryMap('Work Action Type Light', 'action_type_name');
  const [data, setData] = useState<GreenTreeWorkLog | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [beforeImages, setBeforeImages] = useState<InspectionImageRow[]>([]);
  const [afterImages, setAfterImages] = useState<InspectionImageRow[]>([]);

  const [selectedPlan, setSelectedPlan] = useState<GreenTreePlan | null>(null);
  const [selectedWorkOrder, setSelectedWorkOrder] = useState<GreenTreeWorkOrder | null>(null);
  const [workOrderTrees, setWorkOrderTrees] = useState<TreeMapping[]>([]);
  const [executorDetail, setExecutorDetail] = useState<User | null>(null);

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
    workLogApi.get(id)
      .then(async r => {
        setData(r);
        setValues(r as any);

        if (r.work_order) {
          const wo = await workOrderApi.get(r.work_order).catch(() => null);
          if (wo) {
            setSelectedWorkOrder(wo);
            setWorkOrderOptions(prev => mergeByName(prev, [wo]));

            if (wo.plan) {
              const plan = await planApi.get(wo.plan).catch(() => null);
              if (plan) {
                setSelectedPlan(plan);
                setPlanOptions(prev => mergeByName(prev, [plan]));
              }
            }

            const treeNames = (wo.work_order_trees || []).map(row => row.tree_mapping).filter((x): x is string => !!x);
            if (treeNames.length) {
              const trees = await Promise.all(treeNames.map(name => treeMappingApi.get(name).catch(() => null)));
              setWorkOrderTrees(trees.filter((t): t is TreeMapping => !!t));
            } else {
              setWorkOrderTrees([]);
            }
          }
        }

        if (r.executor_name) {
          const user = await userApi.get(r.executor_name).catch(() => null);
          if (user) {
            setExecutorDetail(user);
            setUserOptions(prev => mergeByName(prev, [user]));
          }
        }

        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (data?.before_images && Array.isArray((data as any).before_images)) {
      setBeforeImages((data as any).before_images);
    }
    if (data?.after_images && Array.isArray((data as any).after_images)) {
      setAfterImages((data as any).after_images);
    }
  }, [data]);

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
      setWorkOrderPage(0);
      fetchWorkOrders(workOrderSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [workOrderSearchText, selectedPlan?.name, editing]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      setUserPage(0);
      fetchUsers(userSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText, editing]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    if (!values.work_order) {
      setToast({ open: true, message: 'Vui lòng chọn phiếu công việc', severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const updated = await workLogApi.update(id, {
        ...values,
        before_images: beforeImages,
        after_images: afterImages,
      });
      setData(updated);
      setValues(updated as any);

      if (values.executor_name) {
        const user = await userApi.get(values.executor_name).catch(() => null);
        setExecutorDetail(user);
      } else {
        setExecutorDetail(null);
      }

      // Sync lại ảnh từ response nếu có
      if ((updated as any).before_images && Array.isArray((updated as any).before_images)) {
        setBeforeImages((updated as any).before_images);
      }
      if ((updated as any).after_images && Array.isArray((updated as any).after_images)) {
        setAfterImages((updated as any).after_images);
      }

      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await workLogApi.delete(id);
      router.push('/work-logs');
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    }
  };

  if (loading) return <Box p={3}><Skeleton variant='rectangular' height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity='error'>Không tìm thấy nhật ký thi công.</Alert></Box>;

  const selectedUserOption = userOptions.find(x => x.name === values.executor_name) || (executorDetail?.name === values.executor_name ? executorDetail : null);

  const field = (label: string, key: string) => (
    <Grid item xs={12} sm={6}>
      {editing ? (
        <TextField fullWidth   label={label} value={values[key] || ''} onChange={e => set(key, e.target.value)} />
      ) : (
        <Box><Typography variant='caption' color='text.secondary'>{label}</Typography><Typography variant='body2' fontWeight={500}>{(data as any)[key] || '—'}</Typography></Box>
      )}
    </Grid>
  );

  return (
    <Box>
      <Box display='flex' alignItems='center' justifyContent='space-between' mb={2}>
        <Box display='flex' alignItems='center' gap={1}>
          <IconButton size='small' onClick={() => router.push('/work-logs')}><i className='ri-arrow-left-line' /></IconButton>
          <Breadcrumbs>
            <Link underline='hover' color='inherit' onClick={() => router.push('/work-logs')} sx={{ cursor: 'pointer' }}>Nhật ký thi công</Link>
            <Typography color='text.primary'>{data.work_log_code}</Typography>
          </Breadcrumbs>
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

      <Card>
        <CardHeader title='Thông tin nhật ký thi công' />
        <Divider />
        <CardContent>
          <Grid container spacing={3}>
            {field('Mã nhật ký', 'work_log_code')}
            <Grid item xs={12} sm={6}>
              {editing ? (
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
                    setWorkOrderTrees([]);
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
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Kế hoạch</Typography><Typography variant='body2' fontWeight={500}>{selectedPlan?.plan_name || '—'}</Typography></Box>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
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
                    if (!value?.name) {
                      setWorkOrderTrees([]);
                      return;
                    }
                    workOrderApi.get(value.name)
                      .then(async detail => {
                        const treeNames = (detail.work_order_trees || []).map(row => row.tree_mapping).filter((x): x is string => !!x);
                        if (!treeNames.length) {
                          setWorkOrderTrees([]);
                          return;
                        }
                        const trees = await Promise.all(treeNames.map(name => treeMappingApi.get(name).catch(() => null)));
                        setWorkOrderTrees(trees.filter((t): t is TreeMapping => !!t));
                      })
                      .catch(() => setWorkOrderTrees([]));
                  }}
                  loading={workOrderLoading}
                  ListboxProps={{ onScroll: getScrollHandler(workOrderLoading, hasMoreWorkOrders, workOrderPage, setWorkOrderPage, fetchWorkOrders, workOrderSearchText), style: { maxHeight: 250 } }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label='Phiếu công việc'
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
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Phiếu công việc</Typography><Typography variant='body2' fontWeight={500}>{selectedWorkOrder?.work_order_code || data.work_order || '—'}</Typography></Box>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <TextField fullWidth   type='datetime-local' label='Ngày giờ ghi nhận' InputLabelProps={{ shrink: true }} value={values.log_datetime || ''} onChange={e => set('log_datetime', e.target.value)} />
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Ngày giờ ghi nhận</Typography><Typography variant='body2' fontWeight={500}>{data.log_datetime ? new Date(data.log_datetime).toLocaleString('vi-VN') : '—'}</Typography></Box>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <CategorySelect doctype="Work Action Type Light" labelField="action_type_name" label="Loại hành động" value={values.action_type || ''} onChange={v => set('action_type', v)} />
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Loại hành động</Typography><Typography variant='body2' fontWeight={500}>{data.action_type ? (workActionTypeMap[data.action_type] || data.action_type) : '—'}</Typography></Box>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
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
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Người thực hiện</Typography><Typography variant='body2' fontWeight={500}>{formatUserName(executorDetail) || data.executor_name || '—'}</Typography></Box>
              )}
            </Grid>
            {field('Tổ/Đội thực hiện', 'execution_team')}
            <Grid item xs={12}>
              <Typography variant='caption' color='text.secondary'>Đèn đường thuộc phiếu công việc</Typography>
              <Box mt={1} display='flex' flexWrap='wrap' gap={1}>
                {workOrderTrees.length ? workOrderTrees.map(tree => (
                  <Chip key={tree.name} size='small' label={tree.name1 || tree.tree_id || tree.name} />
                )) : <Typography variant='body2' color='text.secondary'>Chưa có đèn đường liên kết.</Typography>}
              </Box>
            </Grid>
            <Grid item xs={12}>
              {editing ? (
                <TextField fullWidth   multiline rows={3} label='Kết quả công việc' value={values.work_result || ''} onChange={e => set('work_result', e.target.value)} />
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Kết quả công việc</Typography><Typography variant='body2' fontWeight={500}>{data.work_result || '—'}</Typography></Box>
              )}
            </Grid>
            <Grid item xs={12}>
              <MediaPickerMulti
                label='Ảnh trước thi công'
                value={beforeImages}
                onChange={setBeforeImages}
                accept={['image']}
                sourceDoctype='Streetlight Work Log'
                sourceName={id}
                disabled={!editing}/>
            </Grid>
            <Grid item xs={12}>
               <MediaPickerMulti
                    label='Ảnh sau thi công'
                    value={afterImages}
                    onChange={setAfterImages}
                    accept={['image']}
                    sourceDoctype='Streetlight Work Log'
                    sourceName={id}
                    disabled={!editing}
                  />            
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <Box>
                  <Typography variant='body2' gutterBottom>Tiến độ: {values.progress_percent || 0}%</Typography>
                  <Slider value={values.progress_percent || 0} onChange={(_, v) => set('progress_percent', v)} min={0} max={100} step={5} marks valueLabelDisplay='auto' />
                </Box>
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Tiến độ</Typography><Typography variant='body2' fontWeight={500}>{data.progress_percent != null ? `${data.progress_percent}%` : '—'}</Typography></Box>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <TextField fullWidth   multiline rows={3} label='Vấn đề phát sinh' value={values.issue_found || ''} onChange={e => set('issue_found', e.target.value)} />
              ) : (
                <Box><Typography variant='caption' color='text.secondary'>Vấn đề phát sinh</Typography><Typography variant='body2' fontWeight={500}>{data.issue_found || '—'}</Typography></Box>
              )}
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa nhật ký &quot;{data.work_log_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant='contained' color='error' onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant='filled'>{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
