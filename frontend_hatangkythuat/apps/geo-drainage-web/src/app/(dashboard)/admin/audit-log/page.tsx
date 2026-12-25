'use client';
import React, { useState, useEffect, useMemo } from 'react';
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
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import DialogContentText from '@mui/material/DialogContentText';
import CircularProgress from '@mui/material/CircularProgress';
import { toast } from 'react-toastify';
import { undergroundApi } from '@/lib/services/undergroundApi';
import { formatChangeHistoryNote } from '@/utils/undergroundOptions';
import { useUser } from '@/lib/store/UserContext';
import {
  pageTitleSx,
  headerActionsBoxSx,
  actionBtnSquareSx,
  filterBarCardSx,
  filterBarContentSx,
  searchInputSx,
  filterFormControlSx,
  resetFilterButtonSx,
} from '@/styles/drainageManagement';

// Khớp với ALLOWED_DOCTYPES ở apps/appgeo/appgeo/underground_infrastructure/api/audit.py —
// thêm doctype mới ở backend thì cũng phải thêm nhãn tiếng Việt ở đây (giống cách ROLE_LABEL
// đang được map cứng ở frontend cho các role).
const DOCTYPE_LABEL: Record<string, string> = {
  'Underground Asset': 'Tài sản',
  'Underground Incident': 'Sự cố',
  'Underground Inspection': 'Kiểm tra',
  'Underground Work Order': 'Phiếu công việc',
  'Drainage Acceptance': 'Nghiệm thu',
};

interface AuditLogRow {
  datetime: string;
  by: string;
  doctype: string;
  docname: string;
  changes: { fieldname: string; label: string; old: any; new: any }[];
}

interface LoginHistoryRow {
  name: string;
  user: string;
  full_name: string;
  operation: string;
  status: string;
  ip_address: string;
  subject: string;
  creation: string;
}

// Tạm ẩn tab "Người dùng đang online" — code đã sẵn sàng, chỉ chưa muốn hiện lên UI để
// mở rộng thêm (vd theo dõi phiên SSO) trước khi bật chính thức. Đổi lại true khi cần.
const SHOW_ONLINE_SESSIONS_TAB = false;

interface OnlineSessionRow {
  sid_hash: string;
  user: string;
  full_name: string;
  ip_address: string;
  user_agent: string;
  last_active: string;
  is_current: boolean;
}

