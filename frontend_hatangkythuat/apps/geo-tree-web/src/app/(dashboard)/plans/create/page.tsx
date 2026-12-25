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

import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import { planApi, unitApi, incidentApi, inspectionApi } from '@/lib/services/greenTreeApi';
import { generateCode } from '@/utils/greenTreeOptions';
import CategorySelect from '@/components/CategorySelect';
import type { Unit } from '@/models/unit';
import type { GreenTreeIncident } from '@/models/green-tree-incident';
import type { GreenTreeInspection } from '@/models/green-tree-inspection';
import Chip from '@mui/material/Chip';

export default function PlanCreatePage() {
  const router = useRouter();
  // Đổi responsible_unit -> management_unit
  const [values, setValues] = useState<Record<string, any>>({ plan_code: generateCode('PLN'), plan_name: '', plan_type: '', plan_status: 'Pending Approval', priority_level: 'medium', start_date: '', end_date: '', management_unit: '', budget: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // States cho Unit
  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  // States cho Incident (sự cố)
  const [incidentOptions, setIncidentOptions] = useState<GreenTreeIncident[]>([]);
  const [incidentSearchText, setIncidentSearchText] = useState('');
  const [incidentLoading, setIncidentLoading] = useState(false);
  const [incidentPage, setIncidentPage] = useState(0);
  const [hasMoreIncidents, setHasMoreIncidents] = useState(true);
  const [selectedIncidents, setSelectedIncidents] = useState<GreenTreeIncident[]>([]);

  // States cho Inspection (phiếu kiểm tra)
  const [inspectionOptions, setInspectionOptions] = useState<GreenTreeInspection[]>([]);
  const [inspectionSearchText, setInspectionSearchText] = useState('');
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [inspectionPage, setInspectionPage] = useState(0);
  const [hasMoreInspections, setHasMoreInspections] = useState(true);
  const [selectedInspections, setSelectedInspections] = useState<GreenTreeInspection[]>([]);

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

  // Fetch Incidents - chỉ lấy sự cố "Mới tiếp nhận"
  const fetchIncidents = async (search: string, start: number) => {
    setIncidentLoading(true);
    try {
      const filters: any[][] = [['status', '=', 'New']];
      if (search) {
        filters.push(['incident_code', 'like', `%${search}%`]);
      }
      const data = await incidentApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'incident_code', 'incident_type', 'incident_level', 'status'],
      });
      setHasMoreIncidents(data.length === 10);
      if (start === 0) setIncidentOptions(data);
      else {
        setIncidentOptions(prev => {
          const existing = new Set(prev.map(p => p.name));
          return [...prev, ...data.filter(d => !existing.has(d.name))];
        });
      }
    } catch (err) {
      console.error('Lỗi tải sự cố:', err);
    } finally {
      setIncidentLoading(false);
    }
  };

  useEffect(() => {
    setIncidentPage(0);
    const timer = setTimeout(() => fetchIncidents(incidentSearchText, 0), 500);
    return () => clearTimeout(timer);
  }, [incidentSearchText]);

  const handleIncidentScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10 && !incidentLoading && hasMoreIncidents) {
      const nextPage = incidentPage + 1;
      setIncidentPage(nextPage);
      fetchIncidents(incidentSearchText, nextPage * 10);
    }
  };

  // Fetch Inspections - chỉ lấy phiếu kiểm tra "Mới tiếp nhận"
  const fetchInspections = async (search: string, start: number) => {
    setInspectionLoading(true);
    try {
      const filters: any[][] = [['status', '=', 'New']];
      if (search) {
        filters.push(['inspection_code', 'like', `%${search}%`]);
      }
      const data = await inspectionApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'inspection_code', 'inspection_type', 'inspection_date', 'safety_level'],
      });
      setHasMoreInspections(data.length === 10);
      if (start === 0) setInspectionOptions(data);
      else {
        setInspectionOptions(prev => {
          const existing = new Set(prev.map(p => p.name));
          return [...prev, ...data.filter(d => !existing.has(d.name))];
        });
      }
    } catch (err) {
      console.error('Lỗi tải phiếu kiểm tra:', err);
    } finally {
      setInspectionLoading(false);
    }
  };

  useEffect(() => {
    setInspectionPage(0);
    const timer = setTimeout(() => fetchInspections(inspectionSearchText, 0), 500);
    return () => clearTimeout(timer);
  }, [inspectionSearchText]);

  const handleInspectionScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10 && !inspectionLoading && hasMoreInspections) {
      const nextPage = inspectionPage + 1;
      setInspectionPage(nextPage);
      fetchInspections(inspectionSearchText, nextPage * 10);
    }
  };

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
      await planApi.create(payload);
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
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/plans')}>Kế hoạch chăm sóc</Link>
          <Typography color="text.primary">Tạo kế hoạch</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Tạo kế hoạch chăm sóc cây xanh" />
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
              <CategorySelect doctype="Plan Type" labelField="plan_type_name" label="Loại kế hoạch" value={values.plan_type} onChange={v => set('plan_type', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Trạng thái" value="Chờ duyệt" InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Priority Level" labelField="priority_level_name" label="Mức ưu tiên" value={values.priority_level} onChange={v => set('priority_level', v)} />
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
          </Grid>

          <Divider sx={{ my: 3 }} />
          <Typography variant="subtitle1" fontWeight={600} mb={2}>Liên kết sự cố & phiếu kiểm tra</Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Autocomplete
                multiple
                fullWidth
                options={incidentOptions.filter(o => !selectedIncidents.some(s => s.name === o.name))}
                getOptionLabel={(option) => `${option.incident_code} - ${option.incident_type || ''} (${option.status || ''})`}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                value={selectedIncidents}
                onInputChange={(_e, val, reason) => {
                  if (reason === 'input' || reason === 'clear') setIncidentSearchText(val);
                }}
                onChange={(_e, newValue) => setSelectedIncidents(newValue)}
                ListboxProps={{ onScroll: handleIncidentScroll, style: { maxHeight: 250 } }}
                loading={incidentLoading}
                renderTags={(value, getTagProps) =>
                  value.map((option, index) => {
                    const { key, ...tagProps } = getTagProps({ index });
                    return (
                      <Chip
                        key={key}
                        size="small"
                        label={option.incident_code}
                        color={option.incident_level === 'Emergency' ? 'error' : option.incident_level === 'High' ? 'warning' : 'default'}
                        {...tagProps}
                      />
                    );
                  })
                }
                renderOption={(props, option) => {
                  const { key, ...rest } = props as any;
                  return (
                    <li key={key} {...rest}>
                      <Box>
                        <Typography variant="body2" fontWeight={500}>{option.incident_code}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {option.incident_type} &middot; {option.incident_level} &middot; {option.status}
                        </Typography>
                      </Box>
                    </li>
                  );
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Sự cố liên quan"
                    placeholder="Tìm theo mã sự cố..."
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {incidentLoading ? <CircularProgress color="inherit" size={20} /> : null}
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
                multiple
                fullWidth
                options={inspectionOptions.filter(o => !selectedInspections.some(s => s.name === o.name))}
                getOptionLabel={(option) => `${option.inspection_code} - ${option.inspection_type || ''}`}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                value={selectedInspections}
                onInputChange={(_e, val, reason) => {
                  if (reason === 'input' || reason === 'clear') setInspectionSearchText(val);
                }}
                onChange={(_e, newValue) => setSelectedInspections(newValue)}
                ListboxProps={{ onScroll: handleInspectionScroll, style: { maxHeight: 250 } }}
                loading={inspectionLoading}
                renderTags={(value, getTagProps) =>
                  value.map((option, index) => {
                    const { key, ...tagProps } = getTagProps({ index });
                    return (
                      <Chip
                        key={key}
                        size="small"
                        label={option.inspection_code}
                        {...tagProps}
                      />
                    );
                  })
                }
                renderOption={(props, option) => {
                  const { key, ...rest } = props as any;
                  return (
                    <li key={key} {...rest}>
                      <Box>
                        <Typography variant="body2" fontWeight={500}>{option.inspection_code}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {option.inspection_type} &middot; {option.inspection_date ? new Date(option.inspection_date).toLocaleDateString('vi-VN') : ''} &middot; {option.safety_level || ''}
                        </Typography>
                      </Box>
                    </li>
                  );
                }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Phiếu kiểm tra liên quan"
                    placeholder="Tìm theo mã phiếu kiểm tra..."
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {inspectionLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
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