'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MenuItem from '@mui/material/MenuItem';
import dynamic from 'next/dynamic';
import ColorPickerField from '@/components/ColorPickerField';
import FormMapLayout from '@/components/FormMapLayout';
import { drainageApi } from '@/lib/services/api';
import type { CatchmentZone, DrainageSubzone } from '@/models/drainage-asset';
import { catchmentZoneApi, drainageSubzoneApi } from '@/lib/services/drainageApi';
import { buildBoundaryPayload, featureCollectionToGeometry } from '@/utils/boundaryGeojson';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { DetailField } from '@/components/detail';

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
  deleteOpen: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

export default function DrainageSubzoneDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');

  const [data, setData] = useState<DrainageSubzone | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  const [values, setValues] = useState<Record<string, any>>({});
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
    deleteOpen: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { catchments, regions, managementUnits, roads, subzones } = lookups;
  const { saving, deleteOpen, toast } = uiState;

  useBreadcrumb(data?.subzone_code || data?.name || id);

  useEffect(() => {
    if (!id) return;
    drainageSubzoneApi.get(id)
      .then((r: any) => {
        setData(r);
        setValues(r);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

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

  useEffect(() => {
    if (catchments.length > 0 && values.catchment_zone) {
      const catchment = catchments.find(item => item.name === values.catchment_zone);
      setParentGeoJson(catchment?.boundary_geojson || null);
    } else {
      setParentGeoJson(null);
    }
  }, [catchments, values.catchment_zone]);

  const peerGeometries = useMemo(() => {
    if (!values.catchment_zone) return [];
    return subzones
      .filter((sz: any) => sz.catchment_zone === values.catchment_zone && sz.name !== id)
      .map((sz: any) => ({
        id: sz.name,
        name: sz.subzone_name || sz.subzone_code || sz.name,
        geo_json: sz.boundary_geojson,
        color: sz.map_color,
      }))
      .filter((sz: any) => !!sz.geo_json);
  }, [subzones, values.catchment_zone, id]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  const handleSave = async () => {
    setUi({ saving: true });
    try {
      const updated = await drainageSubzoneApi.update(id, buildBoundaryPayload(values, areaM2)) as any;
      setData(updated);
      setValues(updated);
      setEditing(false);
      setUi({ toast: { open: true, message: 'Cập nhật thành công', severity: 'success' } });
    } catch (err: any) {
      setUi({ toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' } });
    } finally {
      setUi({ saving: false });
    }
  };

  const handleDelete = async () => {
    try {
      await drainageSubzoneApi.delete(id);
      router.push('/subzones');
    } catch (err: any) {
      setUi({
        toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' },
        deleteOpen: false
      });
    }
  };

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

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy tiểu lưu vực.</Alert></Box>;

  const selectedCatchmentName = catchments.find(c => c.name === data.catchment_zone)?.zone_name || data.catchment_zone;
  const selectedRegionName = regions.find(r => r.id === data.area_code)?.name || data.area_code;
  const selectedRoadName = roads.find(r => r.id === data.road_id)?.name || data.road_id;
  const selectedUnitName = managementUnits.find(u => u.id === data.management_units_id)?.name || data.management_units_id;

  return (
    <>
      <FormMapLayout
        title={editing ? 'Chỉnh sửa tiểu lưu vực' : (data.subzone_name || data.subzone_code || id)}
        subtitle={!editing ? `Mã: ${data.subzone_code}` : 'Cập nhật thông tin và ranh giới tiểu lưu vực'}
        accentColor={data.map_color || '#27AE60'}
        showBack={true}
        onBack={() => router.back()}
        isSubmitting={saving}
        onSubmit={editing ? handleSave : undefined}
        onCancel={editing ? () => { setEditing(false); setValues(data); } : undefined}
        submitLabel="Lưu thay đổi"
        headerActions={
          !editing ? (
            <Box display="flex" gap={1}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<i className="ri-edit-line" />}
                onClick={() => setEditing(true)}
              >
                Chỉnh sửa
              </Button>
              <Button
                variant="outlined"
                size="small"
                color="error"
                startIcon={<i className="ri-delete-bin-line" />}
                onClick={() => setUi({ deleteOpen: true })}
              >
                Xóa
              </Button>
            </Box>
          ) : null
        }
        toast={toast}
        onToastClose={() => setUi({ toast: { ...toast, open: false } })}
        form={
          editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
                  fullWidth
                  label="Mã tiểu lưu vực"
                  value={values.subzone_code || ''}
                  InputProps={{ readOnly: true }}
                  helperText="Mã không chỉnh sửa"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
                  fullWidth
                  label="Tên tiểu lưu vực"
                  value={values.subzone_name || ''}
                  onChange={e => set('subzone_name', e.target.value)}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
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
                  size="small"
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
                  size="small"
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
                  size="small"
                  fullWidth
                  label="Lưu lượng thiết kế (m³/s)"
                  type="number"
                  value={values.design_flow_m3s || ''}
                  onChange={e => set('design_flow_m3s', e.target.value)}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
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
                  size="small"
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
                  size="small"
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
                  size="small"
                  fullWidth
                  multiline
                  minRows={2}
                  label="Lý do chỉnh sửa ranh giới"
                  value={values.change_reason || ''}
                  onChange={e => set('change_reason', e.target.value)}
                />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã tiểu lưu vực', data.subzone_code],
                ['Tên tiểu lưu vực', data.subzone_name],
                ['Lưu vực chính', selectedCatchmentName],
                ['Khu vực', selectedRegionName],
                ['Tuyến đường chính', selectedRoadName],
                ['Lưu lượng thiết kế', data.design_flow_m3s ? `${data.design_flow_m3s} m³/s` : null],
                ['Đơn vị quản lý', selectedUnitName],
                ['Diện tích polygon', data.boundary_area_ha ? `${data.boundary_area_ha.toFixed(2)} ha` : null],
                ['Chu vi', data.boundary_length_m ? `${Math.round(data.boundary_length_m).toLocaleString('vi-VN')} m` : null],
                ['Mức rủi ro', data.risk_level]
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} xs={12} sm={6} md={6} />
              ))}
            </Grid>
          )
        }
        map={
          <AreaDrawMap
            initialGeoJson={values.boundary_geojson || data.boundary_geojson}
            parentGeoJson={parentGeoJson}
            onChange={handleBoundaryChange}
            height="100%"
            readOnly={!editing}
            peerGeometries={peerGeometries}
          />
        }
      />

      <Dialog open={deleteOpen} onClose={() => setUi({ deleteOpen: false })}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>Bạn có chắc muốn xóa &quot;{data.subzone_code}&quot;?</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUi({ deleteOpen: false })}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