export default function AuditLogPage() {
  const { roles: currentRoles, hasPerm } = useUser();
  const isAdmin = useMemo(
    () => hasPerm('admin:users') || currentRoles.includes('App Super Admin') || currentRoles.includes('System Manager'),
    [currentRoles, hasPerm],
  );

  const [tab, setTab] = useState(0);
  const [showFilters, setShowFilters] = useState(false);

  // Tab 0 — Thay đổi dữ liệu
  const [doctypeFilter, setDoctypeFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [rows, setRows] = useState<AuditLogRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailRow, setDetailRow] = useState<AuditLogRow | null>(null);

  // Tab 1 — Lịch sử đăng nhập (state riêng, không lẫn với tab 0)
  const [loginStatusFilter, setLoginStatusFilter] = useState('');
  const [loginDateFrom, setLoginDateFrom] = useState('');
  const [loginDateTo, setLoginDateTo] = useState('');
  const [loginSearch, setLoginSearch] = useState('');
  const [loginPage, setLoginPage] = useState(0);
  const [loginRowsPerPage, setLoginRowsPerPage] = useState(20);
  const [loginRows, setLoginRows] = useState<LoginHistoryRow[]>([]);
  const [loginTotal, setLoginTotal] = useState(0);
  const [loginLoading, setLoginLoading] = useState(true);
  const [loginError, setLoginError] = useState('');

  // Tab 2 — Người dùng đang online (state riêng, không có bộ lọc nâng cao — chỉ 1 ô tìm)
  const [onlineSearch, setOnlineSearch] = useState('');
  const [onlinePage, setOnlinePage] = useState(0);
  const [onlineRowsPerPage, setOnlineRowsPerPage] = useState(20);
  const [onlineRows, setOnlineRows] = useState<OnlineSessionRow[]>([]);
  const [onlineTotal, setOnlineTotal] = useState(0);
  const [onlineLoading, setOnlineLoading] = useState(true);
  const [onlineError, setOnlineError] = useState('');
  const [revokeRow, setRevokeRow] = useState<OnlineSessionRow | null>(null);
  const [revoking, setRevoking] = useState(false);

  const hasActiveFilters = tab === 0
    ? !!(doctypeFilter || dateFrom || dateTo || search)
    : !!(loginStatusFilter || loginDateFrom || loginDateTo || loginSearch);

  const clearFilters = () => {
    if (tab === 0) {
      setDoctypeFilter(''); setDateFrom(''); setDateTo(''); setSearch(''); setPage(0);
    } else {
      setLoginStatusFilter(''); setLoginDateFrom(''); setLoginDateTo(''); setLoginSearch(''); setLoginPage(0);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    undergroundApi.listChangeHistory({
      doctype: doctypeFilter || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      search: search || undefined,
      limit: rowsPerPage,
      offset: page * rowsPerPage,
    }).then(res => {
      if (cancelled) return;
      setRows(res.data as AuditLogRow[]);
      setTotal(res.total);
    }).catch(e => {
      if (cancelled) return;
      setError(e?.message || 'Không tải được nhật ký hoạt động');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true };
  }, [isAdmin, doctypeFilter, dateFrom, dateTo, search, page, rowsPerPage]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    setLoginLoading(true);
    setLoginError('');
    undergroundApi.listLoginHistory({
      status: loginStatusFilter || undefined,
      date_from: loginDateFrom || undefined,
      date_to: loginDateTo || undefined,
      search: loginSearch || undefined,
      limit: loginRowsPerPage,
      offset: loginPage * loginRowsPerPage,
    }).then(res => {
      if (cancelled) return;
      setLoginRows(res.data as LoginHistoryRow[]);
      setLoginTotal(res.total);
    }).catch(e => {
      if (cancelled) return;
      setLoginError(e?.message || 'Không tải được lịch sử đăng nhập');
    }).finally(() => {
      if (!cancelled) setLoginLoading(false);
    });
    return () => { cancelled = true };
  }, [isAdmin, loginStatusFilter, loginDateFrom, loginDateTo, loginSearch, loginPage, loginRowsPerPage]);

  const fetchOnlineSessions = () => {
    setOnlineLoading(true);
    setOnlineError('');
    return undergroundApi.listOnlineSessions({
      search: onlineSearch || undefined,
      limit: onlineRowsPerPage,
      offset: onlinePage * onlineRowsPerPage,
    }).then(res => {
      setOnlineRows(res.data as OnlineSessionRow[]);
      setOnlineTotal(res.total);
    }).catch(e => {
      setOnlineError(e?.message || 'Không tải được danh sách người dùng đang online');
    }).finally(() => setOnlineLoading(false));
  };

  useEffect(() => {
    if (!isAdmin || !SHOW_ONLINE_SESSIONS_TAB) return;
    fetchOnlineSessions();
    // Dữ liệu "đang online" cần cập nhật gần-thời-gian-thực, giống cách NotificationDropdown
    // poll 30s — không chỉ fetch 1 lần khi vào trang.
    const interval = setInterval(fetchOnlineSessions, 30_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, onlineSearch, onlinePage, onlineRowsPerPage]);

  const handleRevoke = async () => {
    if (!revokeRow) return;
    setRevoking(true);
    try {
      await undergroundApi.revokeSession(revokeRow.sid_hash);
      toast.success(`Đã đăng xuất ${revokeRow.full_name || revokeRow.user}`);
      setRevokeRow(null);
      fetchOnlineSessions();
    } catch (e: any) {
      toast.error(`Lỗi: ${e.message}`);
    } finally {
      setRevoking(false);
    }
  };

  if (!isAdmin) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity='warning'>
          Bạn không có quyền truy cập trang này. Yêu cầu role <strong>System Manager</strong> hoặc{' '}
          <strong>App Super Admin</strong>.
        </Alert>
      </Box>
    );
  }

  return (
    <div>
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', sm: 'row' },
          alignItems: { xs: 'stretch', sm: 'center' },
          justifyContent: 'space-between',
          gap: 2,
          mb: 2.5,
        }}
      >
        <Typography variant='h5' sx={pageTitleSx}>
          Nhật ký hoạt động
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
        </Box>
      </Box>

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label="Thay đổi dữ liệu" />
        <Tab label="Lịch sử đăng nhập" />
        {SHOW_ONLINE_SESSIONS_TAB && <Tab label="Người dùng đang online" />}
      </Tabs>

      {tab === 0 && error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}
      {tab === 1 && loginError && <Alert severity='error' sx={{ mb: 2 }}>{loginError}</Alert>}
      {tab === 2 && onlineError && <Alert severity='error' sx={{ mb: 2 }}>{onlineError}</Alert>}

      {tab === 0 && (
        <Collapse in={showFilters}>
          <Card sx={filterBarCardSx}>
            <CardContent sx={filterBarContentSx}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} sm={6} md={2.5}>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder='Tìm theo người thực hiện'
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
                <Grid item xs={12} sm={6} md={2.5}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Loại dữ liệu</InputLabel>
                    <Select value={doctypeFilter} label='Loại dữ liệu' onChange={e => { setDoctypeFilter(e.target.value); setPage(0); }}>
                      <MenuItem value=''><em>Tất cả</em></MenuItem>
                      {Object.entries(DOCTYPE_LABEL).map(([value, label]) => (
                        <MenuItem key={value} value={value}>{label}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6} md={2.5}>
                  <TextField
                    size="small"
                    fullWidth
                    type="date"
                    label="Từ ngày"
                    InputLabelProps={{ shrink: true }}
                    value={dateFrom}
                    onChange={e => { setDateFrom(e.target.value); setPage(0); }}
                    sx={filterFormControlSx}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={2.5}>
                  <TextField
                    size="small"
                    fullWidth
                    type="date"
                    label="Đến ngày"
                    InputLabelProps={{ shrink: true }}
                    value={dateTo}
                    onChange={e => { setDateTo(e.target.value); setPage(0); }}
                    sx={filterFormControlSx}
                  />
                </Grid>
                <Grid item xs={12} sm={12} md={2} display="flex" justifyContent="flex-end" sx={{ visibility: hasActiveFilters ? 'visible' : 'hidden' }}>
                  <Button
                    variant="text"
                    color="error"
                    startIcon={<i className="ri-filter-off-line" />}
                    onClick={clearFilters}
                    size="small"
                    fullWidth
                    sx={resetFilterButtonSx(hasActiveFilters)}
                  >
                    Xóa bộ lọc
                  </Button>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Collapse>
      )}

      {tab === 1 && (
        <Collapse in={showFilters}>
          <Card sx={filterBarCardSx}>
            <CardContent sx={filterBarContentSx}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} sm={6} md={2.5}>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder='Tìm theo tài khoản'
                    value={loginSearch}
                    onChange={e => { setLoginSearch(e.target.value); setLoginPage(0); }}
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
                <Grid item xs={12} sm={6} md={2.5}>
                  <FormControl fullWidth size="small" sx={filterFormControlSx}>
                    <InputLabel>Trạng thái</InputLabel>
                    <Select value={loginStatusFilter} label='Trạng thái' onChange={e => { setLoginStatusFilter(e.target.value); setLoginPage(0); }}>
                      <MenuItem value=''><em>Tất cả</em></MenuItem>
                      <MenuItem value='Success'>Thành công</MenuItem>
                      <MenuItem value='Failed'>Thất bại</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6} md={2.5}>
                  <TextField
                    size="small"
                    fullWidth
                    type="date"
                    label="Từ ngày"
                    InputLabelProps={{ shrink: true }}
                    value={loginDateFrom}
                    onChange={e => { setLoginDateFrom(e.target.value); setLoginPage(0); }}
                    sx={filterFormControlSx}
                  />
                </Grid>
                <Grid item xs={12} sm={6} md={2.5}>
                  <TextField
                    size="small"
                    fullWidth
                    type="date"
                    label="Đến ngày"
                    InputLabelProps={{ shrink: true }}
                    value={loginDateTo}
                    onChange={e => { setLoginDateTo(e.target.value); setLoginPage(0); }}
                    sx={filterFormControlSx}
                  />
                </Grid>
                <Grid item xs={12} sm={12} md={2} display="flex" justifyContent="flex-end" sx={{ visibility: hasActiveFilters ? 'visible' : 'hidden' }}>
                  <Button
                    variant="text"
                    color="error"
                    startIcon={<i className="ri-filter-off-line" />}
                    onClick={clearFilters}
                    size="small"
                    fullWidth
                    sx={resetFilterButtonSx(hasActiveFilters)}
                  >
                    Xóa bộ lọc
                  </Button>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Collapse>
      )}

      {tab === 0 && (
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small' sx={{ minWidth: 950, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Thời gian</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 140 }}><strong>Loại dữ liệu</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Mã bản ghi</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 160 }}><strong>Người thực hiện</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 260 }}><strong>Nội dung thay đổi</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 5 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : rows.length === 0 ? (
                  <TableRow><TableCell colSpan={5} align='center' sx={{ py: 6, color: 'text.secondary' }}>Chưa có thay đổi nào.</TableCell></TableRow>
                ) : rows.map((row, idx) => {
                  const note = formatChangeHistoryNote(row.doctype, row.changes);
                  const lines = note.split('\n');
                  return (
                    <TableRow
                      key={`${row.docname}-${row.datetime}-${idx}`}
                      hover
                      sx={{ cursor: 'pointer' }}
                      onClick={() => setDetailRow(row)}
                    >
                      <TableCell sx={{ py: 0.75, whiteSpace: 'nowrap' }}>
                        {new Date(row.datetime).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                      </TableCell>
                      <TableCell sx={{ py: 0.75 }}>
                        <Chip size="small" label={DOCTYPE_LABEL[row.doctype] || row.doctype} />
                      </TableCell>
                      <TableCell sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.8rem' }}>{row.docname}</TableCell>
                      <TableCell sx={{ py: 0.75 }}>{row.by}</TableCell>
                      <TableCell sx={{ py: 0.75 }}>
                        <Typography variant="body2" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 380 }}>
                          {lines[0]}
                        </Typography>
                        {lines.length > 1 && (
                          <Typography variant="caption" color="text.secondary">
                            +{lines.length - 1} thay đổi khác
                          </Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <DataTablePagination
            count={total}
            page={page}
            onPageChange={setPage}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={n => { setRowsPerPage(n); setPage(0); }}
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </CardContent>
      </Card>
      )}

      {tab === 1 && (
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small' sx={{ minWidth: 800, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Thời gian</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 200 }}><strong>Người dùng</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 110 }}><strong>Loại</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 120 }}><strong>Trạng thái</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 130 }}><strong>IP</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 200 }}><strong>Ghi chú</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loginLoading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 6 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : loginRows.length === 0 ? (
                  <TableRow><TableCell colSpan={6} align='center' sx={{ py: 6, color: 'text.secondary' }}>Chưa có lịch sử đăng nhập nào.</TableCell></TableRow>
                ) : loginRows.map(row => (
                  <TableRow key={row.name}>
                    <TableCell sx={{ py: 0.75, whiteSpace: 'nowrap' }}>
                      {new Date(row.creation).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Typography variant="body2">{row.full_name || row.user}</Typography>
                      {row.full_name && (
                        <Typography variant="caption" color="text.secondary">{row.user}</Typography>
                      )}
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Chip size="small" label={row.operation === 'Login' ? 'Đăng nhập' : 'Đăng xuất'} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Chip
                        size="small"
                        label={row.status === 'Success' ? 'Thành công' : 'Thất bại'}
                        color={row.status === 'Success' ? 'success' : 'error'}
                      />
                    </TableCell>
                    <TableCell sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.8rem' }}>{row.ip_address || '—'}</TableCell>
                    <TableCell sx={{ py: 0.75, color: 'text.secondary' }}>{row.status === 'Failed' ? (row.subject || '—') : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <DataTablePagination
            count={loginTotal}
            page={loginPage}
            onPageChange={setLoginPage}
            rowsPerPage={loginRowsPerPage}
            onRowsPerPageChange={n => { setLoginRowsPerPage(n); setLoginPage(0); }}
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </CardContent>
      </Card>
      )}

      {tab === 2 && (
      <Card>
        <CardContent>
          <TextField
            size="small"
            placeholder="Tìm theo người dùng"
            value={onlineSearch}
            onChange={e => { setOnlineSearch(e.target.value); setOnlinePage(0); }}
            sx={{ ...searchInputSx, mb: 2, minWidth: 260 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <i className="ri-search-line" style={{ color: '#888' }} />
                </InputAdornment>
              ),
            }}
          />
          <TableContainer>
            <Table size='small' sx={{ minWidth: 900, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 220 }}><strong>Người dùng</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 130 }}><strong>IP</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 220 }}><strong>Thiết bị</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Hoạt động gần nhất</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, width: 130 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {onlineLoading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 5 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : onlineRows.length === 0 ? (
                  <TableRow><TableCell colSpan={5} align='center' sx={{ py: 6, color: 'text.secondary' }}>Không có ai đang online.</TableCell></TableRow>
                ) : onlineRows.map(row => (
                  <TableRow key={row.sid_hash}>
                    <TableCell sx={{ py: 0.75 }}>
                      <Typography variant="body2">
                        {row.full_name || row.user}
                        {row.is_current && (
                          <Chip size="small" label="Phiên của bạn" color="info" sx={{ ml: 1, height: 20 }} />
                        )}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">{row.user}</Typography>
                    </TableCell>
                    <TableCell sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.8rem' }}>{row.ip_address || '—'}</TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Typography variant="body2" sx={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>
                        {row.user_agent || '—'}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: 0.75, whiteSpace: 'nowrap' }}>
                      {new Date(row.last_active).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </TableCell>
                    <TableCell align='center' sx={{ py: 0.75 }}>
                      <Tooltip title={row.is_current ? 'Đây là phiên bạn đang dùng' : ''}>
                        <span>
                          <Button
                            size="small"
                            variant="outlined"
                            color="error"
                            disabled={row.is_current}
                            startIcon={<i className="ri-logout-box-line" />}
                            onClick={() => setRevokeRow(row)}
                          >
                            Đăng xuất
                          </Button>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <DataTablePagination
            count={onlineTotal}
            page={onlinePage}
            onPageChange={setOnlinePage}
            rowsPerPage={onlineRowsPerPage}
            onRowsPerPageChange={n => { setOnlineRowsPerPage(n); setOnlinePage(0); }}
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </CardContent>
      </Card>
      )}

      <Dialog open={!!revokeRow} onClose={() => !revoking && setRevokeRow(null)}>
        <DialogTitle>Đăng xuất từ xa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Đăng xuất phiên đăng nhập của <strong>{revokeRow?.full_name || revokeRow?.user}</strong>?
            Người dùng sẽ bị thoát ra ở lần thao tác tiếp theo.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRevokeRow(null)} disabled={revoking}>Hủy</Button>
          <Button onClick={handleRevoke} variant="contained" color="error" disabled={revoking} startIcon={revoking ? <CircularProgress size={16} /> : undefined}>
            Đăng xuất
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!detailRow} onClose={() => setDetailRow(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Chi tiết thay đổi</DialogTitle>
        <DialogContent>
          {detailRow && (
            <Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                {DOCTYPE_LABEL[detailRow.doctype] || detailRow.doctype} · {detailRow.docname} · {detailRow.by} ·{' '}
                {new Date(detailRow.datetime).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </Typography>
              <Box component="ul" sx={{ pl: 2, m: 0 }}>
                {formatChangeHistoryNote(detailRow.doctype, detailRow.changes).split('\n').map((line, i) => (
                  <Typography key={i} component="li" variant="body2" sx={{ mb: 0.5 }}>{line}</Typography>
                ))}
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailRow(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
