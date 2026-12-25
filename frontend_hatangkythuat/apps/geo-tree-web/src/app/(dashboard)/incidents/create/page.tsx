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
import Chip from '@mui/material/Chip';
import { INCIDENT_STATUS_OPTIONS, generateCode } from '@/utils/greenTreeOptions';
import CategorySelect from '@/components/CategorySelect';
import { incidentApi, treeMappingApi, routeApi, areaApi } from '@/lib/services/greenTreeApi';
import type { Route } from '@/models/route';
import type { Area } from '@/models/area';
import { useSearchParams } from 'next/navigation';

export default function IncidentCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledTreeMapping = searchParams.get('tree_mapping') || '';
  const isEmbedded = searchParams.get('embedded') === '1';

  const exitPage = (type: 'saved' | 'cancelled') => {
    if (isEmbedded && typeof window !== 'undefined') {
      window.parent.postMessage({ type: `incident-${type}` }, '*');
    } else {
      router.push('/incidents');
    }
  };

  const [values, setValues] = useState<Record<string, any>>({
    incident_code: generateCode('INC'),
    incident_datetime: new Date().toISOString().slice(0, 16),
    incident_source: '',
    incident_type: '',
    incident_level: '',
    status: 'New',
    reporter_name: '',
    reporter_phone: '',
    description: '',
    location_description: '',
  });

  // ── Multi-tree selection ───────────────────────────────────
  const [selectedTrees, setSelectedTrees] = useState<any[]>([]);
  const [treeOptions, setTreeOptions] = useState<any[]>([]);
  const [treeSearchText, setTreeSearchText] = useState('');
  const [treeLoading, setTreeLoading] = useState(false);
  const [treePage, setTreePage] = useState(0);
  const [hasMoreTrees, setHasMoreTrees] = useState(true);

  // ── Route filter ──────────────────────────────────────────
  const [routeOptions, setRouteOptions] = useState<Route[]>([]);
  const [routeSearchText, setRouteSearchText] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);

  // ── Area filter ──────────────────────────────────────────
  const [areaOptions, setAreaOptions] = useState<Area[]>([]);
  const [areaSearchText, setAreaSearchText] = useState('');
  const [areaLoading, setAreaLoading] = useState(false);
  const [selectedArea, setSelectedArea] = useState<Area | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill tree nếu có query param
  useEffect(() => {
    if (!prefilledTreeMapping) return;
    treeMappingApi.get(prefilledTreeMapping).then((data: any) => {
      if (data) { setSelectedTrees([data]); setTreeOptions([data]); }
    }).catch(console.error);
  }, [prefilledTreeMapping]);

  // ── Fetch Routes ──────────────────────────────────────────
  const fetchRoutes = async (search: string) => {
    setRouteLoading(true);
    try {
      const filters: any = {};
      if (search) filters.route_name = ['like', `%${search}%`];
      const data = await routeApi.list({ limit_page_length: 20, filters, fields: ['name', 'route_name', 'route_code'] });
      setRouteOptions(data);
    } catch (err) { /* ignore */ }
    finally { setRouteLoading(false); }
  };

  useEffect(() => {
    const t = setTimeout(() => fetchRoutes(routeSearchText), 400);
    return () => clearTimeout(t);
  }, [routeSearchText]);

  // ── Fetch Areas ───────────────────────────────────────────
  const fetchAreas = async (search: string) => {
    setAreaLoading(true);
    try {
      const filters: any = {};
      if (search) filters.area_name = ['like', `%${search}%`];
      const data = await areaApi.list({ limit_page_length: 20, filters, fields: ['name', 'area_name', 'area_code'] });
      setAreaOptions(data);
    } catch (err) { /* ignore */ }
    finally { setAreaLoading(false); }
  };

  useEffect(() => {
    const t = setTimeout(() => fetchAreas(areaSearchText), 400);
    return () => clearTimeout(t);
  }, [areaSearchText]);

  // ── Fetch Trees ───────────────────────────────────────────
  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const filters: any = {};
      if (search) filters.name = ['like', `%${search}%`];
      if (selectedArea) filters.area_code = selectedArea.name;
      if (selectedRoute) filters.road_id = selectedRoute.name;
      const data = await treeMappingApi.list({ limit_start: start, limit_page_length: 10, filters, fields: ['name', 'name1', 'road_id', 'area_code'] });
      setHasMoreTrees(data.length === 10);
      if (start === 0) setTreeOptions(data);
      else setTreeOptions((prev) => { const ex = new Set(prev.map((p: any) => p.name)); return [...prev, ...data.filter((d: any) => !ex.has(d.name))]; });
    } catch (err) { /* ignore */ }
    finally { setTreeLoading(false); }
  };

  useEffect(() => {
    setTreePage(0);
    const t = setTimeout(() => fetchTrees(treeSearchText, 0), 500);
    return () => clearTimeout(t);
  }, [treeSearchText, selectedRoute, selectedArea]);

  const handleTreeScroll = (e: React.SyntheticEvent) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10 && !treeLoading && hasMoreTrees) {
      const next = treePage + 1; setTreePage(next); fetchTrees(treeSearchText, next * 10);
    }
  };

  const handleAddTree = (opt: any) => {
    if (!opt || selectedTrees.find((t: any) => t.name === opt.name)) return;
    setSelectedTrees((prev) => [...prev, opt]);
    setTreeSearchText('');
  };

  const handleRemoveTree = (name: string) => setSelectedTrees((prev) => prev.filter((t: any) => t.name !== name));

  const set = (field: string, value: any) => setValues((p) => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (selectedTrees.length === 0) { setError('Vui lòng chọn ít nhất một cây xanh xảy ra sự cố'); return; }
    if (!values.incident_code) { setError('Vui lòng nhập mã sự cố'); return; }
    setSubmitting(true);
    try {
      await incidentApi.create({
        ...values,
        tree_mappings: selectedTrees.map((t: any) => ({ tree_mapping: t.name })),
      });
      exitPage('saved');
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra');
      setSubmitting(false);
    }
  };

  return (
    <Box p={3}>
      {!isEmbedded && (
        <Box display="flex" alignItems="center" gap={1} mb={2}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/incidents')}>Quản lý sự cố</Link>
            <Typography color="text.primary">Báo sự cố mới</Typography>
          </Breadcrumbs>
        </Box>
      )}

      {/* ── Thông tin sự cố ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin sự cố" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Mã sự cố *" value={values.incident_code} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Thời gian xảy ra" type="datetime-local" value={values.incident_datetime} onChange={(e) => set('incident_datetime', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Incident Source" labelField="incident_source" label="Nguồn báo sự cố" value={values.incident_source} onChange={v => set('incident_source', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Incident Type" labelField="incident_type" label="Loại sự cố" value={values.incident_type} onChange={v => set('incident_type', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Incident Level" labelField="incident_level" label="Mức độ nghiêm trọng" value={values.incident_level} onChange={v => set('incident_level', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Trạng thái" value={INCIDENT_STATUS_OPTIONS.find(o => o.value === values.status)?.label || values.status} InputProps={{ readOnly: true }} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* ── Cây xanh liên quan ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Cây xanh liên quan *" />
        <Divider />
        <CardContent>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={areaOptions}
                getOptionLabel={(opt: any) => opt.area_name || opt.name || ''}
                isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                value={selectedArea}
                onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setAreaSearchText(v); }}
                onChange={(_, newVal: any) => { setSelectedArea(newVal); setSelectedRoute(null); setTreeSearchText(''); }}
                loading={areaLoading}
                renderInput={(params) => (
                  <TextField {...params} size="small" label="Lọc theo khu vực"
                    InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{areaLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={routeOptions}
                getOptionLabel={(opt: any) => opt.route_name || opt.name || ''}
                isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                value={selectedRoute}
                onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setRouteSearchText(v); }}
                onChange={(_, newVal: any) => { setSelectedRoute(newVal); setTreeSearchText(''); }}
                loading={routeLoading}
                renderInput={(params) => (
                  <TextField {...params} size="small" label="Lọc theo tuyến đường"
                    InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{routeLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={treeOptions.filter((t: any) => !selectedTrees.find((s: any) => s.name === t.name))}
                getOptionLabel={(opt: any) => opt.name1 || opt.name || ''}
                isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                value={null}
                inputValue={treeSearchText}
                onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setTreeSearchText(v); }}
                onChange={(_, newVal: any) => { if (newVal) handleAddTree(newVal); }}
                ListboxProps={{ onScroll: handleTreeScroll, style: { maxHeight: 250 } }}
                loading={treeLoading}
                renderInput={(params) => (
                  <TextField {...params} size="small" placeholder="Tìm và thêm cây..."
                    InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{treeLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                  />
                )}
              />
            </Grid>
          </Grid>
          {selectedTrees.length === 0 ? (
            <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có cây nào được chọn.</Typography>
          ) : (
            <Box display="flex" flexWrap="wrap" gap={1}>
              {selectedTrees.map((t: any) => (
                <Chip key={t.name} label={t.name1 || t.name} size="small" color="primary" variant="outlined" onDelete={() => handleRemoveTree(t.name)} />
              ))}
            </Box>
          )}
        </CardContent>
      </Card>

      {/* ── Thông tin người báo ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin người báo sự cố" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Họ tên người báo" value={values.reporter_name} onChange={(e) => set('reporter_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Số điện thoại" value={values.reporter_phone} onChange={(e) => set('reporter_phone', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Mô tả sự cố" value={values.description} onChange={(e) => set('description', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth label="Mô tả vị trí" value={values.location_description} onChange={(e) => set('location_description', e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => exitPage('cancelled')}>Hủy</Button>
        <Button variant="contained" color="error" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang gửi...' : 'Báo sự cố'}</Button>
      </Box>

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}