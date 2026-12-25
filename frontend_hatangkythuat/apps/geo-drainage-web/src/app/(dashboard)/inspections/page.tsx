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
import Grid from '@mui/material/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { undergroundInspectionApi } from '@/lib/services/drainageApi';
import { DRAIN_CONDITION_LEVEL_OPTIONS, DRAIN_INSPECTION_STATUS_OPTIONS, URGENCY_LEVEL_OPTIONS, getInfrastructureTypeLabel, getOptionLabel } from '@/utils/undergroundOptions';
import { INSPECTION_LOCKED_STATUSES, canBypassStatusLock, lockedMessage, canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import CategorySelect from '@/components/CategorySelect';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import type { UndergroundInspection } from '@/models/drainage-inspection';
import ExportButton from '@/components/reports/ExportButton';
import { exportInspectionList } from '@/lib/utils/exportExcel';
import { useUser } from '@/lib/store/UserContext';
import CopyableCode from '@/components/common/CopyableCode';
import { formatDateVN, parseFrappeDatetime } from '@/utils/datetime'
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


export default function UndergroundInspectionPage() {
  const router = useRouter();
  const { hasPerm, roles, user } = useUser();
  const bypassLock = canBypassStatusLock(roles);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const inspectionTypeMap = useDrainageCategoryMap('Drain Inspection Type', 'inspection_type');
  const [data, setData] = useState<UndergroundInspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [infraFilter, setInfraFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<UndergroundInspection | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await undergroundInspectionApi.list({
        fields: ['name', 'inspection_code', 'inspection_date', 'inspection_type', 'catchment_zone', 'condition_level', 'urgency_level', 'inspector_name', 'status', 'infrastructure_type', 'inspection_details'],
        order_by: 'inspection_date desc',
        limit_page_length: 100,
      });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = data.filter(item => {
    const matchSearch = !search
      || item.inspection_code?.toLowerCase().includes(search.toLowerCase())
      || item.inspector_name?.toLowerCase().includes(search.toLowerCase());
    const matchCondition = !conditionFilter || item.condition_level === conditionFilter;
    const matchType = !typeFilter || item.inspection_type === typeFilter;
    const matchStatus = !statusFilter || item.status === statusFilter;
    const matchInfra = !infraFilter || item.infrastructure_type === infraFilter;
    return matchSearch && matchCondition && matchType && matchStatus && matchInfra;
  });

  const hasFilters = search || conditionFilter || typeFilter || statusFilter || infraFilter;

  const clearFilters = () => {
    setSearch('');
    setConditionFilter('');
    setTypeFilter('');
    setStatusFilter('');
    setInfraFilter('');
  };

  const handleExport = () => {
    const rows = filtered.map(row => {
      const cond = DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === row.condition_level);
      const urg = URGENCY_LEVEL_OPTIONS.find(o => o.value === row.urgency_level);
      const statusOpt = DRAIN_INSPECTION_STATUS_OPTIONS.find(o => o.value === row.status);
      return {
        inspection_code: row.inspection_code,
        inspection_date: parseFrappeDatetime(row.inspection_date) ?? undefined,
        infrastructure_type: getInfrastructureTypeLabel(row.infrastructure_type),
        inspection_type: row.inspection_type ? (inspectionTypeMap[row.inspection_type] || row.inspection_type) : '—',
        status: statusOpt?.label || row.status || '—',
        status_color: statusOpt?.color,
        condition_level: cond?.label || row.condition_level || '—',
        condition_level_color: cond?.color,
        urgency_level: urg?.label || row.urgency_level || '—',
        urgency_level_color: urg?.color,
        inspector_name: row.inspector_name || '—',
      };
    });
    return exportInspectionList(rows);
  };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await undergroundInspectionApi.delete(deleteItem.name);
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
          Kiểm tra kỹ thuật hạ tầng
        </Typography>
        <Box sx={headerActionsBoxSx}>
          <Tooltip title="Bộ lọc nâng cao">
            <Button
              variant="outlined"
              color={hasFilters ? "primary" : "inherit"}
              onClick={() => setShowFilters(!showFilters)}
              size="small"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Bộ lọc
            </Button>
          </Tooltip>
          <Box sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: 0 }}>
            <ExportButton
              size="small"
              disabled={filtered.length === 0}
              onExport={handleExport}
              sx={{ ...actionBtnSquareSx, width: '100%' }}
            />
          </Box>
          {hasPerm('inspections:create') && (
            <Button
              variant='contained'
              color='primary'
              onClick={() => router.push('/inspections/create')}
              size="small"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Tạo phiếu kiểm tra
            </Button>
          )}
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card sx={filterBarCardSx}>
          <CardContent sx={filterBarContentSx}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={2.5}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder='Tìm mã, kiểm tra viên'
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
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small" sx={filterFormControlSx}>
                  <InputLabel>Phân hệ</InputLabel>
                  <Select value={infraFilter} label='Phân hệ' onChange={e => { setInfraFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    <MenuItem value='DRAINAGE'>Thoát nước</MenuItem>
                    <MenuItem value='WATER_SUPPLY'>Cấp nước</MenuItem>
                    <MenuItem value='ELECTRIC_CABLE'>Cáp điện ngầm</MenuItem>
                    <MenuItem value='TELECOM_CABLE'>Cáp viễn thông</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <Box sx={filterFormControlSx}>
                  <CategorySelect size="small" doctype="Drain Inspection Type" labelField="inspection_type" label="Loại kiểm tra" value={typeFilter} onChange={v => { setTypeFilter(v); setPage(0); }} />
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small" sx={filterFormControlSx}>
                  <InputLabel>Tình trạng</InputLabel>
                  <Select value={conditionFilter} label='Tình trạng' onChange={e => { setConditionFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {DRAIN_CONDITION_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={1.5}>
                <FormControl fullWidth size="small" sx={filterFormControlSx}>
                  <InputLabel>Trạng thái</InputLabel>
                  <Select value={statusFilter} label='Trạng thái' onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {DRAIN_INSPECTION_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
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
                  sx={resetFilterButtonSx(!!hasFilters)}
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
            <Table size='small' sx={{ minWidth: 1000, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Mã số</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 110 }}><strong>Ngày KT</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 120 }}><strong>Hạ tầng</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 160 }}><strong>Loại KT</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, minWidth: 200 }}><strong>Tình trạng</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, width: 100 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={6} align='center' sx={{ py: 6, color: 'text.secondary' }}>⚠️ Chưa có phiếu kiểm tra nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => {
                  const cond = DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === row.condition_level);
                  const statusOpt = DRAIN_INSPECTION_STATUS_OPTIONS.find(o => o.value === row.status);
                  return (
                    <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/inspections/' + encodeURIComponent(row.name || ''))}>
                      <TableCell sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                        <Box display="flex" flexDirection="column" gap={0.5}>
                          <CopyableCode code={row.inspection_code || row.name} />
                          {statusOpt && (
                            (() => {
                              const colorStr = statusOpt.color as string;
                              const dotColor = colorStr === 'primary' ? '#1976d2' :
                                               colorStr === 'success' ? '#2e7d32' :
                                               colorStr === 'warning' ? '#ed6c02' :
                                               colorStr === 'error' ? '#d32f2f' :
                                               colorStr === 'info' ? '#0288d1' :
                                               colorStr === 'secondary' ? '#9c27b0' : '#757575';
                              return (
                                <Typography variant="caption" sx={{ color: dotColor, fontWeight: 600, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                                  {statusOpt.label}
                                </Typography>
                              );
                            })()
                          )}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 0.75 }}>
                        {row.inspection_date ? (
                          <Box display="flex" flexDirection="column" sx={{ fontSize: '0.85rem', lineHeight: 1.2 }}>
                            <span>{formatDateVN(row.inspection_date)}</span>
                          </Box>
                        ) : '—'}
                      </TableCell>
                      <TableCell sx={{ py: 0.75 }}>
                        {row.infrastructure_type === 'WATER_SUPPLY' ? (
                          <Box sx={{ color: 'info.main', fontWeight: 500 }}>
                            <span>Cấp nước</span>
                          </Box>
                        ) : (
                          <Box sx={{ color: 'text.secondary', fontWeight: 500 }}>
                            <span>Thoát nước</span>
                          </Box>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: 0.75 }}>
                        <Typography
                          variant="body2"
                          sx={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            wordBreak: 'break-word',
                          }}
                        >
                          {row.inspection_type ? (inspectionTypeMap[row.inspection_type] || row.inspection_type) : '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align='center' sx={{ py: 0.75 }}>
                        {cond ? (
                          (() => {
                            const props = cond.value === 'Normal' ? { color: '#2e7d32', bgcolor: '#e8f5e9' } :
                                          cond.value === 'Severely Blocked' || cond.value === 'Structurally Damaged' ? { color: '#d32f2f', bgcolor: '#ffebee' } :
                                          { color: '#ed6c02', bgcolor: '#fff3e0' };
                            return (
                              <Chip
                                size="small"
                                label={cond.label}
                                sx={{
                                  bgcolor: props.bgcolor,
                                  color: props.color,
                                  fontWeight: 600,
                                  fontSize: '0.75rem',
                                  height: 22,
                                }}
                              />
                            );
                          })()
                        ) : '—'}
                      </TableCell>
                      <TableCell align='center' sx={{ py: 0.75, whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                        <Box display="flex" alignItems="center" justifyContent="center" gap={0.5}>
                          {hasPerm('inspections:create') && (
                            <IconButton size='small' color='primary' onClick={() => router.push('/inspections/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className='ri-edit-line' /></IconButton>
                          )}
                          {hasPerm('inspections:create') && (() => {
                            const rowLocked = !bypassLock && INSPECTION_LOCKED_STATUSES.includes(row.status || '');
                            const deleteAllowed = canDeleteRecord(roles, user, (row as any).owner);
                            const showDeleteLock = rowLocked || !deleteAllowed;
                            const deleteTooltip = rowLocked
                              ? lockedMessage(getOptionLabel(DRAIN_INSPECTION_STATUS_OPTIONS, row.status) || row.status || '')
                              : !deleteAllowed ? noDeleteMessage : '';
                            return (
                              <Tooltip title={deleteTooltip} disableHoverListener={!showDeleteLock}>
                                <span>
                                  <IconButton size='small' color='error' disabled={showDeleteLock} onClick={() => setDeleteItem(row)}><i className='ri-delete-bin-line' /></IconButton>
                                </span>
                              </Tooltip>
                            );
                          })()}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu &quot;{deleteItem?.inspection_code}&quot;?</DialogContentText></DialogContent>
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
