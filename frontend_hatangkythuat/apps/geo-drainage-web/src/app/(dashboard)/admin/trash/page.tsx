'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { toast } from 'react-toastify';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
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
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import CircularProgress from '@mui/material/CircularProgress';
import { undergroundApi } from '@/lib/services/undergroundApi';
import { formatFieldValue } from '@/utils/undergroundOptions';
import { useUser } from '@/lib/store/UserContext';
import {
  pageTitleSx,
  headerActionsBoxSx,
  actionBtnSquareSx,
  filterBarCardSx,
  filterBarContentSx,
  filterFormControlSx,
  resetFilterButtonSx,
} from '@/styles/drainageManagement';

// Khớp với TRASH_DOCTYPES ở apps/appgeo/appgeo/underground_infrastructure/api/trash.py —
// thêm doctype mới ở backend thì cũng phải thêm nhãn tiếng Việt ở đây.
const DOCTYPE_LABEL: Record<string, string> = {
  'Underground Asset': 'Tài sản',
  'Underground Incident': 'Sự cố',
  'Underground Inspection': 'Kiểm tra',
  'Underground Work Order': 'Phiếu công việc',
  'Drainage Acceptance': 'Nghiệm thu',
  'Drainage Work Log': 'Nhật ký thi công',
};

interface TrashRow {
  name: string;
  doctype: string;
  docname: string;
  by: string;
  datetime: string;
  preview_label: string;
}

interface TrashDetail {
  name: string;
  doctype: string;
  docname: string;
  by: string;
  datetime: string;
  fields: { fieldname: string; label: string; value: any }[];
}

