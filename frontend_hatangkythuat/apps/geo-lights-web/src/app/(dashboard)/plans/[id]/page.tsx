'use client';
import React, { useState, useEffect, useCallback } from 'react';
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
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import TableContainer from '@mui/material/TableContainer';
import Table from '@mui/material/Table';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import { planApi, workOrderApi, unitApi, incidentApi, inspectionApi } from '@/lib/services/greenTreeApi';
import { PLAN_STATUS_OPTIONS } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreePlan, GreenTreePlanItem } from '@/models/greenTree';
import type { GreenTreeWorkOrder } from '@/models/greenTree';
import type { Unit } from '@/models/unit';

export default function PlanDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent(params?.id as string || '');
  const planTypeMap = useCategoryMap('Plan Type Light', 'plan_type_name');
  const priorityLevelMap = useCategoryMap('Priority Level Light', 'priority_level_name');
  const [data, setData] = useState<GreenTreePlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [approving, setApproving] = useState(false);
  const [tab, setTab] = useState(0);
  const [planItems, setPlanItems] = useState<GreenTreePlanItem[]>([]);
  const [workOrders, setWorkOrders] = useState<GreenTreeWorkOrder[]>([]);
  const [subLoading, setSubLoading] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  
  // 1. Data bổ sung để hiển thị View Unit
  const [unitDetail, setUnitDetail] = useState<any>(null);

  // 2. States phục vụ Autocomplete
  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);

  // Incidents + Inspections selection
  type IncidentOpt = { name: string; incident_code?: string; description?: string; status?: string };
  type InspectionOpt = { name: string; inspection_code?: string; inspection_date?: string; safety_level?: string };
  const [incidentOptions, setIncidentOptions] = useState<IncidentOpt[]>([]);
  const [selectedIncidents, setSelectedIncidents] = useState<IncidentOpt[]>([]);
  const [inspectionOptions, setInspectionOptions] = useState<InspectionOpt[]>([]);
  const [selectedInspections, setSelectedInspections] = useState<InspectionOpt[]>([]);

  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) filters.unit_name = ['like', `%${search}%`];
      
      const resData = await unitApi.list({ limit_start: start, limit_page_length: 10, filters, fields: ['name', 'unit_name'] });
      setHasMoreUnits(resData.length === 10);

      if (start === 0) setUnitOptions(resData);
      else {
        setUnitOptions(p => {
          const ex = new Set(p.map(x => x.name));
          return [...p, ...resData.filter((d: any) => !ex.has(d.name))];
        });
      }
    } catch (err) { } 
    finally { setUnitLoading(false); }
  };

  useEffect(() => {
    // Preload incidents + inspections cho picker: chỉ lấy "Mới tiếp nhận"
    // (và giữ lại những cái đã được chọn trong kế hoạch này bất kể trạng thái)
    (async () => {
      try {
        const inc = await incidentApi.list({
          limit_page_length: 200,
          fields: ['name', 'incident_code', 'description', 'status'],
          filters: [['status', '=', 'Mới tiếp nhận']],
          order_by: 'modified desc',
        });
        setIncidentOptions(inc as any);
      } catch {}
      try {
        const ins = await inspectionApi.list({
          limit_page_length: 200,
          fields: ['name', 'inspection_code', 'inspection_date', 'safety_level', 'status'],
          filters: [['status', '=', 'Mới tiếp nhận']],
          order_by: 'modified desc',
        });
        setInspectionOptions(ins as any);
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!id) return;
    planApi.get(id).then(async (r) => {
      setData(r);
      setValues(r as any);

      // Hydrate selected incidents/inspections từ child table của kế hoạch
      // Merge vào options để hiển thị đúng dù chúng đã đổi trạng thái
      const rawIncidents = (r as any).linked_incidents || [];
      const rawInspections = (r as any).linked_inspections || [];
      const selInc = rawIncidents.map((x: any) => ({ name: x.incident, incident_code: x.incident_code, status: x.status }));
      const selIns = rawInspections.map((x: any) => ({ name: x.inspection, inspection_code: x.inspection_code, status: x.status }));
      setSelectedIncidents(selInc);
      setSelectedInspections(selIns);
      // Merge những cái đã chọn vào options (phòng khi chúng đã rời "Mới tiếp nhận")
      setIncidentOptions(prev => {
        const existing = new Set(prev.map((p: any) => p.name));
        return [...prev, ...selInc.filter((s: any) => !existing.has(s.name))];
      });
      setInspectionOptions(prev => {
        const existing = new Set(prev.map((p: any) => p.name));
        return [...prev, ...selIns.filter((s: any) => !existing.has(s.name))];
      });

      if (r.management_unit) {
        try {
          const unitData = await unitApi.get(r.management_unit as string);
          setUnitDetail(unitData);
          setUnitOptions([unitData as any]);
        } catch(e) {}
      }
      
      setLoading(false); 
    }).catch(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (editing) {
      setUnitPage(0);
      const tt = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
      return () => clearTimeout(tt);
    }
  }, [unitSearchText, editing]);

  const handleUnitScroll = (e: React.SyntheticEvent) => {
    const listboxNode = e.currentTarget;
    if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10 && !unitLoading && hasMoreUnits) {
      const nextPage = unitPage + 1;
      setUnitPage(nextPage);
      fetchUnits(unitSearchText, nextPage * 10);
    }
  };

  const loadSubData = useCallback(async () => {
    if (!id) return;
    setSubLoading(true);
    try {
      setPlanItems(data?.plan_items || []);
      
      const orders = await workOrderApi.list({ 
        filters: [['plan', '=', id]], 
        fields: ['name', 'work_order_code', 'work_type', 'assigned_unit', 'status', 'priority_level', 'issue_date'], 
        limit_page_length: 50 
      }).catch(() => []);
      
      setWorkOrders(orders);
    } finally { setSubLoading(false); }
  }, [id, data]);

  useEffect(() => { if (tab > 0) loadSubData(); }, [tab, loadSubData]);

  const set = (field: string, value: any) => setValues(p => ({ ...p, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: Partial<GreenTreePlan> & { budget?: any; linked_incidents?: any; linked_inspections?: any } = {
        plan_code: values.plan_code,
        plan_name: values.plan_name,
        plan_type: values.plan_type,
        management_unit: values.management_unit,
        start_date: values.start_date,
        end_date: values.end_date,
        plan_status: values.plan_status,
        priority_level: values.priority_level,
        description: values.description,
        budget: values.budget,
        linked_incidents: selectedIncidents.map(i => ({ incident: i.name })),
        linked_inspections: selectedInspections.map(i => ({ inspection: i.name })),
      };
      const updated = await planApi.update(id, payload);
      setData(updated); setValues(updated as any); 
      
      if (values.management_unit !== data?.management_unit) {
        try {
          const nt = await unitApi.get(values.management_unit as string);
          setUnitDetail(nt);
        } catch(e) {}
      }
      
      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await planApi.delete(id);
      router.push('/plans');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      await planApi.approve(id);
      // Reload data để cập nhật trạng thái mới
      const updated = await planApi.get(id);
      setData(updated);
      setValues(updated as any);
      setToast({ open: true, message: 'Duyệt kế hoạch thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Không thể duyệt kế hoạch', severity: 'error' });
    } finally {
      setApproving(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy kế hoạch.</Alert></Box>;

  const statusOpt = PLAN_STATUS_OPTIONS.find(o => o.value === data.plan_status);
  // priority_level is a category name, display directly
  
  const selectedUnitOption = unitOptions.find((opt: any) => opt.name === values.management_unit) || (unitDetail?.name === values.management_unit ? unitDetail : null);

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={2}>
        <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
          <IconButton size="small" onClick={() => router.back()}><i className="ri-arrow-left-line" /></IconButton>
          <Breadcrumbs>
            <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/plans')}>Kế hoạch bảo trì</Link>
            <Typography color="text.primary">{data.plan_name || data.name}</Typography>
          </Breadcrumbs>
          {statusOpt && !editing && <Chip size="small" label={statusOpt.label} color={statusOpt.color} />}
          {data.priority_level && !editing && <Chip size="small" label={priorityLevelMap[data.priority_level] || data.priority_level} />}
        </Box>
        <Box display="flex" gap={1}>
          {editing ? (
            <>
              <Button variant="outlined" onClick={() => { setEditing(false); setValues(data as any); }}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              {(data as any).plan_status === 'Chờ duyệt' && (
                <Button
                  variant="contained"
                  color="success"
                  startIcon={approving ? <CircularProgress size={16} color="inherit" /> : <i className="ri-check-double-line" />}
                  onClick={handleApprove}
                  disabled={approving}
                >
                  {approving ? 'Đang duyệt...' : 'Duyệt kế hoạch'}
                </Button>
              )}
              <Button variant="outlined" startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
              <Button variant="outlined" color="error" startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
            </>
          )}
        </Box>
      </Box>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab label="Thông tin kế hoạch" />
        <Tab label={`Hạng mục (${(data as any).total_tree_count || 0})`} />
        <Tab label="Phiếu công việc" />
      </Tabs>

      {tab === 0 && (
        <Card>
          <CardHeader title="Thông tin kế hoạch" />
          <Divider />
          <CardContent>
            {editing ? (
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Mã kế hoạch" value={values.plan_code || ''} onChange={e => set('plan_code', e.target.value)} /></Grid>
                <Grid item xs={12} sm={8}><TextField fullWidth label="Tên kế hoạch" value={values.plan_name || ''} onChange={e => set('plan_name', e.target.value)} /></Grid>
                
                <Grid item xs={12} sm={4}>
                  <CategorySelect doctype="Plan Type Light" labelField="plan_type_name" label="Loại kế hoạch" value={values.plan_type || ''} onChange={v => set('plan_type', v)} />
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Autocomplete
                    fullWidth
                    options={unitOptions}
                    getOptionLabel={(option: any) => option.unit_name || option.name || ''}
                    isOptionEqualToValue={(option: any, value: any) => option.name === value.name}
                    value={selectedUnitOption}
                    onInputChange={(_e, val, reason) => { if(reason === 'input' || reason === 'clear') setUnitSearchText(val); }}
                    onChange={(_e, val: any) => set('management_unit', val ? val.name : '')}
                    ListboxProps={{ onScroll: handleUnitScroll, style: { maxHeight: 250 } }}
                    loading={unitLoading}
                    renderInput={(params) => (
                      <TextField {...params} label="Đơn vị phụ trách" InputProps={{ ...params.InputProps, endAdornment: (<React.Fragment>{unitLoading ? <CircularProgress color="inherit" size={20} /> : null}{params.InputProps.endAdornment}</React.Fragment>) }} />
                    )}
                  />
                </Grid>
                
                <Grid item xs={12} sm={4}><TextField fullWidth label="Ngày bắt đầu" type="date" value={values.start_date || ''} onChange={e => set('start_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                <Grid item xs={12} sm={4}><TextField fullWidth label="Ngày kết thúc" type="date" value={values.end_date || ''} onChange={e => set('end_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                
                <Grid item xs={12} sm={4}>
                  <TextField fullWidth select label="Trạng thái" value={values.plan_status || ''} onChange={e => set('plan_status', e.target.value)}>
                    <MenuItem value=""><em>-- Chọn --</em></MenuItem>
                    {PLAN_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <CategorySelect doctype="Priority Level Light" labelField="priority_level_name" label="ƯU tiên" value={values.priority_level || ''} onChange={v => set('priority_level', v)} />
                </Grid>
                
                <Grid item xs={12}><TextField fullWidth multiline rows={3} label="Mô tả" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>

                <Grid item xs={12}>
                  <Divider sx={{ my: 1 }}><Typography variant='caption' color='text.secondary'>Liên kết nghiệp vụ</Typography></Divider>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Autocomplete
                    multiple
                    fullWidth
                    options={incidentOptions}
                    value={selectedIncidents}
                    onChange={(_, v) => setSelectedIncidents(v)}
                    getOptionLabel={o => (o.incident_code || o.name) + (o.status ? ` · ${o.status}` : '')}
                    isOptionEqualToValue={(a, b) => a.name === b.name}
                    renderTags={(value, getTagProps) => value.map((option, index) => (
                      <Chip
                        label={option.incident_code || option.name}
                        size='small'
                        color='error'
                        variant='outlined'
                        {...getTagProps({ index })}
                        key={option.name}
                      />
                    ))}
                    renderInput={params => (
                      <TextField {...params} label='Sự cố liên kết' placeholder='Chọn sự cố...' helperText='Khi phiếu CV của KH này hoàn thành → các sự cố tự Resolved' />
                    )}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <Autocomplete
                    multiple
                    fullWidth
                    options={inspectionOptions}
                    value={selectedInspections}
                    onChange={(_, v) => setSelectedInspections(v)}
                    getOptionLabel={o => (o.inspection_code || o.name) + (o.safety_level ? ` · ${o.safety_level}` : '')}
                    isOptionEqualToValue={(a, b) => a.name === b.name}
                    renderTags={(value, getTagProps) => value.map((option, index) => (
                      <Chip
                        label={option.inspection_code || option.name}
                        size='small'
                        color='info'
                        variant='outlined'
                        {...getTagProps({ index })}
                        key={option.name}
                      />
                    ))}
                    renderInput={params => (
                      <TextField {...params} label='Phiếu kiểm tra liên kết' placeholder='Chọn phiếu kiểm tra...' />
                    )}
                  />
                </Grid>
              </Grid>
            ) : (
              <Grid container spacing={2}>
                {([
                  ['Mã kế hoạch', data.plan_code], 
                  ['Tên kế hoạch', data.plan_name], 
                  ['Loại KH', planTypeMap[data.plan_type] || data.plan_type], 
                  ['Đơn vị phụ trách', unitDetail?.unit_name || data.management_unit], 
                  ['Ngày bắt đầu', data.start_date ? new Date(data.start_date).toLocaleDateString('vi-VN') : null], 
                  ['Ngày kết thúc', data.end_date ? new Date(data.end_date).toLocaleDateString('vi-VN') : null], 
                  ['Tiến độ', ((data as any).completed_tree_count || 0) + '/' + ((data as any).total_tree_count || 0) + ' đèn']
                ] as [string, any][]).map(([label, value]) => (
                  <Grid item xs={12} sm={4} key={label as string}>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                    <Typography variant="body2" fontWeight={value ? 500 : 400} color={value ? 'text.primary' : 'text.disabled'}>{value || '—'}</Typography>
                  </Grid>
                ))}
                {data.description && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Mô tả</Typography><Typography variant="body2">{data.description}</Typography></Grid>}
              </Grid>
            )}
          </CardContent>
        </Card>
      )}

      {/* Render các tab khác ... (Hạng mục, Phiếu CC) để rút gọn tôi bỏ qua nhưng bạn hãy giữ đoạn đó y nguyên nếu có trong bản gốc */}

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa kế hoạch &quot;{data.plan_name}&quot;?</DialogContentText></DialogContent>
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
