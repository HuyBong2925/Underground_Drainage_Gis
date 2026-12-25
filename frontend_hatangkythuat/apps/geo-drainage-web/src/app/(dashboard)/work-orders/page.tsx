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
import Menu from '@mui/material/Menu';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import LinearProgress from '@mui/material/LinearProgress';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import { useRouter } from 'next/navigation';
import { undergroundWorkOrderApi, drainageWorkLogApi, drainageAcceptanceApi, undergroundIncidentApi, undergroundInspectionApi } from '@/lib/services/drainageApi';
import { userApi } from '@/lib/services/userApi';
import { DRAIN_WORK_ORDER_STATUS_OPTIONS, generateCode, getInfrastructureTypeLabel, getOptionLabel } from '@/utils/undergroundOptions';
import { WO_LOCKED_EDIT_STATUSES, WO_DELETABLE_STATUSES, canBypassStatusLock, lockedMessage } from '@/utils/statusLock';
import DrainageCategorySelect from '@/components/DrainageCategorySelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import type { UndergroundWorkOrder } from '@/models/drainage-work-order';
import type { DrainageWorkLog } from '@/models/drainage-work-log';
import type { DrainageAcceptance } from '@/models/drainage-acceptance';
import { useUser } from '@/lib/store/UserContext';
import ExportButton from '@/components/reports/ExportButton';
import { exportWorkOrderList } from '@/lib/utils/exportExcel';
import CopyableCode from '@/components/common/CopyableCode';
import { parseFrappeDatetime } from '@/utils/datetime'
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


