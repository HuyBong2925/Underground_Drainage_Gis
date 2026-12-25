'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import Grid from '@mui/material/Grid';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Skeleton from '@mui/material/Skeleton';
import FormMapLayout from '@/components/FormMapLayout';
import { areaApi } from '@/lib/services/greenTreeApi';
import { AREA_TYPE_OPTIONS, generateCode } from '@/utils/undergroundOptions';

const AreaDrawMap = dynamic(() => import('@/components/area/AreaDrawMap'), {
  ssr: false,
  loading: () => <Skeleton variant="rectangular" height={400} sx={{ borderRadius: 2 }} />,
});

export default function AreaCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({
    area_code: generateCode('KV'),
    area_name: '',
    area_type: '',
    ward_name: '',
    province_name: '',
    description: '',
    geo_json: '',
    geometry_type: 'Polygon',
    area_m2: 0,
    is_active: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [allAreas, setAllAreas] = useState<any[]>([]);

  useEffect(() => {
    areaApi.list({ fields: ['name', 'area_code', 'area_name', 'area_type', 'geo_json'], filters: { is_active: 1 }, limit_page_length: 0 })
      .then(items => setAllAreas(items || []))
      .catch(() => setAllAreas([]));
  }, []);

  const peerGeometries = useMemo(() => {
    if (!values.area_type) return [];
    return allAreas
      .filter(item => item.area_type === values.area_type && item.geo_json)
      .map(item => ({
        id: item.name || item.area_code,
        name: item.area_name || item.name,
        geo_json: item.geo_json
      }));
  }, [allAreas, values.area_type]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleMapChange = useCallback((geoJsonStr: string, areaM2: number) => {
    setValues(p => ({ ...p, geo_json: geoJsonStr, area_m2: areaM2 }));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!values.area_code || !values.area_name) {
      setToast({ open: true, message: 'Vui lòng nhập mã khu vực và tên khu vực', severity: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      await areaApi.create({ ...values, app_name: process.env.NEXT_PUBLIC_APP_NAME } as any);
      setToast({ open: true, message: 'Tạo thành công', severity: 'success' });
      setTimeout(() => router.push('/areas'), 1000);
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setSubmitting(false);
    }
  };

  const displaySubtitle = values.area_m2 > 0
    ? `Diện tích: ${values.area_m2 >= 10000 ? (values.area_m2 / 10000).toFixed(2) + ' ha' : values.area_m2.toLocaleString('vi-VN') + ' m²'}`
    : 'Vẽ polygon để xác định ranh giới khu vực';

  return (
    <FormMapLayout
      title="Thêm khu vực mới"
      accentColor="#1976d2"
      submitLabel="Thêm khu vực"
      isSubmitting={submitting}
      formOnSubmit={handleSubmit}
      onCancel={() => router.push('/areas')}
      toast={toast}
      onToastClose={() => setToast(p => ({ ...p, open: false }))}
      subtitle={displaySubtitle}
      form={
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Mã khu vực *"
              value={values.area_code}
              InputProps={{ readOnly: true }}
              helperText="Mã tự động sinh"
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Tên khu vực *"
              value={values.area_name}
              onChange={e => set('area_name', e.target.value)}
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              select
              label="Loại khu vực"
              value={values.area_type}
              onChange={e => set('area_type', e.target.value)}
            >
              <MenuItem value=""><em>-- Chọn loại khu vực --</em></MenuItem>
              {AREA_TYPE_OPTIONS.map(o => (
                <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6} display="flex" alignItems="center">
            <FormControlLabel
              control={
                <Switch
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
              fullWidth
              multiline
              rows={3}
              label="Mô tả"
              value={values.description}
              onChange={e => set('description', e.target.value)}
            />
          </Grid>
        </Grid>
      }
      map={
        <AreaDrawMap
          peerGeometries={peerGeometries}
          onChange={handleMapChange}
          height="100%"
        />
      }
    />
  );
}
