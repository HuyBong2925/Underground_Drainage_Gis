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
import Model3DViewerPanel from '@/components/green-tree/Model3DViewerPanel';
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { speciesApi } from '@/lib/services/greenTreeApi';
import { generateCode } from '@/utils/greenTreeOptions';
import CategorySelect from '@/components/CategorySelect';

export default function SpeciesCreatePage() {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, any>>({ species_code: generateCode('SP'), species_name: '', tree_group: '', scientific_name: '', growth_characteristics: '', average_height: '', average_canopy_diameter: '', root_characteristics: '', risk_notes: '', is_active: 1 });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 3D Model states
  const [customModelUrl, setCustomModelUrl] = useState<string>('');
  const [bearing3D, setBearing3D] = useState<number>(0.0);
  const [scale3D, setScale3D] = useState<number>(1.0);
  const [height3D, setHeight3D] = useState<number>(0.0);

  // 2D Image states
  const [default2dUrl, setDefault2dUrl] = useState<string>('');

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSubmit = async () => {
    if (!values.species_code || !values.species_name) { setError('Vui lòng nhập mã loài và tên loài'); return; }
    setSubmitting(true);
    try {
      const default3dProperties = JSON.stringify({ scale: scale3D, bearing: bearing3D, elevation: height3D });
      const payload = {
        ...values,
        default_3d_properties: default3dProperties,
        default_model_3d_url: customModelUrl || '',
        default_2d: default2dUrl || '',
      };
      await speciesApi.create(payload);
      router.push('/species');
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
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/species')}>Danh mục loại cây</Link>
          <Typography color="text.primary">Thêm mới</Typography>
        </Breadcrumbs>
      </Box>
      <Card>
        <CardHeader title="Thêm loại cây mới" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Mã loài *" value={values.species_code} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tên loại cây *" value={values.species_name} onChange={e => set('species_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <CategorySelect doctype="Tree Group" labelField="tree_group_name" label="Nhóm cây" value={values.tree_group} onChange={v => set('tree_group', v)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Tên khoa học" value={values.scientific_name} onChange={e => set('scientific_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Chiều cao TB (m)" value={values.average_height} onChange={e => set('average_height', parseFloat(e.target.value) || '')} inputProps={{ step: 0.1, min: 0 }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth type="number" label="Đường kính tán TB (m)" value={values.average_canopy_diameter} onChange={e => set('average_canopy_diameter', parseFloat(e.target.value) || '')} inputProps={{ step: 0.1, min: 0 }} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={2} label="Đặc điểm sinh trưởng" value={values.growth_characteristics} onChange={e => set('growth_characteristics', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={2} label="Đặc điểm rễ" value={values.root_characteristics} onChange={e => set('root_characteristics', e.target.value)} />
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

      {/* 3D Model + 2D Image Section */}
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
            onModelUrlChange={(url) => setCustomModelUrl(url)}
            imageUrl={default2dUrl}
            onImageUrlChange={(url) => setDefault2dUrl(url)}
          />
        </CardContent>
      </Card>

      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => router.push('/species')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>{submitting ? 'Đang lưu...' : 'Lưu'}</Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
