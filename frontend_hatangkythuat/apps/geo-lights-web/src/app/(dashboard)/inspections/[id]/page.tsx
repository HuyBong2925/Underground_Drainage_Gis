'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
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
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import { inspectionApi, incidentApi, planApi, treeMappingApi, unitApi } from '@/lib/services/greenTreeApi';
import { userApi } from '@/lib/services/userApi';
import type { User } from '@/models/user';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import {
  INSPECTION_TYPE_OPTIONS, ELECTRICAL_STATUS_OPTIONS, POLE_CONDITION_OPTIONS,
  WIRING_CONDITION_OPTIONS, SAFETY_LEVEL_OPTIONS, RECOMMENDED_ACTION_OPTIONS,
  getOptionLabel,
} from '@/utils/streetlightOptions';
import type { GreenTreeInspection } from '@/models/greenTree';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';

// Hàm format tên theo chuẩn: last_name middle_name first_name
const formatUserName = (user: any) => {
  if (!user) return '';
  const nameParts = [user.last_name, user.middle_name, user.first_name].filter(Boolean);
  return nameParts.join(' ') || user.name || '';
};

const isInternalStreetlightCode = (value: any) =>
  /^(DTG|ST)-LIGHT-\d+$/i.test(String(value || '').trim());

const formatInternalStreetlightCode = (value: any) => {
  const match = String(value || '').trim().match(/^(?:DTG|ST)-LIGHT-(\d+)$/i);
  return match ? `Đèn đường ${match[1]}` : '';
};

const getStreetlightLabel = (item: any) => {
  const lightCode = item?.light_code;
  const docName = item?.name;

  if (lightCode && !isInternalStreetlightCode(lightCode)) return lightCode;
  if (item?.light_name) return item.light_name;
  return formatInternalStreetlightCode(lightCode || docName) || 'Chưa có mã đèn';
};

