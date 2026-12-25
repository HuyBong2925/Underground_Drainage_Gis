'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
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
import { useRouter } from 'next/navigation';
import { speciesApi } from '@/lib/services/greenTreeApi';
import type { StreetlightType } from '@/models';

export default function StreetlightTypePage() {
  const router = useRouter();
  const [data, setData] = useState<StreetlightType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<StreetlightType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await speciesApi.list({
        fields: ['name', 'type_code', 'type_name', 'lighting_category', 'lamp_type', 'wattage', 'pole_height', 'is_active'],
        order_by: 'modified desc',
        limit_page_length: 100,
      });
      setData(result as unknown as StreetlightType[]);
    } catch (err: any) {
      setToast({ open: true, message: 'Lỗi tải dữ liệu: ' + err.message, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item =>
    !search ||
    (item as any).type_code?.toLowerCase().includes(search.toLowerCase()) ||
    (item as any).type_name?.toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await speciesApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: 'Lỗi: ' + err.message, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box className='flex items-center justify-between mbe-6'>
        <Typography variant='h4' className='font-semibold'>Danh mục loại thiết bị điện</Typography>
        <Button variant='contained' startIcon={<i className='ri-add-line' />} onClick={() => router.push('/types/create')}>Thêm loại đèn</Button>
      </Box>

      <Card className='mbe-4'>
        <CardContent>
          <Grid container spacing={3} alignItems='center'>
            <Grid item xs={12} sm={8}>
              <TextField fullWidth label='Tìm kiếm theo mã, tên loại đèn'
                value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Button variant='outlined' size='small' onClick={() => { setSearch(''); setPage(0); }}>
                Xóa bộ lọc
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {error && <Alert severity='error' className='mbe-4'>{error}</Alert>}
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small'>
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell><strong>Mã loại</strong></TableCell>
                  <TableCell><strong>Tên loại đèn</strong></TableCell>
                  <TableCell><strong>Danh mục chiếu sáng</strong></TableCell>
                  <TableCell align='center'><strong>Công suất (W)</strong></TableCell>
                  <TableCell align='center'><strong>Chiều cao cột (m)</strong></TableCell>
                  <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align='center' sx={{ py: 6, color: 'text.secondary' }}>💡 Chưa có loại đèn nào. Nhấn &quot;Thêm loại đèn&quot; để bắt đầu.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || (row as any).type_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/types/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{(row as any).type_code}</TableCell>
                    <TableCell>{(row as any).type_name}</TableCell>
                    <TableCell>{(row as any).lighting_category || (row as any).lamp_type || '—'}</TableCell>
                    <TableCell align='center'>{(row as any).wattage ?? '—'}</TableCell>
                    <TableCell align='center'>{(row as any).pole_height ?? '—'}</TableCell>
                    <TableCell align='center'>
                      <Chip size='small' label={(row as any).is_active === false ? 'Ngưng dùng' : 'Đang dùng'} color={(row as any).is_active === false ? 'default' : 'success'} />
                    </TableCell>
                    <TableCell align='center' onClick={e => e.stopPropagation()}>
                      <IconButton size='small' color='primary' onClick={() => router.push('/types/' + encodeURIComponent(row.name || ''))}><i className='ri-edit-line' /></IconButton>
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
        <DialogContent>
          <DialogContentText>Bạn có chắc muốn xóa loại đèn &quot;{(deleteItem as any)?.type_name}&quot;? Hành động này không thể hoàn tác.</DialogContentText>
        </DialogContent>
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
