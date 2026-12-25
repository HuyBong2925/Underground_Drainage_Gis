'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import { api } from '@/lib/services/api';
import { treeAssetApi } from '@/lib/services/greenTreeApi';
import StreetlightMap from './StreetlightMap';

type StreetlightMapPickerDialogProps = {
  open: boolean;
  onClose: () => void;
  selectedLights: any[];
  onConfirmLight?: (light: any) => void;
  onConfirmLights?: (lights: any[]) => void;
  title?: string;
};

const EMPTY_VALUE = 'Chưa gán';

const isInternalStreetlightCode = (value: any) =>
  /^(DTG|ST)-LIGHT-\d+$/i.test(String(value || '').trim());

const firstText = (...values: any[]) => {
  for (const value of values) {
    const normalized = String(value ?? '').trim();
    if (normalized) return normalized;
  }
  return '';
};

const getRawValue = (source: any, keys: string[]) => {
  for (const key of keys) {
    const direct = source?.[key];
    if (direct !== undefined && direct !== null && String(direct).trim() !== '') return direct;
    const raw = source?.raw?.[key];
    if (raw !== undefined && raw !== null && String(raw).trim() !== '') return raw;
    const properties = source?.properties?.[key];
    if (properties !== undefined && properties !== null && String(properties).trim() !== '') return properties;
  }
  return '';
};

const getMapCoordinates = (streetlight: any) => {
  const coordinates = streetlight?.geometry?.coordinates;
  if (Array.isArray(coordinates) && Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1])) {
    return { longitude: Number(coordinates[0]), latitude: Number(coordinates[1]) };
  }

  const longitude = Number(streetlight?.longitude ?? streetlight?.lng ?? streetlight?.lon);
  const latitude = Number(streetlight?.latitude ?? streetlight?.lat);
  if (Number.isFinite(longitude) && Number.isFinite(latitude)) return { longitude, latitude };
  return null;
};

const getDisplayCode = (streetlight: any) =>
  firstText(streetlight?.display_light_code, streetlight?.light_code, streetlight?.tree_code, streetlight?.nameObject, streetlight?.name);

const getSelectedKey = (streetlight: any) =>
  firstText(streetlight?.asset_name, streetlight?.name);

const isSameStreetlight = (left: any, right: any) => {
  const leftAsset = getSelectedKey(left);
  const rightAsset = getSelectedKey(right);
  if (leftAsset && rightAsset && leftAsset === rightAsset) return true;

  const leftCode = firstText(left?.display_light_code, left?.light_code);
  const rightCode = firstText(right?.display_light_code, right?.light_code);
  return Boolean(leftCode && rightCode && leftCode === rightCode);
};

async function resolveStreetlightAsset(marker: any) {
  const candidates = [
    marker?.asset_name,
    marker?.streetlightAssetName,
    marker?.streetlightMappingName,
    marker?.treeMappingName,
    marker?.raw?.asset_name,
    marker?.raw?.streetlightAssetName,
    marker?.raw?.streetlightMappingName,
    marker?.raw?.treeMappingName,
    marker?.light_code,
    marker?.tree_code,
    marker?.nameObject,
    isInternalStreetlightCode(marker?.name) ? marker?.name : '',
  ].filter(Boolean);

  for (const candidate of candidates) {
    const resolved = await treeAssetApi.resolveByCodeOrName(String(candidate));
    if (resolved?.name) {
      let detail: any = resolved;
      try {
        detail = await treeAssetApi.get(resolved.name);
      } catch (error) {
        console.warn('Không tải được chi tiết Streetlight Asset:', error);
      }

      const displayCode = firstText(
        marker?.display_light_code,
        marker?.light_code,
        marker?.tree_code,
        marker?.nameObject,
        detail?.light_code,
        resolved?.light_code,
        detail?.name
      );

      return {
        ...marker,
        ...detail,
        name: detail?.name || resolved.name,
        asset_name: detail?.name || resolved.name,
        display_light_code: displayCode,
        light_code: firstText(displayCode, detail?.light_code, resolved?.light_code, detail?.name),
        light_name: firstText(detail?.light_name, resolved?.light_name, marker?.light_name, marker?.nameObject),
        area: firstText(detail?.area, marker?.area_code, marker?.area_name),
        area_name: firstText(marker?.area_name, detail?.area_name, detail?.area),
        route: firstText(detail?.route, marker?.roadId, marker?.route_name),
        route_name: firstText(marker?.route_name, detail?.route_name, detail?.route),
        management_unit: firstText(detail?.management_unit, getRawValue(marker, ['management_unit'])),
        streetlight_type: firstText(detail?.streetlight_type, marker?.species_name, getRawValue(marker, ['streetlight_type', 'light_type'])),
        light_status: firstText(detail?.light_status, getRawValue(marker, ['light_status', 'status'])),
        wattage: firstText(detail?.wattage, getRawValue(marker, ['wattage'])),
        pole_height: firstText(detail?.pole_height, getRawValue(marker, ['pole_height'])),
        location_description: firstText(detail?.location_description, getRawValue(marker, ['location_description'])),
        coordinates: getMapCoordinates(marker),
      };
    }
  }

  return null;
}

