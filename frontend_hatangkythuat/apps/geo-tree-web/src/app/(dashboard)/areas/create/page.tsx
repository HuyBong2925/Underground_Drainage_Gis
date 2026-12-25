'use client';
import React, { useState, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Skeleton from '@mui/material/Skeleton';
import { areaApi } from '@/lib/services/greenTreeApi';
import { AREA_TYPE_OPTIONS, generateCode } from '@/utils/greenTreeOptions';

// Leaflet phải load client-side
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
  const [error, setError] = useState<string | null>(null);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleMapChange = useCallback((geoJsonStr: string, areaM2: number) => {
    setValues(p => ({ ...p, geo_json: geoJsonStr, area_m2: areaM2 }));
  }, []);

  const handleSubmit = async () => {
    if (!values.area_code || !values.area_name) { setError('Vui lòng nhập mã khu vực và tên khu vực'); return; }
    setSubmitting(true);
    try {
      await areaApi.create({ ...values, app_name: process.env.NEXT_PUBLIC_APP_NAME } as any);
      router.push('/areas');
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra');
      setSubmitting(false);
    }
  };

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/areas')}>Danh mục khu vực</Link>
          <Typography color="text.primary">Thêm mới</Typography>
        </Breadcrumbs>
      </Box>

      {/* Thông tin cơ bản */}
      <Card sx={{ mb: 3 }}>
        <CardHeader title="Thông tin khu vực" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Mã khu vực *"
                value={values.area_code}
                InputProps={{ readOnly: true }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tên khu vực *" value={values.area_name} onChange={e => set('area_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label="Loại khu vực" value={values.area_type} onChange={e => set('area_type', e.target.value)}>
                <MenuItem value=""><em>-- Chọn loại khu vực --</em></MenuItem>
                {AREA_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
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
            {/* <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Phường / Xã" value={values.ward_name} onChange={e => set('ward_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tỉnh / Thành phố" value={values.province_name} onChange={e => set('province_name', e.target.value)} />
            </Grid> */}
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Mô tả" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Vẽ ranh giới trên bản đồ */}
      <Card sx={{ mb: 3 }}>
        <CardHeader
          title="Ranh giới khu vực trên bản đồ"
          subheader={
            values.area_m2 > 0
              ? `Diện tích: ${values.area_m2 >= 10000 ? (values.area_m2 / 10000).toFixed(2) + ' ha' : values.area_m2.toLocaleString('vi-VN') + ' m²'}`
              : 'Vẽ polygon để xác định ranh giới khu vực'
          }
        />
        <Divider />
        <CardContent>
          <AreaDrawMap onChange={handleMapChange} height="450px" />
        </CardContent>
      </Card>

      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/areas')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>
          {submitting ? 'Đang lưu...' : 'Lưu'}
        </Button>
      </Box>

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
