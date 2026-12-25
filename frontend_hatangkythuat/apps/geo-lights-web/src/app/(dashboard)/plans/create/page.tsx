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
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Chip from '@mui/material/Chip';
import { planApi, unitApi, incidentApi, inspectionApi } from '@/lib/services/greenTreeApi';
import { PLAN_STATUS_OPTIONS, generateCode } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import type { Unit } from '@/models/unit';

type IncidentOpt = { name: string; incident_code?: string; description?: string; status?: string };
type InspectionOpt = { name: string; inspection_code?: string; inspection_date?: string; safety_level?: string };

export default function PlanCreatePage() {
  const router = useRouter();
  // Đổi responsible_unit -> management_unit
  const [values, setValues] = useState<Record<string, any>>({ plan_code: generateCode('PLN'), plan_name: '', plan_type: '', status: 'Chờ duyệt', priority_level: 'medium', start_date: '', end_date: '', management_unit: '', budget: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Incidents + Inspections selection
  const [incidentOptions, setIncidentOptions] = useState<IncidentOpt[]>([]);
  const [selectedIncidents, setSelectedIncidents] = useState<IncidentOpt[]>([]);
  const [incidentLoading, setIncidentLoading] = useState(false);
  const [inspectionOptions, setInspectionOptions] = useState<InspectionOpt[]>([]);
  const [selectedInspections, setSelectedInspections] = useState<InspectionOpt[]>([]);
  const [inspectionLoading, setInspectionLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setIncidentLoading(true);
      try {
        const list = await incidentApi.list({
          limit_page_length: 100,
          fields: ['name', 'incident_code', 'description', 'status'],
          filters: [['status', '=', 'Mới tiếp nhận']],
          order_by: 'modified desc',
        });
        setIncidentOptions(list as any);
      } finally { setIncidentLoading(false); }
    })();
    (async () => {
      setInspectionLoading(true);
      try {
        const list = await inspectionApi.list({
          limit_page_length: 100,
          fields: ['name', 'inspection_code', 'inspection_date', 'safety_level', 'status'],
          filters: [['status', '=', 'Mới tiếp nhận']],
          order_by: 'modified desc',
        });
        setInspectionOptions(list as any);
      } finally { setInspectionLoading(false); }
    })();
  }, []);

  // States cho Unit
  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  // Hàm fetch Unit
  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) {
        filters.unit_name = ['like', `%${search}%`];
      }
      
      const data = await unitApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'unit_name']
      });

      setHasMoreUnits(data.length === 10);

      if (start === 0) setUnitOptions(data);
      else {
        setUnitOptions((prev) => {
          const existingNames = new Set(prev.map(p => p.name));
          const newItems = data.filter((d: any) => !existingNames.has(d.name));
          return [...prev, ...newItems];
        });
      }
    } catch (err) {
      console.error('Lỗi tải Unit:', err);
    } finally {
      setUnitLoading(false);
    }
  };

  useEffect(() => {
    setUnitPage(0);
    const timer = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
    return () => clearTimeout(timer);
  }, [unitSearchText]);

  const handleUnitScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10 && !unitLoading && hasMoreUnits) {
      const nextPage = unitPage + 1;
      setUnitPage(nextPage);
      fetchUnits(unitSearchText, nextPage * 10);
    }
  };

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (!values.plan_code || !values.plan_name) { setError('Vui lòng nhập mã kế hoạch và tên kế hoạch'); return; }
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        related_incidents: selectedIncidents.map(i => ({ incident: i.name })),
        related_inspections: selectedInspections.map(i => ({ inspection: i.name })),
      };
      await planApi.create(payload as any);
      router.push('/plans');
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra');
      setSubmitting(false);
    }
  };

  const selectedUnitOption = unitOptions.find((opt: any) => opt.name === values.management_unit) || null;

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/plans')}>Kế hoạch bảo trì</Link>
          <Typography color="text.primary">Tạo kế hoạch</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Tạo kế hoạch bảo trì điện & chiếu sáng" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Mã kế hoạch *" value={values.plan_code} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={8}>
              <TextField fullWidth label="Tên kế hoạch *" value={values.plan_name} onChange={e => set('plan_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Plan Type Light" labelField="plan_type_name" label="Loại kế hoạch" value={values.plan_type} onChange={v => set('plan_type', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Trạng thái" value={PLAN_STATUS_OPTIONS.find(o => o.value === values.status)?.label || values.status} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Priority Level Light" labelField="priority_level_name" label="Mức ưu tiên" value={values.priority_level} onChange={v => set('priority_level', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngày bắt đầu" type="date" value={values.start_date} onChange={e => set('start_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngày kết thúc" type="date" value={values.end_date} onChange={e => set('end_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={unitOptions}
                getOptionLabel={(option: any) => option.unit_name || option.name || ''}
                isOptionEqualToValue={(option: any, value: any) => option.name === value.name}
                value={selectedUnitOption}
                onInputChange={(event, newInputValue, reason) => {
                  if (reason === 'input' || reason === 'clear') setUnitSearchText(newInputValue);
                }}
                onChange={(event, newValue: any) => {
                  set('management_unit', newValue ? newValue.name : ''); 
                }}
                ListboxProps={{ onScroll: handleUnitScroll, style: { maxHeight: 250 } }}
                loading={unitLoading}
                renderInput={(params) => (
                  <TextField 
                    {...params} 
                    label="Đơn vị phụ trách" 
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {unitLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      )
                    }} 
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngân sách (VND)" type="number" value={values.budget} onChange={e => set('budget', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={4} label="Mô tả kế hoạch" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>

            <Grid item xs={12}>
              <Divider sx={{ my: 1 }}><Typography variant='caption' color='text.secondary'>Liên kết nghiệp vụ</Typography></Divider>
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                multiple
                fullWidth
                options={incidentOptions}
                value={selectedIncidents}
                onChange={(_, v) => setSelectedIncidents(v)}
                loading={incidentLoading}
                getOptionLabel={o => (o.incident_code || o.name) + (o.status ? ` · ${o.status}` : '')}
                isOptionEqualToValue={(a, b) => a.name === b.name}
                renderTags={(value, getTagProps) => value.map((option, index) => (
                  <Chip
                    label={option.incident_code || option.name}
                    size='small'
                    color='error'
                    variant='outlined'
                    {...getTagProps({ index })}
                    key={option.name}
                  />
                ))}
                renderOption={(props, option) => (
                  <Box component='li' {...props} key={option.name}>
                    <Box>
                      <Typography variant='body2'>{option.incident_code || option.name}</Typography>
                      <Typography variant='caption' color='text.secondary'>
                        {option.status} · {option.description?.slice(0, 60)}
                      </Typography>
                    </Box>
                  </Box>
                )}
                renderInput={params => (
                  <TextField {...params} label='Sự cố liên kết' placeholder='Chọn 1 hoặc nhiều sự cố...' helperText='Khi phiếu CV của kế hoạch này hoàn thành → các sự cố sẽ tự chuyển Resolved' />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                multiple
                fullWidth
                options={inspectionOptions}
                value={selectedInspections}
                onChange={(_, v) => setSelectedInspections(v)}
                loading={inspectionLoading}
                getOptionLabel={o => (o.inspection_code || o.name) + (o.safety_level ? ` · ${o.safety_level}` : '')}
                isOptionEqualToValue={(a, b) => a.name === b.name}
                renderTags={(value, getTagProps) => value.map((option, index) => (
                  <Chip
                    label={option.inspection_code || option.name}
                    size='small'
                    color='info'
                    variant='outlined'
                    {...getTagProps({ index })}
                    key={option.name}
                  />
                ))}
                renderOption={(props, option) => (
                  <Box component='li' {...props} key={option.name}>
                    <Box>
                      <Typography variant='body2'>{option.inspection_code || option.name}</Typography>
                      <Typography variant='caption' color='text.secondary'>
                        {option.inspection_date} · {option.safety_level}
                      </Typography>
                    </Box>
                  </Box>
                )}
                renderInput={params => (
                  <TextField {...params} label='Phiếu kiểm tra liên kết' placeholder='Chọn 1 hoặc nhiều phiếu kiểm tra...' helperText='Các phiếu kiểm tra liên quan tới kế hoạch này' />
                )}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/plans')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang lưu...' : 'Lưu'}</Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