export default function StreetlightMapPickerDialog({
  open,
  onClose,
  selectedLights,
  onConfirmLight,
  onConfirmLights,
  title = 'Chọn đèn trên bản đồ',
}: StreetlightMapPickerDialogProps) {
  const [streetlights, setStreetlights] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingStreetlight, setPendingStreetlight] = useState<any | null>(null);
  const [resolvedLight, setResolvedLight] = useState<any | null>(null);
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [checkedLights, setCheckedLights] = useState<any[]>([]);

  useEffect(() => {
    if (!open) {
      setPendingStreetlight(null);
      setResolvedLight(null);
      setResolveError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setCheckedLights(selectedLights);
    setLoadError(null);

    api.getTrees({ page: 1, limit: 0 })
      .then((response: any) => {
        if (cancelled) return;
        setStreetlights(response?.data || []);
      })
      .catch((error: any) => {
        if (cancelled) return;
        console.error('Lỗi tải danh sách đèn trên bản đồ:', error);
        setLoadError('Không tải được danh sách đèn trên bản đồ.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [open, selectedLights]);


  const handleMarkerClick = async (streetlight: any) => {
    setPendingStreetlight(streetlight);
    setResolvedLight(null);
    setResolveError(null);
    setResolving(true);

    try {
      const resolved = await resolveStreetlightAsset(streetlight);
      if (!resolved?.name) {
        setResolveError('Đèn này chưa liên kết tài sản Streetlight Asset hợp lệ. Vui lòng chọn đèn khác.');
        return;
      }
      setResolvedLight(resolved);
      setCheckedLights((prev) => {
        if (prev.some((light) => isSameStreetlight(light, resolved))) return prev;
        return [...prev, resolved];
      });
    } catch (error) {
      console.error('Lỗi resolve Streetlight Asset:', error);
      setResolveError('Đèn này chưa liên kết tài sản Streetlight Asset hợp lệ. Vui lòng chọn đèn khác.');
    } finally {
      setResolving(false);
    }
  };

  const checkedCount = checkedLights.length;
  const isPreviewChecked = useMemo(
    () => Boolean(resolvedLight && checkedLights.some((light) => isSameStreetlight(light, resolvedLight))),
    [checkedLights, resolvedLight]
  );
  const isPreviewInForm = useMemo(
    () => Boolean(resolvedLight && selectedLights.some((light) => isSameStreetlight(light, resolvedLight))),
    [resolvedLight, selectedLights]
  );

  const toggleCheckedLight = (streetlight: any, checked: boolean) => {
    if (!streetlight?.name && !streetlight?.asset_name) return;
    setCheckedLights((prev) => {
      if (checked) {
        if (prev.some((light) => isSameStreetlight(light, streetlight))) return prev;
        return [...prev, streetlight];
      }
      return prev.filter((light) => !isSameStreetlight(light, streetlight));
    });
  };

  const removeCheckedLight = (streetlight: any) => {
    setCheckedLights((prev) => prev.filter((light) => !isSameStreetlight(light, streetlight)));
  };

  const closeDialog = () => {
    setPendingStreetlight(null);
    setResolvedLight(null);
    setResolveError(null);
    onClose();
  };

  const handleConfirmAll = () => {
    if (checkedLights.length === 0) return;
    if (onConfirmLights) onConfirmLights(checkedLights);
    else checkedLights.forEach((light) => onConfirmLight?.(light));
    closeDialog();
  };

  const infoSource = resolvedLight || pendingStreetlight;
  const coordinates = resolvedLight?.coordinates || getMapCoordinates(pendingStreetlight);
  const infoRows = [
    ['Mã đèn', getDisplayCode(infoSource)],
    ['Tên đèn', firstText(resolvedLight?.light_name, pendingStreetlight?.light_name, pendingStreetlight?.nameObject)],
    ['Khu vực', firstText(resolvedLight?.area_name, resolvedLight?.area, pendingStreetlight?.area_name, pendingStreetlight?.area_code)],
    ['Tuyến đường', firstText(resolvedLight?.route_name, resolvedLight?.route, pendingStreetlight?.route_name, pendingStreetlight?.roadId)],
    ['Đơn vị quản lý', firstText(resolvedLight?.management_unit, getRawValue(pendingStreetlight, ['management_unit']))],
    ['Loại đèn', firstText(resolvedLight?.streetlight_type, pendingStreetlight?.species_name, getRawValue(pendingStreetlight, ['streetlight_type', 'light_type']))],
    ['Trạng thái đèn', firstText(resolvedLight?.light_status, getRawValue(pendingStreetlight, ['light_status', 'status']))],
    ['Công suất', firstText(resolvedLight?.wattage, getRawValue(pendingStreetlight, ['wattage']))],
    ['Chiều cao cột', firstText(resolvedLight?.pole_height, getRawValue(pendingStreetlight, ['pole_height']))],
    ['Mô tả vị trí', firstText(resolvedLight?.location_description, getRawValue(pendingStreetlight, ['location_description']))],
    ['Tọa độ', coordinates ? `${coordinates.longitude.toFixed(6)}, ${coordinates.latitude.toFixed(6)}` : ''],
  ];

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) 360px' }, gap: 2 }}>
          <Box sx={{ position: 'relative', height: { xs: 420, md: 560 }, border: '1px solid #e5e7eb', borderRadius: 1, overflow: 'hidden' }}>
            {loading && (
              <Box sx={{ position: 'absolute', inset: 0, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'rgba(255,255,255,0.6)' }}>
                <CircularProgress />
              </Box>
            )}
            <StreetlightMap
              trees={streetlights}
              selectedTreeId={pendingStreetlight?.id || pendingStreetlight?.name || null}
              onEntityClick={handleMarkerClick}
              initialIs3D
            />
          </Box>

          <Box>
            <Typography variant="subtitle1" fontWeight={600} gutterBottom>
              Xác nhận đèn chiếu sáng
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Bấm nhiều marker trên bản đồ để thêm vào danh sách tạm chọn, rồi bấm Xác nhận thêm vào phiếu một lần.
            </Typography>

            {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}
            {resolving && <Alert severity="info" sx={{ mb: 2 }}>Đang kiểm tra liên kết tài sản đèn...</Alert>}
            {resolveError && <Alert severity="warning" sx={{ mb: 2 }}>{resolveError}</Alert>}

            {!infoSource ? (
              <Alert severity="info">Chưa chọn đèn nào trên bản đồ.</Alert>
            ) : (
              <Card variant="outlined">
                <CardContent>
                  <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} mb={1}>
                    <Typography variant="subtitle2" fontWeight={700}>
                      {getDisplayCode(infoSource) || EMPTY_VALUE}
                    </Typography>
                    <Box display="flex" gap={0.5} flexWrap="wrap" justifyContent="flex-end">
                      {resolvedLight?.name && <Chip size="small" color="success" label="Asset hợp lệ" />}
                      {isPreviewInForm && <Chip size="small" color="primary" variant="outlined" label="Đèn đang được chọn trong phiếu" />}
                      {isPreviewChecked && !isPreviewInForm && <Chip size="small" color="info" variant="outlined" label="Đèn đã có trong danh sách tạm chọn" />}
                    </Box>
                  </Box>
                  <Divider sx={{ mb: 1.5 }} />
                  <Grid container spacing={1}>
                    {infoRows.map(([label, value]) => (
                      <React.Fragment key={label}>
                        <Grid item xs={5}>
                          <Typography variant="caption" color="text.secondary">{label}</Typography>
                        </Grid>
                        <Grid item xs={7}>
                          <Typography variant="body2">{value || EMPTY_VALUE}</Typography>
                        </Grid>
                      </React.Fragment>
                    ))}
                  </Grid>
                  <Box mt={2}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={isPreviewChecked}
                          disabled={!resolvedLight || resolving}
                          onChange={(event) => toggleCheckedLight(resolvedLight, event.target.checked)}
                        />
                      }
                      label="Đèn này nằm trong danh sách tạm chọn"
                    />
                  </Box>
                  <Box display="flex" gap={1} justifyContent="flex-end" mt={1}>
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => {
                        setPendingStreetlight(null);
                        setResolvedLight(null);
                        setResolveError(null);
                      }}
                    >
                      Hủy
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            )}

            <Box mt={2}>
              <Typography variant="subtitle2" fontWeight={600} gutterBottom>
                Đã chọn {checkedCount} đèn
              </Typography>
              {checkedCount === 0 ? (
                <Typography variant="body2" color="text.secondary" fontStyle="italic">
                  Chưa có đèn nào trong danh sách tạm chọn.
                </Typography>
              ) : (
                <Box display="flex" flexWrap="wrap" gap={1}>
                  {checkedLights.map((light) => (
                    <Chip
                      key={getSelectedKey(light) || getDisplayCode(light)}
                      label={getDisplayCode(light) || light.name}
                      onDelete={() => removeCheckedLight(light)}
                      size="small"
                      color="primary"
                      variant="outlined"
                    />
                  ))}
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={closeDialog}>Hủy</Button>
        <Button variant="contained" onClick={handleConfirmAll} disabled={checkedLights.length === 0}>
          Xác nhận thêm vào phiếu
        </Button>
        <Button onClick={onClose}>Đóng</Button>
      </DialogActions>
    </Dialog>
  );
}