export default function TrashPage() {
  const { roles: currentRoles, hasPerm } = useUser();
  const isAdmin = useMemo(
    () => hasPerm('admin:users') || currentRoles.includes('App Super Admin') || currentRoles.includes('System Manager'),
    [currentRoles, hasPerm],
  );

  const [showFilters, setShowFilters] = useState(false);
  const [doctypeFilter, setDoctypeFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  const [rows, setRows] = useState<TrashRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [restoreRow, setRestoreRow] = useState<TrashRow | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [detailRow, setDetailRow] = useState<TrashRow | null>(null);
  const [detail, setDetail] = useState<TrashDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const hasActiveFilters = !!(doctypeFilter || dateFrom || dateTo);

  const clearFilters = () => {
    setDoctypeFilter(''); setDateFrom(''); setDateTo(''); setPage(0);
  };

  const fetchData = () => {
    setLoading(true);
    setError('');
    return undergroundApi.listTrash({
      doctype: doctypeFilter || undefined,
      date_from: dateFrom || undefined,
      date_to: dateTo || undefined,
      limit: rowsPerPage,
      offset: page * rowsPerPage,
    }).then(res => {
      setRows(res.data as TrashRow[]);
      setTotal(res.total);
    }).catch(e => {
      setError(e?.message || 'Không tải được thùng rác');
    }).finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    fetchData().then(() => {
      if (cancelled) return;
    });
    return () => { cancelled = true };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, doctypeFilter, dateFrom, dateTo, page, rowsPerPage]);

  useEffect(() => {
    if (!detailRow) { setDetail(null); return; }
    let cancelled = false;
    setDetailLoading(true);
    undergroundApi.getTrashDetail(detailRow.name)
      .then(res => { if (!cancelled) setDetail(res as TrashDetail); })
      .catch(e => { if (!cancelled) toast.error(`Lỗi: ${e.message}`); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true };
  }, [detailRow]);

  const handleRestore = async () => {
    if (!restoreRow) return;
    setRestoring(true);
    try {
      const res = await undergroundApi.restoreTrash(restoreRow.name);
      const extra = res.restored_children?.length
        ? ` + ${res.restored_children.length} bản ghi liên quan`
        : '';
      toast.success(`Đã khôi phục ${DOCTYPE_LABEL[restoreRow.doctype] || restoreRow.doctype}${extra}`);
      setRestoreRow(null);
      fetchData();
    } catch (e: any) {
      toast.error(`Lỗi: ${e.message}`);
    } finally {
      setRestoring(false);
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
          Thùng rác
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

      <Alert severity="info" sx={{ mb: 2 }}>
        Khôi phục Phiếu công việc sẽ tự khôi phục kèm Nhật ký thi công, Nghiệm thu và nối lại Sự cố liên quan.
        Khôi phục Khu vực không tự nối lại các liên kết đã gỡ ở phân hệ khác (đèn đường, cây xanh) — cần nối thủ công nếu cần.
      </Alert>

      {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}

      <Collapse in={showFilters}>
        <Card sx={filterBarCardSx}>
          <CardContent sx={filterBarContentSx}>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={3}>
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
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  size="small"
                  fullWidth
                  type="date"
                  label="Từ ngày xóa"
                  InputLabelProps={{ shrink: true }}
                  value={dateFrom}
                  onChange={e => { setDateFrom(e.target.value); setPage(0); }}
                  sx={filterFormControlSx}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  size="small"
                  fullWidth
                  type="date"
                  label="Đến ngày xóa"
                  InputLabelProps={{ shrink: true }}
                  value={dateTo}
                  onChange={e => { setDateTo(e.target.value); setPage(0); }}
                  sx={filterFormControlSx}
                />
              </Grid>
              <Grid item xs={12} sm={12} md={3} display="flex" justifyContent="flex-end" sx={{ visibility: hasActiveFilters ? 'visible' : 'hidden' }}>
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

      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small' sx={{ minWidth: 800, '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Thời gian xóa</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 150 }}><strong>Loại dữ liệu</strong></TableCell>
                  <TableCell sx={{ py: 1, minWidth: 220 }}><strong>Tên/Mã</strong></TableCell>
                  <TableCell sx={{ py: 1, width: 160 }}><strong>Người xóa</strong></TableCell>
                  <TableCell align='center' sx={{ py: 1, width: 120 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 5 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : rows.length === 0 ? (
                  <TableRow><TableCell colSpan={5} align='center' sx={{ py: 6, color: 'text.secondary' }}>Thùng rác trống.</TableCell></TableRow>
                ) : rows.map(row => (
                  <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => setDetailRow(row)}>
                    <TableCell sx={{ py: 0.75, whiteSpace: 'nowrap' }}>
                      {new Date(row.datetime).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>
                      <Chip size="small" label={DOCTYPE_LABEL[row.doctype] || row.doctype} />
                    </TableCell>
                    <TableCell sx={{ py: 0.75 }}>{row.preview_label}</TableCell>
                    <TableCell sx={{ py: 0.75 }}>{row.by}</TableCell>
                    <TableCell align='center' sx={{ py: 0.75 }} onClick={e => e.stopPropagation()}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<i className="ri-arrow-go-back-line" />}
                        onClick={() => setRestoreRow(row)}
                      >
                        Khôi phục
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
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

      <Dialog open={!!detailRow} onClose={() => setDetailRow(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Chi tiết bản ghi đã xóa</DialogTitle>
        <DialogContent>
          {detailLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress size={28} />
            </Box>
          ) : detail && (
            <Box>
              <Typography variant="body2" color="text.secondary" gutterBottom>
                {DOCTYPE_LABEL[detail.doctype] || detail.doctype} · {detail.by} ·{' '}
                {new Date(detail.datetime).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </Typography>
              <Table size="small">
                <TableBody>
                  {detail.fields.length === 0 ? (
                    <TableRow><TableCell sx={{ color: 'text.secondary' }}>Không có dữ liệu để hiển thị.</TableCell></TableRow>
                  ) : detail.fields.map(f => {
                    const { label, value } = formatFieldValue(detail.doctype, f.fieldname, f.label, f.value);
                    return (
                      <TableRow key={f.fieldname}>
                        <TableCell sx={{ py: 0.5, width: '35%', color: 'text.secondary', verticalAlign: 'top' }}>{label}</TableCell>
                        <TableCell sx={{ py: 0.5, wordBreak: 'break-word' }}>{value}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          {detailRow && (
            <Button
              color="primary"
              startIcon={<i className="ri-arrow-go-back-line" />}
              onClick={() => { setRestoreRow(detailRow); setDetailRow(null); }}
            >
              Khôi phục
            </Button>
          )}
          <Button onClick={() => setDetailRow(null)}>Đóng</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!restoreRow} onClose={() => !restoring && setRestoreRow(null)}>
        <DialogTitle>Khôi phục dữ liệu</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Khôi phục {restoreRow ? (DOCTYPE_LABEL[restoreRow.doctype] || restoreRow.doctype) : ''}{' '}
            <strong>{restoreRow?.preview_label}</strong>?
            {restoreRow?.doctype === 'Underground Work Order' && (
              <> Các bản ghi Nhật ký thi công, Nghiệm thu và liên kết Sự cố liên quan sẽ được khôi phục kèm theo.</>
            )}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRestoreRow(null)} disabled={restoring}>Hủy</Button>
          <Button onClick={handleRestore} variant="contained" disabled={restoring} startIcon={restoring ? <CircularProgress size={16} /> : undefined}>
            Khôi phục
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
