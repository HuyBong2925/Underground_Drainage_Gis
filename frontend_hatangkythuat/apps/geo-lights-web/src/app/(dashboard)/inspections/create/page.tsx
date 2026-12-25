'use client';
import React, { useState, useEffect } from 'react';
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
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Chip from '@mui/material/Chip';
import { inspectionApi, incidentApi, planApi, unitApi, treeMappingApi, treeAssetApi } from '@/lib/services/greenTreeApi';
import { api } from '@/lib/services/api';
import { userApi } from '@/lib/services/userApi';
import type { User } from '@/models/user';
import { generateCode } from '@/utils/streetlightOptions';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import StreetlightMapPickerDialog from '@/components/maps/StreetlightMapPickerDialog';
import { useSearchParams } from 'next/navigation';

const INSPECTION_TYPE_OPTIONS = [
  { value: 'Routine', label: 'Kiểm tra thường kỳ' },
  { value: 'Emergency', label: 'Kiểm tra khẩn cấp' },
  { value: 'Periodic', label: 'Kiểm tra định kỳ' },
  { value: 'Handover', label: 'Kiểm tra bàn giao' },
];

const ELECTRICAL_STATUS_OPTIONS = [
  { value: 'Good', label: 'Hoạt động tốt' },
  { value: 'Dim', label: 'Ánh sáng yếu' },
  { value: 'Flickering', label: 'Nhấp nháy' },
  { value: 'Out', label: 'Không sáng' },
  { value: 'Damaged', label: 'Hư hỏng' },
];

const POLE_CONDITION_OPTIONS = [
  { value: 'Good', label: 'Tốt' },
  { value: 'Rust', label: 'Rỉ sét' },
  { value: 'Damaged', label: 'Hư hỏng' },
  { value: 'Leaning', label: 'Nghiêng' },
  { value: 'Broken', label: 'Gãy/vỡ' },
];

const WIRING_CONDITION_OPTIONS = [
  { value: 'Good', label: 'Tốt' },
  { value: 'Worn', label: 'Xuống cấp' },
  { value: 'Exposed', label: 'Hở dây' },
  { value: 'Damaged', label: 'Hư hỏng' },
];

const SAFETY_LEVEL_OPTIONS = [
  { value: 'Good', label: 'An toàn' },
  { value: 'Needs Attention', label: 'Cần chú ý' },
  { value: 'Faulty', label: 'Có lỗi' },
  { value: 'Critical', label: 'Nguy hiểm' },
];

const RECOMMENDED_ACTION_OPTIONS = [
  { value: 'None', label: 'Không cần xử lý' },
  { value: 'Clean', label: 'Vệ sinh' },
  { value: 'Repair', label: 'Sửa chữa' },
  { value: 'Replace', label: 'Thay thế' },
  { value: 'Urgent Replacement', label: 'Thay thế khẩn cấp' },
];

// --- Helper mapping functions ---
function mapSafetyToIncidentLevel(safety: string): 'Normal' | 'High' | 'Emergency' {
  if (safety === 'Critical') return 'Emergency';
  if (safety === 'Faulty') return 'High';
  return 'Normal';
}
function mapActionToIncidentType(action: string): string {
  const map: Record<string, string> = {
    Repair: 'Wiring Fault',
    Replace: 'Broken Fixture',
    'Urgent Replacement': 'Damaged Pole',
  };
  return map[action] || 'Other';
}
function mapActionToPlanType(action: string): string {
  const map: Record<string, string> = {
    None: 'Periodic Maintenance',
    Clean: 'Periodic Maintenance',
    Repair: 'Repair & Replacement',
    Replace: 'Repair & Replacement',
    'Urgent Replacement': 'Emergency Treatment',
  };
  return map[action] || 'Periodic Maintenance';
}
function mapSafetyToPriority(safety: string): 'Low' | 'Medium' | 'High' | 'Urgent' {
  if (safety === 'Critical') return 'Urgent';
  if (safety === 'Faulty') return 'High';
  if (safety === 'Needs Attention') return 'Medium';
  return 'Low';
}
function mapActionToPlannedAction(action: string): string {
  if (action === 'Replace' || action === 'Urgent Replacement') return 'Replace Lamp';
  if (action === 'Repair') return 'Repair';
  return 'Electrical Check';
}

const getStreetlightAssetKey = (item: any) =>
  String(item?.asset_name || item?.name || '').trim();

