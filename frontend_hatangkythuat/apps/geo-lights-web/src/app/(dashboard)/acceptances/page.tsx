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
import Tooltip from '@mui/material/Tooltip';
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
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { acceptanceApi } from '@/lib/services/greenTreeApi';
import { ACCEPTANCE_RESULT_OPTIONS, getOptionLabel } from '@/utils/streetlightOptions';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeAcceptance } from '@/models/greenTree';

export default function AcceptancePage() {
  const router = useRouter();
  const acceptanceResultMap = useCategoryMap('Acceptance Result Light', 'result_name');
  const [data, setData] = useState<GreenTreeAcceptance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<GreenTreeAcceptance | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await acceptanceApi.list({ fields: ['name', 'acceptance_code', 'work_order', 'acceptance_date', 'accepted_by', 'acceptance_result', 'rework_required'], order_by: 'acceptance_date desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item =>
    (!search || item.acceptance_code?.toLowerCase().includes(search.toLowerCase()) || item.work_order?.toLowerCase().includes(search.toLowerCase()) || item.accepted_by?.toLowerCase().includes(search.toLowerCase())) &&
    (!resultFilter || item.acceptance_result === resultFilter)
  );

  const hasActiveFilters = !!(search || resultFilter);

  const clearFilters = () => {
    setSearch('');
    setResultFilter('');
    setPage(0);
  };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await acceptanceApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box className='flex items-center justify-between mbe-6'>
        <Typography variant='h4' className='font-semibold'>Biên bản nghiệm thu</Typography>
        <Box display='flex' gap={1}>
          <Tooltip title='Ẩn/Hiện bộ lọc'>
            <IconButton onClick={() => setShowFilters(!showFilters)} color={hasActiveFilters ? 'primary' : 'default'}>
              <i className='ri-filter-3-line' />
            </IconButton>
          </Tooltip>
          <Button variant='contained' startIcon={<i className='ri-add-line' />} onClick={() => router.push('/acceptances/create')}>Thêm biên bản</Button>
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card className='mbe-4'>
          <CardContent>
            <Grid container spacing={2} alignItems='center'>
              <Grid item xs={12} sm={6} md={8}>
                <TextField
                  fullWidth
                   
                  label='Tìm kiếm theo mã, phiếu CV, người nghiệm thu'
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(0); }}
                  InputProps={{
                    startAdornment: <InputAdornment position='start'><i className='ri-search-line' /></InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Kết quả</InputLabel>
                  <Select value={resultFilter} label='Kết quả' onChange={e => { setResultFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {ACCEPTANCE_RESULT_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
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
                  <TableCell><strong>Mã NT</strong></TableCell>
                  <TableCell><strong>Phiếu CV</strong></TableCell>
                  <TableCell><strong>Ngày NT</strong></TableCell>
                  <TableCell><strong>Người NT</strong></TableCell>
                  <TableCell align='center'><strong>Kết quả</strong></TableCell>
                  <TableCell align='center'><strong>Làm lại</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align='center' sx={{ py: 6, color: 'text.secondary' }}>📋 Chưa có biên bản nghiệm thu nào.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.acceptance_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/acceptances/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{row.acceptance_code}</TableCell>
                    <TableCell>{row.work_order || '—'}</TableCell>
                    <TableCell>{row.acceptance_date ? new Date(row.acceptance_date).toLocaleDateString('vi-VN') : '—'}</TableCell>
                    <TableCell>{row.accepted_by || '—'}</TableCell>
                    <TableCell align='center'>
                      {row.acceptance_result ? <Chip size='small' label={getOptionLabel(ACCEPTANCE_RESULT_OPTIONS, row.acceptance_result)} /> : '—'}
                    </TableCell>
                    <TableCell align='center'>
                      <Chip size='small' label={row.rework_required ? 'Cần làm lại' : 'Không'} color={row.rework_required ? 'warning' : 'default'} />
                    </TableCell>
                    <TableCell align='center' onClick={e => e.stopPropagation()}>
                      <IconButton size='small' color='primary' onClick={() => router.push('/acceptances/' + encodeURIComponent(row.name || ''))}><i className='ri-edit-line' /></IconButton>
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa biên bản nghiệm thu &quot;{deleteItem?.acceptance_code}&quot;?</DialogContentText></DialogContent>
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
