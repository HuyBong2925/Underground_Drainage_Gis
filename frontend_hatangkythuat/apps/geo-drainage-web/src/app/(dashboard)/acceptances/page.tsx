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
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { drainageAcceptanceApi, undergroundWorkOrderApi } from '@/lib/services/drainageApi';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import type { DrainageAcceptance } from '@/models/drainage-acceptance';
import { useUser } from '@/lib/store/UserContext';
import { canEditRecord, notOwnerMessage, canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import CopyableCode from '@/components/common/CopyableCode';
import { getInfrastructureTypeLabel } from '@/utils/undergroundOptions';
import { formatDateVN } from '@/utils/datetime'


export default function DrainageAcceptancePage() {
  const router = useRouter();
  const { hasPerm, roles, user } = useUser();
  const resultMap = useDrainageCategoryMap('Drain Acceptance Result', 'result_name');
  const [data, setData] = useState<DrainageAcceptance[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<DrainageAcceptance | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [workOrderMap, setWorkOrderMap] = useState<Record<string, { code: string; title?: string; infrastructure_type?: string }>>({});

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [result, woList] = await Promise.all([
        drainageAcceptanceApi.list({
          fields: ['name', 'acceptance_code', 'work_order', 'acceptance_date', 'acceptance_result', 'accepted_by', 'owner'],
          order_by: 'acceptance_date desc', limit_page_length: 100,
        }),
        undergroundWorkOrderApi.list({
          fields: ['name', 'work_order_code', 'description', 'infrastructure_type'],
          limit_page_length: 500,
        }),
      ]);
      setData(result);
      const map: Record<string, { code: string; title?: string; infrastructure_type?: string }> = {};
      (woList as any[]).forEach((wo: any) => {
        map[wo.name] = {
          code: wo.work_order_code,
          title: wo.description,
          infrastructure_type: wo.infrastructure_type,
        };
      });
      setWorkOrderMap(map);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = data.filter(item => !search || item.acceptance_code?.toLowerCase().includes(search.toLowerCase()) || item.accepted_by?.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await drainageAcceptanceApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Typography variant="h4" fontWeight="750" sx={{ letterSpacing: '-0.5px' }}>Nghiệm thu công trình hạ tầng ngầm</Typography>
        {hasPerm('acceptances:create') && (
          <Button variant="contained" size="small" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/acceptances/create')}>Tạo phiếu nghiệm thu</Button>
        )}
      </Box>
      <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}>
        <CardContent sx={{ p: 2 }}>
          <Box mb={2}><TextField size="small" fullWidth label="Tìm kiếm mã/người nghiệm thu..." value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }} /></Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ width: 140 }}><strong>Mã số</strong></TableCell>
                  <TableCell sx={{ minWidth: 200 }}><strong>Phiếu công việc</strong></TableCell>
                  <TableCell sx={{ width: 150 }}><strong>Phân hệ</strong></TableCell>
                  <TableCell sx={{ width: 140 }}><strong>Ngày nghiệm thu</strong></TableCell>
                  <TableCell sx={{ width: 140 }}><strong>Kết quả</strong></TableCell>
                  <TableCell sx={{ minWidth: 150 }}><strong>Người nghiệm thu</strong></TableCell>
                  <TableCell align="center" sx={{ width: 100 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>Chưa có phiếu nghiệm thu nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/acceptances/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                      <CopyableCode code={row.acceptance_code || row.name} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Box>
                        <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'monospace', color: 'text.primary' }}>
                          {workOrderMap[row.work_order || '']?.code || row.work_order || '—'}
                        </Typography>
                        {workOrderMap[row.work_order || '']?.title && (
                          <Typography variant="caption" color="text.secondary">
                            {workOrderMap[row.work_order || ''].title}
                          </Typography>
                        )}
                      </Box>
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      {(() => {
                        const typeCode = workOrderMap[row.work_order || '']?.infrastructure_type;
                        return (
                          <Chip
                            size="small"
                            label={getInfrastructureTypeLabel(typeCode)}
                            variant="outlined"
                            sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                          />
                        );
                      })()}
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>{row.acceptance_date ? formatDateVN(row.acceptance_date) : '—'}</TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      {(() => {
                        const resultText = row.acceptance_result ? (resultMap[row.acceptance_result] || row.acceptance_result) : '';
                        if (!resultText) return '—';
                        const isFailed = resultText.toLowerCase().includes('không đạt') || resultText.toLowerCase().includes('fail') || resultText.toLowerCase().includes('không');
                        const resultColor = isFailed ? 'error' : 'success';
                        return (
                          <Chip
                            size="small"
                            label={resultText}
                            color={resultColor}
                            sx={{ fontWeight: 600, fontSize: '0.75rem', height: 22 }}
                          />
                        );
                      })()}
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>{row.accepted_by || '—'}</TableCell>
                    <TableCell align="center" sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                      {hasPerm('acceptances:create') && (() => {
                        const editable = canEditRecord(roles, user, (row as any).owner);
                        return (
                          <Tooltip title={editable ? '' : notOwnerMessage} disableHoverListener={editable}>
                            <span>
                              <IconButton size="small" color="primary" disabled={!editable} onClick={() => router.push('/acceptances/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className="ri-edit-line" /></IconButton>
                            </span>
                          </Tooltip>
                        );
                      })()}
                      {hasPerm('acceptances:create') && (() => {
                        const deleteAllowed = canDeleteRecord(roles, user, (row as any).owner);
                        return (
                          <Tooltip title={deleteAllowed ? 'Xóa' : noDeleteMessage}>
                            <span>
                              <IconButton size="small" color="error" disabled={!deleteAllowed} onClick={() => setDeleteItem(row)}><i className="ri-delete-bin-line" /></IconButton>
                            </span>
                          </Tooltip>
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
            rowsPerPageOptions={[10, 20, 50]}
          />
        </CardContent>
      </Card>
      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu &quot;{deleteItem?.acceptance_code}&quot;?</DialogContentText></DialogContent>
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
