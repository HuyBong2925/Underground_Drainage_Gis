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
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import { projectChangeApi } from '@/lib/services/greenTreeApi';
import { useUser } from '@/lib/store/UserContext';
import { PROJECT_CHANGE_STATUS_OPTIONS, PROJECT_CHANGE_TYPE_OPTIONS } from '@/lib/constants/projectChange';
import ProjectChangeStatusChip from '@/components/projects/ProjectChangeStatusChip';
import type { ProjectChangeRequestRecord } from '@/lib/types/project';
import { formatDateVN } from '@/utils/datetime'
import CopyableCode from '@/components/common/CopyableCode';

export default function ProjectChangePage() {
  const router = useRouter();
  const { hasPerm } = useUser();
  const [data, setData] = useState<ProjectChangeRequestRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<ProjectChangeRequestRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const showToast = (message: string, severity: 'success' | 'error' = 'success') =>
    setToast({ open: true, message, severity });

  const fetchData = useCallback(async (isCancelled: () => boolean) => {
    setLoading(true);
    try {
      const filters: any[][] = [];
      if (statusFilter) filters.push(['status', '=', statusFilter]);
      if (search) filters.push(['name', 'like', `%${search}%`]);

      const [result, count] = await Promise.all([
        projectChangeApi.list({
          fields: ['name', 'project_id', 'type', 'status', 'created_by_user', 'resolved_at'],
          filters: filters.length ? filters : undefined,
          order_by: 'modified desc',
          limit_page_length: rowsPerPage,
          limit_start: page * rowsPerPage,
        }),
        projectChangeApi.count(filters.length ? filters : undefined),
      ]);
      if (isCancelled()) return;
      setData(result);
      setTotal(count);
    } catch (err: any) {
      if (isCancelled()) return;
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      if (!isCancelled()) setLoading(false);
    }
  }, [statusFilter, search, page, rowsPerPage]);

  useEffect(() => {
    let cancelled = false;
    fetchData(() => cancelled);
    return () => { cancelled = true; };
  }, [fetchData]);

  const handleDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      await projectChangeApi.delete(deleteItem.name);
      showToast('Xóa thành công');
      setDeleteItem(null);
      fetchData(() => false);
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
            <Typography variant="h6" fontWeight={700}>Yêu cầu thay đổi dự án</Typography>
          </Box>

          <Box mb={2} display="flex" gap={2} flexWrap="wrap">
            <TextField
              placeholder="Tìm theo mã yêu cầu, dự án..."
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
              sx={{ width: 160 }}
            >
              <MenuItem value=""><em>Tất cả</em></MenuItem>
              {PROJECT_CHANGE_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
            </TextField>
          </Box>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã yêu cầu</strong></TableCell>
                  <TableCell><strong>Dự án</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell align="center"><strong>Trạng thái</strong></TableCell>
                  <TableCell><strong>Người tạo</strong></TableCell>
                  <TableCell><strong>Ngày xử lý</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}
                    </TableRow>
                  ))
                ) : data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                      Chưa có yêu cầu thay đổi nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  data.map(row => (
                    <TableRow
                      key={row.name}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => router.push('/project-changes/' + encodeURIComponent(row.name))}
                    >
                      <TableCell sx={{ py: 0.75 }}>
                        <CopyableCode code={row.name || ''} />
                      </TableCell>
                      <TableCell>{row.project_id || '—'}</TableCell>
                      <TableCell>{PROJECT_CHANGE_TYPE_OPTIONS.find(t => t.value === row.type)?.label || row.type || '—'}</TableCell>
                      <TableCell align="center"><ProjectChangeStatusChip value={row.status} /></TableCell>
                      <TableCell>{row.created_by_user || '—'}</TableCell>
                      <TableCell>{row.resolved_at ? formatDateVN(row.resolved_at) : '—'}</TableCell>
                      <TableCell align="center" onClick={e => e.stopPropagation()}>
                        {hasPerm('projects:manage') && (
                          <IconButton size="small" color="primary" onClick={() => router.push('/project-changes/' + encodeURIComponent(row.name) + '?edit=true')}>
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
            count={total}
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
            Bạn có chắc muốn xóa yêu cầu <strong>&quot;{deleteItem?.name}&quot;</strong>?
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