const isSameSelectedStreetlight = (left: any, right: any) => {
  const leftAsset = getStreetlightAssetKey(left);
  const rightAsset = getStreetlightAssetKey(right);
  if (leftAsset && rightAsset && leftAsset === rightAsset) return true;

  const leftCode = String(left?.display_light_code || left?.light_code || '').trim();
  const rightCode = String(right?.display_light_code || right?.light_code || '').trim();
  return Boolean(leftCode && rightCode && leftCode === rightCode);
};

const hasStreetlightMapping = (item: any) =>
  Boolean(String(item?.light_code || item?.light_name || item?.name || '').trim());

const toGisStreetlightOption = (item: any) => {
  const lightCode = item?.light_code || item?.tree_code || item?.nameObject || '';
  const assetName = item?.streetlightAssetName || item?.treeMappingName || item?.streetlightMappingName || '';

  return {
    ...item,
    name: assetName || item?.name || item?.id || lightCode,
    asset_name: assetName || undefined,
    gis_id: item?.id,
    display_light_code: lightCode,
    light_code: lightCode,
    light_name: item?.light_name || item?.nameObject || lightCode,
  };
};

const isInternalStreetlightCode = (value: any) =>
  /^(DTG|ST)-LIGHT-\d+$/i.test(String(value || '').trim());

const formatInternalStreetlightCode = (value: any) => {
  const match = String(value || '').trim().match(/^(?:DTG|ST)-LIGHT-(\d+)$/i);
  return match ? `Đèn đường ${match[1]}` : '';
};

const getStreetlightLabel = (item: any) => {
  const displayCode = item?.display_light_code;
  const lightCode = item?.light_code;
  const docName = item?.name;

  if (displayCode && !isInternalStreetlightCode(displayCode)) return displayCode;
  if (lightCode && !isInternalStreetlightCode(lightCode)) return lightCode;
  if (item?.light_name) return item.light_name;
  return formatInternalStreetlightCode(lightCode || docName) || 'Chưa có mã đèn';
};

async function findStreetlightByAnyId(value: string) {
  const id = String(value || '').trim();
  if (!id) return null;

  const asset = await treeAssetApi.resolveByCodeOrName(id);
  if (!asset || !hasStreetlightMapping(asset)) return null;
  return {
    ...asset,
    display_light_code: /^DCS/i.test(id) ? id : (asset.light_code || asset.light_name),
    light_code: /^DCS/i.test(id) ? id : (asset.light_code || asset.light_name || asset.name),
  };
}

async function ensureStreetlightMapping(item: any) {
  const candidates = [
    item?.light_code,
    item?.light_name,
    item?.name,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const asset = await findStreetlightByAnyId(candidate);
    if (asset) return asset;
  }

  const label = getStreetlightLabel(item);
  throw new Error(`Không tìm thấy đèn chiếu sáng "${label}" trong dữ liệu tài sản`);
}

const toStreetlightRows = async (items: any[]) => {
  const assets = await Promise.all(items.filter(hasStreetlightMapping).map(ensureStreetlightMapping));
  return assets.map((asset: any) => ({
    streetlight_mapping: asset.name || asset.light_code,
    light_code: asset.display_light_code || asset.light_code || asset.name,
  }));
};

