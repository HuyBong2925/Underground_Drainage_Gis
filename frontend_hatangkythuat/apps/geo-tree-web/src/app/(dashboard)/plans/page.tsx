'use client';
import React, { useState, useEffect, useCallback } from 'react';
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
import Chip from '@mui/material/Chip';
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
import { useRouter } from 'next/navigation';
import { planApi } from '@/lib/services/greenTreeApi';
import { PLAN_STATUS_OPTIONS } from '@/utils/greenTreeOptions';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreePlan } from '@/models/greenTree';

import Collapse from '@mui/material/Collapse';
import Tooltip from '@mui/material/Tooltip';

export default function PlanPage() {
  const router = useRouter();
  const planTypeMap = useCategoryMap('Plan Type', 'plan_type_name');
  const priorityLevelMap = useCategoryMap('Priority Level', 'priority_level_name');
  const [data, setData] = useState<GreenTreePlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<GreenTreePlan | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [showFilters, setShowFilters] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await planApi.list({ fields: ['name', 'plan_code', 'plan_name', 'plan_type', 'plan_status', 'priority_level', 'start_date', 'end_date', 'total_tree_count', 'completed_tree_count'], order_by: 'modified desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item => {
    const matchSearch = !search || 
      item.plan_code?.toLowerCase().includes(search.toLowerCase()) || 
      item.plan_name?.toLowerCase().includes(search.toLowerCase());

    const matchStatus = !statusFilter || item.plan_status === statusFilter;
    const matchType = !typeFilter || item.plan_type === typeFilter;
    const matchPriority = !priorityFilter || item.priority_level === priorityFilter;

    return matchSearch && matchStatus && matchType && matchPriority;
  });

  const hasActiveFilters = search || statusFilter || typeFilter || priorityFilter;

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setTypeFilter('');
    setPriorityFilter('');
    setPage(0);
  };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await planApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const [approveItem, setApproveItem] = useState<GreenTreePlan | null>(null);
  const [approving, setApproving] = useState(false);

  const handleApprove = (plan: GreenTreePlan) => setApproveItem(plan);

  const confirmApprove = async () => {
    if (!approveItem?.name) return;
    setApproving(true);
    try {
      await planApi.approve(approveItem.name);
      setToast({ open: true, message: 'Duyệt kế hoạch thành công', severity: 'success' });
      setApproveItem(null);
      fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setApproving(false); }
  };

  return (
    <div>
      <Box display='flex' alignItems='center' justifyContent='space-between' mb={3}>
        <Typography variant='h4' fontWeight='600'>Kế hoạch chăm sóc cây xanh</Typography>
        <Box display='flex' gap={1}>
          <Tooltip title="Ẩn/Hiện bộ lọc">
            <IconButton onClick={() => setShowFilters(!showFilters)} color={hasActiveFilters ? "primary" : "default"}>
              <i className="ri-filter-3-line" />
            </IconButton>
          </Tooltip>
          <Button variant='contained' startIcon={<i className='ri-add-line' />} onClick={() => router.push('/plans/create')}>
            Tạo kế hoạch
          </Button>
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card sx={{ mb: 3, pt: 1, pb: 1, backgroundColor: 'background.paper', boxShadow: 1 }}>
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={4}>
                <TextField 
                  fullWidth  label='Tìm kiếm theo mã, tên kế hoạch...'
                  value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} 
                  InputProps={{
                    startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <CategorySelect doctype="Plan Type" labelField="plan_type_name" label="Loại kế hoạch" value={typeFilter} onChange={v => { setTypeFilter(v); setPage(0); }} />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <CategorySelect doctype="Priority Level" labelField="priority_level_name" label="Ưu tiên" value={priorityFilter} onChange={v => { setPriorityFilter(v); setPage(0); }} />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Trạng thái</InputLabel>
                  <Select value={statusFilter} label='Trạng thái' onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {PLAN_STATUS_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2} display="flex" alignItems="center">
                {hasActiveFilters && (
                  <Tooltip title="Xóa bộ lọc">
                    <IconButton color="error" onClick={clearFilters}>
                      <i className="ri-filter-off-line" />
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
                  <TableCell><strong>Mã KH</strong></TableCell>
                  <TableCell><strong>Tên kế hoạch</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                  <TableCell align='center'><strong>Ưu tiên</strong></TableCell>
                  <TableCell><strong>Bắt đầu</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align='center' sx={{ py: 6, color: 'text.secondary' }}>Chưa có kế hoạch nào.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.plan_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/plans/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{row.plan_code}</TableCell>
                    <TableCell>{row.plan_name}</TableCell>
                    <TableCell>{row.plan_type ? (planTypeMap[row.plan_type] || row.plan_type) : '—'}</TableCell>
                    <TableCell align='center'>
                      {(() => { const opt = PLAN_STATUS_OPTIONS.find(o => o.value === row.plan_status); return opt ? <Chip size='small' label={opt.label} color={opt.color} /> : '—'; })()}
                    </TableCell>
                    <TableCell align='center'>
                      {row.priority_level ? <Chip size='small' label={priorityLevelMap[row.priority_level] || row.priority_level} /> : '—'}
                    </TableCell>
                    <TableCell>{row.start_date ? new Date(row.start_date).toLocaleDateString('vi-VN') : '—'}</TableCell>
                    <TableCell align='center' onClick={e => e.stopPropagation()}>
                      {row.plan_status === 'Pending Approval' && (
                        <Tooltip title="Duyệt kế hoạch">
                          <IconButton size='small' color='success' onClick={() => handleApprove(row)}>
                            <i className='ri-checkbox-circle-line' />
                          </IconButton>
                        </Tooltip>
                      )}
                      <IconButton size='small' color='primary' onClick={() => router.push('/plans/' + encodeURIComponent(row.name || ''))}><i className='ri-edit-line' /></IconButton>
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa kế hoạch &quot;{deleteItem?.plan_name}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteItem(null)}>Hủy</Button>
          <Button variant='contained' color='error' onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!approveItem} onClose={() => setApproveItem(null)}>
        <DialogTitle>Xác nhận duyệt</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn duyệt kế hoạch &quot;{approveItem?.plan_name}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setApproveItem(null)}>Hủy</Button>
          <Button variant='contained' color='success' onClick={confirmApprove} disabled={approving}>{approving ? 'Đang duyệt...' : 'Duyệt'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant='filled'>{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
