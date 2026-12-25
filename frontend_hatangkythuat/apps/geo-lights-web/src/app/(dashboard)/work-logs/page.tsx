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
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import LinearProgress from '@mui/material/LinearProgress';
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { workLogApi, workOrderApi, unitApi } from '@/lib/services/greenTreeApi';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeWorkLog } from '@/models/greenTree';
import type { GreenTreeWorkOrder } from '@/models/green-tree-work-order';
import type { Unit } from '@/models/unit';

export default function WorkLogPage() {
  const router = useRouter();
  const workActionTypeMap = useCategoryMap('Work Action Type Light', 'action_type_name');
  const [data, setData] = useState<GreenTreeWorkLog[]>([]);
  const [workOrderMap, setWorkOrderMap] = useState<Record<string, GreenTreeWorkOrder>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<GreenTreeWorkLog | null>(null);
  const [deleting, setDeleting] = useState(false);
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

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await workLogApi.list({ fields: ['name', 'work_log_code', 'work_order', 'log_datetime', 'executor_name', 'action_type', 'work_result', 'progress_percent'], order_by: 'log_datetime desc', limit_page_length: 100 });
      setData(result);

      const workOrderNames = Array.from(new Set(result.map(item => item.work_order).filter((v): v is string => !!v)));
      const workOrders = await Promise.all(workOrderNames.map(name => workOrderApi.get(name).catch(() => null)));
      const nextOrderMap: Record<string, GreenTreeWorkOrder> = {};
      workOrders.forEach(order => {
        if (!order?.name) return;
        nextOrderMap[order.name] = order;
      });
      setWorkOrderMap(nextOrderMap);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => { fetchUnits(); }, [fetchUnits]);

  const unitFilterOptions = useMemo(() => {
    const fromApi = unitOptions.map(unit => ({ value: unit.name || '', label: unit.unit_name || unit.name || '' }));
    const existing = new Set(fromApi.map(item => item.value));
    const fromData = Object.values(workOrderMap)
      .map(order => order.assigned_unit)
      .filter((value): value is string => !!value && !existing.has(value))
      .map(value => ({ value, label: value }));

    return [...fromApi, ...fromData].filter(item => item.value);
  }, [unitOptions, workOrderMap]);

  const resultFilterOptions = useMemo(() => {
    return Array.from(new Set(
      data
        .map(item => item.work_result?.trim())
        .filter((value): value is string => !!value),
    ));
  }, [data]);

  const filteredData = data.filter(item => {
    const linkedWorkOrder = item.work_order ? workOrderMap[item.work_order] : undefined;
    const matchSearch = !search || item.work_log_code?.toLowerCase().includes(search.toLowerCase()) || item.executor_name?.toLowerCase().includes(search.toLowerCase()) || item.work_order?.toLowerCase().includes(search.toLowerCase());
    const matchAction = !actionFilter || item.action_type === actionFilter;
    const matchUnit = !unitFilter || linkedWorkOrder?.assigned_unit === unitFilter;
    const matchResult = !resultFilter || item.work_result === resultFilter;
    return matchSearch && matchAction && matchUnit && matchResult;
  });

  const hasActiveFilters = !!(search || actionFilter || unitFilter || resultFilter);

  const clearFilters = () => {
    setSearch('');
    setActionFilter('');
    setUnitFilter('');
    setResultFilter('');
    setPage(0);
  };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await workLogApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box className='flex items-center justify-between mbe-6'>
        <Typography variant='h4' className='font-semibold'>Nhật ký thi công</Typography>
        <Box display='flex' gap={1}>
          <Tooltip title='Ẩn/Hiện bộ lọc'>
            <IconButton onClick={() => setShowFilters(!showFilters)} color={hasActiveFilters ? 'primary' : 'default'}>
              <i className='ri-filter-3-line' />
            </IconButton>
          </Tooltip>
          <Button variant='contained' startIcon={<i className='ri-add-line' />} onClick={() => router.push('/work-logs/create')}>Thêm nhật ký</Button>
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card className='mbe-4'>
          <CardContent>
            <Grid container spacing={2} alignItems='center'>
              <Grid item xs={12} sm={6} md={4}>
                <TextField
                  fullWidth
                   
                  label='Tìm kiếm theo mã, phiếu CV, người thực hiện'
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(0); }}
                  InputProps={{
                    startAdornment: <InputAdornment position='start'><i className='ri-search-line' /></InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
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
                <CategorySelect doctype="Work Action Type Light" labelField="action_type_name" label="Loại hành động" value={actionFilter} onChange={v => { setActionFilter(v); setPage(0); }} />
              </Grid>
              {/* <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Kết quả</InputLabel>
                  <Select value={resultFilter} label='Kết quả' onChange={e => { setResultFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {resultFilterOptions.map(result => (
                      <MenuItem key={result} value={result}>{result}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid> */}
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
                  <TableCell><strong>Mã NKT</strong></TableCell>
                  <TableCell><strong>Phiếu CV</strong></TableCell>
                  <TableCell><strong>Kế hoạch</strong></TableCell>
                  <TableCell><strong>Đơn vị</strong></TableCell>
                  <TableCell><strong>Ngày ghi</strong></TableCell>
                  <TableCell><strong>Loại hành động</strong></TableCell>
                  <TableCell><strong>Người thực hiện</strong></TableCell>
                  <TableCell><strong>Kết quả</strong></TableCell>
                  <TableCell align='center'><strong>Tiến độ</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 10 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={10} align='center' sx={{ py: 6, color: 'text.secondary' }}>🔧 Chưa có nhật ký thi công nào.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.work_log_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/work-logs/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{row.work_log_code}</TableCell>
                    <TableCell>{row.work_order || '—'}</TableCell>
                    <TableCell>{(row.work_order && workOrderMap[row.work_order]?.plan_name) || '—'}</TableCell>
                    <TableCell>{(row.work_order && workOrderMap[row.work_order]?.assigned_unit) || '—'}</TableCell>
                    <TableCell>{row.log_datetime ? new Date(row.log_datetime).toLocaleString('vi-VN') : '—'}</TableCell>
                    <TableCell>{row.action_type ? (workActionTypeMap[row.action_type] || row.action_type) : '—'}</TableCell>
                    <TableCell>{row.executor_name || '—'}</TableCell>
                    <TableCell sx={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.work_result || '—'}</TableCell>
                    <TableCell align='center' sx={{ minWidth: 100 }}>
                      {row.progress_percent != null ? (
                        <Box display='flex' alignItems='center' gap={1}>
                          <LinearProgress variant='determinate' value={row.progress_percent} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                          <Typography variant='caption'>{row.progress_percent}%</Typography>
                        </Box>
                      ) : '—'}
                    </TableCell>
                    <TableCell align='center' onClick={e => e.stopPropagation()}>
                      <IconButton size='small' color='primary' onClick={() => router.push('/work-logs/' + encodeURIComponent(row.name || ''))}><i className='ri-edit-line' /></IconButton>
                      <IconButton size='small' color='error' onClick={() => setDeleteItem(row)}><i className='ri-delete-bin-line' /></IconButton>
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

      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa nhật ký &quot;{deleteItem?.work_log_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteItem(null)}>Hủy</Button>
          <Button variant='contained' color='error' onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant='filled'>{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
