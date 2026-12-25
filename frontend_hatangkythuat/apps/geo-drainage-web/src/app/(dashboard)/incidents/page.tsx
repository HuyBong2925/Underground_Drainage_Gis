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
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { undergroundIncidentApi } from '@/lib/services/drainageApi';
import { DRAIN_INCIDENT_STATUS_OPTIONS, getInfrastructureTypeLabel, getOptionLabel } from '@/utils/undergroundOptions';
import { INCIDENT_LOCKED_STATUSES, canBypassStatusLock, lockedMessage, canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import CategorySelect from '@/components/CategorySelect';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import { useUser } from '@/lib/store/UserContext';
import type { UndergroundIncident } from '@/models/drainage-incident';
import ExportButton from '@/components/reports/ExportButton';
import { exportIncidentList } from '@/lib/utils/exportExcel';
import CopyableCode from '@/components/common/CopyableCode';
import { parseFrappeDatetime, formatDateVN } from '@/utils/datetime'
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


export default function IncidentPage() {
  const router = useRouter();
  const { hasPerm, roles, user } = useUser();
  const bypassLock = canBypassStatusLock(roles);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const incidentTypeMap = useDrainageCategoryMap('Drain Incident Type', 'incident_type');
  const incidentLevelMap = useDrainageCategoryMap('Drain Incident Level', 'incident_level');
  const [data, setData] = useState<UndergroundIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<UndergroundIncident | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const [showFilters, setShowFilters] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [infraFilter, setInfraFilter] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await undergroundIncidentApi.list({
        fields: ['name', 'incident_code', 'incident_datetime', 'incident_type', 'incident_level', 'status', 'reporter_name', 'assigned_unit', 'flooding_confirmed', 'infrastructure_type', 'incident_details'],
        order_by: 'incident_datetime desc',
        limit_page_length: 100,
      });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item => {
    const matchSearch = !search ||
      item.incident_code?.toLowerCase().includes(search.toLowerCase()) ||
      item.reporter_name?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || item.status === statusFilter;
    const matchType = !typeFilter || item.incident_type === typeFilter;
    const matchLevel = !levelFilter || item.incident_level === levelFilter;
    const matchInfra = !infraFilter || item.infrastructure_type === infraFilter;
    return matchSearch && matchStatus && matchType && matchLevel && matchInfra;
  });

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setTypeFilter('');
    setLevelFilter('');
    setInfraFilter('');
  };

  const hasActiveFilters = search || statusFilter || typeFilter || levelFilter || infraFilter;

  const handleExport = () => {
    const rows = filteredData.map(row => {
      const statusOpt = DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === row.status);
      let detail = '—';
      if (row.infrastructure_type === 'WATER_SUPPLY') {
        const details = typeof row.incident_details === 'string' ? JSON.parse(row.incident_details || '{}') : row.incident_details;
        if (details?.pipe_diameter_dn || details?.leakage_level) {
          const leakLabel = details.leakage_level === 'HEAVY' ? 'Rò rỉ lớn' : details.leakage_level === 'MEDIUM' ? 'Rò rỉ vừa' : details.leakage_level ? 'Rò rỉ nhỏ' : '';
          detail = [details.pipe_diameter_dn ? `DN${details.pipe_diameter_dn}` : '', leakLabel].filter(Boolean).join(' • ') || '—';
        }
      } else if (row.infrastructure_type === 'ELECTRIC_CABLE') {
        const details = typeof row.incident_details === 'string' ? JSON.parse(row.incident_details || '{}') : row.incident_details;
        const detailsList = [];
        if (details?.power_cut) detailsList.push('Mất điện');
        if (details?.voltage_level) detailsList.push(`${details.voltage_level} kV`);
        if (details?.cables_damaged) detailsList.push(`${details.cables_damaged} dây hỏng`);
        if (details?.fire_hazard) detailsList.push('Nguy cơ cháy nổ');
        detail = detailsList.join(' • ') || '—';
      } else if (row.infrastructure_type === 'TELECOM_CABLE') {
        const details = typeof row.incident_details === 'string' ? JSON.parse(row.incident_details || '{}') : row.incident_details;
        const detailsList = [];
        if (details?.service_disrupted) detailsList.push('Mất kết nối');
        if (details?.subscribers_affected) detailsList.push(`${details.subscribers_affected} thuê bao`);
        if (details?.cables_damaged) detailsList.push(`${details.cables_damaged} cáp đứt`);
        detail = detailsList.join(' • ') || '—';
      } else {
        detail = row.flooding_confirmed
          ? `Có ngập${row.flooding_depth_cm ? ` (${row.flooding_depth_cm} cm)` : ''}`
          : 'Không ngập';
      }
      return {
        incident_code: row.incident_code,
        incident_datetime: parseFrappeDatetime(row.incident_datetime) ?? undefined,
        infrastructure_type: getInfrastructureTypeLabel(row.infrastructure_type),
        incident_type: row.incident_type ? (incidentTypeMap[row.incident_type] || row.incident_type) : '—',
        incident_level: row.incident_level ? (incidentLevelMap[row.incident_level] || row.incident_level) : '—',
        incident_level_color: undefined,
        status: statusOpt?.label || row.status || '—',
        status_color: statusOpt?.color,
        reporter_name: row.reporter_name || '—',
        detail,
      };
    });
    return exportIncidentList(rows);
  };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await undergroundIncidentApi.delete(deleteItem.name);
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
          Quản lý sự cố hạ tầng kỹ thuật
        </Typography>
        <Box sx={headerActionsBoxSx}>
          <Tooltip title="Bộ lọc nâng cao">
            <Button
              variant="outlined"
              color={hasActiveFilters ? "primary" : "inherit"}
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
              disabled={filteredData.length === 0}
              onExport={handleExport}
              sx={{ ...actionBtnSquareSx, width: '100%' }}
            />
          </Box>
          {hasPerm('incidents:report') && (
            <Button
              variant='contained'
              color='primary'
              onClick={() => router.push('/incidents/create')}
              size="small"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Báo sự cố
            </Button>
          )}
        </Box>
      </Box>

      {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}

      <Collapse in={showFilters}>
        <Card sx={filterBarCardSx}>
          <CardContent sx={filterBarContentSx}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={2.5}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder='Tìm mã, người báo cáo'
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
                  <CategorySelect size="small" doctype="Drain Incident Type" labelField="incident_type" label="Loại sự cố" value={typeFilter} onChange={v => { setTypeFilter(v); setPage(0); }} />
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={1.5}>
                <Box sx={filterFormControlSx}>
                  <CategorySelect size="small" doctype="Drain Incident Level" labelField="incident_level" label="Mức độ" value={levelFilter} onChange={v => { setLevelFilter(v); setPage(0); }} />
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small" sx={filterFormControlSx}>
                  <InputLabel>Trạng thái</InputLabel>
                  <Select value={statusFilter} label='Trạng thái' onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {DRAIN_INCIDENT_STATUS_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={12} md={2} display="flex" justifyContent="flex-end" sx={{ visibility: hasActiveFilters ? 'visible' : 'hidden' }}>
                <Button
                  variant="text"
                  color="error"
                  startIcon={<i className="ri-filter-off-line" />}
                  onClick={clearFilters}
                  size="small"
                  fullWidth
                  sx={resetFilterButtonSx(!!hasActiveFilters)}
                >
                  Xóa bộ lọc
                </Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Collapse>

      {error && <Alert severity='error' className='mbe-4'>{error}</Alert>}
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small' sx={{ minWidth: 950, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Mã số</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 140 }}><strong>Thời gian</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 120 }}><strong>Hạ tầng</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 200 }}><strong>Loại sự cố</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, minWidth: 160 }}><strong>Mức độ</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, width: 100 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={6} align='center' sx={{ py: 6, color: 'text.secondary' }}>⚠️ Chưa có sự cố nào.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.incident_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/incidents/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                      <Box display="flex" flexDirection="column" gap={0.5}>
                        <CopyableCode code={row.incident_code || row.name} />
                        {(() => {
                          const opt = DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === row.status);
                          const colorStr = opt?.color as string;
                          const dotColor = colorStr === 'primary' ? '#1976d2' :
                                           colorStr === 'success' ? '#2e7d32' :
                                           colorStr === 'warning' ? '#ed6c02' :
                                           colorStr === 'error' ? '#d32f2f' :
                                           colorStr === 'info' ? '#0288d1' :
                                           colorStr === 'secondary' ? '#9c27b0' : '#757575';
                          return opt ? (
                            <Typography variant="caption" sx={{ color: dotColor, fontWeight: 600, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                              {opt.label}
                            </Typography>
                          ) : null;
                        })()}
                      </Box>
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      {row.incident_datetime ? (
                        (() => {
                          const dateObj = parseFrappeDatetime(row.incident_datetime)!;
                          const dateStr = formatDateVN(dateObj);
                          const timeStr = dateObj.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });
                          return (
                            <Box display="flex" flexDirection="column" sx={{ fontSize: '0.85rem', lineHeight: 1.2, color: 'text.primary' }}>
                              <span>{dateStr}</span>
                              <span>{timeStr}</span>
                            </Box>
                          );
                        })()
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
                      <Box display="flex" flexDirection="column" gap={0.25}>
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 500,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            wordBreak: 'break-word',
                          }}
                        >
                          {row.incident_type ? (incidentTypeMap[row.incident_type] || row.incident_type) : '—'}
                        </Typography>
                        {(() => {
                          if (row.infrastructure_type === 'WATER_SUPPLY') {
                            const details = typeof row.incident_details === 'string' ? JSON.parse(row.incident_details || '{}') : row.incident_details;
                            if (details?.pipe_diameter_dn || details?.leakage_level) {
                              const leakLabel = details.leakage_level === 'HEAVY' ? 'lớn' : details.leakage_level === 'MEDIUM' ? 'vừa' : details.leakage_level === 'LIGHT' ? 'nhỏ' : '';
                              const dnLabel = details.pipe_diameter_dn ? `DN${details.pipe_diameter_dn}` : '';
                              const extraInfo = [leakLabel, dnLabel].filter(Boolean).join(' • ');
                              return (
                                <Typography variant="caption" sx={{ color: 'info.main', fontWeight: 600 }}>
                                  Rò rỉ{extraInfo ? ` (${extraInfo})` : ''}
                                </Typography>
                              );
                            }
                          } else if (row.infrastructure_type === 'ELECTRIC_CABLE') {
                            const details = typeof row.incident_details === 'string' ? JSON.parse(row.incident_details || '{}') : row.incident_details;
                            const info = [];
                            if (details?.power_cut) info.push('Mất điện');
                            if (details?.voltage_level) info.push(`${details.voltage_level} kV`);
                            if (details?.cables_damaged) info.push(`${details.cables_damaged} dây`);
                            const label = info.join(' • ');
                            if (label) {
                              return (
                                <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 600 }}>
                                  Cáp điện ({label})
                                </Typography>
                              );
                            }
                          } else if (row.infrastructure_type === 'TELECOM_CABLE') {
                            const details = typeof row.incident_details === 'string' ? JSON.parse(row.incident_details || '{}') : row.incident_details;
                            const info = [];
                            if (details?.service_disrupted) info.push('Mất mạng');
                            if (details?.subscribers_affected) info.push(`${details.subscribers_affected} TB`);
                            if (details?.cables_damaged) info.push(`${details.cables_damaged} cáp`);
                            const label = info.join(' • ');
                            if (label) {
                              return (
                                <Typography variant="caption" sx={{ color: 'warning.main', fontWeight: 600 }}>
                                  Cáp viễn thông ({label})
                                </Typography>
                              );
                            }
                          } else {
                            if (row.flooding_confirmed) {
                              return (
                                <Typography variant="caption" sx={{ color: 'success.main', fontWeight: 600 }}>
                                  Ngập{row.flooding_depth_cm ? ` (${row.flooding_depth_cm} cm)` : ''}
                                </Typography>
                              );
                            }
                          }
                          return null;
                        })()}
                      </Box>
                    </TableCell>
                    <TableCell align='center' sx={{ py: 0.75 }}>
                      {row.incident_level ? (
                        (() => {
                          const props = row.incident_level === 'Emergency' ? { label: 'Khẩn cấp', color: '#d32f2f', bgcolor: '#ffebee' } :
                                        row.incident_level === 'High' ? { label: 'Cao', color: '#ed6c02', bgcolor: '#fff3e0' } :
                                        row.incident_level === 'Normal' ? { label: 'Bình thường', color: '#0288d1', bgcolor: '#e0f2f1' } :
                                        { label: row.incident_level, color: '#757575', bgcolor: '#f5f5f5' };
                          return (
                            <Chip
                              size="small"
                              label={props.label}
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
                        {hasPerm('incidents:manage') && (
                          <IconButton size='small' color='primary' onClick={() => router.push('/incidents/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className='ri-edit-line' /></IconButton>
                        )}
                        {hasPerm('incidents:manage') && (() => {
                          const rowLocked = !bypassLock && INCIDENT_LOCKED_STATUSES.includes(row.status || '');
                          const deleteAllowed = canDeleteRecord(roles, user, (row as any).owner);
                          const showDeleteLock = rowLocked || !deleteAllowed;
                          const deleteTooltip = rowLocked
                            ? lockedMessage(getOptionLabel(DRAIN_INCIDENT_STATUS_OPTIONS, row.status) || row.status || '')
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
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <DataTablePagination
            count={filteredData.length}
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa sự cố &quot;{deleteItem?.incident_code}&quot;?</DialogContentText></DialogContent>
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
