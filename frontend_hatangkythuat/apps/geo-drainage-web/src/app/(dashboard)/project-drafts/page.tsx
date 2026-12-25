'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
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
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MenuItem from '@mui/material/MenuItem';
import { projectDraftApi } from '@/lib/services/greenTreeApi';
import { useUser } from '@/lib/store/UserContext';
import { formatDateVN } from '@/utils/datetime'

const STATUS_OPTIONS = [
  { value: 'DRAFT', label: 'Nháp', color: 'default' as const },
  { value: 'SUBMITTED', label: 'Đã gửi', color: 'info' as const },
  { value: 'PENDING_APPROVAL', label: 'Chờ duyệt', color: 'warning' as const },
  { value: 'APPROVED', label: 'Đã duyệt', color: 'success' as const },
  { value: 'REJECTED', label: 'Từ chối', color: 'error' as const },
  { value: 'ACTIVE', label: 'Hoạt động', color: 'success' as const },
];

function StatusChip({ value }: { value: string }) {
  const opt = STATUS_OPTIONS.find(o => o.value === value);
  return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : <Chip size="small" label={value || '—'} />;
}

export default function ProjectDraftsPage() {
  const router = useRouter();
  const { hasPerm } = useUser();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const showToast = (message: string, severity: 'success' | 'error' = 'success') =>
    setToast({ open: true, message, severity });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await projectDraftApi.list({
        fields: ['name', 'title', 'status', 'trees_count', 'address', 'submitted_at'],
        order_by: 'modified desc',
        limit_page_length: 200,
      });
      setData(result);
    } catch (err: any) {
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item => {
    const matchSearch = !search || item.title?.toLowerCase().includes(search.toLowerCase()) || item.name?.toLowerCase().includes(search.toLowerCase()) || item.address?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || item.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      await projectDraftApi.delete(deleteItem.name);
      showToast('Xóa thành công');
      setDeleteItem(null);
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6" fontWeight={700}>Dự án nháp</Typography>
            <Button
              variant="contained"
              size="small"
              startIcon={<i className="ri-add-line" />}
              onClick={() => router.push('/project-drafts/create')}
            >
              Tạo dự án nháp
            </Button>
          </Box>

          <Box mb={2} display="flex" gap={2} flexWrap="wrap">
            <TextField
              placeholder="Tìm theo tiêu đề, địa chỉ..."
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(0); }}
              size="small"
              sx={{ width: 280 }}
              InputProps={{
                startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment>,
              }}
            />
            <TextField
              select
              size="small"
              label="Trạng thái"
              value={statusFilter}
              onChange={e => { setStatusFilter(e.target.value); setPage(0); }}
              sx={{ width: 180 }}
            >
              <MenuItem value=""><em>Tất cả</em></MenuItem>
              {STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
          </Box>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Tiêu đề</strong></TableCell>
                  <TableCell><strong>Địa chỉ</strong></TableCell>
                  <TableCell align="center"><strong>Số cây</strong></TableCell>
                  <TableCell align="center"><strong>Trạng thái</strong></TableCell>
                  <TableCell><strong>Ngày gửi</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}
                    </TableRow>
                  ))
                ) : filteredData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                      Chưa có dự án nháp nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                    <TableRow
                      key={row.name}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => router.push('/project-drafts/' + encodeURIComponent(row.name))}
                    >
                      <TableCell sx={{ fontWeight: 500 }}>{row.title || row.name}</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>{row.address || '—'}</TableCell>
                      <TableCell align="center">{row.trees_count ?? '—'}</TableCell>
                      <TableCell align="center"><StatusChip value={row.status} /></TableCell>
                      <TableCell>{row.submitted_at ? formatDateVN(row.submitted_at) : '—'}</TableCell>
                      <TableCell align="center" onClick={e => e.stopPropagation()}>
                        {hasPerm('projects:manage') && (
                          <IconButton size="small" color="primary" onClick={() => router.push('/project-drafts/' + encodeURIComponent(row.name) + '?edit=true')}>
                            <i className="ri-edit-line" />
                          </IconButton>
                        )}
                        {hasPerm('projects:manage') && (
                          <IconButton size="small" color="error" onClick={() => setDeleteItem(row)}>
                            <i className="ri-delete-bin-line" />
                          </IconButton>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <DataTablePagination
            count={filteredData.length}
            page={page}
            onPageChange={setPage}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={n => { setRowsPerPage(n); setPage(0) }}
            rowsPerPageOptions={[10, 20, 50]}
          />
        </CardContent>
      </Card>

      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa dự án nháp <strong>&quot;{deleteItem?.title || deleteItem?.name}&quot;</strong>?
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteItem(null)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Đang xóa...' : 'Xóa'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">
          {toast.message}
        </Alert>
      </Snackbar>
    </div>
  );
}
