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
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { speciesApi } from '@/lib/services/greenTreeApi';
import { generateCode } from '@/utils/streetlightOptions';
import Model3DViewerPanel from '@/components/green-tree/Model3DViewerPanel';

const LAMP_TYPE_OPTIONS = ['LED', 'HPS', 'MH', 'CFL', 'Other'];

export default function StreetlightTypeCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({
    type_code: generateCode('SL'),
    type_name: '',
    lighting_category: '',
    lamp_type: '',
    wattage: '',
    pole_height: '',
    luminous_flux: '',
    color_temperature: '',
    average_lifespan: '',
    description: '',
    maintenance_notes: '',
    risk_notes: '',
    is_active: 1,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customModelUrl, setCustomModelUrl] = useState<string>('');
  const [default2dUrl, setDefault2dUrl] = useState<string>('');
  const [bearing3D, setBearing3D] = useState<number>(0);
  const [scale3D, setScale3D] = useState<number>(1);
  const [height3D, setHeight3D] = useState<number>(0);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (!values.type_code || !values.type_name) { setError('Vui lòng nhập mã loại và tên loại đèn'); return; }
    setSubmitting(true);
    try {
      await speciesApi.create({
        ...values,
        default_3d_properties: JSON.stringify({ scale: scale3D, bearing: bearing3D, elevation: height3D }),
        default_model_3d_url: customModelUrl || '',
        default_2d: default2dUrl || '',
      });
      router.push('/types');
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
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/types')}>Danh mục loại thiết bị điện</Link>
          <Typography color="text.primary">Thêm mới</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Thêm loại thiết bị điện mới" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Mã loại *" value={values.type_code} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tên loại đèn *" value={values.type_name} onChange={e => set('type_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Danh mục chiếu sáng" value={values.lighting_category} onChange={e => set('lighting_category', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label="Loại bóng đèn" value={values.lamp_type} onChange={e => set('lamp_type', e.target.value)}>
                {LAMP_TYPE_OPTIONS.map(option => <MenuItem key={option} value={option}>{option}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Công suất (W)" value={values.wattage} onChange={e => set('wattage', parseFloat(e.target.value) || '')} inputProps={{ step: 1, min: 0 }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Chiều cao cột (m)" value={values.pole_height} onChange={e => set('pole_height', parseFloat(e.target.value) || '')} inputProps={{ step: 0.1, min: 0 }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Quang thông (lm)" value={values.luminous_flux} onChange={e => set('luminous_flux', parseFloat(e.target.value) || '')} inputProps={{ step: 1, min: 0 }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Nhiệt độ màu (K)" value={values.color_temperature} onChange={e => set('color_temperature', parseInt(e.target.value, 10) || '')} inputProps={{ step: 100, min: 0 }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Tuổi thọ TB (giờ)" value={values.average_lifespan} onChange={e => set('average_lifespan', parseFloat(e.target.value) || '')} inputProps={{ step: 100, min: 0 }} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={2} label="Mô tả" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={2} label="Ghi chú vận hành/bảo trì" value={values.maintenance_notes} onChange={e => set('maintenance_notes', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={2} label="Ghi chú rủi ro" value={values.risk_notes} onChange={e => set('risk_notes', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={<Switch checked={!!values.is_active} onChange={e => set('is_active', e.target.checked ? 1 : 0)} />}
                label="Đang hoạt động"
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card sx={{ mt: 3 }}>
        <CardHeader title="Mô hình 3D & Hình ảnh 2D" />
        <Divider />
        <CardContent>
          <Model3DViewerPanel
            modelUrl={customModelUrl}
            bearing={bearing3D}
            scale={scale3D}
            height={height3D}
            onBearingChange={setBearing3D}
            onScaleChange={setScale3D}
            onHeightChange={setHeight3D}
            onModelUrlChange={setCustomModelUrl}
            imageUrl={default2dUrl}
            onImageUrlChange={setDefault2dUrl}
          />
        </CardContent>
      </Card>

      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/types')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang lưu...' : 'Lưu'}</Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
