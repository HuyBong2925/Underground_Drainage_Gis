'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import FormMapLayout from '@/components/FormMapLayout';
import { DetailField } from '@/components/detail';
import { areaApi } from '@/lib/services/greenTreeApi';
import { AREA_TYPE_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import type { Area } from '@/models/area';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

const AreaDrawMap = dynamic(() => import('@/components/area/AreaDrawMap'), {
  ssr: false,
  loading: () => <Skeleton variant="rectangular" height={400} sx={{ borderRadius: 2 }} />,
});

interface UIState {
  saving: boolean;
  deleteOpen: boolean;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

export default function AreaDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');

  const [data, setData] = useState<Area | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);
  const [values, setValues] = useState<Record<string, any>>({});
  const [allAreas, setAllAreas] = useState<any[]>([]);

  const [uiState, setUiState] = useState<UIState>({
    saving: false,
    deleteOpen: false,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { saving, deleteOpen, toast } = uiState;

  useBreadcrumb(data?.area_name || data?.name || id);

  useEffect(() => {
    if (!id) return;
    areaApi.get(id)
      .then(r => {
        setData(r);
        setValues(r as any);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    areaApi.list({ fields: ['name', 'area_code', 'area_name', 'area_type', 'geo_json'], filters: { is_active: 1 }, limit_page_length: 0 })
      .then(items => setAllAreas(items || []))
      .catch(() => setAllAreas([]));
  }, []);

  const peerGeometries = useMemo(() => {
    if (!values.area_type) return [];
    return allAreas
      .filter(item => item.area_type === values.area_type && item.name !== id && item.geo_json)
      .map(item => ({
        id: item.name || item.area_code,
        name: item.area_name || item.name,
        geo_json: item.geo_json
      }));
  }, [allAreas, values.area_type, id]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  const handleMapChange = useCallback((geoJsonStr: string, areaM2: number) => {
    setValues(p => ({ ...p, geo_json: geoJsonStr, area_m2: areaM2 }));
  }, []);

  const handleSave = async () => {
    setUi({ saving: true });
    try {
      const updated = await areaApi.update(id, { ...values, app_name: process.env.NEXT_PUBLIC_APP_NAME } as any);
      setData(updated);
      setValues(updated as any);
      setEditing(false);
      setUi({ toast: { open: true, message: 'Cập nhật thành công', severity: 'success' } });
    } catch (err: any) {
      setUi({ toast: { open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' } });
    } finally {
      setUi({ saving: false });
    }
  };

  const handleDelete = async () => {
    try {
      await areaApi.delete(id);
      router.push('/areas');
    } catch (err: any) {
      setUi({
        toast: { open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' },
        deleteOpen: false
      });
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={300} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy khu vực.</Alert></Box>;

  const displayAreaM2 = values.area_m2 || data.area_m2 || 0;
  const areaLabel = displayAreaM2 >= 10000 ? (displayAreaM2 / 10000).toFixed(2) + ' ha' : displayAreaM2.toLocaleString('vi-VN') + ' m²';

  return (
    <>
      <FormMapLayout
        title={editing ? 'Chỉnh sửa khu vực' : (data.area_name || data.name || id)}
        subtitle={!editing ? `Mã: ${data.area_code}` : `Diện tích: ${areaLabel}`}
        accentColor="#1976d2"
        showBack={true}
        onBack={() => router.back()}
        isSubmitting={saving}
        onSubmit={editing ? handleSave : undefined}
        onCancel={editing ? () => { setEditing(false); setValues(data as any); } : undefined}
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
                  label="Mã khu vực"
                  value={values.area_code || ''}
                  InputProps={{ readOnly: true }}
                  helperText="Mã không chỉnh sửa"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
                  fullWidth
                  label="Tên khu vực"
                  value={values.area_name || ''}
                  onChange={e => set('area_name', e.target.value)}
                  required
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField
                  size="small"
                  fullWidth
                  select
                  label="Loại khu vực"
                  value={values.area_type || ''}
                  onChange={e => set('area_type', e.target.value)}
                >
                  <MenuItem value=""><em>-- Chọn --</em></MenuItem>
                  {AREA_TYPE_OPTIONS.map(o => (
                    <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={6} display="flex" alignItems="center">
                <FormControlLabel
                  control={
                    <Switch
                      size="small"
                      checked={values.is_active !== false}
                      onChange={e => set('is_active', e.target.checked)}
                      color="success"
                    />
                  }
                  label={values.is_active !== false ? 'Đang hoạt động' : 'Ngưng hoạt động'}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  rows={3}
                  label="Mô tả"
                  value={values.description || ''}
                  onChange={e => set('description', e.target.value)}
                />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã khu vực', data.area_code],
                ['Tên khu vực', data.area_name],
                ['Loại khu vực', getOptionLabel(AREA_TYPE_OPTIONS, data.area_type || '')],
                ['Trạng thái', data.is_active === false ? 'Ngưng hoạt động' : 'Đang hoạt động'],
                ['Diện tích', displayAreaM2 > 0 ? areaLabel : null],
                ['Mô tả', data.description],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} xs={12} sm={6} md={6} />
              ))}
            </Grid>
          )
        }
        map={
          <AreaDrawMap
            initialGeoJson={values.geo_json || data.geo_json}
            peerGeometries={peerGeometries}
            onChange={handleMapChange}
            height="100%"
            readOnly={!editing}
          />
        }
      />

      <Dialog open={deleteOpen} onClose={() => setUi({ deleteOpen: false })}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>Bạn có chắc muốn xóa khu vực &quot;{data.area_name}&quot;?</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUi({ deleteOpen: false })}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
