'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TablePagination from '@mui/material/TablePagination';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Chip from '@mui/material/Chip';
import Slider from '@mui/material/Slider';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { workOrderApi, workLogApi, acceptanceApi, unitApi, userApi } from '@/lib/services/greenTreeApi';
import { myTasksApi } from '@/lib/services/myTasksApi';
import { useUser } from '@/lib/store/UserContext';
import { WORK_ORDER_STATUS_OPTIONS, WORK_TYPE_OPTIONS, ASSET_PRIORITY_OPTIONS, ACCEPTANCE_RESULT_OPTIONS } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeWorkOrder } from '@/models/greenTree';
import type { GreenTreeWorkLog } from '@/models/green-tree-work-log';
import type { GreenTreeAcceptance } from '@/models/green-tree-acceptance';
import type { Unit } from '@/models/unit';

export default function WorkOrderPage() {
  const router = useRouter();
  const { hasPerm } = useUser();
  // Full-management perms = ai có quyền tạo/xóa Work Order
  const canManage = hasPerm('work_orders:assign') || hasPerm('work_orders:view');
  const workActionTypeMap = useCategoryMap('Streetlight Work Action Type', 'action_type_name');
  const priorityLevelMap = useCategoryMap('Priority Level Light', 'priority_level_name');
  const [data, setData] = useState<GreenTreeWorkOrder[]>([]);
  const [canViewAll, setCanViewAll] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [workTypeFilter, setWorkTypeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<GreenTreeWorkOrder | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Work log add dialog
  const [workLogTarget, setWorkLogTarget] = useState<GreenTreeWorkOrder | null>(null);
  const [workLogValues, setWorkLogValues] = useState<Partial<GreenTreeWorkLog>>({});
  const [workLogSaving, setWorkLogSaving] = useState(false);

  // Acceptance add dialog
  const [acceptanceTarget, setAcceptanceTarget] = useState<GreenTreeWorkOrder | null>(null);
  const [acceptanceValues, setAcceptanceValues] = useState<Partial<GreenTreeAcceptance>>({});
  const [acceptanceSaving, setAcceptanceSaving] = useState(false);

  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [unitOptions, setUnitOptions] = useState<Unit[]>([]);
  const [unitLoading, setUnitLoading] = useState(false);
  const fetchUnits = useCallback(async () => {
    setUnitLoading(true);
    try {
      const result = await unitApi.list({
        limit_start: 0,
        limit_page_length: 200,
        fields: ['name', 'unit_name'],
      });
      setUnitOptions(result);
    } finally {
      setUnitLoading(false);
    }
  }, []);

  const [userOptions, setUserOptions] = useState<{ name: string; full_name: string }[]>([]);
  const fetchUsers = useCallback(async () => {
    try {
      const result = await userApi.list({
        limit_page_length: 200,
        fields: ['name', 'full_name'],
        filters: { enabled: 1 },
      });
      setUserOptions(result);
    } catch (err) { console.error('Lỗi tải users:', err); }
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Dùng endpoint permission-aware: admin → toàn bộ; user thường → chỉ WO của mình
      const res = await myTasksApi.listVisible({ limit: 200 });
      setData((res.data || []) as unknown as GreenTreeWorkOrder[]);
      setCanViewAll(!!res.can_view_all);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => { fetchUnits(); }, [fetchUnits]);
  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const unitFilterOptions = useMemo(() => {
    const fromApi = unitOptions.map(unit => ({ value: unit.name || '', label: unit.unit_name || unit.name || '' }));
    const existing = new Set(fromApi.map(item => item.value));
    const fromData = data
      .map(item => item.assigned_unit)
      .filter((value): value is string => !!value && !existing.has(value))
      .map(value => ({ value, label: value }));

    return [...fromApi, ...fromData].filter(item => item.value);
  }, [data, unitOptions]);

  const filteredData = data.filter(item => {
    const matchSearch = !search ||
      item.work_order_code?.toLowerCase().includes(search.toLowerCase()) ||
      item.plan?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || item.status === statusFilter;
    const matchUnit = !unitFilter || item.assigned_unit === unitFilter;
    const matchWorkType = !workTypeFilter || item.work_type === workTypeFilter;
    const matchPriority = !priorityFilter || item.priority_level === priorityFilter;
    return matchSearch && matchStatus && matchUnit && matchWorkType && matchPriority;
  });

  const hasActiveFilters = !!(search || statusFilter || unitFilter || workTypeFilter || priorityFilter);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setUnitFilter('');
    setWorkTypeFilter('');
    setPriorityFilter('');
    setPage(0);
  };

  const [cascadeInfo, setCascadeInfo] = useState<any>(null);

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      // Bước 1: gọi với force=0 để xem có record liên kết không
      const probe = await myTasksApi.deleteCascade(deleteItem.name, 0);
      if (probe.needs_confirmation && probe.linked) {
        // Có liên kết → hiển thị confirmation dialog
        setCascadeInfo(probe.linked);
        setDeleting(false);
        return;
      }
      // Không có liên kết → thử xóa thẳng qua standard API
      try {
        await workOrderApi.delete(deleteItem.name);
      } catch {
        // Nếu vẫn fail, gọi cascade force
        await myTasksApi.deleteCascade(deleteItem.name, 1);
      }
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const handleForceDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      const res = await myTasksApi.deleteCascade(deleteItem.name, 1);
      const d = res.deleted;
      setToast({
        open: true,
        message: d
          ? `Đã xóa phiếu CV + ${d.work_logs} nhật ký + ${d.acceptances} biên bản. Bỏ liên kết ${d.incidents_unlinked} sự cố.`
          : 'Xóa thành công',
        severity: 'success',
      });
      setDeleteItem(null);
      setCascadeInfo(null);
      fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const openWorkLogDialog = (row: GreenTreeWorkOrder) => {
    setWorkLogTarget(row);
    setWorkLogValues({ work_order: row.name, progress_percent: 0 });
  };

  const handleAddWorkLog = async () => {
    if (!workLogTarget) return;
    setWorkLogSaving(true);
    try {
      await workLogApi.create({ ...workLogValues, work_order: workLogTarget.name,work_log_code: `WL-${Date.now()}`});
      setToast({ open: true, message: 'Thêm nhật ký thi công thành công', severity: 'success' });
      setWorkLogTarget(null);
      setWorkLogValues({});
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setWorkLogSaving(false); }
  };

  const openAcceptanceDialog = (row: GreenTreeWorkOrder) => {
    setAcceptanceTarget(row);
    setAcceptanceValues({ work_order: row.name, rework_required: false, close_work_order: false });
  };

  const handleAddAcceptance = async () => {
    if (!acceptanceTarget) return;
    setAcceptanceSaving(true);
    try {
      await acceptanceApi.create({ ...acceptanceValues, work_order: acceptanceTarget.name, acceptance_code: `AC-${Date.now()}` });
      setToast({ open: true, message: 'Thêm biên bản nghiệm thu thành công', severity: 'success' });
      setAcceptanceTarget(null);
      setAcceptanceValues({});
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setAcceptanceSaving(false); }
  };

  return (
    <div>
      <Box className='flex items-center justify-between mbe-6'>
        <Box>
          <Typography variant='h4' className='font-semibold'>Phiếu công việc</Typography>
          {!canViewAll && (
            <Typography variant='caption' color='text.secondary' display='block'>
              Hiển thị các phiếu công việc của bạn (theo quyền hiện tại)
            </Typography>
          )}
        </Box>
        <Box display='flex' gap={1}>
          <Tooltip title='Ẩn/Hiện bộ lọc'>
            <IconButton onClick={() => setShowFilters(!showFilters)} color={hasActiveFilters ? 'primary' : 'default'}>
              <i className='ri-filter-3-line' />
            </IconButton>
          </Tooltip>
          {hasPerm('work_orders:assign') && (
            <Button variant='contained' startIcon={<i className='ri-add-line' />} onClick={() => router.push('/work-orders/create')}>Tạo phiếu công việc</Button>
          )}
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card className='mbe-4'>
          <CardContent>
            <Grid container spacing={2} alignItems='center'>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                   
                  label='Tìm kiếm theo mã phiếu, kế hoạch...'
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(0); }}
                  InputProps={{
                    startAdornment: <InputAdornment position='start'><i className='ri-search-line' /></InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Trạng thái</InputLabel>
                  <Select value={statusFilter} label='Trạng thái' onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {WORK_ORDER_STATUS_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth disabled={unitLoading}>
                  <InputLabel>Đơn vị</InputLabel>
                  <Select value={unitFilter} label='Đơn vị' onChange={e => { setUnitFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {unitFilterOptions.map(unit => (
                      <MenuItem key={unit.value} value={unit.value}>{unit.label}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Loại công việc</InputLabel>
                  <Select value={workTypeFilter} label='Loại công việc' onChange={e => { setWorkTypeFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {WORK_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Ưu tiên</InputLabel>
                  <Select value={priorityFilter} label='Ưu tiên' onChange={e => { setPriorityFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {ASSET_PRIORITY_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={1} display='flex' alignItems='center' justifyContent='center'>
                {hasActiveFilters && (
                  <Tooltip title='Xóa bộ lọc'>
                    <IconButton color='error' onClick={clearFilters}>
                      <i className='ri-filter-off-line' />
                    </IconButton>
                  </Tooltip>
                )}
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Collapse>

      {error && <Alert severity='error' className='mbe-4'>{error}</Alert>}

      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small'>
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell><strong>Mã phiếu</strong></TableCell>
                  <TableCell><strong>Kế hoạch</strong></TableCell>
                  <TableCell><strong>Loại CV</strong></TableCell>
                  <TableCell><strong>Đơn vị</strong></TableCell>
                  <TableCell><strong>Người TH</strong></TableCell>
                  <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                  <TableCell align='center'><strong>Ưu tiên</strong></TableCell>
                  <TableCell><strong>Ngày PH</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 9 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={9} align='center' sx={{ py: 6, color: 'text.secondary' }}>📄 Chưa có phiếu công việc nào.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.work_order_code} hover>
                    <TableCell>{row.work_order_code}</TableCell>
                    <TableCell>{row.plan_name || row.plan || '—'}</TableCell>
                    <TableCell>{row.work_type ? (WORK_TYPE_OPTIONS.find(o => o.value === row.work_type)?.label || row.work_type) : '—'}</TableCell>
                    <TableCell>{row.assigned_unit || '—'}</TableCell>
                    <TableCell>{row.assigned_person || '—'}</TableCell>
                    <TableCell align='center'>
                      {(() => { const opt = WORK_ORDER_STATUS_OPTIONS.find(o => o.value === row.status); return opt ? <Chip size='small' label={opt.label} color={opt.color} /> : '—'; })()}
                    </TableCell>
                    <TableCell align='center'>
                      {row.priority_level ? <Chip size='small' label={ASSET_PRIORITY_OPTIONS.find(o => o.value === row.priority_level)?.label || row.priority_level} /> : '—'}
                    </TableCell>
                    <TableCell>{row.issue_date ? new Date(row.issue_date).toLocaleDateString('vi-VN') : '—'}</TableCell>
                    <TableCell align='center'>
                      <Tooltip title='Xem chi tiết'>
                        <IconButton
                          size='small'
                          color='info'
                          onClick={() => router.push(canViewAll ? `/work-orders/${encodeURIComponent(row.name || '')}` : `/my-tasks`)}
                        >
                          <i className='ri-eye-line' />
                        </IconButton>
                      </Tooltip>
                      {(canManage || row.assigned_person === undefined) && (
                        <Tooltip title='Thêm nhật ký thi công'>
                          <IconButton size='small' color='success' onClick={() => openWorkLogDialog(row)}>
                            <i className='ri-file-list-line' />
                          </IconButton>
                        </Tooltip>
                      )}
                      {hasPerm('acceptances:create') && (
                        <Tooltip title='Thêm biên bản nghiệm thu'>
                          <IconButton size='small' color='secondary' onClick={() => openAcceptanceDialog(row)}>
                            <i className='ri-file-check-line' />
                          </IconButton>
                        </Tooltip>
                      )}
                      {hasPerm('work_orders:assign') && (
                        <Tooltip title='Chỉnh sửa'>
                          <IconButton size='small' color='primary' onClick={() => router.push('/work-orders/' + encodeURIComponent(row.name || '') + '?mode=edit')}>
                            <i className='ri-edit-line' />
                          </IconButton>
                        </Tooltip>
                      )}
                      {hasPerm('work_orders:assign') && (
                        <Tooltip title='Xóa'>
                          <IconButton size='small' color='error' onClick={() => setDeleteItem(row)}>
                            <i className='ri-delete-bin-line' />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={filteredData.length}
            page={page}
            onPageChange={(_, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={e => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[10, 20, 50, 100]}
            labelRowsPerPage="Hiển thị:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </CardContent>
      </Card>

      {/* Delete Dialog */}
      <Dialog open={!!deleteItem} onClose={() => { setDeleteItem(null); setCascadeInfo(null); }} maxWidth='sm' fullWidth>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          {!cascadeInfo ? (
            <DialogContentText>Bạn có chắc muốn xóa phiếu công việc &quot;{deleteItem?.work_order_code}&quot;?</DialogContentText>
          ) : (
            <Box>
              <Alert severity='warning' sx={{ mb: 2 }}>
                Phiếu công việc <strong>{deleteItem?.work_order_code}</strong> đang được liên kết với các dữ liệu sau:
              </Alert>
              <Box component='ul' sx={{ pl: 2, m: 0 }}>
                {cascadeInfo.incidents?.length > 0 && (
                  <li>
                    <strong>{cascadeInfo.incidents.length} sự cố</strong>: {cascadeInfo.incidents.map((i: any) => i.incident_code || i.name).join(', ')}
                    <Typography variant='caption' display='block' color='text.secondary'>→ Sẽ được BỎ liên kết (sự cố vẫn còn)</Typography>
                  </li>
                )}
                {cascadeInfo.work_logs_count > 0 && (
                  <li>
                    <strong>{cascadeInfo.work_logs_count} nhật ký thi công</strong>
                    <Typography variant='caption' display='block' color='text.secondary'>→ Sẽ bị XÓA cùng</Typography>
                  </li>
                )}
                {cascadeInfo.acceptances?.length > 0 && (
                  <li>
                    <strong>{cascadeInfo.acceptances.length} biên bản nghiệm thu</strong>: {cascadeInfo.acceptances.map((a: any) => a.acceptance_code || a.name).join(', ')}
                    <Typography variant='caption' display='block' color='text.secondary'>→ Sẽ bị XÓA cùng</Typography>
                  </li>
                )}
              </Box>
              <DialogContentText sx={{ mt: 2 }}>Bạn có chắc muốn xóa tất cả?</DialogContentText>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setDeleteItem(null); setCascadeInfo(null); }}>Hủy</Button>
          {!cascadeInfo ? (
            <Button variant='contained' color='error' onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button>
          ) : (
            <Button variant='contained' color='error' onClick={handleForceDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Vẫn xóa (cascade)'}</Button>
          )}
        </DialogActions>
      </Dialog>

      {/* Add Work Log Dialog */}
      <Dialog open={!!workLogTarget} onClose={() => setWorkLogTarget(null)} maxWidth='sm' fullWidth>
        <DialogTitle>Thêm nhật ký thi công – {workLogTarget?.work_order_code}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label='Ngày giờ ghi' type='datetime-local'
                value={workLogValues.log_datetime || ''}
                onChange={e => setWorkLogValues(p => ({ ...p, log_datetime: e.target.value }))}
                InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <CategorySelect doctype="Streetlight Work Action Type" labelField="action_type_name" label="Loại hành động" value={workLogValues.action_type || ''} onChange={v => setWorkLogValues(p => ({ ...p, action_type: v as any }))} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Người thực hiện</InputLabel>
                <Select value={workLogValues.executor_name || ''} label='Người thực hiện'
                  onChange={e => setWorkLogValues(p => ({ ...p, executor_name: e.target.value }))}>
                  <MenuItem value=''><em>-- Chọn --</em></MenuItem>
                  {userOptions.map(u => <MenuItem key={u.name} value={u.full_name}>{u.full_name}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth   label='Tổ/Đội thực hiện' value={workLogValues.execution_team || ''}
                onChange={e => setWorkLogValues(p => ({ ...p, execution_team: e.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth   multiline rows={2} label='Kết quả công việc'
                value={workLogValues.work_result || ''}
                onChange={e => setWorkLogValues(p => ({ ...p, work_result: e.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <Typography variant='caption' color='text.secondary'>Tiến độ: {workLogValues.progress_percent ?? 0}%</Typography>
              <Slider value={workLogValues.progress_percent ?? 0} min={0} max={100} step={5}
                onChange={(_, v) => setWorkLogValues(p => ({ ...p, progress_percent: v as number }))}
                marks valueLabelDisplay='auto' />
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth   multiline rows={2} label='Vấn đề phát sinh'
                value={workLogValues.issue_found || ''}
                onChange={e => setWorkLogValues(p => ({ ...p, issue_found: e.target.value }))} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWorkLogTarget(null)}>Hủy</Button>
          <Button variant='contained' onClick={handleAddWorkLog}
            disabled={workLogSaving}>
            {workLogSaving ? 'Đang lưu...' : 'Lưu nhật ký'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Acceptance Dialog */}
      <Dialog open={!!acceptanceTarget} onClose={() => setAcceptanceTarget(null)} maxWidth='sm' fullWidth>
        <DialogTitle>Thêm biên bản nghiệm thu – {acceptanceTarget?.work_order_code}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label='Ngày nghiệm thu' type='date'
                value={acceptanceValues.acceptance_date || ''}
                onChange={e => setAcceptanceValues(p => ({ ...p, acceptance_date: e.target.value }))}
                InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel>Người nghiệm thu</InputLabel>
                <Select value={acceptanceValues.accepted_by || ''} label='Người nghiệm thu'
                  onChange={e => setAcceptanceValues(p => ({ ...p, accepted_by: e.target.value }))}>
                  <MenuItem value=''><em>-- Chọn --</em></MenuItem>
                  {userOptions.map(u => <MenuItem key={u.name} value={u.full_name}>{u.full_name}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth disabled={unitLoading}>
                <InputLabel>Đơn vị nghiệm thu</InputLabel>
                <Select value={acceptanceValues.acceptance_unit || ''} label='Đơn vị nghiệm thu'
                  onChange={e => setAcceptanceValues(p => ({ ...p, acceptance_unit: e.target.value }))}>
                  <MenuItem value=''><em>-- Chọn --</em></MenuItem>
                  {unitOptions.map(u => <MenuItem key={u.name} value={u.name}>{u.unit_name || u.name}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth select label='Kết quả *' value={acceptanceValues.acceptance_result || ''}
                onChange={e => setAcceptanceValues(p => ({ ...p, acceptance_result: e.target.value as any }))}>
                {ACCEPTANCE_RESULT_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField fullWidth   multiline rows={2} label='Ghi chú nghiệm thu'
                value={acceptanceValues.acceptance_note || ''}
                onChange={e => setAcceptanceValues(p => ({ ...p, acceptance_note: e.target.value }))} />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={<Checkbox checked={!!acceptanceValues.rework_required}
                  onChange={e => setAcceptanceValues(p => ({ ...p, rework_required: e.target.checked }))} />}
                label='Yêu cầu làm lại' />
              <FormControlLabel
                control={<Checkbox checked={!!acceptanceValues.close_work_order}
                  onChange={e => setAcceptanceValues(p => ({ ...p, close_work_order: e.target.checked }))} />}
                label='Đóng phiếu công việc' />
            </Grid>
            {acceptanceValues.rework_required && (
              <Grid item xs={12}>
                <TextField fullWidth   multiline rows={2} label='Ghi chú làm lại'
                  value={acceptanceValues.rework_note || ''}
                  onChange={e => setAcceptanceValues(p => ({ ...p, rework_note: e.target.value }))} />
              </Grid>
            )}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAcceptanceTarget(null)}>Hủy</Button>
          <Button variant='contained' onClick={handleAddAcceptance}
            disabled={acceptanceSaving || !acceptanceValues.acceptance_result}>
            {acceptanceSaving ? 'Đang lưu...' : 'Lưu nghiệm thu'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant='filled'>{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
