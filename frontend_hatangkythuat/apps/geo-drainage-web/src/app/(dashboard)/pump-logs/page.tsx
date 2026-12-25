'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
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
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import Grid from '@mui/material/Grid/Grid';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { drainageAssetApi, pumpOperationLogApi } from '@/lib/services/drainageApi';
import { PUMP_TRIGGER_TYPE_OPTIONS } from '@/utils/undergroundOptions';
import type { PumpOperationLog } from '@/models/pump-operation-log';
import { useUser } from '@/lib/store/UserContext';
import { canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import CopyableCode from '@/components/common/CopyableCode';
import DateTimeStack from '@/components/common/DateTimeStack';
import {
  pageTitleSx,
  headerActionsBoxSx,
  actionBtnSquareSx,
  filterBarCardSx,
  filterBarContentSx,
  searchInputSx,
  filterFormControlSx,
  resetFilterButtonSx,
} from '@/styles/drainageManagement'

export default function PumpLogPage() {
  const router = useRouter();
  const { can, roles, user } = useUser();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [data, setData] = useState<PumpOperationLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [triggerFilter, setTriggerFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [pumpStationMap, setPumpStationMap] = useState<Record<string, string>>({});
  const [deleteItem, setDeleteItem] = useState<PumpOperationLog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await pumpOperationLogApi.list({
        fields: ['name', 'log_code', 'pumping_station', 'operation_start', 'operation_end', 'trigger_type', 'operator_name', 'total_flow_m3'],
        order_by: 'operation_start desc',
        limit_page_length: 200,
      });
      setData(result);
      const stations = [...new Set(result.map((r: any) => r.pumping_station).filter(Boolean))] as string[];
      if (stations.length > 0) {
        try {
          const assets = await Promise.all(stations.map(s => drainageAssetApi.get(s)));
          const map: Record<string, string> = {};
          assets.forEach((a: any) => { if (a?.name) map[a.name] = a.asset_name || a.asset_code || a.name; });
          setPumpStationMap(map);
        } catch {}
      }
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = data.filter(item =>
    (!search || item.log_code?.toLowerCase().includes(search.toLowerCase()) || item.pumping_station?.toLowerCase().includes(search.toLowerCase()))
    && (!triggerFilter || item.trigger_type === triggerFilter)
  );

  const hasFilters = !!(search || triggerFilter);

  const clearFilters = () => { setSearch(''); setTriggerFilter(''); };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await pumpOperationLogApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'center' },
          justifyContent: 'space-between',
          gap: 2,
          mb: 2.5
        }}
      >
        <Typography
          variant='h5'
          sx={pageTitleSx}
        >
          Nhật ký vận hành bơm
        </Typography>
        <Box sx={headerActionsBoxSx}>
          <Tooltip title="Bộ lọc nâng cao">
            <Button
              variant="outlined"
              color={hasFilters ? "primary" : "inherit"}
              onClick={() => setShowFilters(!showFilters)}
              size="medium"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Bộ lọc
            </Button>
          </Tooltip>
          {can('Drainage Pump Operation Log', 'create') && (
            <Button
              variant='contained'
              onClick={() => router.push('/pump-logs/create')}
              size="medium"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Thêm nhật ký
            </Button>
          )}
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card sx={filterBarCardSx}>
          <CardContent sx={filterBarContentSx}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={4}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder='Tìm mã, trạm bơm'
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(0); }}
                  sx={searchInputSx}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <i className="ri-search-line" style={{ color: '#888' }} />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth size="small" sx={filterFormControlSx}>
                  <InputLabel>Loại kích hoạt</InputLabel>
                  <Select value={triggerFilter} label='Loại kích hoạt' onChange={e => { setTriggerFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {PUMP_TRIGGER_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={12} md={2} display="flex" justifyContent="flex-end" sx={{ visibility: hasFilters ? 'visible' : 'hidden' }}>
                <Button
                  variant="text"
                  color="error"
                  startIcon={<i className="ri-filter-off-line" />}
                  onClick={clearFilters}
                  size="small"
                  fullWidth
                  sx={resetFilterButtonSx(hasFilters)}
                >
                  Xóa bộ lọc
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Collapse>

      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small'>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 140, whiteSpace: 'nowrap' }}><strong>Mã nhật ký</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 220 }}><strong>Trạm bơm</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 110 }}><strong>Bắt đầu</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 110 }}><strong>Kết thúc</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 130 }}><strong>Loại kích hoạt</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 140 }}><strong>Tổng lưu lượng (m³)</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, width: 90 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align='center' sx={{ py: 6, color: 'text.secondary' }}>Chưa có nhật ký bơm nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/pump-logs/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.log_code || row.name || ''} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>{pumpStationMap[row.pumping_station || ''] || row.pumping_station || '—'}</TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <DateTimeStack value={row.operation_start} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <DateTimeStack value={row.operation_end} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Chip size='small' label={PUMP_TRIGGER_TYPE_OPTIONS.find(o => o.value === row.trigger_type)?.label || row.trigger_type || '—'} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>{row.total_flow_m3 ?? '—'}</TableCell>
                    <TableCell align='center' sx={{ py: 0.75, whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                      {can('Drainage Pump Operation Log', 'write') && (
                        <IconButton size='small' color='primary' onClick={() => router.push('/pump-logs/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className='ri-edit-line' /></IconButton>
                      )}
                      {can('Drainage Pump Operation Log', 'delete') && (() => {
                        const deleteAllowed = canDeleteRecord(roles, user, (row as any).owner);
                        return (
                          <Tooltip title={deleteAllowed ? 'Xóa' : noDeleteMessage}>
                            <span>
                              <IconButton size='small' color='error' disabled={!deleteAllowed} onClick={() => setDeleteItem(row)}><i className='ri-delete-bin-line' /></IconButton>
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
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </CardContent>
      </Card>

      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa nhật ký &quot;{deleteItem?.log_code}&quot;?</DialogContentText></DialogContent>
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