export default function UndergroundWorkOrderPage() {
  const router = useRouter();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const priorityMap = useDrainageCategoryMap('Drain Priority Level', 'priority_level_name');
  const workTypeMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name');
  const unitMap = useDrainageCategoryMap('Unit', 'unit_name');
  const acceptanceResultMap = useDrainageCategoryMap('Drain Acceptance Result', 'result_name');
  const [data, setData] = useState<UndergroundWorkOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [workTypeFilter, setWorkTypeFilter] = useState('');
  const [infraFilter, setInfraFilter] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<UndergroundWorkOrder | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [userMap, setUserMap] = useState<Record<string, string>>({});
  const [workLogRow, setWorkLogRow] = useState<UndergroundWorkOrder | null>(null);
  const [workLogValues, setWorkLogValues] = useState<Record<string, any>>({});
  const [workLogSaving, setWorkLogSaving] = useState(false);
  const [acceptanceRow, setAcceptanceRow] = useState<UndergroundWorkOrder | null>(null);
  const [acceptanceValues, setAcceptanceValues] = useState<Record<string, any>>({});
  const [acceptanceImages, setAcceptanceImages] = useState<InspectionImageRow[]>([]);
  const [acceptanceSaving, setAcceptanceSaving] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [showFilters, setShowFilters] = useState(true);
  const [menuAnchorEl, setMenuAnchorEl] = useState<null | HTMLElement>(null);
  const [menuRow, setMenuRow] = useState<any>(null);

  const handleOpenMenu = (event: React.MouseEvent<HTMLElement>, row: any) => {
    setMenuAnchorEl(event.currentTarget);
    setMenuRow(row);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
    setMenuRow(null);
  };

  const { roles, hasPerm } = useUser();
  const bypassLock = canBypassStatusLock(roles);
  const showDrainageOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Drainage') || role.startsWith('Underground'));

  const showWaterOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Water Supply'));

  const showElectricCableOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Electric Cable'));

  const showTelecomCableOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Telecom Cable'));

  useEffect(() => {
    if (roles && roles.length > 0) {
      const allowedTypes = [
        showDrainageOptions && 'DRAINAGE',
        showWaterOptions && 'WATER_SUPPLY',
        showElectricCableOptions && 'ELECTRIC_CABLE',
        showTelecomCableOptions && 'TELECOM_CABLE',
      ].filter(Boolean) as string[];
      if (allowedTypes.length === 1) {
        setInfraFilter(allowedTypes[0]);
      }
    }
  }, [roles, showDrainageOptions, showWaterOptions, showElectricCableOptions, showTelecomCableOptions]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const users = await userApi.list({ fields: ['name', 'full_name', 'email', 'first_name', 'last_name'], limit_page_length: 200 });
        const map: Record<string, string> = {};
        users.forEach((u: any) => {
          map[u.name] = u.full_name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email || u.name;
        });
        setUserMap(map);
      } catch (err) {
        console.error("Failed to fetch users", err);
      }
    };
    fetchUsers();
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await undergroundWorkOrderApi.list({
        fields: ['name', 'work_order_code', 'work_type', 'status', 'priority_level', 'assigned_person', 'expected_start_date', 'expected_end_date', 'infrastructure_type'],
        order_by: 'expected_start_date desc', limit_page_length: 100,
      });
      setData(result);
      if (result.length > 0) {
        try {
          const workOrderNames = result.map((r: any) => r.name).filter(Boolean);
          const logs = await drainageWorkLogApi.list({
            fields: ['work_order', 'progress_percent', 'log_datetime'],
            filters: [['work_order', 'in', workOrderNames]],
            order_by: 'log_datetime desc',
            limit_page_length: 500,
          });
          const map: Record<string, number> = {};
          logs.forEach((log: any) => {
            if (log.work_order && !(log.work_order in map) && log.progress_percent != null)
              map[log.work_order] = log.progress_percent;
          });
          setProgressMap(map);
        } catch { /* progress is optional */ }
      }
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filtered = data.filter(item => {
    const matchSearch = !search || item.work_order_code?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = !statusFilter || item.status === statusFilter;
    const matchPriority = !priorityFilter || item.priority_level === priorityFilter;
    const matchWorkType = !workTypeFilter || item.work_type === workTypeFilter;
    const matchInfra = !infraFilter || item.infrastructure_type === infraFilter;
    return matchSearch && matchStatus && matchPriority && matchWorkType && matchInfra;
  });

  const hasFilters = search || statusFilter || priorityFilter || workTypeFilter || infraFilter;

  const openWorkLogDialog = (row: UndergroundWorkOrder) => {
    setWorkLogRow(row);
    setWorkLogValues({
      log_datetime: new Date().toISOString().slice(0, 16),
      progress_percent: progressMap[row.name] ?? 0,
    });
  };
  const openAcceptanceDialog = (row: UndergroundWorkOrder) => {
    setAcceptanceRow(row);
    setAcceptanceValues({
      acceptance_date: new Date().toISOString().slice(0, 10),
      flow_test_passed: 0,
      rework_required: 0,
      close_work_order: 0,
    });
    setAcceptanceImages([]);
  };
  const setWL = (f: string, v: any) => setWorkLogValues(p => ({ ...p, [f]: v }));
  const setAC = (f: string, v: any) => setAcceptanceValues(p => ({ ...p, [f]: v }));

  const handleSaveWorkLog = async () => {
    if (!workLogRow) return;
    setWorkLogSaving(true);
    try {
      await drainageWorkLogApi.create({
        ...workLogValues,
        work_log_code: generateCode('WL'),
        work_order: workLogRow.name,
        component_replaced_type: workLogValues.component_replaced
          ? 'Underground Replaced Component'
          : undefined,
      } as any);
      const newStatus = (workLogValues.progress_percent ?? 0) >= 100
        ? 'Completed Pending Acceptance'
        : 'In Progress';
      await undergroundWorkOrderApi.update(workLogRow.name, { status: newStatus });
      setToast({ open: true, message: 'Tạo nhật ký thi công thành công', severity: 'success' });
      setWorkLogRow(null);
      fetchData();
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setWorkLogSaving(false); }
  };

  const handleSaveAcceptance = async () => {
    if (!acceptanceRow) return;
    setAcceptanceSaving(true);
    try {
      await drainageAcceptanceApi.create({
        ...acceptanceValues,
        acceptance_code: generateCode('AC'),
        work_order: acceptanceRow.name,
        acceptance_images: acceptanceImages,
      } as any);
      setToast({ open: true, message: 'Tạo biên bản nghiệm thu thành công', severity: 'success' });
      setAcceptanceRow(null);
      setAcceptanceImages([]);
      fetchData();
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setAcceptanceSaving(false); }
  };

  const handleExport = () => {
    const rows = filtered.map(row => {
      const status = DRAIN_WORK_ORDER_STATUS_OPTIONS.find(o => o.value === row.status);
      return {
        work_order_code: row.work_order_code,
        infrastructure_type: getInfrastructureTypeLabel(row.infrastructure_type),
        work_type: row.work_type ? (workTypeMap[row.work_type] || row.work_type) : '—',
        status: status?.label || row.status || '—',
        status_color: status?.color,
        priority_level: row.priority_level ? (priorityMap[row.priority_level] || row.priority_level) : '—',
        assigned_unit: row.assigned_unit ? (unitMap[row.assigned_unit] || row.assigned_unit) : '—',
        expected_start_date: parseFrappeDatetime(row.expected_start_date) ?? undefined,
        expected_end_date: parseFrappeDatetime(row.expected_end_date) ?? undefined,
        progress: progressMap[row.name] ?? 0,
      };
    });
    return exportWorkOrderList(rows);
  };

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await undergroundWorkOrderApi.delete(deleteItem.name);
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
          Phiếu công việc hạ tầng kỹ thuật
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
          <Box sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: 0 }}>
            <ExportButton
              size="medium"
              disabled={filtered.length === 0}
              onExport={handleExport}
              sx={{ ...actionBtnSquareSx, width: '100%' }}
            />
          </Box>
          {hasPerm('work_orders:assign') && (
            <Button
              variant="contained"
              onClick={() => router.push('/work-orders/create')}
              size="medium"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Tạo lệnh
            </Button>
          )}
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card sx={filterBarCardSx}>
          <CardContent sx={filterBarContentSx}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={2.25}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder='Tìm mã lệnh công việc'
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
                  <Select
                    value={infraFilter}
                    label='Phân hệ'
                    onChange={e => { setInfraFilter(e.target.value); setPage(0); }}
                    disabled={[showDrainageOptions, showWaterOptions, showElectricCableOptions, showTelecomCableOptions].filter(Boolean).length <= 1}
                  >
                    {[showDrainageOptions, showWaterOptions, showElectricCableOptions, showTelecomCableOptions].filter(Boolean).length > 1 && (
                      <MenuItem value=''><em>Tất cả</em></MenuItem>
                    )}
                    {showDrainageOptions && <MenuItem value='DRAINAGE'>Thoát nước</MenuItem>}
                    {showWaterOptions && <MenuItem value='WATER_SUPPLY'>Cấp nước</MenuItem>}
                    {showElectricCableOptions && <MenuItem value='ELECTRIC_CABLE'>Cáp điện ngầm</MenuItem>}
                    {showTelecomCableOptions && <MenuItem value='TELECOM_CABLE'>Cáp viễn thông</MenuItem>}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <Box sx={filterFormControlSx}>
                  <DrainageCategorySelect size="small" doctype="Drain Maintenance Action" labelField="action_type_name" label="Loại công việc" value={workTypeFilter} onChange={v => { setWorkTypeFilter(v); setPage(0); }} />
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <Box sx={filterFormControlSx}>
                  <DrainageCategorySelect size="small" doctype="Drain Priority Level" labelField="priority_level_name" label="Mức độ ưu tiên" value={priorityFilter} onChange={v => { setPriorityFilter(v); setPage(0); }} />
                </Box>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth size="small" sx={filterFormControlSx}>
                  <InputLabel>Trạng thái</InputLabel>
                  <Select value={statusFilter} label='Trạng thái' onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {DRAIN_WORK_ORDER_STATUS_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={12} md={1.75} display="flex" justifyContent="flex-end" sx={{ visibility: hasFilters ? 'visible' : 'hidden' }}>
                <Button
                  variant="text"
                  color="error"
                  startIcon={<i className="ri-filter-off-line" />}
                  onClick={() => {
                    setSearch(''); setStatusFilter(''); setPriorityFilter(''); setWorkTypeFilter('');
                    const allowedTypes = [
                      showDrainageOptions && 'DRAINAGE',
                      showWaterOptions && 'WATER_SUPPLY',
                      showElectricCableOptions && 'ELECTRIC_CABLE',
                      showTelecomCableOptions && 'TELECOM_CABLE',
                    ].filter(Boolean) as string[];
                    setInfraFilter(allowedTypes.length === 1 ? allowedTypes[0] : '');
                  }}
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
            <Table size="small" sx={{ minWidth: 1050, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Mã số</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 160 }}><strong>Loại</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 120 }}><strong>Hạ tầng</strong></TableCell>
                  <TableCell align="center" sx={{ py: 1, minWidth: 160 }}><strong>Độ ưu tiên</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 220 }}><strong>Người thực hiện</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 120 }}><strong>Tiến độ</strong></TableCell>
                  <TableCell align="center" sx={{ py: 1, width: 100 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>Chưa có lệnh công việc nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => {
                  const status = DRAIN_WORK_ORDER_STATUS_OPTIONS.find(o => o.value === row.status);
                  return (
                    <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/work-orders/' + encodeURIComponent(row.name || ''))}>
                      <TableCell sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                        <Box display="flex" flexDirection="column" gap={0.5}>
                          <CopyableCode code={row.work_order_code || row.name} />
                          {status && (
                            (() => {
                              const colorStr = status.color as string;
                              const dotColor = colorStr === 'primary' ? '#1976d2' :
                                               colorStr === 'success' ? '#2e7d32' :
                                               colorStr === 'warning' ? '#ed6c02' :
                                               colorStr === 'error' ? '#d32f2f' :
                                               colorStr === 'info' ? '#0288d1' :
                                               colorStr === 'secondary' ? '#9c27b0' : '#757575';
                              return (
                                <Typography variant="caption" sx={{ color: dotColor, fontWeight: 600, fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                                  {status.label}
                                </Typography>
                              );
                            })()
                          )}
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Box display="flex" flexDirection="column" gap={0.25}>
                          <Typography
                            variant="body2"
                            sx={{
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              wordBreak: 'break-word',
                              fontWeight: 500,
                            }}
                          >
                            {row.work_type ? (workTypeMap[row.work_type] || row.work_type) : '—'}
                          </Typography>
                        </Box>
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
                      <TableCell align="center">
                        {row.priority_level ? (
                          (() => {
                            const priLabel = priorityMap[row.priority_level] || row.priority_level;
                            const isHigh = row.priority_level.toLowerCase().includes('high') || row.priority_level.toLowerCase().includes('khẩn') || row.priority_level.toLowerCase().includes('emergency');
                            const isMedium = row.priority_level.toLowerCase().includes('medium') || row.priority_level.toLowerCase().includes('trung');
                            const props = isHigh ? { color: '#d32f2f', bgcolor: '#ffebee' } :
                                          isMedium ? { color: '#ed6c02', bgcolor: '#fff3e0' } :
                                          { color: '#757575', bgcolor: '#f5f5f5' };
                            return (
                              <Chip
                                size="small"
                                label={priLabel}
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
                      <TableCell>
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
                          {row.assigned_person ? (userMap[row.assigned_person] || row.assigned_person) : '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          const progress = progressMap[row.name] != null ? Math.round(progressMap[row.name]) : 0;
                          return (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <LinearProgress variant="determinate" value={progress} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
                              <Typography variant="caption" sx={{ minWidth: 32 }}>{progress}%</Typography>
                            </Box>
                          );
                        })()}
                      </TableCell>
                      <TableCell align="center" sx={{ whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
                        <Box display="flex" alignItems="center" justifyContent="center" gap={0.5}>
                          {hasPerm('work_orders:assign') && (() => {
                            const rowLocked = !bypassLock && WO_LOCKED_EDIT_STATUSES.includes(row.status || '');
                            return (
                              <Tooltip title={rowLocked ? lockedMessage(getOptionLabel(DRAIN_WORK_ORDER_STATUS_OPTIONS, row.status) || row.status || '') : 'Chi tiết / Sửa'}>
                                <span>
                                  <IconButton size="small" color="primary" disabled={rowLocked} onClick={() => router.push('/work-orders/' + encodeURIComponent(row.name || '') + '?edit=true')}>
                                    <i className="ri-edit-line" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            );
                          })()}
                          <Tooltip title="Thao tác khác">
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenMenu(e, row);
                              }}
                            >
                              <i className="ri-more-fill" />
                            </IconButton>
                          </Tooltip>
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

      <Dialog open={!!workLogRow} onClose={() => setWorkLogRow(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Thêm nhật ký thi công
          {workLogRow && <Typography variant="body2" color="text.secondary" component="span" sx={{ ml: 1 }}>— {workLogRow.work_order_code} ({getInfrastructureTypeLabel(workLogRow.infrastructure_type)})</Typography>}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Ngày thi công *" type="datetime-local" value={workLogValues.log_datetime || ''} onChange={e => setWL('log_datetime', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Tiến độ (%)" type="number" inputProps={{ min: 0, max: 100 }} value={workLogValues.progress_percent ?? ''} onChange={e => setWL('progress_percent', e.target.value === '' ? '' : Number(e.target.value))} helperText="0 – 100" />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Người thực hiện" value={workLogValues.executor_name || ''} onChange={e => setWL('executor_name', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Đơn vị thi công" value={workLogValues.execution_team || ''} onChange={e => setWL('execution_team', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <DrainageCategorySelect
                size="small"
                fullWidth
                doctype={'Underground Replaced Component'}
                labelField="component_name"
                label="Thành phần thay thế"
                value={workLogValues.component_replaced || ''}
                onChange={v => setWL('component_replaced', v)}
              />
            </Grid>
            {workLogRow?.infrastructure_type !== 'WATER_SUPPLY' && (
              <Grid item xs={12} sm={6}>
                <TextField size="small" fullWidth label="Bùn nạo vét (m³)" type="number" value={workLogValues.sediment_volume_m3 ?? ''} onChange={e => setWL('sediment_volume_m3', e.target.value)} />
              </Grid>
            )}
            <Grid item xs={12}>
              <TextField size="small" fullWidth label="Vật tư sử dụng" value={workLogValues.material_used || ''} onChange={e => setWL('material_used', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField size="small" fullWidth multiline rows={3} label="Kết quả / mô tả công việc" value={workLogValues.work_result || ''} onChange={e => setWL('work_result', e.target.value)} />
            </Grid>
            <Grid item xs={12}>
              <TextField size="small" fullWidth multiline rows={2} label="Phát sinh / vấn đề" value={workLogValues.issue_found || ''} onChange={e => setWL('issue_found', e.target.value)} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setWorkLogRow(null)}>Hủy</Button>
          <Button variant="contained" onClick={handleSaveWorkLog} disabled={workLogSaving}>{workLogSaving ? 'Đang lưu...' : 'Lưu nhật ký'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!acceptanceRow} onClose={() => setAcceptanceRow(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Thêm biên bản nghiệm thu
          {acceptanceRow && <Typography variant="body2" color="text.secondary" component="span" sx={{ ml: 1 }}>— {acceptanceRow.work_order_code} ({getInfrastructureTypeLabel(acceptanceRow.infrastructure_type)})</Typography>}
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ pt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Ngày nghiệm thu *" type="date" value={acceptanceValues.acceptance_date || ''} onChange={e => setAC('acceptance_date', e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Người nghiệm thu" value={acceptanceValues.accepted_by || ''} onChange={e => setAC('accepted_by', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField size="small" fullWidth label="Đơn vị nghiệm thu" value={acceptanceValues.acceptance_unit || ''} onChange={e => setAC('acceptance_unit', e.target.value)} />
            </Grid>
            {acceptanceRow?.infrastructure_type !== 'WATER_SUPPLY' && (
              <>
                <Grid item xs={12} sm={6}>
                  <TextField size="small" fullWidth label="Tỷ lệ tắc nghẽn sau (%)" type="number" inputProps={{ min: 0, max: 100 }} value={acceptanceValues.blockage_percent_after ?? ''} onChange={e => setAC('blockage_percent_after', e.target.value)} />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField size="small" fullWidth label="Độ sâu bùn sau (cm)" type="number" value={acceptanceValues.sediment_depth_after_cm ?? ''} onChange={e => setAC('sediment_depth_after_cm', e.target.value)} />
                </Grid>
                <Grid item xs={12} sm={6} sx={{ display: 'flex', alignItems: 'center' }}>
                  <FormControlLabel control={<Checkbox checked={!!acceptanceValues.flow_test_passed} onChange={e => setAC('flow_test_passed', e.target.checked ? 1 : 0)} />} label="Thông dòng đạt yêu cầu" />
                </Grid>
              </>
            )}
            <Grid item xs={12}>
              <DrainageCategorySelect size="small" doctype="Drain Acceptance Result" labelField="result_name" label="Kết quả nghiệm thu *" value={acceptanceValues.acceptance_result || ''} onChange={v => setAC('acceptance_result', v)} />
            </Grid>
            <Grid item xs={12}>
              <TextField size="small" fullWidth multiline rows={2} label="Ghi chú nghiệm thu" value={acceptanceValues.acceptance_note || ''} onChange={e => setAC('acceptance_note', e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6} sx={{ display: 'flex', alignItems: 'center' }}>
              <FormControlLabel control={<Checkbox checked={!!acceptanceValues.rework_required} onChange={e => setAC('rework_required', e.target.checked ? 1 : 0)} />} label="Yêu cầu làm lại" />
            </Grid>
            {!!acceptanceValues.rework_required && (
              <Grid item xs={12}>
                <TextField size="small" fullWidth multiline rows={2} label="Lý do làm lại" value={acceptanceValues.rework_note || ''} onChange={e => setAC('rework_note', e.target.value)} />
              </Grid>
            )}
            <Grid item xs={12} sm={6} sx={{ display: 'flex', alignItems: 'center' }}>
              <FormControlLabel control={<Checkbox checked={!!acceptanceValues.close_work_order} onChange={e => setAC('close_work_order', e.target.checked ? 1 : 0)} />} label="Đóng lệnh công việc" />
            </Grid>
            <Grid item xs={12}>
              <Typography variant="body2" sx={{ mb: 1 }}>Ảnh nghiệm thu</Typography>
              <MediaPickerMulti
                label="Ảnh nghiệm thu"
                value={acceptanceImages}
                onChange={setAcceptanceImages}
                accept={['image']}
                sourceDoctype="Drainage Acceptance"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAcceptanceRow(null)}>Hủy</Button>
          <Button variant="contained" color="warning" onClick={handleSaveAcceptance} disabled={acceptanceSaving}>{acceptanceSaving ? 'Đang lưu...' : 'Lưu nghiệm thu'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa lệnh &quot;{deleteItem?.work_order_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteItem(null)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>

      <Menu
        anchorEl={menuAnchorEl}
        open={Boolean(menuAnchorEl)}
        onClose={handleCloseMenu}
      >
        <MenuItem
          onClick={() => {
            if (menuRow) {
              openWorkLogDialog(menuRow);
            }
            handleCloseMenu();
          }}
        >
          <i className="ri-file-list-3-line" style={{ marginRight: '8px', color: '#4caf50' }} />
          Thêm nhật ký thi công
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (menuRow) {
              openAcceptanceDialog(menuRow);
            }
            handleCloseMenu();
          }}
        >
          <i className="ri-award-line" style={{ marginRight: '8px', color: '#ff9800' }} />
          Thêm biên bản nghiệm thu
        </MenuItem>
        {hasPerm('work_orders:assign') && (
          <MenuItem
            disabled={!bypassLock && !WO_DELETABLE_STATUSES.includes(menuRow?.status || '')}
            onClick={() => {
              if (menuRow) {
                setDeleteItem(menuRow);
              }
              handleCloseMenu();
            }}
            sx={{ color: 'error.main' }}
          >
            <i className="ri-delete-bin-line" style={{ marginRight: '8px' }} />
            Xóa
          </MenuItem>
        )}
      </Menu>
    </div>
  );
}
