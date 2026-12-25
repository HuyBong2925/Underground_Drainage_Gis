'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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
import IconButton from '@mui/material/IconButton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { validatePhone } from '@/utils/validators';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import { generateCode } from '@/utils/undergroundOptions';
import CategorySelect from '@/components/CategorySelect';
import UndergroundAssetInspectionSelect from '@/components/UndergroundAssetInspectionSelect';
import { undergroundIncidentApi } from '@/lib/services/drainageApi';
import { useUser } from '@/lib/store/UserContext';
import CircularProgress from '@mui/material/CircularProgress';
import dynamic from 'next/dynamic';

const AssetSelectionMap = dynamic(
  () => import('@/components/maps/AssetSelectionMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

export default function DrainageIncidentCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEmbedded = searchParams.get('embedded') === '1';
  const { roles } = useUser();

  const exitPage = (type: 'saved' | 'cancelled') => {
    if (isEmbedded && typeof window !== 'undefined') {
      window.parent.postMessage({ type: `incident-${type}` }, '*');
    } else {
      router.push('/incidents');
    }
  };

  const [values, setValues] = useState<Record<string, any>>({
    status: 'New',
    incident_datetime: new Date().toISOString().slice(0, 16),
    flooding_confirmed: false,
    incident_code: generateCode('DI'),
    infrastructure_type: 'DRAINAGE',
  });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const [selectedAssets, setSelectedAssets] = useState<any[]>([]);
  const [mapOpen, setMapOpen] = useState(false);

  // Load pre-selected asset from URL parameters
  useEffect(() => {
    const drainageAsset = searchParams.get('drainage_asset');
    const waterSupplyAsset = searchParams.get('water_supply_asset');

    const assetId = searchParams.get('drainageAsset') || searchParams.get('waterSupplyAsset') || searchParams.get('assetId');
    if (assetId) {
      const fetchAsset = async () => {
        try {
          const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_PATH || ''}/api/frappe/resource/Underground Asset/${encodeURIComponent(assetId)}`);
          if (res.ok) {
            const json = await res.json();
            const asset = json.data;
            if (asset) {
              setSelectedAssets([asset]);
              setValues(p => ({
                ...p,
                infrastructure_type: asset.infrastructure_type || 'DRAINAGE',
                incident_code: generateCode('DI'),
              }));
            }
          }
        } catch (e) {
          console.error('Failed to load pre-selected asset details:', e);
        }
      };
      fetchAsset();
    }
  }, [searchParams]);

  const set = (field: string, value: any) => setValues((p) => ({ ...p, [field]: value }));

  const showDrainageOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Drainage') || role.startsWith('Underground'));

  const showWaterOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Water Supply'));

  const showElectricOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Electric Cable'));

  const showTelecomOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Telecom Cable'));

  const permittedOptions = useMemo(() => {
    const list = [];
    if (showDrainageOptions) list.push({ value: 'DRAINAGE', label: 'Thoát nước' });
    if (showWaterOptions) list.push({ value: 'WATER_SUPPLY', label: 'Cấp nước' });
    if (showElectricOptions) list.push({ value: 'ELECTRIC_CABLE', label: 'Cáp điện ngầm' });
    if (showTelecomOptions) list.push({ value: 'TELECOM_CABLE', label: 'Cáp viễn thông' });
    return list;
  }, [showDrainageOptions, showWaterOptions, showElectricOptions, showTelecomOptions]);

  useEffect(() => {
    if (roles && roles.length > 0) {
      if (permittedOptions.length === 1) {
        set('infrastructure_type', permittedOptions[0].value);
      }
    }
  }, [roles, permittedOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedAssets.length === 0) {
      setToast({
        open: true,
        message: values.infrastructure_type === 'WATER_SUPPLY'
          ? 'Vui lòng chọn ít nhất một đối tượng cấp nước để báo sự cố'
          : values.infrastructure_type === 'ELECTRIC_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp điện để báo sự cố'
          : values.infrastructure_type === 'TELECOM_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp viễn thông để báo sự cố'
          : 'Vui lòng chọn ít nhất một đối tượng thoát nước để báo sự cố',
        severity: 'error'
      });
      return;
    }
    const phoneError = validatePhone(values.reporter_phone);
    if (phoneError) {
      setToast({ open: true, message: phoneError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const basePayload: Record<string, any> = {
        incident_code: values.incident_code,
        incident_datetime: values.incident_datetime,
        incident_source: values.incident_source,
        incident_type: values.incident_type,
        incident_level: values.incident_level,
        status: values.status,
        description: values.description,
        location_description: values.location_description,
        reporter_name: values.reporter_name,
        reporter_phone: values.reporter_phone,
        infrastructure_type: values.infrastructure_type || 'DRAINAGE',
      };

      if (values.infrastructure_type === 'WATER_SUPPLY') {
        basePayload.incident_details = JSON.stringify({
          leakage_level: values.leakage_level || null,
          pressure_affected: !!values.pressure_affected,
          water_quality_issue: !!values.water_quality_issue,
          estimated_loss_m3_h: values.estimated_loss_m3_h ? Number(values.estimated_loss_m3_h) : null,
        });
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      } else if (values.infrastructure_type === 'ELECTRIC_CABLE') {
        basePayload.incident_details = JSON.stringify({
          power_cut: !!values.power_cut,
          voltage_level: values.voltage_level ? Number(values.voltage_level) : null,
          cables_damaged: values.cables_damaged ? Number(values.cables_damaged) : null,
          fire_hazard: !!values.fire_hazard,
        });
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      } else if (values.infrastructure_type === 'TELECOM_CABLE') {
        basePayload.incident_details = JSON.stringify({
          service_disrupted: !!values.service_disrupted,
          subscribers_affected: values.subscribers_affected ? Number(values.subscribers_affected) : null,
          cables_damaged: values.cables_damaged ? Number(values.cables_damaged) : null,
        });
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      } else {
        basePayload.flooding_confirmed = values.flooding_confirmed ? 1 : 0;
        if (values.flooding_confirmed) {
          basePayload.flooding_depth_cm = values.flooding_depth_cm ? Number(values.flooding_depth_cm) : null;
          basePayload.flooding_area_m2 = values.flooding_area_m2 ? Number(values.flooding_area_m2) : null;
        }
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      }

      const created = await undergroundIncidentApi.create(basePayload) as any;
      setToast({ open: true, message: 'Tạo sự cố thành công', severity: 'success' });
      if (isEmbedded && typeof window !== 'undefined') {
        window.parent.postMessage({ type: 'incident-saved' }, '*');
      } else {
        setTimeout(() => router.push('/incidents/' + encodeURIComponent(created.name || '')), 1000);
      }
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  return (
    <Box p={3}>
      <form onSubmit={handleSubmit}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
          <Box display="flex" alignItems="center" gap={1}>
            <IconButton size="small" onClick={() => exitPage('cancelled')}><i className="ri-arrow-left-line" /></IconButton>
            <Typography variant="h5" fontWeight="600">Báo cáo sự cố mới</Typography>
          </Box>
          <Box display="flex" gap={1}>
            <Button variant="outlined" size="small" onClick={() => exitPage('cancelled')}>Hủy</Button>
            <Button type="submit" variant="contained" size="small" disabled={saving}>{saving ? 'Đang lưu...' : 'Tạo sự cố'}</Button>
          </Box>
        </Box>
        <Card sx={{ mb: 2 }}>
          <CardHeader 
            title={
              values.infrastructure_type === 'WATER_SUPPLY'
                ? "Thông tin sự cố cấp nước"
                : values.infrastructure_type === 'ELECTRIC_CABLE'
                ? "Thông tin sự cố cáp điện ngầm"
                : values.infrastructure_type === 'TELECOM_CABLE'
                ? "Thông tin sự cố cáp viễn thông"
                : "Thông tin sự cố thoát nước"
            } 
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }} 
            sx={{ px: 2, py: 1.5 }} 
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth label="Mã sự cố" value={values.incident_code || ''} InputProps={{ readOnly: true }} />
              </Grid>

              {permittedOptions.length > 1 && (
                <Grid item xs={12} sm={4}>
                  <TextField
                    size="small"
                    fullWidth
                    select
                    label="Loại hạ tầng"
                    value={values.infrastructure_type || permittedOptions[0].value}
                    onChange={(e) => {
                      const newType = e.target.value;
                      setValues((p) => {
                        const next: any = { ...p, infrastructure_type: newType };
                        // Clean up all type-specific fields
                        delete next.flooding_confirmed;
                        delete next.flooding_depth_cm;
                        delete next.flooding_area_m2;
                        
                        delete next.leakage_level;
                        delete next.pressure_affected;
                        delete next.water_quality_issue;
                        delete next.estimated_loss_m3_h;
                        
                        delete next.power_cut;
                        delete next.voltage_level;
                        delete next.cables_damaged;
                        delete next.fire_hazard;
                        
                        delete next.service_disrupted;
                        delete next.subscribers_affected;
                        return next;
                      });
                      setSelectedAssets([]);
                    }}
                  >
                    {permittedOptions.map(opt => (
                      <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                  </TextField>
                </Grid>
              )}

              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth label="Thời gian xảy ra" type="datetime-local" value={values.incident_datetime || ''} onChange={(e) => set('incident_datetime', e.target.value)} InputLabelProps={{ shrink: true }} required />
              </Grid>
              <Grid item xs={12} sm={4}>
                <CategorySelect size="small" doctype="Drain Incident Source" labelField="incident_source" label="Nguồn báo" value={values.incident_source || ''} onChange={v => set('incident_source', v)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <CategorySelect size="small" doctype="Drain Incident Type" labelField="incident_type" label="Loại sự cố" value={values.incident_type || ''} onChange={v => set('incident_type', v)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <CategorySelect size="small" doctype="Drain Incident Level" labelField="incident_level" label="Mức độ" value={values.incident_level || ''} onChange={v => set('incident_level', v)} />
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField size="small" fullWidth label="Trạng thái" value="Mới tiếp nhận" InputProps={{ readOnly: true }} />
              </Grid>

              {values.infrastructure_type === 'WATER_SUPPLY' ? (
                <>
                  <Grid item xs={12} sm={4}>
                    <TextField
                      size="small"
                      fullWidth
                      select
                      label="Mức độ rò rỉ"
                      value={values.leakage_level || ''}
                      onChange={(e) => set('leakage_level', e.target.value)}
                    >
                      <MenuItem value=""><em>Không chọn</em></MenuItem>
                      <MenuItem value="LIGHT">Rò rỉ nhỏ</MenuItem>
                      <MenuItem value="MEDIUM">Rò rỉ vừa</MenuItem>
                      <MenuItem value="HEAVY">Rò rỉ lớn</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField size="small" fullWidth label="Thất thoát ước tính (m³/h)" type="number" value={values.estimated_loss_m3_h || ''} onChange={(e) => set('estimated_loss_m3_h', e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!!values.pressure_affected}
                          onChange={(e) => set('pressure_affected', e.target.checked)}
                        />
                      }
                      label="Ảnh hưởng áp lực"
                      sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!!values.water_quality_issue}
                          onChange={(e) => set('water_quality_issue', e.target.checked)}
                        />
                      }
                      label="Vấn đề chất lượng nước"
                      sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                    />
                  </Grid>
                </>
              ) : values.infrastructure_type === 'ELECTRIC_CABLE' ? (
                <>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!!values.power_cut}
                          onChange={(e) => set('power_cut', e.target.checked)}
                        />
                      }
                      label="Mất điện diện rộng"
                      sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField size="small" fullWidth label="Điện áp sự cố (kV)" type="number" value={values.voltage_level || ''} onChange={(e) => set('voltage_level', e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField size="small" fullWidth label="Số lượng dây cáp bị hỏng" type="number" value={values.cables_damaged || ''} onChange={(e) => set('cables_damaged', e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!!values.fire_hazard}
                          onChange={(e) => set('fire_hazard', e.target.checked)}
                        />
                      }
                      label="Nguy cơ cháy nổ"
                      sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                    />
                  </Grid>
                </>
              ) : values.infrastructure_type === 'TELECOM_CABLE' ? (
                <>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!!values.service_disrupted}
                          onChange={(e) => set('service_disrupted', e.target.checked)}
                        />
                      }
                      label="Mất kết nối / dịch vụ"
                      sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField size="small" fullWidth label="Số thuê bao bị ảnh hưởng" type="number" value={values.subscribers_affected || ''} onChange={(e) => set('subscribers_affected', e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField size="small" fullWidth label="Số lượng cáp bị đứt/hỏng" type="number" value={values.cables_damaged || ''} onChange={(e) => set('cables_damaged', e.target.value)} />
                  </Grid>
                </>
              ) : (
                <>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel
                      control={
                        <Switch
                          size="small"
                          checked={!!values.flooding_confirmed}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setValues((p) => {
                              const next: Record<string, any> = { ...p, flooding_confirmed: checked };
                              if (!checked) {
                                delete next.flooding_depth_cm;
                                delete next.flooding_area_m2;
                              }
                              return next;
                            });
                          }}
                        />
                      }
                      label="Xác nhận có ngập"
                      sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                    />
                  </Grid>
                  {!!values.flooding_confirmed && (
                    <>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Chiều sâu ngập (cm)" type="number" value={values.flooding_depth_cm || ''} onChange={(e) => set('flooding_depth_cm', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Diện tích ngập (m²)" type="number" value={values.flooding_area_m2 || ''} onChange={(e) => set('flooding_area_m2', e.target.value)} />
                      </Grid>
                    </>
                  )}
                </>
              )}

              <Grid item xs={12}>
                <TextField
                  size="small"
                  fullWidth
                  label="Mô tả vị trí"
                  placeholder="Nhập địa chỉ chi tiết, mốc lộ giới hoặc hướng dẫn đường đi..."
                  value={values.location_description || ''}
                  onChange={(e) => set('location_description', e.target.value)}
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  rows={2}
                  label="Mô tả sự cố"
                  placeholder="Nhập chi tiết diễn biến sự cố, hiện trạng hư hỏng hoặc các thông tin bổ sung khác..."
                  value={values.description || ''}
                  onChange={(e) => set('description', e.target.value)}
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader 
            title="Thông tin người báo" 
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }} 
            sx={{ px: 2, py: 1.5 }} 
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <Grid container spacing={3}>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Họ tên người báo" value={values.reporter_name || ''} onChange={(e) => set('reporter_name', e.target.value)} />
              </Grid>
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Số điện thoại" value={values.reporter_phone || ''} onChange={(e) => set('reporter_phone', e.target.value)} error={!!validatePhone(values.reporter_phone)} helperText={validatePhone(values.reporter_phone)} />
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        <Card sx={{ mb: 2 }}>
          <CardHeader 
            title={
              values.infrastructure_type === 'WATER_SUPPLY'
                ? 'Đối tượng cấp nước liên quan'
                : values.infrastructure_type === 'ELECTRIC_CABLE'
                ? 'Đối tượng cáp điện liên quan'
                : values.infrastructure_type === 'TELECOM_CABLE'
                ? 'Đối tượng cáp viễn thông liên quan'
                : 'Đối tượng thoát nước liên quan'
            }
            titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }} 
            sx={{ px: 2, py: 1.5 }} 
          />
          <Divider />
          <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
            <UndergroundAssetInspectionSelect
              infrastructureType={values.infrastructure_type || 'DRAINAGE'}
              value={selectedAssets}
              onChange={setSelectedAssets}
            />
            <Box display="flex" alignItems="center" gap={2} mt={2}>
              <Button
                variant="outlined"
                size="small"
                startIcon={<i className="ri-map-pin-line" />}
                onClick={() => setMapOpen(true)}
              >
                Chọn trên bản đồ
              </Button>
              {selectedAssets.length > 0 && (
                <Typography variant="body2" color="text.secondary">
                  Đã chọn {selectedAssets.length} tài sản
                </Typography>
              )}
            </Box>
          </CardContent>
        </Card>
      </form>

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title="Chọn tài sản trên bản đồ"
        mode="select"
        count={selectedAssets.length}
        countLabel={`Đã chọn ${selectedAssets.length}`}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Xác nhận</Button>
        }
      >
        <AssetSelectionMap
          infrastructureType={values.infrastructure_type || 'DRAINAGE'}
          selectedAssets={selectedAssets}
          onChange={setSelectedAssets}
          height="100%"
        />
      </MapPickerDialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast((p) => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast((p) => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
