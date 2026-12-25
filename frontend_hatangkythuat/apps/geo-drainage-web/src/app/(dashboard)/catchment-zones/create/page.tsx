'use client';
import React, { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import dynamic from 'next/dynamic';
import ColorPickerField from '@/components/ColorPickerField';
import FormMapLayout from '@/components/FormMapLayout';
import { drainageApi } from '@/lib/services/api';
import { catchmentZoneApi } from '@/lib/services/drainageApi';
import { buildBoundaryPayload, featureCollectionToGeometry } from '@/utils/boundaryGeojson';
import { generateCode } from '@/utils/undergroundOptions';

const AreaDrawMap = dynamic(() => import('@/components/area/AreaDrawMap'), { ssr: false });

interface LookupsState {
  regions: Array<{ id: string; name: string; geo_json?: string }>;
  managementUnits: Array<{ id: string; name: string }>;
  catchmentZones: any[];
}

interface UIState {
  saving: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

export default function CatchmentZoneCreatePage() {
  const router = useRouter();

  const [values, setValues] = useState<Record<string, any>>({
    zone_code: generateCode('LV'),
    map_color: '#2F80ED',
    map_opacity: 0.25,
  });

  const [areaM2, setAreaM2] = useState<number | undefined>();

  const [lookups, setLookups] = useState<LookupsState>({
    regions: [],
    managementUnits: [],
    catchmentZones: [],
  });

  const [uiState, setUiState] = useState<UIState>({
    saving: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { regions, managementUnits, catchmentZones } = lookups;
  const { saving, toast } = uiState;

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  useEffect(() => {
    Promise.all([
      drainageApi.getRegions(),
      drainageApi.getManagementUnits(),
      catchmentZoneApi.list({ fields: ['name', 'zone_code', 'zone_name', 'area_code', 'boundary_geojson', 'map_color'], filters: { is_active: 1 }, limit_page_length: 0 })
    ])
      .then(([regionItems, unitItems, catchmentItems]) => {
        setLookups({
          regions: regionItems || [],
          managementUnits: unitItems || [],
          catchmentZones: catchmentItems || [],
        });
      })
      .catch(() => {
        setLookups({
          regions: [],
          managementUnits: [],
          catchmentZones: [],
        });
      });
  }, []);

  const peerGeometries = useMemo(() => {
    if (!values.area_code) return [];
    return catchmentZones
      .filter((cz: any) => cz.area_code === values.area_code)
      .map((cz: any) => ({
        id: cz.name,
        name: cz.zone_name || cz.zone_code || cz.name,
        geo_json: cz.boundary_geojson,
        color: cz.map_color,
      }))
      .filter((cz: any) => !!cz.geo_json);
  }, [catchmentZones, values.area_code]);

  const handleBoundaryChange = (geoJsonStr: string, nextAreaM2: number) => {
    try {
      const geometry = featureCollectionToGeometry(JSON.parse(geoJsonStr));
      if (geometry) set('boundary_geojson', JSON.stringify(geometry));
      setAreaM2(nextAreaM2);
    } catch { /* ignore invalid map payload */ }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUi({ saving: true });
    try {
      const created = await catchmentZoneApi.create(buildBoundaryPayload(values, areaM2)) as any;
      setUi({ toast: { open: true, message: 'Tạo thành công', severity: 'success' } });
      setTimeout(() => router.push('/catchment-zones/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) {
      setUi({ toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' } });
    } finally {
      setUi({ saving: false });
    }
  };

  return (
    <FormMapLayout
      title="Thêm lưu vực thoát nước"
      accentColor="#2F80ED"
      submitLabel="Thêm lưu vực"
      isSubmitting={saving}
      formOnSubmit={handleSubmit}
      onCancel={() => router.push('/catchment-zones')}
      toast={toast}
      onToastClose={() => setUi({ toast: { ...toast, open: false } })}
      form={
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Mã lưu vực"
              value={values.zone_code || ''}
              InputProps={{ readOnly: true }}
              helperText="Mã tự động sinh"
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Tên lưu vực"
              value={values.zone_name || ''}
              onChange={e => set('zone_name', e.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              select
              fullWidth
              label="Khu vực"
              value={values.area_code || ''}
              onChange={e => set('area_code', e.target.value)}
            >
              <MenuItem value=""><em>-- Chọn khu vực --</em></MenuItem>
              {regions.map(item => (
                <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Diện tích (ha)"
              type="number"
              value={values.total_area_ha || ''}
              onChange={e => set('total_area_ha', e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              select
              fullWidth
              label="Đơn vị quản lý"
              value={values.management_units_id || ''}
              onChange={e => set('management_units_id', e.target.value)}
            >
              <MenuItem value=""><em>-- Chọn đơn vị --</em></MenuItem>
              {managementUnits.map(item => (
                <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Lượng mưa thiết kế (mm/h)"
              type="number"
              value={values.design_rainfall_mm_h || ''}
              onChange={e => set('design_rainfall_mm_h', e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Lưu lượng thiết kế (m³/s)"
              type="number"
              value={values.design_flow_m3s || ''}
              onChange={e => set('design_flow_m3s', e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Nguồn tiếp nhận"
              value={values.receiving_body || ''}
              onChange={e => set('receiving_body', e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <ColorPickerField
              label="Màu bản đồ"
              value={values.map_color || '#2F80ED'}
              onChange={v => set('map_color', v)}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              label="Độ trong suốt"
              type="number"
              inputProps={{ min: 0, max: 1, step: 0.05 }}
              value={values.map_opacity ?? 0.25}
              onChange={e => set('map_opacity', e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <TextField
              select
              fullWidth
              label="Mức rủi ro"
              value={values.risk_level || ''}
              onChange={e => set('risk_level', e.target.value)}
            >
              <MenuItem value=""><em>-- Chọn --</em></MenuItem>
              {['Low', 'Medium', 'High', 'Critical'].map(v => (
                <MenuItem key={v} value={v}>{v}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              minRows={2}
              label="Mô tả"
              value={values.description || ''}
              onChange={e => set('description', e.target.value)}
            />
          </Grid>
        </Grid>
      }
      map={
        <AreaDrawMap
          initialGeoJson={values.boundary_geojson}
          onChange={handleBoundaryChange}
          height="100%"
          parentGeoJson={regions.find(r => r.id === values.area_code)?.geo_json}
          peerGeometries={peerGeometries}
        />
      }
    />
  );
}
