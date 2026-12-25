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
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import { workOrderApi, planApi, unitApi, treeAssetApi, incidentApi, inspectionApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import type { GreenTreePlan } from '@/models/green-tree-plan';
import type { Unit } from '@/models/unit';
import type { User } from '@/models/user';
import type { StreetlightMapping } from '@/models/streetlight-mapping';
import { WORK_ORDER_STATUS_OPTIONS, WORK_TYPE_OPTIONS, ASSET_PRIORITY_OPTIONS, generateCode } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';

export default function WorkOrderCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({
    work_order_code: generateCode('WO'),
    plan: '',
    work_type: '',
    assigned_unit: '',
    assigned_person: '',
    status: 'Chưa xử lý',
    priority_level: 'Medium',
    issue_date: new Date().toISOString().slice(0, 10),
    expected_start_date: '',
    expected_end_date: '',
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedStreetlights, setSelectedStreetlights] = useState<StreetlightMapping[]>([]);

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

  const [streetlightOptions, setStreetlightOptions] = useState<StreetlightMapping[]>([]);
  const [streetlightSearchText, setStreetlightSearchText] = useState('');
  const [streetlightLoading, setStreetlightLoading] = useState(false);
  const [streetlightPage, setStreetlightPage] = useState(0);
  const [hasMoreStreetlights, setHasMoreStreetlights] = useState(true);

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
      const filters: any = { status: ['=', 'Đã duyệt'] };
      if (search) {
        filters.plan_name = ['like', `%${search}%`];
      }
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
      if (search) {
        filters.unit_name = ['like', `%${search}%`];
      }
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

  const fetchUsers = async (search: string, start: number) => {
    setUserLoading(true);
    try {
      const filters: any = {};
      if (search) {
        filters.full_name = ['like', `%${search}%`];
      }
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

  const getStreetlightLabel = (streetlight: StreetlightMapping) => {
    const parts = [
      streetlight.light_code,
      streetlight.light_name,
      streetlight.light_number,
    ].filter(Boolean);
    return parts.join(' - ');
  };

  const fetchStreetlights = async (search: string, start: number) => {
    setStreetlightLoading(true);
    try {
      const filters: any[][] = [];
      if (search) {
        filters.push(['or', ['name', 'like', `%${search}%`]]);
        filters.push(['or', ['light_code', 'like', `%${search}%`]]);
        filters.push(['or', ['light_name', 'like', `%${search}%`]]);
      }
      const result = await treeAssetApi.list({
        limit_start: start,
        limit_page_length: 50,
        filters,
        fields: ['name', 'light_code', 'light_name', 'light_number', 'area', 'route'],
      });
      const validStreetlights = result.filter(item => item.name && getStreetlightLabel(item));
      setHasMoreStreetlights(result.length === 50);
      setStreetlightOptions(prev => (start === 0 ? validStreetlights : mergeByName(prev, validStreetlights)));
    } finally {
      setStreetlightLoading(false);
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
      setUnitPage(0);
      fetchUnits(unitSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [unitSearchText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setUserPage(0);
      fetchUsers(userSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearchText]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setStreetlightPage(0);
      fetchStreetlights(streetlightSearchText, 0);
    }, 400);
    return () => clearTimeout(timer);
  }, [streetlightSearchText]);

  // Tự đổ tất cả đèn từ kế hoạch (plan_lights + đèn của sự cố/phiếu kiểm tra liên quan)
  const loadLightsFromPlan = async (planName: string) => {
    if (!planName) return;
    try {
      const plan = await planApi.get(planName);
      const lightNames = new Set<string>();

      (plan as any).plan_lights?.forEach((it: any) => { if (it.streetlight_asset) lightNames.add(it.streetlight_asset); });

      const inspectionNames = ((plan as any).related_inspections || []).map((r: any) => r.inspection).filter(Boolean);
      for (const insName of inspectionNames) {
        try {
          const ins: any = await inspectionApi.get(insName);
          (ins.inspection_lights || []).forEach((l: any) => { if (l.streetlight_asset) lightNames.add(l.streetlight_asset); });
        } catch { /* ignore */ }
      }

      const incidentNames = ((plan as any).related_incidents || []).map((r: any) => r.incident).filter(Boolean);
      for (const incName of incidentNames) {
        try {
          const inc: any = await incidentApi.get(incName);
          (inc.incident_lights || []).forEach((l: any) => { if (l.streetlight_asset) lightNames.add(l.streetlight_asset); });
        } catch { /* ignore */ }
      }

      if (lightNames.size > 0) {
        const details = await Promise.all(
          Array.from(lightNames).map(name => treeAssetApi.get(name).catch(() => null))
        );
        const validLights = details.filter((t): t is StreetlightMapping => !!t);
        setSelectedStreetlights(validLights);
      }
    } catch { /* ignore */ }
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

  const selectedPlanOption = useMemo(
    () => planOptions.find(opt => opt.name === values.plan) || null,
    [planOptions, values.plan],
  );
  const selectedUnitOption = useMemo(
    () => unitOptions.find(opt => opt.name === values.assigned_unit) || null,
    [unitOptions, values.assigned_unit],
  );
  const selectedUserOption = useMemo(
    () => userOptions.find(opt => opt.name === values.assigned_person) || null,
    [userOptions, values.assigned_person],
  );

  const mappedStreetlightRows = selectedStreetlights.map((streetlight) => ({
    streetlight_mapping: streetlight.name,
    planned_action: values.work_type || undefined,
  }));

  const handleSubmit = async () => {
    if (!values.work_order_code) { setError('Vui lòng nhập mã phiếu công việc'); return; }
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        work_order_trees: mappedStreetlightRows,
      };
      await workOrderApi.create(payload);
      router.push('/work-orders');
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra');
      setSubmitting(false);
    }
  };

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/work-orders')}>Phiếu công việc</Link>
          <Typography color="text.primary">Tạo phiếu công việc</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Tạo phiếu công việc" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Mã phiếu CV *" value={values.work_order_code} InputProps={{ readOnly: true }} />
            </Grid>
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
                onChange={(_e, value) => { set('plan', value?.name || ''); if (value?.name) loadLightsFromPlan(value.name); }}
                loading={planLoading}
                ListboxProps={{ onScroll: getScrollHandler(planLoading, hasMorePlans, planPage, setPlanPage, fetchPlans, planSearchText), style: { maxHeight: 250 } }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Kế hoạch liên quan"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {planLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Loại công việc" value={values.work_type} onChange={e => set('work_type', e.target.value)}>
                {WORK_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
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
                    label="Đơn vị thực hiện"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {unitLoading ? <CircularProgress color="inherit" size={20} /> : null}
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
                    label="Người thực hiện"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {userLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Trạng thái" value={WORK_ORDER_STATUS_OPTIONS.find(o => o.value === values.status)?.label || values.status} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Mức ưu tiên" value={values.priority_level} onChange={e => set('priority_level', e.target.value)}>
                {ASSET_PRIORITY_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngày phát hành" type="date" value={values.issue_date} onChange={e => set('issue_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngày bắt đầu dự kiến" type="date" value={values.expected_start_date} onChange={e => set('expected_start_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngày kết thúc dự kiến" type="date" value={values.expected_end_date} onChange={e => set('expected_end_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                multiple
                fullWidth
                options={streetlightOptions}
                value={selectedStreetlights}
                getOptionLabel={(option) => getStreetlightLabel(option)}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                filterSelectedOptions
                onInputChange={(_e, value, reason) => {
                  if (reason === 'input' || reason === 'clear') setStreetlightSearchText(value);
                }}
                onChange={(_e, value) => setSelectedStreetlights(value)}
                loading={streetlightLoading}
                ListboxProps={{ onScroll: getScrollHandler(streetlightLoading, hasMoreStreetlights, streetlightPage, setStreetlightPage, fetchStreetlights, streetlightSearchText), style: { maxHeight: 250 } }}
                renderTags={(selected, getTagProps) => selected.map((option, index) => (
                  <Chip {...getTagProps({ index })} key={option.name || index} label={getStreetlightLabel(option)} size="small" />
                ))}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Đèn chiếu sáng"
                    placeholder="Chọn một hoặc nhiều đèn"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {streetlightLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Mô tả / Hướng dẫn" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/work-orders')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang lưu...' : 'Lưu'}</Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
