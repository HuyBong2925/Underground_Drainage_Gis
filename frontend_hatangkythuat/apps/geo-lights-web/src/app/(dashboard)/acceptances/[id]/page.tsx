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
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import { acceptanceApi, workOrderApi, unitApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import { ACCEPTANCE_RESULT_OPTIONS, getOptionLabel } from '@/utils/streetlightOptions';
import type { GreenTreeAcceptance } from '@/models/greenTree';
import type { GreenTreeWorkOrder } from '@/models/green-tree-work-order';
import type { Unit } from '@/models/unit';
import type { User } from '@/models/user';

export default function AcceptanceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const acceptanceResultMap = useCategoryMap('Acceptance Result Light', 'result_name');
  const [data, setData] = useState<GreenTreeAcceptance | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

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

  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  const mergeByName = <T extends { name?: string }>(prev: T[], next: T[]) => {
    const existing = new Set(prev.map(x => x.name));
    return [...prev, ...next.filter(x => x.name && !existing.has(x.name))];
  };

  const formatUserName = (user?: User | null) => {
    if (!user) return '';
    const full = [user.last_name, user.middle_name, user.first_name].filter(Boolean).join(' ').trim();
    return full || user.full_name || user.email || user.name;
  };

  const fetchWorkOrders = async (searchText: string, start: number) => {
    setWorkOrderLoading(true);
    try {
      const filters: any = { status: ['in', ['Chờ nghiệm thu', 'Nghiệm thu không đạt']] };
      if (searchText) filters.work_order_code = ['like', `%${searchText}%`];
      const result = await workOrderApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'work_order_code', 'plan', 'status'],
      });
      setHasMoreWorkOrders(result.length === 10);
      setWorkOrderOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setWorkOrderLoading(false);
    }
  };

  const fetchUsers = async (searchText: string, start: number) => {
    setUserLoading(true);
    try {
      const filters: any = {};
      if (searchText) filters.full_name = ['like', `%${searchText}%`];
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

  const fetchUnits = async (searchText: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (searchText) filters.unit_name = ['like', `%${searchText}%`];
      const result = await unitApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'unit_name'],
      });
      setHasMoreUnits(result.length === 10);
      setUnitOptions(prev => (start === 0 ? result : mergeByName(prev, result)));
    } finally {
      setUnitLoading(false);
    }
  };

  const getScrollHandler = (
    loadingState: boolean,
    hasMoreState: boolean,
    currentPage: number,
    setPageState: (v: number) => void,
    fetcher: (searchText: string, start: number) => Promise<void>,
    searchText: string,
  ) => (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget as HTMLElement;
    const atBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    if (atBottom && !loadingState && hasMoreState) {
      const nextPage = currentPage + 1;
      setPageState(nextPage);
      fetcher(searchText, nextPage * 10);
    }
  };

  useEffect(() => {
    if (!id) return;
    acceptanceApi.get(id).then(r => { setData(r); setValues(r as any); setLoading(false); }).catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => {
      setWorkOrderPage(0);
      fetchWorkOrders(workOrderSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [workOrderSearchText, editing]);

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
      setUnitPage(0);
      fetchUnits(unitSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [unitSearchText, editing]);

  useEffect(() => {
    if (!editing) return;

    const loadSelectedRefs = async () => {
      try {
        if (values.work_order && !workOrderOptions.some(o => o.name === values.work_order)) {
          const order = await workOrderApi.get(values.work_order);
          setWorkOrderOptions(prev => mergeByName(prev, [order]));
        }
        if (values.accepted_by && !userOptions.some(o => o.name === values.accepted_by)) {
          const user = await userApi.get(values.accepted_by);
          setUserOptions(prev => mergeByName(prev, [user]));
        }
        if (values.acceptance_unit && !unitOptions.some(o => o.name === values.acceptance_unit)) {
          const unit = await unitApi.get(values.acceptance_unit);
          setUnitOptions(prev => mergeByName(prev, [unit]));
        }
      } catch {
        // Ignore lookup errors so edit mode can still render.
      }
    };

    loadSelectedRefs();
  }, [editing, values.work_order, values.accepted_by, values.acceptance_unit, workOrderOptions, userOptions, unitOptions]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await acceptanceApi.update(id, values);
      setData(updated); setValues(updated as any); setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await acceptanceApi.delete(id);
      router.push('/acceptances');
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    }
  };

  if (loading) return <Box p={3}><Skeleton variant='rectangular' height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity='error'>Không tìm thấy biên bản nghiệm thu.</Alert></Box>;

  const resultOpt = data.acceptance_result
    ? { label: getOptionLabel(ACCEPTANCE_RESULT_OPTIONS, data.acceptance_result), color: 'default' as const }
    : null;

  return (
    <Box>
      <Box display='flex' alignItems='center' justifyContent='space-between' mb={2}>
        <Box display='flex' alignItems='center' gap={1}>
          <IconButton size='small' onClick={() => router.push('/acceptances')}><i className='ri-arrow-left-line' /></IconButton>
          <Breadcrumbs>
            <Link underline='hover' color='inherit' onClick={() => router.push('/acceptances')} sx={{ cursor: 'pointer' }}>Biên bản nghiệm thu</Link>
            <Typography color='text.primary'>{data.acceptance_code}</Typography>
          </Breadcrumbs>
          {resultOpt && !editing && <Chip size='small' label={resultOpt.label} color={resultOpt.color} />}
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
        <CardHeader title='Thông tin biên bản nghiệm thu' />
        <Divider />
        <CardContent>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              {editing ? <TextField fullWidth   label='Mã biên bản' value={values.acceptance_code || ''} onChange={e => set('acceptance_code', e.target.value)} /> :
                <Box><Typography variant='caption' color='text.secondary'>Mã biên bản</Typography><Typography variant='body2' fontWeight={500}>{data.acceptance_code}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <Autocomplete
                   
                  fullWidth
                  options={workOrderOptions}
                  value={workOrderOptions.find(o => o.name === values.work_order) || null}
                  getOptionLabel={option => option.work_order_code || option.name || ''}
                  isOptionEqualToValue={(option, value) => option.name === value.name}
                  onInputChange={(_e, value, reason) => {
                    if (reason === 'input' || reason === 'clear') setWorkOrderSearchText(value);
                  }}
                  onChange={(_e, value) => set('work_order', value?.name || '')}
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
              ) :
                <Box><Typography variant='caption' color='text.secondary'>Phiếu công việc</Typography><Typography variant='body2' fontWeight={500}>{data.work_order || '—'}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? <TextField fullWidth   type='date' label='Ngày nghiệm thu' InputLabelProps={{ shrink: true }} value={values.acceptance_date || ''} onChange={e => set('acceptance_date', e.target.value)} /> :
                <Box><Typography variant='caption' color='text.secondary'>Ngày nghiệm thu</Typography><Typography variant='body2' fontWeight={500}>{data.acceptance_date ? new Date(data.acceptance_date).toLocaleDateString('vi-VN') : '—'}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <TextField fullWidth select label='Kết quả nghiệm thu' value={values.acceptance_result || ''} onChange={e => set('acceptance_result', e.target.value)}>
                  {ACCEPTANCE_RESULT_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              ) : <Box><Typography variant='caption' color='text.secondary'>Kết quả nghiệm thu</Typography><Typography variant='body2' fontWeight={500}>{data.acceptance_result ? getOptionLabel(ACCEPTANCE_RESULT_OPTIONS, data.acceptance_result) : '—'}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <Autocomplete
                   
                  fullWidth
                  options={userOptions}
                  value={userOptions.find(o => o.name === values.accepted_by) || null}
                  getOptionLabel={option => formatUserName(option)}
                  isOptionEqualToValue={(option, value) => option.name === value.name}
                  onInputChange={(_e, value, reason) => {
                    if (reason === 'input' || reason === 'clear') setUserSearchText(value);
                  }}
                  onChange={(_e, value) => set('accepted_by', value?.name || '')}
                  loading={userLoading}
                  ListboxProps={{ onScroll: getScrollHandler(userLoading, hasMoreUsers, userPage, setUserPage, fetchUsers, userSearchText), style: { maxHeight: 250 } }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label='Người nghiệm thu'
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
              ) :
                <Box><Typography variant='caption' color='text.secondary'>Người nghiệm thu</Typography><Typography variant='body2' fontWeight={500}>{data.accepted_by || '—'}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <Autocomplete
                   
                  fullWidth
                  options={unitOptions}
                  value={unitOptions.find(o => o.name === values.acceptance_unit) || null}
                  getOptionLabel={option => option.unit_name || option.name || ''}
                  isOptionEqualToValue={(option, value) => option.name === value.name}
                  onInputChange={(_e, value, reason) => {
                    if (reason === 'input' || reason === 'clear') setUnitSearchText(value);
                  }}
                  onChange={(_e, value) => set('acceptance_unit', value?.name || '')}
                  loading={unitLoading}
                  ListboxProps={{ onScroll: getScrollHandler(unitLoading, hasMoreUnits, unitPage, setUnitPage, fetchUnits, unitSearchText), style: { maxHeight: 250 } }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label='Đơn vị nghiệm thu'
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
              ) :
                <Box><Typography variant='caption' color='text.secondary'>Đơn vị nghiệm thu</Typography><Typography variant='body2' fontWeight={500}>{data.acceptance_unit || '—'}</Typography></Box>}
            </Grid>
            <Grid item xs={12}>
              {editing ? <TextField fullWidth   multiline rows={3} label='Ghi chú nghiệm thu' value={values.acceptance_note || ''} onChange={e => set('acceptance_note', e.target.value)} /> :
                <Box><Typography variant='caption' color='text.secondary'>Ghi chú nghiệm thu</Typography><Typography variant='body2' fontWeight={500}>{data.acceptance_note || '—'}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <FormControlLabel control={<Checkbox checked={!!values.rework_required} onChange={e => set('rework_required', e.target.checked)} />} label='Yêu cầu làm lại' />
              ) : <Box><Typography variant='caption' color='text.secondary'>Yêu cầu làm lại</Typography><Typography variant='body2' fontWeight={500}>{data.rework_required ? 'Có' : 'Không'}</Typography></Box>}
            </Grid>
            <Grid item xs={12} sm={6}>
              {editing ? (
                <FormControlLabel control={<Checkbox checked={!!values.close_work_order} onChange={e => set('close_work_order', e.target.checked)} />} label='Đóng phiếu CV sau nghiệm thu' />
              ) : <Box><Typography variant='caption' color='text.secondary'>Đóng phiếu CV sau nghiệm thu</Typography><Typography variant='body2' fontWeight={500}>{data.close_work_order ? 'Có' : 'Không'}</Typography></Box>}
            </Grid>
            {(data.rework_required || values.rework_required) && (
              <Grid item xs={12}>
                {editing ? <TextField fullWidth   multiline rows={2} label='Ghi chú yêu cầu làm lại' value={values.rework_note || ''} onChange={e => set('rework_note', e.target.value)} /> :
                  <Box><Typography variant='caption' color='text.secondary'>Ghi chú yêu cầu làm lại</Typography><Typography variant='body2' fontWeight={500}>{data.rework_note || '—'}</Typography></Box>}
              </Grid>
            )}
          </Grid>
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa biên bản nghiệm thu &quot;{data.acceptance_code}&quot;?</DialogContentText></DialogContent>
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
