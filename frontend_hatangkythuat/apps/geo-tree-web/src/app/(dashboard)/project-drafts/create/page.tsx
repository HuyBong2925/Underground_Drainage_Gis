'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardActions from '@mui/material/CardActions';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import IconButton from '@mui/material/IconButton';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { projectDraftApi } from '@/lib/services/greenTreeApi';

export default function ProjectDraftCreatePage() {
  const router = useRouter();
  const [formValues, setFormValues] = useState({
    title: '',
    description: '',
    address: '',
    latitude: '',
    longitude: '',
    trees_count: '',
    status: 'DRAFT',
    external_project_id: '',
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const showToast = (message: string, severity: 'success' | 'error' = 'success') =>
    setToast({ open: true, message, severity });

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFormValues(p => ({ ...p, [field]: e.target.value }));

  const handleSubmit = async () => {
    if (!formValues.title.trim()) { showToast('Vui lòng nhập tiêu đề', 'error'); return; }
    setSaving(true);
    try {
      const payload: any = {
        title: formValues.title.trim(),
        description: formValues.description,
        address: formValues.address,
        status: formValues.status,
        external_project_id: formValues.external_project_id,
      };
      if (formValues.latitude) payload.latitude = parseFloat(formValues.latitude);
      if (formValues.longitude) payload.longitude = parseFloat(formValues.longitude);
      if (formValues.trees_count) payload.trees_count = parseInt(formValues.trees_count, 10);
      const result = await projectDraftApi.create(payload);
      showToast('Tạo dự án nháp thành công');
      setTimeout(() => router.push('/project-drafts/' + encodeURIComponent(result.name)), 800);
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" gap={1} mb={2}>
        <IconButton size="small" onClick={() => router.push('/project-drafts')}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/')}>Trang chủ</Link>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/project-drafts')}>Dự án nháp</Link>
          <Typography color="text.primary">Tạo mới</Typography>
        </Breadcrumbs>
      </Box>

      <Card>
        <CardContent>
          <Typography variant="h6" fontWeight={700} mb={2}>Tạo dự án nháp</Typography>
          <Divider sx={{ mb: 3 }} />
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <TextField fullWidth required label="Tiêu đề" value={formValues.title} onChange={set('title')} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Mô tả" value={formValues.description} onChange={set('description')} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth label="Địa chỉ" value={formValues.address} onChange={set('address')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Vĩ độ (Latitude)" type="number" value={formValues.latitude} onChange={set('latitude')} inputProps={{ step: 'any' }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Kinh độ (Longitude)" type="number" value={formValues.longitude} onChange={set('longitude')} inputProps={{ step: 'any' }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Số lượng cây" type="number" value={formValues.trees_count} onChange={set('trees_count')} inputProps={{ min: 0 }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth select label="Trạng thái" value={formValues.status} onChange={set('status')}
              >
                <MenuItem value="DRAFT">Nháp</MenuItem>
                <MenuItem value="SUBMITTED">Đã gửi</MenuItem>
                <MenuItem value="PENDING_APPROVAL">Chờ duyệt</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Mã dự án bên ngoài" value={formValues.external_project_id} onChange={set('external_project_id')} />
            </Grid>
          </Grid>
        </CardContent>
        <Divider />
        <CardActions sx={{ px: 2, py: 1.5, justifyContent: 'flex-end', gap: 1 }}>
          <Button onClick={() => router.push('/project-drafts')}>Hủy</Button>
          <Button variant="contained" onClick={handleSubmit} disabled={saving}>
            {saving ? 'Đang tạo...' : 'Tạo dự án nháp'}
          </Button>
        </CardActions>
      </Card>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
