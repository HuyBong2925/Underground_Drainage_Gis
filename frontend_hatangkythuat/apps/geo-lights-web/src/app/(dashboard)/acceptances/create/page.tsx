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
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import { acceptanceApi, workOrderApi, unitApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import { generateCode, ACCEPTANCE_RESULT_OPTIONS } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import { useUser } from '@/lib/store/UserContext';
import type { GreenTreeWorkOrder } from '@/models/green-tree-work-order';
import type { Unit } from '@/models/unit';
import type { User } from '@/models/user';

export default function AcceptanceCreatePage() {
  const router = useRouter();
  const { user, full_name } = useUser();
  const [values, setValues] = useState<Record<string, any>>({ rework_required: false, close_work_order: false, acceptance_code: generateCode('ACC') });
  useEffect(() => { if (user) setValues(p => ({ ...p, accepted_by: user })); }, [user]);
  const [saving, setSaving] = useState(false);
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
    const timer = setTimeout(() => {
      setWorkOrderPage(0);
      fetchWorkOrders(workOrderSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [workOrderSearchText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setUserPage(0);
      fetchUsers(userSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setUnitPage(0);
      fetchUnits(unitSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [unitSearchText]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await acceptanceApi.create(values);
      setToast({ open: true, message: 'Tạo biên bản nghiệm thu thành công', severity: 'success' });
      setTimeout(() => router.push('/acceptances'), 1200);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box>
      <Box display='flex' alignItems='center' gap={1} mb={2}>
        <IconButton size='small' onClick={() => router.push('/acceptances')}><i className='ri-arrow-left-line' /></IconButton>
        <Breadcrumbs>
          <Link underline='hover' color='inherit' onClick={() => router.push('/acceptances')} sx={{ cursor: 'pointer' }}>Biên bản nghiệm thu</Link>
          <Typography color='text.primary'>Thêm mới</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title='Thêm biên bản nghiệm thu' />
        <Divider />
        <CardContent>
          <Grid container spacing={3}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label='Mã biên bản *' value={values.acceptance_code || ''} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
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
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type='date' label='Ngày nghiệm thu' InputLabelProps={{ shrink: true }} value={values.acceptance_date || ''} onChange={e => set('acceptance_date', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label="Kết quả nghiệm thu" value={values.acceptance_result || ''} onChange={e => set('acceptance_result', e.target.value)}>
                {ACCEPTANCE_RESULT_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label='Người nghiệm thu' value={full_name || user || ''} InputProps={{ readOnly: true }} helperText='Tự động lấy người dùng đang đăng nhập' />
            </Grid>
            <Grid item xs={12} sm={6}>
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
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label='Ghi chú nghiệm thu' value={values.acceptance_note || ''} onChange={e => set('acceptance_note', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={<Checkbox checked={!!values.rework_required} onChange={e => set('rework_required', e.target.checked)} />}
                label='Yêu cầu làm lại'
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={<Checkbox checked={!!values.close_work_order} onChange={e => set('close_work_order', e.target.checked)} />}
                label='Đóng phiếu công việc sau nghiệm thu'
              />
            </Grid>
            {values.rework_required && (
              <Grid item xs={12}>
                <TextField fullWidth multiline rows={2} label='Ghi chú yêu cầu làm lại' value={values.rework_note || ''} onChange={e => set('rework_note', e.target.value)} />
              </Grid>
            )}
            <Grid item xs={12}>
              <Box display='flex' gap={2} justifyContent='flex-end'>
                <Button variant='outlined' onClick={() => router.push('/acceptances')}>Hủy</Button>
                <Button variant='contained' onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu biên bản'}</Button>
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