// --- Helper mapping functions ---
function mapSafetyToIncidentLevel(safety: string): 'Normal' | 'High' | 'Emergency' {
  if (safety === 'Emergency') return 'Emergency';
  if (safety === 'Dangerous') return 'High';
  return 'Normal';
}
function mapActionToIncidentType(action: string): string {
  const map: Record<string, string> = {
    Repair: 'Electrical Fault',
    'Replace Lamp': 'Lamp Out',
    'Replace Pole': 'Damaged Pole',
    Remove: 'Fallen Pole',
  };
  return map[action] || 'Other';
}
function mapActionToPlanType(action: string): string {
  const map: Record<string, string> = {
    Repair: 'Repair & Replacement',
    'Replace Lamp': 'Repair & Replacement',
    Upgrade: 'Upgrade',
    Remove: 'Post-Incident Treatment',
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
  const valid = ['Inspect', 'Replace Lamp', 'Repair Wiring', 'Repair Pole', 'Replace Pole', 'Full Replacement'];
  return valid.includes(action) ? action : 'Inspect';
}

export default function InspectionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const inspectionTypeMap = useCategoryMap('Inspection Type', 'inspection_type');
  const safetyLevelMap = useCategoryMap('Safety Level', 'safety_level_name');
  const electricalStatusMap = useCategoryMap('Streetlight Electrical Status', 'electrical_status_name');
  const poleConditionMap = useCategoryMap('Streetlight Pole Condition', 'pole_condition_name');
  const wiringConditionMap = useCategoryMap('Streetlight Wiring Condition', 'wiring_condition_name');
  const workActionTypeMap = useCategoryMap('Streetlight Work Action Type', 'action_type_name');
  const [data, setData] = useState<GreenTreeInspection | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  
  // States cho người kiểm tra (User)
  const [inspectorUser, setInspectorUser] = useState<any>(null);
  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [userSearchText, setUserSearchText] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userPage, setUserPage] = useState(0);
  const [hasMoreUsers, setHasMoreUsers] = useState(true);

  const [treeOptions, setTreeOptions] = useState<any[]>([]);
  const [selectedTrees, setSelectedTrees] = useState<any[]>([]);
  const [treeSearchText, setTreeSearchText] = useState('');
  const [treeLoading, setTreeLoading] = useState(false);
  const [treePage, setTreePage] = useState(0);
  const [hasMoreTrees, setHasMoreTrees] = useState(true);

  const [unitOptions, setUnitOptions] = useState<any[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);
  const [inspectionUnit, setInspectionUnit] = useState<any>(null);
  const [inspectionImages, setInspectionImages] = useState<InspectionImageRow[]>([]);

  // --- Hàm fetch danh sách User có phân trang ---
  const fetchUsers = async (search: string, start: number) => {
    setUserLoading(true);
    try {
      const filters: any = {};
      if (search) {
        filters.full_name = ['like', `%${search}%`];
      }
      
      const resData = await userApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'first_name', 'middle_name', 'last_name']
      });

      setHasMoreUsers(resData.length === 10);

      if (start === 0) {
        setUserOptions(resData);
      } else {
        setUserOptions((prev) => {
          const existingNames = new Set(prev.map(p => p.name));
          const newItems = resData.filter((d: any) => !existingNames.has(d.name));
          return [...prev, ...newItems];
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách người dùng:', err);
    } finally {
      setUserLoading(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    inspectionApi.get(id).then(async (r: any) => { 
      setData(r); 
      setValues(r); 
      
      // Lấy thêm thông tin user định dạng detail
      if (r.inspector_name) {
        try {
          const userDetail = await userApi.get(r.inspector_name);
          setInspectorUser(userDetail);
        } catch(e) {
          console.error("Không lấy được chi tiết user", e);
        }
      }

      // Lấy chi tiết các cây từ child table tree_mappings
      if (r.tree_mappings && r.tree_mappings.length > 0) {
        try {
          const details = await Promise.all(
            r.tree_mappings.map((row: any) => treeMappingApi.get(row.tree_mapping))
          );
          setSelectedTrees(details);
          setTreeOptions(details);
        } catch(e) {
          console.error("Không lấy được chi tiết cây", e);
        }
      }

      // Lấy chi tiết đơn vị kiểm tra
      if (r.inspection_unit) {
        try {
          const unitDetail = await unitApi.get(r.inspection_unit);
          setInspectionUnit(unitDetail);
          setUnitOptions([unitDetail]);
        } catch(e) {
          console.error("Không lấy được chi tiết đơn vị", e);
        }
      }

      // Load ảnh kiểm tra từ child table
      if (r.inspection_images && Array.isArray(r.inspection_images)) {
        setInspectionImages(r.inspection_images);
      }

      setLoading(false); 
    }).catch(() => setLoading(false));
  }, [id]);

  // --- Fetch Search User ---
  useEffect(() => {
    if (editing) {
      setUserPage(0);
      const timer = setTimeout(() => {
        fetchUsers(userSearchText, 0);
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [userSearchText, editing]);

  // --- Fetch Unit ---
  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) filters.unit_name = ['like', `%${search}%`];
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
      console.error('Lỗi tải đơn vị:', err);
    } finally {
      setUnitLoading(false);
    }
  };

  useEffect(() => {
    if (editing) {
      setUnitPage(0);
      const timer = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
      return () => clearTimeout(timer);
    }
  }, [unitSearchText, editing]);

  const handleUnitScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    const isAtBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    if (isAtBottom && !unitLoading && hasMoreUnits) {
      const next = unitPage + 1;
      setUnitPage(next);
      fetchUnits(unitSearchText, next * 10);
    }
  };

  const handleUserScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    const isAtBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    
    if (isAtBottom && !userLoading && hasMoreUsers) {
      const nextPage = userPage + 1;
      setUserPage(nextPage);
      fetchUsers(userSearchText, nextPage * 10);
    }
  };

  // --- Hàm fetch danh sách đèn đường có phân trang ---
  const fetchTrees = async (search: string, start: number) => {
    setTreeLoading(true);
    try {
      const filters: any = {};
      if (search) {
        filters.light_code = ['like', `%${search}%`];
      }
      
      const data = await treeMappingApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'light_code', 'light_name']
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
  const selectedUnitOption = unitOptions.find((opt: any) => opt.name === values.inspection_unit) || (inspectionUnit?.name === values.inspection_unit ? inspectionUnit : null);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await inspectionApi.update(id, {
        ...values,
        tree_mappings: selectedTrees.map(t => ({ tree_mapping: t.name })),
        inspection_images: inspectionImages,
      });
      setData(updated); 
      setValues(updated as any);
      setSelectedTrees(selectedTrees); 
      
      if (values.inspector_name !== data?.inspector_name) {
         try {
           const userDetail = await userApi.get(values.inspector_name);
           setInspectorUser(userDetail);
         } catch(e) {}
      }

      // Tạo sự cố tự động nếu vừa được bật
      if (values.generate_incident && !data?.generate_incident) {
        try {
          await incidentApi.create({
            incident_code: '',
            tree_mappings: selectedTrees.map(t => ({ tree_mapping: t.name })),
            incident_datetime: values.inspection_date,
            incident_source: 'Field Inspection',
            incident_level: mapSafetyToIncidentLevel(values.safety_level),
            incident_type: mapActionToIncidentType(values.recommended_action),
            status: 'Mới tiếp nhận',
            description: values.description || '',
            assigned_unit: values.inspection_unit || '',
          } as any);
        } catch(e) {
          console.error('Tạo sự cố tự động lỗi:', e);
        }
      }

      // Tạo đề xuất kế hoạch tự động nếu vừa được bật
      if (values.generate_plan_recommendation && !data?.generate_plan_recommendation) {
        try {
          await planApi.create({
            plan_code: '',
            plan_name: `Kế hoạch từ kiểm tra ${values.inspection_code || selectedTrees[0]?.light_code || selectedTrees[0]?.light_name || selectedTrees[0]?.name}`,
            plan_type: mapActionToPlanType(values.recommended_action),
            plan_status: 'Chờ duyệt',
            priority_level: mapSafetyToPriority(values.safety_level),
            management_unit: values.inspection_unit || '',
            description: values.description || '',
            plan_items: selectedTrees.map(t => ({
              tree_mapping: t.name,
              planned_action: mapActionToPlannedAction(values.recommended_action),
              work_status: 'Not Assigned',
            })),
          } as any);
        } catch(e) {
          console.error('Tạo kế hoạch tự động lỗi:', e);
        }
      }
      
      // Sync lại ảnh từ response nếu có
      if ((updated as any).inspection_images && Array.isArray((updated as any).inspection_images)) {
        setInspectionImages((updated as any).inspection_images);
      }
      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await inspectionApi.delete(id);
      router.push('/inspections');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy phiếu kiểm tra.</Alert></Box>;

  const selectedUserOption = userOptions.find(opt => opt.name === values.inspector_name) || (inspectorUser?.name === values.inspector_name ? inspectorUser : null);

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/inspections')}>Kiểm tra đèn đường</Link>
            <Typography color="text.primary">{data.inspection_code || data.name}</Typography>
          </Breadcrumbs>
          {data.safety_level && !editing && <Chip size="small" label={safetyLevelMap[data.safety_level] || data.safety_level} sx={{ ml: 1 }} />}
        </Box>
        <Box display="flex" gap={1}>
          {editing ? (
            <>
              <Button variant="outlined" onClick={() => { setEditing(false); setValues(data as any); }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )}
        </Box>
      </Box>
      <Card sx={{ mb: 2 }}>
        <CardHeader title="Thông tin kiểm tra" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Autocomplete
                  multiple
                  fullWidth
                  options={treeOptions}
                  getOptionLabel={(option: any) => getStreetlightLabel(option)}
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
                        label={getStreetlightLabel(option)}
                        size="small"
                        {...getTagProps({ index })}
                      />
                    ))
                  }
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Đèn đường"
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
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Mã phiếu KT" value={values.inspection_code || ''} onChange={e => set('inspection_code', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth label="Ngày kiểm tra" type="datetime-local" value={values.inspection_date || ''} onChange={e => set('inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} />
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
              
              <Grid item xs={12} sm={4}>
                <Autocomplete
                   
                  fullWidth
                  options={userOptions}
                  getOptionLabel={(option) => formatUserName(option)}
                  isOptionEqualToValue={(option, value) => option.name === value.name}
                  value={selectedUserOption}
                  onInputChange={(event, newInputValue, reason) => {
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
                <TextField fullWidth select label="Loại KT" value={values.inspection_type || ''} onChange={e => set('inspection_type', e.target.value)}>
                  {INSPECTION_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary">Đèn đường</Typography>
                <Box display="flex" flexWrap="wrap" gap={0.5} mt={0.5}>
                  {selectedTrees.length > 0 ? selectedTrees.map((t: any) => (
                    <Chip key={t.name} label={getStreetlightLabel(t)} size="small" variant="outlined" />
                  )) : <Typography variant="body2" color="text.disabled">—</Typography>}
                </Box>
              </Grid>
              {[
                ['Mã phiếu KT', data.inspection_code], 
                ['Ngày kiểm tra', data.inspection_date ? new Date(data.inspection_date).toLocaleString('vi-VN') : null], 
                ['Người kiểm tra', formatUserName(inspectorUser) || data.inspector_name], 
                ['Loại KT', getOptionLabel(INSPECTION_TYPE_OPTIONS, data.inspection_type)],
                ['Đơn vị kiểm tra', inspectionUnit?.unit_name || data.inspection_unit],
              ].map(([label, value]) => (
                <Grid item xs={12} sm={4} key={label as string}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                </Grid>
              ))}
            </Grid>
          )}
        </CardContent>
      </Card>
      
      <Card>
        <CardHeader title="Kết quả kiểm tra" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField fullWidth select label="Tình trạng điện" value={values.electrical_status || ''} onChange={e => set('electrical_status', e.target.value)}>
                {ELECTRICAL_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth select label="Tình trạng cột" value={values.pole_condition || ''} onChange={e => set('pole_condition', e.target.value)}>
                {POLE_CONDITION_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth select label="Tình trạng dây" value={values.wiring_condition || ''} onChange={e => set('wiring_condition', e.target.value)}>
                {WIRING_CONDITION_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth select label="An toàn" value={values.safety_level || ''} onChange={e => set('safety_level', e.target.value)}>
                {SAFETY_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth select label="Đề xuất xử lý" value={values.recommended_action || ''} onChange={e => set('recommended_action', e.target.value)}>
                {RECOMMENDED_ACTION_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date || ''} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12}><TextField fullWidth multiline rows={3} label="Ghi chú" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              {([
                ['Tình trạng điện', getOptionLabel(ELECTRICAL_STATUS_OPTIONS, (data as any).electrical_status)],
                ['Tình trạng cột', getOptionLabel(POLE_CONDITION_OPTIONS, (data as any).pole_condition)],
                ['Tình trạng dây', getOptionLabel(WIRING_CONDITION_OPTIONS, (data as any).wiring_condition)],
                ['Mức độ an toàn', getOptionLabel(SAFETY_LEVEL_OPTIONS, data.safety_level)],
                ['Đề xuất xử lý', getOptionLabel(RECOMMENDED_ACTION_OPTIONS, data.recommended_action)],
                ['Ngày KT tiếp theo', data.next_inspection_date ? new Date(data.next_inspection_date).toLocaleDateString('vi-VN') : null],
              ] as [string, any][]).map(([label, value]) => (
                <Grid item xs={12} sm={4} key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                </Grid>
              ))}
              {data.description && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Ghi chú</Typography><Typography variant="body2">{data.description}</Typography></Grid>}
            </Grid>
          )}
        </CardContent>
      </Card>

      <Card sx={{ mt: 2 }}>
        <CardHeader title="Hình ảnh" />
        <Divider />
        <CardContent>
          <MediaPickerMulti
            label="Hình ảnh kiểm tra"
            value={inspectionImages}
            onChange={setInspectionImages}
            accept={['image']}
            sourceDoctype="Streetlight Inspection"
            sourceName={id}
            disabled={!editing}
          />
        </CardContent>
      </Card>

      <Card sx={{ mt: 2 }}>
        <CardHeader title="Tùy chọn" />
        <Divider />
        <CardContent>
          {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <FormControlLabel
                  control={<Checkbox checked={!!values.generate_incident} onChange={e => set('generate_incident', e.target.checked)} />}
                  label="Tạo sự cố tự động"
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControlLabel
                  control={<Checkbox checked={!!values.generate_plan_recommendation} onChange={e => set('generate_plan_recommendation', e.target.checked)} />}
                  label="Tạo đề xuất kế hoạch tự động"
                />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Tạo sự cố tự động</Typography>
                <Typography variant="body2">{data.generate_incident ? 'Có' : 'Không'}</Typography>
              </Grid>
              <Grid item xs={12} sm={6}>
                <Typography variant="caption" color="text.secondary">Tạo đề xuất kế hoạch tự động</Typography>
                <Typography variant="body2">{data.generate_plan_recommendation ? 'Có' : 'Không'}</Typography>
              </Grid>
            </Grid>
          )}
        </CardContent>
      </Card>
      
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu kiểm tra &quot;{data.inspection_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