export default function InspectionCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledAssetName = searchParams.get('asset_name') || searchParams.get('tree_mapping') || '';
  const prefilledLightCode = searchParams.get('light_code') || searchParams.get('streetlight_id') || '';
  const prefilledStreetlightId = prefilledAssetName || prefilledLightCode;
  const isEmbedded = searchParams.get('embedded') === '1';

  // Helper: sau khi lưu hoặc hủy — embedded thì postMessage, bình thường thì navigate
  const exitPage = (type: 'saved' | 'cancelled') => {
    if (isEmbedded && typeof window !== 'undefined') {
      window.parent.postMessage({ type: `inspection-${type}` }, '*');
    } else {
      router.push('/inspections');
    }
  };
  const [values, setValues] = useState<Record<string, any>>({
    inspection_code: generateCode('INS'),
    inspection_date: new Date().toISOString().slice(0, 16),
    inspector_name: '',
    inspection_type: '',
    inspection_unit: '',
    electrical_status: '',
    pole_condition: '',
    wiring_condition: '',
    safety_level: '', 
    recommended_action: '', 
    description: '',
    before_image: '',
    after_image: '',
    generate_incident: false,
    generate_plan_recommendation: false,
    next_inspection_date: '',
  });
  const [inspectionImages, setInspectionImages] = useState<InspectionImageRow[]>([]);
  // Multi-streetlight selection
  const [selectedTrees, setSelectedTrees] = useState<any[]>([]);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [userSearchText, setUserSearchText] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userPage, setUserPage] = useState(0);
  const [hasMoreUsers, setHasMoreUsers] = useState(true);

  const [treeOptions, setTreeOptions] = useState<any[]>([]);
  const [treeSearchText, setTreeSearchText] = useState('');
  const [treeLoading, setTreeLoading] = useState(false);
  const [treePage, setTreePage] = useState(0);
  const [hasMoreTrees, setHasMoreTrees] = useState(true);

  const [unitOptions, setUnitOptions] = useState<any[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  // Prefill: fetch streetlight details if streetlight_id/tree_mapping is provided via URL
  useEffect(() => {
    let isCurrent = true;
    console.log('prefill inspection asset', prefilledAssetName, prefilledLightCode);
    setSelectedTrees([]);
    setTreeOptions([]);
    setTreeSearchText('');
    setError(null);
    if (!prefilledStreetlightId) return () => { isCurrent = false; };
    const applyStreetlight = (asset: any) => {
      if (!isCurrent) return false;
      if (!asset || !hasStreetlightMapping(asset)) return false;
      setTreeOptions([asset]);
      setSelectedTrees([asset]);
      setTreePage(0);
      return true;
    };
    const prefill = async () => {
      try {
        const asset = await findStreetlightByAnyId(prefilledStreetlightId);
        if (applyStreetlight(asset)) return;
        if (prefilledLightCode) {
          applyStreetlight(toGisStreetlightOption({
            id: prefilledAssetName || prefilledLightCode,
            light_code: prefilledLightCode,
            nameObject: prefilledLightCode,
            streetlightAssetName: prefilledAssetName,
          }));
        }
      } catch {
        try {
          const mapping = await treeMappingApi.get(prefilledStreetlightId);
          const assetName = mapping?.streetlight_mapping || mapping?.name || mapping?.light_code;
          if (!assetName) return;
          const asset = await findStreetlightByAnyId(assetName);
          if (applyStreetlight(asset)) return;
        } catch (err) {
          console.error('Prefill streetlight error:', err);
        }
      }
    };
    prefill();
    return () => { isCurrent = false; };
  }, [prefilledAssetName, prefilledLightCode]);

  // --- Hàm fetch danh sách đèn chiếu sáng có phân trang ---
  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const response = await api.getTrees({
        page: Math.floor(start / 10) + 1,
        limit: 10,
        search,
      });
      const streetlights = (response.data || []).map(toGisStreetlightOption).filter(hasStreetlightMapping);

      // Kiểm tra xem còn data cho trang tiếp theo không
      setHasMoreTrees(streetlights.length === 10);

      if (start === 0) {
        setTreeOptions(streetlights);
      } else {
        // Nối thêm dữ liệu và lọc trùng lặp đề phòng
        setTreeOptions((prev) => {
          const existingNames = new Set(prev.map(p => p.name));
          const newItems = streetlights.filter(d => !existingNames.has(d.name));
          return [...prev, ...newItems];
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách đèn chiếu sáng:', err);
    } finally {
      setTreeLoading(false);
    }
  };

  // --- Gọi API khi từ khóa tìm kiếm thay đổi (Debounce) ---
  useEffect(() => {
    setTreePage(0);
    const timer = setTimeout(() => {
      fetchTrees(treeSearchText, 0);
    }, 500); // Debounce 500ms để tránh spam API
    return () => clearTimeout(timer);
  }, [treeSearchText]);

  // --- Xử lý sự kiện scroll để tải thêm đèn (Infinite Scroll) ---
  const handleTreeScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    const isAtBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    
    if (isAtBottom && !treeLoading && hasMoreTrees) {
      const nextPage = treePage + 1;
      setTreePage(nextPage);
      fetchTrees(treeSearchText, nextPage * 10);
    }
  };

  // Hàm format tên, tận dụng kiểu dữ liệu đã khai báo
  const formatUserName = (user: User) => {
    if (!user) return '';
    const nameParts = [user.last_name, user.middle_name, user.first_name].filter(Boolean);
    return nameParts.join(' ');
  };

  // --- Hàm fetch danh sách User có phân trang ---
  const fetchUsers = async (search: string, start: number) => {
    setUserLoading(true);
    try {
      const filters: any = {};
      if (search) {
        // Tìm kiếm trên trường full_name của Frappe cho tiện, hoặc bạn có thể tìm theo first_name
        filters.full_name = ['like', `%${search}%`];
      }
      
      const data = await userApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        // Cần fetch các trường này để ghép chuỗi
        fields: ['name', 'first_name', 'middle_name', 'last_name']
      });

      setHasMoreUsers(data.length === 10);

      if (start === 0) {
        setUserOptions(data);
      } else {
        setUserOptions((prev) => {
          const existingNames = new Set(prev.map(p => p.name));
          const newItems = data.filter(d => !existingNames.has(d.name));
          return [...prev, ...newItems];
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách người dùng:', err);
    } finally {
      setUserLoading(false);
    }
  };

  // --- Gọi API khi từ khóa tìm kiếm user thay đổi (Debounce) ---
  useEffect(() => {
    setUserPage(0);
    const timer = setTimeout(() => {
      fetchUsers(userSearchText, 0);
    }, 500);
    return () => clearTimeout(timer);
  }, [userSearchText]);

  // --- Xử lý scroll để tải thêm user ---
  const handleUserScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    const isAtBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    
    if (isAtBottom && !userLoading && hasMoreUsers) {
      const nextPage = userPage + 1;
      setUserPage(nextPage);
      fetchUsers(userSearchText, nextPage * 10);
    }
  };

  // Tìm object user được chọn hiện tại
  const selectedUserOption = userOptions.find(opt => opt.name === values.inspector_name) || null;

  // --- Fetch danh sách đơn vị kiểm tra ---
  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) {
        filters.unit_name = ['like', `%${search}%`];
      }
      const resData = await unitApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'unit_code', 'unit_name'],
      });
      setHasMoreUnits(resData.length === 10);
      if (start === 0) {
        setUnitOptions(resData);
      } else {
        setUnitOptions((prev) => {
          const existing = new Set(prev.map(p => p.name));
          return [...prev, ...resData.filter((d: any) => !existing.has(d.name))];
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách đơn vị:', err);
    } finally {
      setUnitLoading(false);
    }
  };

  useEffect(() => {
    setUnitPage(0);
    const timer = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
    return () => clearTimeout(timer);
  }, [unitSearchText]);

  const handleUnitScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    const isAtBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    if (isAtBottom && !unitLoading && hasMoreUnits) {
      const next = unitPage + 1;
      setUnitPage(next);
      fetchUnits(unitSearchText, next * 10);
    }
  };

  const selectedUnitOption = unitOptions.find((opt: any) => opt.name === values.inspection_unit) || null;

  const handleSubmit = async () => {
    if (selectedTrees.length === 0) {
      setError('Vui lòng chọn ít nhất một đèn chiếu sáng cần kiểm tra');
      return;
    }
    setSubmitting(true);
    setSubmitProgress('Đang lưu...');
    try {
      const selectedLightRows = await toStreetlightRows(selectedTrees);
      const inspectionLights = selectedLightRows.map((row) => ({
        streetlight_asset: row.streetlight_mapping,
        light_code: row.light_code,
        note: '',
      }));
      await inspectionApi.create({
        ...values,
        inspection_date: values.inspection_date ? String(values.inspection_date).slice(0, 10) : '',
        next_inspection_date: values.next_inspection_date || undefined,
        inspection_lights: inspectionLights,
        inspection_images: inspectionImages,
      } as any);

      // Tạo sự cố tự động
      if (values.generate_incident) {
        try {
          await incidentApi.create({
            incident_code: 'SC-'+values.inspection_code,
            incident_lights: inspectionLights,
            incident_datetime: values.inspection_date,
            incident_source: 'Field Inspection',
            incident_level: mapSafetyToIncidentLevel(values.safety_level),
            incident_type: mapActionToIncidentType(values.recommended_action),
            status: 'Mới tiếp nhận',
            description: values.description || '',
            assigned_unit: values.inspection_unit || '',
          } as any);
        } catch (e) {
          console.error('Tạo sự cố tự động thất bại:', e);
        }
      }

      // Tạo đề xuất kế hoạch tự động
      if (values.generate_plan_recommendation) {
        try {
          await planApi.create({
            plan_code: 'KH-'+values.inspection_code,
            plan_name: `Kế hoạch từ kiểm tra ${values.inspection_code || getStreetlightLabel(selectedTrees[0])}`,
            plan_type: mapActionToPlanType(values.recommended_action),
            plan_status: 'Chờ duyệt',
            priority_level: mapSafetyToPriority(values.safety_level),
            management_unit: values.inspection_unit || '',
            description: values.description || '',
            plan_items: selectedTrees.map(t => ({
              tree_mapping: selectedLightRows.find(row => row.light_code === getStreetlightLabel(t))?.streetlight_mapping || getStreetlightLabel(t),
              planned_action: mapActionToPlannedAction(values.recommended_action),
              work_status: 'Not Assigned',
            })),
          } as any);
        } catch (e) {
          console.error('Tạo kế hoạch tự động thất bại:', e);
        }
      }

      exitPage('saved');
    } catch (err: any) {
      setError(err.message || 'Có lỗi xảy ra');
    } finally {
      setSubmitting(false);
      setSubmitProgress('');
    }
  };

  return (
    <Box p={3}>
      {!isEmbedded && (
        <Box display="flex" alignItems="center" gap={1} mb={2}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/inspections')}>Kiểm tra đèn</Link>
            <Typography color="text.primary">Tạo phiếu kiểm tra</Typography>
          </Breadcrumbs>
        </Box>
      )}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin kiểm tra" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            {/* Đèn chiếu sáng multi-select - chiếm cả hàng */}
            <Grid item xs={12}>
              <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} mb={1}>
                <Typography variant="subtitle2" color="text.secondary">Đèn chiếu sáng * (có thể chọn nhiều)</Typography>
                <Button size="small" variant="outlined" onClick={() => setMapPickerOpen(true)}>
                  Chọn trên bản đồ
                </Button>
              </Box>
              <Autocomplete
                multiple
                fullWidth
                options={treeOptions.filter((option: any) => !selectedTrees.some((selected: any) => isSameSelectedStreetlight(selected, option)))}
                getOptionLabel={getStreetlightLabel}
                isOptionEqualToValue={(option: any, value: any) => isSameSelectedStreetlight(option, value)}
                value={selectedTrees}
                onInputChange={(_, newInputValue, reason) => {
                  if (reason === 'input' || reason === 'clear') setTreeSearchText(newInputValue);
                }}
                onChange={(_, newValue: any[]) => {
                  const uniqueLights = newValue.reduce((acc: any[], item: any) => {
                    if (!acc.some((existing: any) => isSameSelectedStreetlight(existing, item))) acc.push(item);
                    return acc;
                  }, []);
                  setSelectedTrees(uniqueLights);
                }}
                ListboxProps={{ onScroll: handleTreeScroll, style: { maxHeight: 250 } }}
                loading={treeLoading}
                renderTags={(value, getTagProps) =>
                  value.map((option: any, index: number) => {
                    const { key, ...tagProps } = getTagProps({ index });
                    return (
                      <Chip
                        key={key}
                        variant="outlined"
                        label={getStreetlightLabel(option)}
                        size="small"
                        {...tagProps}
                      />
                    );
                  })
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Đèn chiếu sáng * (có thể chọn nhiều)"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {treeLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
              {selectedTrees.length > 0 && (
                <Typography variant="caption" color="primary" sx={{ mt: 0.5, display: 'block' }}>
                  Phiếu này sẽ chứa {selectedTrees.length} đèn chiếu sáng
                </Typography>
              )}
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Mã phiếu KT" value={values.inspection_code} InputProps={{ readOnly: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth label="Ngày kiểm tra" type="datetime-local" value={values.inspection_date} onChange={e => set('inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={userOptions}
                getOptionLabel={(option) => formatUserName(option)}
                isOptionEqualToValue={(option, value) => option.name === value.name}
                value={selectedUserOption}
                onInputChange={(event, newInputValue, reason) => {
                  // Chỉ cập nhật search text nếu người dùng gõ phím hoặc bấm nút xóa (X)
                  if (reason === 'input' || reason === 'clear') {
                    setUserSearchText(newInputValue);
                  }
                }}
                onChange={(event, newValue) => {
                  set('inspector_name', newValue ? newValue.name : ''); 
                }}
                ListboxProps={{
                  onScroll: handleUserScroll,
                  style: { maxHeight: 250 }
                }}
                loading={userLoading}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Người kiểm tra"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {userLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Loại kiểm tra" value={values.inspection_type} onChange={e => set('inspection_type', e.target.value)}>
                {INSPECTION_TYPE_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Autocomplete
                fullWidth
                options={unitOptions}
                getOptionLabel={(option: any) => option.unit_name ? `[${option.unit_code || ''}] ${option.unit_name}` : option.name || ''}
                isOptionEqualToValue={(option: any, value: any) => option.name === value.name}
                value={selectedUnitOption}
                onInputChange={(event, newInputValue, reason) => {
                  if (reason === 'input' || reason === 'clear') setUnitSearchText(newInputValue);
                }}
                onChange={(event, newValue: any) => set('inspection_unit', newValue ? newValue.name : '')}
                ListboxProps={{ onScroll: handleUnitScroll, style: { maxHeight: 250 } }}
                loading={unitLoading}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Đơn vị kiểm tra"
                    InputProps={{
                      ...params.InputProps,
                      endAdornment: (
                        <React.Fragment>
                          {unitLoading ? <CircularProgress color="inherit" size={20} /> : null}
                          {params.InputProps.endAdornment}
                        </React.Fragment>
                      ),
                    }}
                  />
                )}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Kết quả kiểm tra" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Tình trạng điện" value={values.electrical_status} onChange={e => set('electrical_status', e.target.value)}>
                {ELECTRICAL_STATUS_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Tình trạng cột" value={values.pole_condition} onChange={e => set('pole_condition', e.target.value)}>
                {POLE_CONDITION_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Tình trạng dây" value={values.wiring_condition} onChange={e => set('wiring_condition', e.target.value)}>
                {WIRING_CONDITION_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField fullWidth select label="Mức độ an toàn" value={values.safety_level} onChange={e => set('safety_level', e.target.value)}>
                {SAFETY_LEVEL_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label="Đề xuất xử lý" value={values.recommended_action} onChange={e => set('recommended_action', e.target.value)}>
                {RECOMMENDED_ACTION_OPTIONS.map(option => (
                  <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth multiline rows={3} label="Ghi chú" value={values.description} onChange={e => set('description', e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Hình ảnh" />
        <Divider />
        <CardContent>
          <MediaPickerMulti
            label="Hình ảnh kiểm tra"
            value={inspectionImages}
            onChange={setInspectionImages}
            accept={['image']}
            sourceDoctype="Streetlight Inspection"
          />
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Tùy chọn" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={<Checkbox checked={!!values.generate_incident} onChange={e => set('generate_incident', e.target.checked)} />}
                label="Tạo sự cố tự động"
              />
              {values.generate_incident && selectedTrees.length > 0 && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ ml: 4 }}>
                  Sẽ tạo 1 sự cố bao gồm {selectedTrees.length} đèn đã chọn
                </Typography>
              )}
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={<Checkbox checked={!!values.generate_plan_recommendation} onChange={e => set('generate_plan_recommendation', e.target.checked)} />}
                label="Tạo đề xuất kế hoạch tự động"
              />
              {values.generate_plan_recommendation && selectedTrees.length > 0 && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ ml: 4 }}>
                  Sẽ tạo 1 kế hoạch Draft bao gồm {selectedTrees.length} đèn đã chọn
                </Typography>
              )}
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => exitPage('cancelled')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>
          {submitting ? (submitProgress || 'Đang lưu...') : `Lưu${selectedTrees.length > 1 ? ` (${selectedTrees.length} đèn)` : ''}`}
        </Button>
      </Box>
      <StreetlightMapPickerDialog
        open={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        selectedLights={selectedTrees}
        onConfirmLights={(lights) => {
          const uniqueLights = lights.reduce((acc: any[], light: any) => {
            if (!light?.name && !light?.asset_name) return acc;
            if (!acc.some((item: any) => isSameSelectedStreetlight(item, light))) acc.push(light);
            return acc;
          }, []);

          setSelectedTrees(uniqueLights);
          setTreeOptions((prev) => {
            const merged = [...prev];
            uniqueLights.forEach((light: any) => {
              if (!merged.some((item: any) => isSameSelectedStreetlight(item, light))) merged.unshift(light);
            });
            return merged;
          });
        }}
        title="Chọn đèn kiểm tra trên bản đồ"
      />

      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
