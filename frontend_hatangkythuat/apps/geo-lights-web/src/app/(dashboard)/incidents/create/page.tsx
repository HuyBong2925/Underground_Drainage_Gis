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
import { INCIDENT_STATUS_OPTIONS, INCIDENT_SOURCE_OPTIONS, INCIDENT_SEVERITY_OPTIONS, generateCode } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import StreetlightMapPickerDialog from '@/components/maps/StreetlightMapPickerDialog';
import { incidentApi, treeAssetApi, treeMappingApi, unitApi, areaApi, routeApi } from '@/lib/services/greenTreeApi';
import { api } from '@/lib/services/api';
import type { Unit } from '@/models/unit';
import type { StreetlightMapping } from '@/models/streetlight-mapping';
import type { Area } from '@/models/area';
import type { Route } from '@/models/route';
import { useSearchParams } from 'next/navigation';

const isInternalStreetlightCode = (value: any) =>
  /^(DTG|ST)-LIGHT-\d+$/i.test(String(value || '').trim());

const formatInternalStreetlightCode = (value: any) => {
  const match = String(value || '').trim().match(/^(?:DTG|ST)-LIGHT-(\d+)$/i);
  return match ? `Đèn đường ${match[1]}` : '';
};

const getStreetlightLabel = (item: any) => {
  const displayCode = item?.display_light_code;
  const lightCode = item?.light_code;
  const docName = item?.name;

  if (displayCode && !isInternalStreetlightCode(displayCode)) return displayCode;
  if (lightCode && !isInternalStreetlightCode(lightCode)) return lightCode;
  if (item?.light_name) return item.light_name;
  return formatInternalStreetlightCode(lightCode || docName) || 'Chưa có mã đèn';
};

const getStreetlightAssetKey = (item: any) =>
  String(item?.asset_name || item?.name || '').trim();

const isSameSelectedStreetlight = (left: any, right: any) => {
  const leftAsset = getStreetlightAssetKey(left);
  const rightAsset = getStreetlightAssetKey(right);
  if (leftAsset && rightAsset && leftAsset === rightAsset) return true;

  const leftCode = String(left?.display_light_code || left?.light_code || '').trim();
  const rightCode = String(right?.display_light_code || right?.light_code || '').trim();
  return Boolean(leftCode && rightCode && leftCode === rightCode);
};

const hasStreetlightIdentity = (item: any) =>
  Boolean(String(item?.light_code || item?.light_name || item?.name || '').trim());

const toGisStreetlightOption = (item: any) => {
  const lightCode = item?.light_code || item?.tree_code || item?.nameObject || '';
  const assetName = item?.streetlightAssetName || item?.treeMappingName || item?.streetlightMappingName || '';

  return {
    ...item,
    name: assetName || item?.name || item?.id || lightCode,
    asset_name: assetName || undefined,
    gis_id: item?.id,
    display_light_code: lightCode,
    light_code: lightCode,
    light_name: item?.light_name || item?.nameObject || lightCode,
  };
};

async function findStreetlightByAnyId(value: string) {
  const id = String(value || '').trim();
  if (!id) return null;

  const asset = await treeAssetApi.resolveByCodeOrName(id);
  if (!asset || !hasStreetlightIdentity(asset)) return null;
  return {
    ...asset,
    display_light_code: /^DCS/i.test(id) ? id : (asset.light_code || asset.light_name),
    light_code: /^DCS/i.test(id) ? id : (asset.light_code || asset.light_name || asset.name),
  };
}

async function ensureStreetlightMapping(item: any) {
  const candidates = [
    item?.light_code,
    item?.light_name,
    item?.name,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const asset = await findStreetlightByAnyId(candidate);
    if (asset) return asset;
  }

  const label = getStreetlightLabel(item);
  throw new Error(`Không tìm thấy đèn chiếu sáng "${label}" trong dữ liệu tài sản`);
}

