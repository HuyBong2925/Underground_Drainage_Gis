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
import { catchmentZoneApi, drainageSubzoneApi } from '@/lib/services/drainageApi';
import type { CatchmentZone } from '@/models/drainage-asset';
import { buildBoundaryPayload, featureCollectionToGeometry } from '@/utils/boundaryGeojson';
import { generateCode } from '@/utils/undergroundOptions';

const AreaDrawMap = dynamic(() => import('@/components/area/AreaDrawMap'), { ssr: false });

interface LookupsState {
  catchments: CatchmentZone[];
  regions: Array<{ id: string; name: string }>;
  managementUnits: Array<{ id: string; name: string }>;
  roads: Array<{ id: string; name: string }>;
  subzones: any[];
}

interface UIState {
  saving: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

export default function DrainageSubzoneCreatePage() {
  const router = useRouter();

  const [values, setValues] = useState<Record<string, any>>({
    subzone_code: generateCode('TLV'),
    map_color: '#27AE60',
    map_opacity: 0.25,
  });

  const [areaM2, setAreaM2] = useState<number | undefined>();
  const [parentGeoJson, setParentGeoJson] = useState<string | null>(null);

  const [lookups, setLookups] = useState<LookupsState>({
    catchments: [],
    regions: [],
    managementUnits: [],
    roads: [],
    subzones: [],
  });

  const [uiState, setUiState] = useState<UIState>({
    saving: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { catchments, regions, managementUnits, roads, subzones } = lookups;
  const { saving, toast } = uiState;

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  useEffect(() => {
    Promise.all([
      catchmentZoneApi.list({ fields: ['name', 'zone_code', 'zone_name', 'area_code', 'management_units_id', 'boundary_geojson'], filters: { is_active: 1 }, order_by: 'zone_code asc', limit_page_length: 0 }),
      drainageApi.getRegions(),
      drainageApi.getManagementUnits(),
      drainageApi.getRoads(),
      drainageSubzoneApi.list({ fields: ['name', 'subzone_code', 'subzone_name', 'catchment_zone', 'boundary_geojson', 'map_color'], filters: { is_active: 1 }, limit_page_length: 0 }),
    ])
      .then(([catchmentItems, regionItems, unitItems, roadItems, subzoneItems]) => {
        setLookups({
          catchments: catchmentItems || [],
          regions: regionItems || [],
          managementUnits: unitItems || [],
          roads: roadItems || [],
          subzones: subzoneItems || [],
        });
      })
      .catch(() => {
        setLookups({
          catchments: [],
          regions: [],
          managementUnits: [],
          roads: [],
          subzones: [],
        });
      });
  }, []);

  const peerGeometries = useMemo(() => {
    if (!values.catchment_zone) return [];
    return subzones
      .filter((sz: any) => sz.catchment_zone === values.catchment_zone)
      .map((sz: any) => ({
        id: sz.name,
        name: sz.subzone_name || sz.subzone_code || sz.name,
        geo_json: sz.boundary_geojson,
        color: sz.map_color,
      }))
      .filter((sz: any) => !!sz.geo_json);
  }, [subzones, values.catchment_zone]);

  const filteredCatchments = useMemo(() => {
    if (!values.area_code) return [];
    return catchments.filter(c => c.area_code === values.area_code);
  }, [catchments, values.area_code]);

  const handleRegionChange = (regionId: string) => {
    setValues(prev => {
      const nextValues: Record<string, any> = { ...prev, area_code: regionId };
      if (!regionId) {
        nextValues.catchment_zone = '';
        setParentGeoJson(null);
      } else if (prev.catchment_zone) {
        const catchment = catchments.find(item => item.name === prev.catchment_zone);
        if (catchment && catchment.area_code !== regionId) {
          nextValues.catchment_zone = '';
          setParentGeoJson(null);
        }
      }
      return nextValues;
    });
  };

  const handleCatchmentChange = (name: string) => {
    const catchment = catchments.find(item => item.name === name);
    setValues(prev => ({
      ...prev,
      catchment_zone: name,
      area_code: catchment?.area_code || prev.area_code || '',
      management_units_id: prev.management_units_id || catchment?.management_units_id || '',
    }));
    setParentGeoJson(catchment?.boundary_geojson || null);
  };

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
      const created = await drainageSubzoneApi.create(buildBoundaryPayload(values, areaM2)) as any;
      setUi({ toast: { open: true, message: 'Tạo thành công', severity: 'success' } });
      setTimeout(() => router.push('/subzones/' + encodeURIComponent(created.name || '')), 1000);
    } catch (err: any) {
      setUi({ toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' } });
    } finally {
      setUi({ saving: false });
    }
  };

  return (
    <FormMapLayout
      title="Thêm tiểu lưu vực thoát nước"
      accentColor="#27AE60"
      submitLabel="Thêm tiểu lưu vực"
      isSubmitting={saving}
      formOnSubmit={handleSubmit}
      onCancel={() => router.push('/subzones')}
      toast={toast}
      onToastClose={() => setUi({ toast: { ...toast, open: false } })}
      form={
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Mã tiểu lưu vực"
              value={values.subzone_code || ''}
              InputProps={{ readOnly: true }}
              helperText="Mã tự động sinh"
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Tên tiểu lưu vực"
              value={values.subzone_name || ''}
              onChange={e => set('subzone_name', e.target.value)}
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              select
              fullWidth
              label="Khu vực"
              value={values.area_code || ''}
              onChange={e => handleRegionChange(e.target.value)}
            >
              <MenuItem value=""><em>-- Chọn khu vực --</em></MenuItem>
              {regions.map(item => (
                <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              select
              fullWidth
              label="Lưu vực chính"
              value={values.catchment_zone || ''}
              onChange={e => handleCatchmentChange(e.target.value)}
              disabled={!values.area_code}
              required
            >
              <MenuItem value=""><em>-- Chọn lưu vực --</em></MenuItem>
              {filteredCatchments.map(c => (
                <MenuItem key={c.name} value={c.name}>{c.zone_name || c.zone_code || c.name}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              select
              fullWidth
              label="Tuyến đường chính"
              value={values.road_id || ''}
              onChange={e => set('road_id', e.target.value)}
            >
              <MenuItem value=""><em>-- Chọn tuyến đường --</em></MenuItem>
              {roads.map(item => (
                <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>
              ))}
            </TextField>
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
            <ColorPickerField
              label="Màu bản đồ"
              value={values.map_color || '#27AE60'}
              onChange={v => set('map_color', v)}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Độ trong suốt"
              type="number"
              inputProps={{ min: 0, max: 1, step: 0.05 }}
              value={values.map_opacity ?? 0.25}
              onChange={e => set('map_opacity', e.target.value)}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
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
          parentGeoJson={parentGeoJson}
          onChange={handleBoundaryChange}
          height="100%"
          peerGeometries={peerGeometries}
        />
      }
    />
  );
}
