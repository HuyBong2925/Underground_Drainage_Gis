'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import CircularProgress from '@mui/material/CircularProgress'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Divider from '@mui/material/Divider'
import Grid from '@mui/material/Grid'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Alert from '@mui/material/Alert'
import Snackbar from '@mui/material/Snackbar'
import Skeleton from '@mui/material/Skeleton'

import { drainageWebSettingsApi, type DrainageWebSettings } from '@/lib/services/drainageApi'
import MediaPickerField from '@/components/media/MediaPickerField'

const MapPointPicker = dynamic(() => import('@/components/maps/MapPointPicker'), {
  ssr: false,
  loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box>,
})

const DEFAULT_PICKER_LAT = 16.0471
const DEFAULT_PICKER_LNG = 108.2068

export default function SystemSettingsPage() {
  const [values, setValues] = useState<DrainageWebSettings>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' })

  const set = (f: keyof DrainageWebSettings, v: any) => setValues(p => ({ ...p, [f]: v }))

  useEffect(() => {
    drainageWebSettingsApi.get()
      .then(setValues)
      .catch(() => setToast({ open: true, message: 'Không tải được cấu hình', severity: 'error' }))
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const updated = await drainageWebSettingsApi.update(values)
      setValues(updated)
      setToast({ open: true, message: 'Lưu cấu hình thành công', severity: 'success' })
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>

  return (
    <Box>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2.5}>
        <Typography variant="h5" fontWeight="600">Cài đặt hệ thống</Typography>
        <Button variant="contained" onClick={handleSave} disabled={saving}>
          {saving ? 'Đang lưu...' : 'Lưu cấu hình'}
        </Button>
      </Box>

      <Card sx={{ mb: 2.5 }}>
        <CardHeader title="Cài đặt chung" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Tên hệ thống *"
                value={values.system_name || ''}
                onChange={e => set('system_name', e.target.value)}
                helperText="Hiển thị ở header, trang đăng nhập..."
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Chữ nhỏ dưới tên hệ thống"
                value={values.site_subtitle || ''}
                onChange={e => set('site_subtitle', e.target.value)}
                helperText="Hiển thị nhỏ ngay dưới Tên hệ thống ở logo/header"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Tiêu đề trang (browser title)"
                value={values.site_title || ''}
                onChange={e => set('site_title', e.target.value)}
                helperText="Để trống sẽ dùng Tên hệ thống"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Tên xã/phường"
                value={values.ward_name || ''}
                onChange={e => set('ward_name', e.target.value)}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <MediaPickerField
                label="Logo"
                value={values.logo}
                accept={['image']}
                sourceDoctype="Drainage Web Settings"
                onChange={(url) => set('logo', url)}
                onClear={() => set('logo', '')}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2.5 }}>
        <CardHeader title="Trang đăng nhập" subheader="Tagline và mô tả hiển thị ở trang đăng nhập" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Tagline trang đăng nhập"
                value={values.main_tagline || ''}
                onChange={e => set('main_tagline', e.target.value)}
                helperText='Câu lớn bên trái trang đăng nhập, vd "Quản lý toàn diện hệ thống thoát nước đô thị"'
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Mô tả hệ thống"
                value={values.system_description || ''}
                onChange={e => set('system_description', e.target.value)}
                helperText="Mô tả ngắn, hiển thị ở nhiều vị trí trên trang đăng nhập"
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Bản đồ" subheader="Vị trí tâm bản đồ khi mở bản đồ và chưa có vật thể nào được chọn" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <MapPointPicker
                lat={values.default_map_lat ?? DEFAULT_PICKER_LAT}
                lng={values.default_map_lng ?? DEFAULT_PICKER_LNG}
                zoom={values.default_map_zoom ?? 14}
                onChange={(lat, lng) => setValues(p => ({ ...p, default_map_lat: lat, default_map_lng: lng }))}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="number"
                label="Vĩ độ mặc định (lat)"
                value={values.default_map_lat ?? ''}
                onChange={e => set('default_map_lat', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                inputProps={{ step: 0.0001 }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="number"
                label="Kinh độ mặc định (lng)"
                value={values.default_map_lng ?? ''}
                onChange={e => set('default_map_lng', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                inputProps={{ step: 0.0001 }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                type="number"
                label="Mức zoom mặc định"
                value={values.default_map_zoom ?? ''}
                onChange={e => set('default_map_zoom', e.target.value === '' ? undefined : parseInt(e.target.value, 10))}
                inputProps={{ min: 1, max: 22 }}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  )
}
