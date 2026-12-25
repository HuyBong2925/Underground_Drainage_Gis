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
import DataTablePagination from '@/components/common/DataTablePagination';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { drainageSubzoneApi } from '@/lib/services/drainageApi';
import type { DrainageSubzone } from '@/models/drainage-asset';
import { useUser } from '@/lib/store/UserContext';
import CopyableCode from '@/components/common/CopyableCode';

export default function DrainageSubzonePage() {
  const router = useRouter();
  const { can } = useUser();
  const [data, setData] = useState<DrainageSubzone[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<DrainageSubzone | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await drainageSubzoneApi.list({ fields: ['name', 'subzone_code', 'subzone_name', 'catchment_zone', 'area_code', 'boundary_area_ha', 'risk_level'], order_by: 'subzone_code asc', limit_page_length: 200 });
      setData(result);
    } catch (err: any) { setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = data.filter(item => !search || item.subzone_code?.toLowerCase().includes(search.toLowerCase()) || item.subzone_name?.toLowerCase().includes(search.toLowerCase()));
  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await drainageSubzoneApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) { setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' }); }
    finally { setDeleting(false); }
  };

  return (
    <div>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Typography variant="h4" fontWeight="600">Tiểu lưu vực thoát nước</Typography>
        {can('Drainage Subzone', 'create') && (
          <Button variant="contained" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/subzones/create')}>Thêm tiểu lưu vực</Button>
        )}
      </Box>
      <Card>
        <CardContent>
          <Box mb={2}><TextField size="small" fullWidth label="Tìm kiếm mã/tên tiểu lưu vực..." value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }} /></Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã tiểu LV</strong></TableCell>
                  <TableCell><strong>Tên tiểu LV</strong></TableCell>
                  <TableCell><strong>Lưu vực chính</strong></TableCell>
                  <TableCell><strong>Khu vực</strong></TableCell>
                  <TableCell><strong>Diện tích polygon (ha)</strong></TableCell>
                  <TableCell><strong>Rủi ro</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>Chưa có tiểu lưu vực nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/subzones/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.subzone_code || '—'} />
                    </TableCell>
                    <TableCell>{row.subzone_name || '—'}</TableCell>
                    <TableCell>{row.catchment_zone || '—'}</TableCell>
                    <TableCell>{row.area_code || '—'}</TableCell>
                    <TableCell>{row.boundary_area_ha ? row.boundary_area_ha.toFixed(2) : '—'}</TableCell>
                    <TableCell>{row.risk_level || '—'}</TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      {can('Drainage Subzone', 'write') && (
                        <IconButton size="small" color="primary" onClick={() => router.push('/subzones/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className="ri-edit-line" /></IconButton>
                      )}
                      {can('Drainage Subzone', 'delete') && (
                        <IconButton size="small" color="error" onClick={() => setDeleteItem(row)}><i className="ri-delete-bin-line" /></IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <DataTablePagination
            count={filtered.length}
            page={page}
            onPageChange={setPage}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={n => { setRowsPerPage(n); setPage(0) }}
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </CardContent>
      </Card>
      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa tiểu lưu vực &quot;{deleteItem?.subzone_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteItem(null)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
