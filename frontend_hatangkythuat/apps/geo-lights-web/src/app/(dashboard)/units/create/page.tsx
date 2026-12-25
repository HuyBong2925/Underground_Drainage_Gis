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
import { unitApi } from '@/lib/services/greenTreeApi';
import { UNIT_TYPE_OPTIONS, generateCode } from '@/utils/streetlightOptions';

export default function UnitCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({ unit_code: generateCode('DV'), unit_name: '', unit_type: '', phone: '', email: '', address: '', description: '' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (!values.unit_code || !values.unit_name) { setError('Vui lòng nhập mã đơn vị và tên đơn vị'); return; }
    setSubmitting(true);
    try {
      await unitApi.create({ ...values, app_name: process.env.NEXT_PUBLIC_APP_NAME } as any);
      router.push('/units');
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
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/units')}>Danh mục đơn vị</Link>
          <Typography color="text.primary">Thêm mới</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Thêm đơn vị mới" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Mã đơn vị *" value={values.unit_code} InputProps={{ readOnly: true }} helperText="Mã đơn vị được tự động sinh" />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tên đơn vị *" value={values.unit_name} onChange={e => set('unit_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label="Loại đơn vị" value={values.unit_type} onChange={e => set('unit_type', e.target.value)}>
                <MenuItem value=""><em>-- Chọn loại đơn vị --</em></MenuItem>
                {UNIT_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Số điện thoại" value={values.phone} onChange={e => set('phone', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Email" type="email" value={values.email} onChange={e => set('email', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Địa chỉ" value={values.address} onChange={e => set('address', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Mô tả" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/units')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang lưu...' : 'Lưu'}</Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
