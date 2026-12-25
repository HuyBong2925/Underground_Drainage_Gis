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
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { floodEventApi } from '@/lib/services/drainageApi';
import { useUser } from '@/lib/store/UserContext';
import { FLOOD_EVENT_STATUS_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import { FLOOD_EVENT_LOCKED_STATUSES, canBypassStatusLock, lockedMessage } from '@/utils/statusLock';
import type { FloodEvent } from '@/models/flood-event';
import CopyableCode from '@/components/common/CopyableCode';
import { formatDateTimeVN } from '@/utils/datetime'

const statusColor = (s: string) => s === 'Active' ? 'error' : s === 'Resolved' ? 'success' : 'default';

export default function FloodEventPage() {
  const router = useRouter();
  const { can, roles } = useUser();
  const bypassLock = canBypassStatusLock(roles);
  const [data, setData] = useState<FloodEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<FloodEvent | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await floodEventApi.list({ fields: ['name', 'event_code', 'start_datetime', 'end_datetime', 'status', 'catchment_zone', 'max_flooding_depth_cm', 'triggering_rainfall_mm'], order_by: 'start_datetime desc', limit_page_length: 200 });
      setData(result);
    } catch (err: any) { setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' }); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = data.filter(item => (!search || item.event_code?.toLowerCase().includes(search.toLowerCase()) || item.catchment_zone?.toLowerCase().includes(search.toLowerCase())) && (!statusFilter || item.status === statusFilter));

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await floodEventApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) { setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' }); }
    finally { setDeleting(false); }
  };

  return (
    <div>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Typography variant="h4" fontWeight="600">Sự kiện ngập lụt</Typography>
        {can('Flood Event', 'create') && (
          <Button variant="contained" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/flood-events/create')}>Báo ngập lụt</Button>
        )}
      </Box>
      <Card>
        <CardContent>
          <Box display="flex" gap={2} mb={2}>
            <TextField size="small" sx={{ flex: 1 }} label="Tìm kiếm mã sự kiện, lưu vực..." value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }} />
            <TextField size="small" select label="Trạng thái" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(0); }} sx={{ width: 180 }}><MenuItem value="">Tất cả</MenuItem>{FLOOD_EVENT_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField>
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã sự kiện</strong></TableCell>
                  <TableCell><strong>Bắt đầu</strong></TableCell>
                  <TableCell><strong>Kết thúc</strong></TableCell>
                  <TableCell><strong>Trạng thái</strong></TableCell>
                  <TableCell><strong>Khu vực</strong></TableCell>
                  <TableCell><strong>Độ sâu tối đa (cm)</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>Chưa có sự kiện ngập nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/flood-events/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.event_code || '—'} />
                    </TableCell>
                    <TableCell>{row.start_datetime ? formatDateTimeVN(row.start_datetime) : '—'}</TableCell>
                    <TableCell>{row.end_datetime ? formatDateTimeVN(row.end_datetime) : '—'}</TableCell>
                    <TableCell><Chip size="small" label={FLOOD_EVENT_STATUS_OPTIONS.find(o => o.value === row.status)?.label || row.status || '—'} color={statusColor(row.status || '') as any} /></TableCell>
                    <TableCell>{row.catchment_zone || '—'}</TableCell>
                    <TableCell>{row.max_flooding_depth_cm ?? '—'}</TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      {(() => {
                        const rowLocked = !bypassLock && FLOOD_EVENT_LOCKED_STATUSES.includes(row.status || '');
                        const rowTooltip = rowLocked ? lockedMessage(getOptionLabel(FLOOD_EVENT_STATUS_OPTIONS, row.status) || row.status || '') : '';
                        return (
                          <>
                            {can('Flood Event', 'write') && (
                              <Tooltip title={rowTooltip} disableHoverListener={!rowLocked}>
                                <span>
                                  <IconButton size="small" color="primary" disabled={rowLocked} onClick={() => router.push('/flood-events/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className="ri-edit-line" /></IconButton>
                                </span>
                              </Tooltip>
                            )}
                            {can('Flood Event', 'delete') && (
                              <Tooltip title={rowTooltip} disableHoverListener={!rowLocked}>
                                <span>
                                  <IconButton size="small" color="error" disabled={rowLocked} onClick={() => setDeleteItem(row)}><i className="ri-delete-bin-line" /></IconButton>
                                </span>
                              </Tooltip>
                            )}
                          </>
                        );
                      })()}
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa sự kiện &quot;{deleteItem?.event_code}&quot;?</DialogContentText></DialogContent>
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
