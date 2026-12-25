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
import type { CatchmentZone } from '@/models/drainage-asset';
import { catchmentZoneApi } from '@/lib/services/drainageApi';
import { buildBoundaryPayload, featureCollectionToGeometry } from '@/utils/boundaryGeojson';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { DetailField } from '@/components/detail';

const AreaDrawMap = dynamic(() => import('@/components/area/AreaDrawMap'), { ssr: false });

interface LookupsState {
  regions: Array<{ id: string; name: string; geo_json?: string }>;
  managementUnits: Array<{ id: string; name: string }>;
  catchmentZones: any[];
}

interface UIState {
  saving: boolean;
  deleteOpen: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

export default function CatchmentZoneDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');

  const [data, setData] = useState<CatchmentZone | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  const [values, setValues] = useState<Record<string, any>>({});
  const [areaM2, setAreaM2] = useState<number | undefined>();

  const [lookups, setLookups] = useState<LookupsState>({
    regions: [],
    managementUnits: [],
    catchmentZones: [],
  });

  const [uiState, setUiState] = useState<UIState>({
    saving: false,
    deleteOpen: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { regions, managementUnits, catchmentZones } = lookups;
  const { saving, deleteOpen, toast } = uiState;

  useBreadcrumb(data?.zone_code || data?.name || id);

  useEffect(() => {
    if (!id) return;
    catchmentZoneApi.get(id)
      .then((r: any) => {
        setData(r);
        setValues(r);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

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
      .filter((cz: any) => cz.area_code === values.area_code && cz.name !== id)
      .map((cz: any) => ({
        id: cz.name,
        name: cz.zone_name || cz.zone_code || cz.name,
        geo_json: cz.boundary_geojson,
        color: cz.map_color,
      }))
      .filter((cz: any) => !!cz.geo_json);
  }, [catchmentZones, values.area_code, id]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  const handleSave = async () => {
    setUi({ saving: true });
    try {
      const updated = await catchmentZoneApi.update(id, buildBoundaryPayload(values, areaM2)) as any;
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

  const handleBoundaryChange = (geoJsonStr: string, nextAreaM2: number) => {
    try {
      const geometry = featureCollectionToGeometry(JSON.parse(geoJsonStr));
      if (geometry) set('boundary_geojson', JSON.stringify(geometry));
      setAreaM2(nextAreaM2);
    } catch { /* ignore invalid map payload */ }
  };

  const handleDelete = async () => {
    try {
      await catchmentZoneApi.delete(id);
      router.push('/catchment-zones');
    } catch (err: any) {
      setUi({
        toast: { open: true, message: err.message || 'Có lỗi', severity: 'error' },
        deleteOpen: false
      });
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy lưu vực.</Alert></Box>;

  const selectedRegionName = regions.find(r => r.id === data.area_code)?.name || data.area_code;
  const selectedUnitName = managementUnits.find(u => u.id === data.management_units_id)?.name || data.management_units_id;

  return (
    <>
      <FormMapLayout
        title={editing ? 'Chỉnh sửa lưu vực' : (data.zone_name || data.zone_code || id)}
        subtitle={!editing ? `Mã: ${data.zone_code}` : 'Cập nhật thông tin và ranh giới lưu vực'}
        accentColor={data.map_color || '#2F80ED'}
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
                  label="Mã lưu vực"
                  value={values.zone_code || ''}
                  InputProps={{ readOnly: true }}
                  helperText="Mã không chỉnh sửa"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
                  fullWidth
                  label="Tên lưu vực"
                  value={values.zone_name || ''}
                  onChange={e => set('zone_name', e.target.value)}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  size="small"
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
                  size="small"
                  fullWidth
                  label="Diện tích (ha)"
                  type="number"
                  value={values.total_area_ha || ''}
                  onChange={e => set('total_area_ha', e.target.value)}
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
                <TextField
                  size="small"
                  fullWidth
                  label="Lượng mưa thiết kế (mm/h)"
                  type="number"
                  value={values.design_rainfall_mm_h || ''}
                  onChange={e => set('design_rainfall_mm_h', e.target.value)}
                />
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
                  fullWidth
                  label="Nguồn tiếp nhận"
                  value={values.receiving_body || ''}
                  onChange={e => set('receiving_body', e.target.value)}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <ColorPickerField
                  label="Màu bản đồ"
                  value={values.map_color || '#2F80ED'}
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
                ['Mã lưu vực', data.zone_code],
                ['Tên lưu vực', data.zone_name],
                ['Khu vực', selectedRegionName],
                ['Diện tích khai báo', data.total_area_ha ? `${data.total_area_ha} ha` : null],
                ['Diện tích polygon', data.boundary_area_ha ? `${data.boundary_area_ha.toFixed(2)} ha` : null],
                ['Chu vi', data.boundary_length_m ? `${Math.round(data.boundary_length_m).toLocaleString('vi-VN')} m` : null],
                ['Đơn vị quản lý', selectedUnitName],
                ['Mức rủi ro', data.risk_level],
                ['Lượng mưa thiết kế', data.design_rainfall_mm_h ? `${data.design_rainfall_mm_h} mm/h` : null],
                ['Lưu lượng thiết kế', data.design_flow_m3s ? `${data.design_flow_m3s} m³/s` : null],
                ['Nguồn tiếp nhận', data.receiving_body],
                ['Lý do thay đổi', data.change_reason]
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} xs={12} sm={6} md={6} />
              ))}
            </Grid>
          )
        }
        map={
          <AreaDrawMap
            initialGeoJson={values.boundary_geojson || data.boundary_geojson}
            onChange={handleBoundaryChange}
            height="100%"
            readOnly={!editing}
            parentGeoJson={regions.find(r => r.id === values.area_code)?.geo_json}
            peerGeometries={peerGeometries}
          />
        }
      />

      <Dialog open={deleteOpen} onClose={() => setUi({ deleteOpen: false })}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>Bạn có chắc muốn xóa lưu vực &quot;{data.zone_code}&quot;?</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUi({ deleteOpen: false })}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
