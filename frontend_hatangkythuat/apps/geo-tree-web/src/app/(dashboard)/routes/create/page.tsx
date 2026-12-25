'use client';
import React, { useState } from 'react';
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
import { routeApi } from '@/lib/services/greenTreeApi';
import { ROUTE_TYPE_OPTIONS, generateCode } from '@/utils/greenTreeOptions';

export default function RouteCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({ route_code: generateCode('TD'), route_name: '', route_type: '', area: '', length_m: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (!values.route_code || !values.route_name) { setError('Vui lòng nhập mã tuyến và tên tuyến'); return; }
    setSubmitting(true);
    try {
      await routeApi.create(values);
      router.push('/routes');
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
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/routes')}>Danh mục tuyến đường</Link>
          <Typography color="text.primary">Thêm mới</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Thêm tuyến đường mới" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Mã tuyến *" value={values.route_code} InputProps={{ readOnly: true }} helperText="Mã tuyến được tự động sinh" />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tên tuyến đường *" value={values.route_name} onChange={e => set('route_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label="Loại tuyến" value={values.route_type} onChange={e => set('route_type', e.target.value)}>
                <MenuItem value=""><em>-- Chọn loại tuyến --</em></MenuItem>
                {ROUTE_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            {/* <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Khu vực" value={values.area} onChange={e => set('area', e.target.value)} />
            </Grid> */}
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Chiều dài (m)" type="number" value={values.length_m} onChange={e => set('length_m', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Mô tả" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/routes')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang lưu...' : 'Lưu'}</Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