export default function IncidentCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledAssetName = searchParams.get('asset_name') || searchParams.get('tree_mapping') || '';
  const prefilledLightCode = searchParams.get('light_code') || searchParams.get('streetlight_id') || '';
  const prefilledStreetlightId = prefilledAssetName || prefilledLightCode;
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
    severity: '',
    status: 'Mới tiếp nhận',
    reporter_name: '',
    reporter_phone: '',
    assigned_unit: '',
    description: '',
    location_description: '',
  });

  // ── Multi-streetlight selection ────────────────────────────
  const [selectedTrees, setSelectedTrees] = useState<any[]>([]);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [treeOptions, setTreeOptions] = useState<any[]>([]);
  const [treeSearchText, setTreeSearchText] = useState('');
  const [treeLoading, setTreeLoading] = useState(false);
  const [treePage, setTreePage] = useState(0);
  const [hasMoreTrees, setHasMoreTrees] = useState(true);

  // ── Area filter ───────────────────────────────────────────
  const [areaOptions, setAreaOptions] = useState<Area[]>([]);
  const [areaSearchText, setAreaSearchText] = useState('');
  const [areaLoading, setAreaLoading] = useState(false);
  const [selectedArea, setSelectedArea] = useState<Area | null>(null);

  // ── Route filter ──────────────────────────────────────────
  const [routeOptions, setRouteOptions] = useState<Route[]>([]);
  const [routeSearchText, setRouteSearchText] = useState('');
  const [routeLoading, setRouteLoading] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(null);

  // ── Unit ──────────────────────────────────────────────────
  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Prefill streetlight nếu có query param từ màn bản đồ/chi tiết
  useEffect(() => {
    let isCurrent = true;
    console.log('prefill incident asset', prefilledAssetName, prefilledLightCode);
    setSelectedTrees([]);
    setTreeOptions([]);
    setTreeSearchText('');
    setError(null);
    if (!prefilledStreetlightId) return () => { isCurrent = false; };
    const applyStreetlight = (asset: any) => {
      if (!isCurrent) return false;
      if (!asset || !hasStreetlightIdentity(asset)) return false;
      setSelectedTrees([asset]);
      setTreeOptions([asset]);
      setTreePage(0);
      return true;
    };
    const prefill = async () => {
      try {
        const asset = await findStreetlightByAnyId(prefilledStreetlightId);
        if (applyStreetlight(asset)) return;
        if (prefilledLightCode) {
          applyStreetlight(toGisStreetlightOption({
            id: prefilledAssetName || prefilledLightCode,
            light_code: prefilledLightCode,
            nameObject: prefilledLightCode,
            streetlightAssetName: prefilledAssetName,
          }));
        }
      } catch {
        try {
          const mapping = await treeMappingApi.get(prefilledStreetlightId);
          const assetName = mapping?.streetlight_mapping || mapping?.name || mapping?.light_code;
          if (!assetName) return;
          const asset = await findStreetlightByAnyId(assetName);
          if (applyStreetlight(asset)) return;
        } catch (err) {
          console.error(err);
        }
      }
    };
    prefill();
    return () => { isCurrent = false; };
  }, [prefilledAssetName, prefilledLightCode]);

  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const response = await api.getTrees({
        page: Math.floor(start / 50) + 1,
        limit: 50,
        search,
        area_code: selectedArea?.name || '',
        roadId: selectedRoute?.name || '',
      });
      const streetlights = (response.data || []).map(toGisStreetlightOption).filter(hasStreetlightIdentity);
      setHasMoreTrees(streetlights.length === 50);
      if (start === 0) setTreeOptions(streetlights);
      else setTreeOptions((prev) => { const ex = new Set(prev.map((p) => p.name)); return [...prev, ...streetlights.filter((d) => !ex.has(d.name))]; });
    } catch (err) { console.error('Lỗi tải danh sách đèn chiếu sáng:', err); }
    finally { setTreeLoading(false); }
  };

  useEffect(() => {
    setTreePage(0);
    const t = setTimeout(() => fetchTrees(treeSearchText, 0), 500);
    return () => clearTimeout(t);
  }, [treeSearchText, selectedArea, selectedRoute]);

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

  const handleTreeScroll = (e: React.SyntheticEvent) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10 && !treeLoading && hasMoreTrees) {
      const next = treePage + 1; setTreePage(next); fetchTrees(treeSearchText, next * 10);
    }
  };

  const handleAddTree = (opt: any) => {
    if (!opt || selectedTrees.find((t: any) => isSameSelectedStreetlight(t, opt))) return;
    setSelectedTrees((prev) => [...prev, opt]);
    setTreeSearchText('');
  };

  const handleRemoveTree = (name: string) => setSelectedTrees((prev) => prev.filter((t: any) => t.name !== name));

  const handleConfirmMapLights = (lights: any[]) => {
    const uniqueLights = lights.reduce((acc: any[], light: any) => {
      if (!light?.name && !light?.asset_name) return acc;
      if (!acc.some((item: any) => isSameSelectedStreetlight(item, light))) acc.push(light);
      return acc;
    }, []);

    setSelectedTrees(uniqueLights);
    setTreeOptions((prev) => {
      const merged = [...prev];
      uniqueLights.forEach((light: any) => {
        if (!merged.some((item: any) => isSameSelectedStreetlight(item, light))) merged.unshift(light);
      });
      return merged;
    });
  };

  // ── Fetch Units ───────────────────────────────────────────
  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) filters.unit_name = ['like', `%${search}%`];
      const data = await unitApi.listOpen({ limit_start: start, limit_page_length: 10, filters, fields: ['name', 'unit_name'] });
      setHasMoreUnits(data.length === 10);
      if (start === 0) setUnitOptions(data);
      else setUnitOptions((prev) => { const ex = new Set(prev.map((p: any) => p.name)); return [...prev, ...data.filter((d: any) => !ex.has(d.name))]; });
    } catch (err) { console.error('Lỗi tải Unit:', err); }
    finally { setUnitLoading(false); }
  };

  useEffect(() => {
    setUnitPage(0);
    const t = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
    return () => clearTimeout(t);
  }, [unitSearchText]);

  const handleUnitScroll = (e: React.SyntheticEvent) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10 && !unitLoading && hasMoreUnits) {
      const next = unitPage + 1; setUnitPage(next); fetchUnits(unitSearchText, next * 10);
    }
  };

  const selectedUnitOption = unitOptions.find((opt: any) => opt.name === values.assigned_unit) || null;
  const set = (field: string, value: any) => setValues((p) => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (selectedTrees.length === 0) { setError('Vui lòng chọn ít nhất một đèn chiếu sáng xảy ra sự cố'); return; }
    if (!values.incident_code) { setError('Vui lòng nhập mã sự cố'); return; }
    setSubmitting(true);
    try {
      const assets = await Promise.all(selectedTrees.map(ensureStreetlightMapping));
      await incidentApi.create({
        ...values,
        incident_lights: assets.map((asset, index) => ({
          streetlight_asset: asset.name || asset.asset_name,
          light_code: selectedTrees[index]?.display_light_code || asset.display_light_code || asset.light_code || asset.name,
          note: '',
        })),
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
              <TextField fullWidth select label="Nguồn báo sự cố" value={values.incident_source} onChange={e => set('incident_source', e.target.value)}>
                {INCIDENT_SOURCE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Incident Type Light" labelField="incident_type" label="Loại sự cố" value={values.incident_type} onChange={v => set('incident_type', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Mức độ nghiêm trọng" value={values.severity || ''} onChange={e => set('severity', e.target.value)}>
                {INCIDENT_SEVERITY_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Trạng thái" value={INCIDENT_STATUS_OPTIONS.find(o => o.value === values.status)?.label || values.status} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={unitOptions}
                getOptionLabel={(opt: any) => opt.unit_name || opt.name || ''}
                isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                value={selectedUnitOption}
                onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUnitSearchText(v); }}
                onChange={(_, newVal: any) => set('assigned_unit', newVal ? newVal.name : '')}
                ListboxProps={{ onScroll: handleUnitScroll, style: { maxHeight: 250 } }}
                loading={unitLoading}
                renderInput={(params) => (
                  <TextField {...params} label="Đơn vị được phân công"
                    InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{unitLoading ? <CircularProgress color="inherit" size={20} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                  />
                )}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* ── Đèn chiếu sáng liên quan ── */}
      <Card sx={{ mb: 2 }}>
        <CardHeader
          title="Đèn chiếu sáng liên quan *"
          action={
            <Button size="small" variant="outlined" onClick={() => setMapPickerOpen(true)}>
              Chọn trên bản đồ
            </Button>
          }
        />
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
                options={treeOptions.filter((t: any) => !selectedTrees.find((s: any) => isSameSelectedStreetlight(s, t)))}
                getOptionLabel={(opt: any) => getStreetlightLabel(opt) || opt.name || ''}
                isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                value={null}
                inputValue={treeSearchText}
                onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setTreeSearchText(v); }}
                onChange={(_, newVal: any) => { if (newVal) handleAddTree(newVal); }}
                ListboxProps={{ onScroll: handleTreeScroll, style: { maxHeight: 250 } }}
                loading={treeLoading}
                renderInput={(params) => (
                  <TextField {...params} size="small" placeholder="Tìm và thêm đèn..."
                    InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{treeLoading ? <CircularProgress color="inherit" size={18} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }}
                  />
                )}
              />
            </Grid>
          </Grid>
          {selectedTrees.length === 0 ? (
            <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có đèn chiếu sáng nào được chọn.</Typography>
          ) : (
            <Box display="flex" flexWrap="wrap" gap={1}>
              {selectedTrees.map((t: any) => (
                <Chip key={t.name} label={getStreetlightLabel(t) || t.name} size="small" color="primary" variant="outlined" onDelete={() => handleRemoveTree(t.name)} />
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

      <StreetlightMapPickerDialog
        open={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        selectedLights={selectedTrees}
        onConfirmLights={handleConfirmMapLights}
        title="Chọn đèn báo sự cố trên bản đồ"
      />

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
