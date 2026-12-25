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
import { inspectionApi, incidentApi, planApi, unitApi, treeMappingApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import type { User } from '@/models/user';
import { generateCode } from '@/utils/greenTreeOptions';
import CategorySelect from '@/components/CategorySelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { useSearchParams } from 'next/navigation';

// --- Helper mapping functions ---
function mapSafetyToIncidentLevel(safety: string): 'Normal' | 'High' | 'Emergency' {
  if (safety === 'Emergency') return 'Emergency';
  if (safety === 'Dangerous') return 'High';
  return 'Normal';
}
function mapActionToIncidentType(action: string): string {
  const map: Record<string, string> = {
    Remove: 'Fallen Tree',
    'Pest Treatment': 'Severe Pest Infestation',
    Support: 'Leaning Tree',
    Prune: 'Broken Branch',
  };
  return map[action] || 'Other';
}
function mapActionToPlanType(action: string): string {
  const map: Record<string, string> = {
    Prune: 'Periodic Pruning',
    Maintain: 'Periodic Maintenance',
    Remove: 'Dangerous Tree Treatment',
    Replant: 'Replacement Planting',
  };
  return map[action] || 'Periodic Maintenance';
}
function mapSafetyToPriority(safety: string): 'Low' | 'Medium' | 'High' | 'Urgent' {
  if (safety === 'Emergency') return 'Urgent';
  if (safety === 'Dangerous') return 'High';
  if (safety === 'Needs Monitoring') return 'Medium';
  return 'Low';
}
function mapActionToPlannedAction(action: string): string {
  const valid = ['Prune', 'Maintain', 'Support', 'Pest Treatment', 'Remove', 'Replant'];
  return valid.includes(action) ? action : 'Maintain';
}

export default function InspectionCreatePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefilledTreeMapping = searchParams.get('tree_mapping') || '';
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
    root_status: '',
    trunk_status: '',
    branch_status: '',
    leaf_status: '',
    leaning_status: '', 
    pest_status: '', 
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
  // Multi-tree selection
  const [selectedTrees, setSelectedTrees] = useState<any[]>([]);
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

  // Prefill: fetch tree details if tree_mapping is provided via URL
  useEffect(() => {
    if (!prefilledTreeMapping) return;
    const prefill = async () => {
      try {
        const doc = await treeMappingApi.get(prefilledTreeMapping);
        if (doc) {
          setTreeOptions([doc]);
          setSelectedTrees([doc]);
        }
      } catch (err) { console.error('Prefill tree error:', err); }
    };
    prefill();
  }, [prefilledTreeMapping]);

  // --- Hàm fetch danh sách cây xanh có phân trang ---
  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const filters: any = {};
      if (search) {
        filters.name1 = ['like', `%${search}%`];
      }

      const data = await treeMappingApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'tree_id', 'name1']
      });

      // Kiểm tra xem còn data cho trang tiếp theo không
      setHasMoreTrees(data.length === 10);

      if (start === 0) {
        setTreeOptions(data);
      } else {
        // Nối thêm dữ liệu và lọc trùng lặp đề phòng
        setTreeOptions((prev) => {
          const existingNames = new Set(prev.map(p => p.name));
          const newItems = data.filter(d => !existingNames.has(d.name));
          return [...prev, ...newItems];
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách cây:', err);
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

  // --- Xử lý sự kiện scroll để tải thêm cây (Infinite Scroll) ---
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
      setError('Vui lòng chọn ít nhất một cây xanh cần kiểm tra');
      return;
    }
    setSubmitting(true);
    setSubmitProgress('Đang lưu...');
    try {
      await inspectionApi.create({
        ...values,
        tree_mappings: selectedTrees.map(t => ({ tree_mapping: t.name })),
        inspection_images: inspectionImages,
      });

      // Tạo sự cố tự động
      if (values.generate_incident) {
        try {
          await incidentApi.create({
            incident_code: 'SC-'+values.inspection_code,
            tree_mappings: selectedTrees.map(t => ({ tree_mapping: t.name })),
            incident_datetime: values.inspection_date,
            incident_source: 'Field Inspection',
            incident_level: mapSafetyToIncidentLevel(values.safety_level),
            incident_type: mapActionToIncidentType(values.recommended_action),
            status: 'New',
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
            plan_name: `Kế hoạch từ kiểm tra ${values.inspection_code || selectedTrees[0]?.name1 || selectedTrees[0]?.name}`,
            plan_type: mapActionToPlanType(values.recommended_action),
            plan_status: 'Draft',
            priority_level: mapSafetyToPriority(values.safety_level),
            management_unit: values.inspection_unit || '',
            description: values.description || '',
            plan_items: selectedTrees.map(t => ({
              tree_mapping: t.name,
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
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/inspections')}>Kiểm tra cây xanh</Link>
            <Typography color="text.primary">Tạo phiếu kiểm tra</Typography>
          </Breadcrumbs>
        </Box>
      )}
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin kiểm tra" />
        <Divider />
        <CardContent>
          <Grid container spacing={2}>
            {/* Cây xanh multi-select - chiếm cả hàng */}
            <Grid item xs={12}>
              <Autocomplete
                multiple
                fullWidth
                options={treeOptions}
                getOptionLabel={(option: any) => option.name1 || option.tree_id || option.name || ''}
                isOptionEqualToValue={(option: any, value: any) => option.name === value.name}
                value={selectedTrees}
                onInputChange={(_, newInputValue, reason) => {
                  if (reason === 'input' || reason === 'clear') setTreeSearchText(newInputValue);
                }}
                onChange={(_, newValue: any[]) => setSelectedTrees(newValue)}
                ListboxProps={{ onScroll: handleTreeScroll, style: { maxHeight: 250 } }}
                loading={treeLoading}
                renderTags={(value, getTagProps) =>
                  value.map((option: any, index: number) => (
                    <Chip
                      key={option.name}
                      variant="outlined"
                      label={option.name1 || option.name}
                      size="small"
                      {...getTagProps({ index })}
                    />
                  ))
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Cây xanh * (có thể chọn nhiều)"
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
                  Phiếu này sẽ chứa {selectedTrees.length} cây xanh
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
              <CategorySelect
                doctype="Inspection Type"
                labelField="inspection_type"
                label="Loại kiểm tra"
                value={values.inspection_type}
                onChange={v => set('inspection_type', v)}
              />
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
            <Grid item xs={12} sm={3}>
              <CategorySelect doctype="Tree Part Condition" labelField="condition_name" label="Tình trạng rễ" value={values.root_status} onChange={v => set('root_status', v)} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <CategorySelect doctype="Tree Part Condition" labelField="condition_name" label="Tình trạng thân" value={values.trunk_status} onChange={v => set('trunk_status', v)} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <CategorySelect doctype="Tree Part Condition" labelField="condition_name" label="Tình trạng cành" value={values.branch_status} onChange={v => set('branch_status', v)} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <CategorySelect doctype="Tree Part Condition" labelField="condition_name" label="Tình trạng lá" value={values.leaf_status} onChange={v => set('leaf_status', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Leaning Status" labelField="leaning_status_name" label="Tình trạng nghiêng" value={values.leaning_status} onChange={v => set('leaning_status', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Pest Status" labelField="pest_status_name" label="Tình trạng sâu bệnh" value={values.pest_status} onChange={v => set('pest_status', v)} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <CategorySelect doctype="Safety Level" labelField="safety_level_name" label="Mức độ an toàn" value={values.safety_level} onChange={v => set('safety_level', v)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <CategorySelect doctype="Work Action Type" labelField="action_type_name" label="Đề xuất xử lý" value={values.recommended_action} onChange={v => set('recommended_action', v)} />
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
            sourceDoctype="Green Tree Inspection"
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
                  Sẽ tạo 1 sự cố bao gồm {selectedTrees.length} cây đã chọn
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
                  Sẽ tạo 1 kế hoạch Draft bao gồm {selectedTrees.length} cây đã chọn
                </Typography>
              )}
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Box mt={2} display="flex" gap={1} justifyContent="flex-end">
        <Button variant="outlined" onClick={() => exitPage('cancelled')}>Hủy</Button>
        <Button variant="contained" onClick={handleSubmit} disabled={submitting}>
          {submitting ? (submitProgress || 'Đang lưu...') : `Lưu${selectedTrees.length > 1 ? ` (${selectedTrees.length} cây)` : ''}`}
        </Button>
      </Box>
      <Snackbar open={!!error} autoHideDuration={5000} onClose={() => setError(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity="error" onClose={() => setError(null)} variant="filled">{error}</Alert>
      </Snackbar>
    </Box>
  );
}
