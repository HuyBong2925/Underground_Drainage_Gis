'use client';
import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { routeApi } from '@/lib/services/greenTreeApi';
import { ExportButton } from '@/components/reports';
import { ROUTE_TYPE_OPTIONS, getOptionLabel, generateCode } from '@/utils/undergroundOptions';
import type { Route } from '@/models/route';
import * as XLSX from 'xlsx';
import { useUser } from '@/lib/store/UserContext';
import CopyableCode from '@/components/common/CopyableCode';
import {
  pageTitleSx,
  headerActionsBoxSx,
  actionBtnSquareSx,
  searchInputSx,
} from '@/styles/drainageManagement'

export default function RoutePage() {
  const router = useRouter();
  const { can } = useUser();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const importRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Route[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteItem, setDeleteItem] = useState<Route | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await routeApi.list({ fields: ['name', 'route_code', 'route_name', 'route_type', 'ward_name', 'length_km', 'is_active'], order_by: 'modified desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item => !search || item.route_code?.toLowerCase().includes(search.toLowerCase()) || item.route_name?.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await routeApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    const rows = filteredData.map(r => ({
      'Mã tuyến': r.route_code || '',
      'Tên tuyến đường': r.route_name || '',
      'Loại tuyến': r.route_type ? getOptionLabel(ROUTE_TYPE_OPTIONS, r.route_type) : '',
      'Phường/Xã': (r as any).ward_name || '',
      'Dài (km)': (r as any).length_km ?? '',
      'Trạng thái': r.is_active === false ? 'Ngưng' : 'Hoạt động',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Tuyến đường');
    XLSX.writeFile(wb, `DanhSach_TuyenDuong_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
      let success = 0; let failed = 0;
      for (const row of rows) {
        try {
          await routeApi.create({
            route_code: String(row['Mã tuyến'] || generateCode('TD')),
            route_name: String(row['Tên tuyến đường'] || ''),
            route_type: String(row['Loại tuyến'] || ''),
            length_m: row['Dài (m)'] ? Number(row['Dài (m)']) : undefined,
            description: String(row['Mô tả'] || ''),
          } as any);
          success++;
        } catch { failed++; }
      }
      setToast({ open: true, message: `Import xong: ${success} thành công, ${failed} thất bại`, severity: failed > 0 ? 'error' : 'success' });
      fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi đọc file: ${err.message}`, severity: 'error' });
    } finally { setImporting(false); }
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
          variant="h5"
          sx={pageTitleSx}
        >
          Quản lý tuyến đường
        </Typography>
        <Box sx={headerActionsBoxSx}>
          <TextField
            size="small"
            placeholder="Tìm mã, tên tuyến đường"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }}
            sx={{
              ...searchInputSx,
              flex: { xs: 1, sm: 'initial' },
              minWidth: 0,
              width: { xs: 'auto', sm: 260 },
            }}
          />
          <input ref={importRef} type="file" accept=".xlsx,.xls" hidden onChange={handleImport} />
          <Box sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: 0 }}>
            <Tooltip title="Import dữ liệu từ file Excel">
              <span style={{ display: 'inline-flex', width: '100%' }}>
                <Button
                  variant="outlined"
                  onClick={() => importRef.current?.click()}
                  disabled={importing}
                  size="small"
                  sx={{ ...actionBtnSquareSx, width: '100%' }}
                >
                  {importing ? 'Đang nhập...' : 'Nhập Excel'}
                </Button>
              </span>
            </Tooltip>
          </Box>
          <Box sx={{ flex: { xs: 1, sm: 'initial' }, minWidth: 0 }}>
            <ExportButton
              onExport={handleExport}
              disabled={filteredData.length === 0}
              size="small"
              sx={{ ...actionBtnSquareSx, width: '100%' }}
            />
          </Box>
          {can('Route', 'create') && (
            <Button
              variant="contained"
              size="small"
              onClick={() => router.push('/routes/create')}
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Thêm tuyến đường
            </Button>
          )}
        </Box>
      </Box>
      <Card>
        <CardContent>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã tuyến</strong></TableCell>
                  <TableCell><strong>Tên tuyến đường</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell><strong>Phường/Xã</strong></TableCell>
                  <TableCell align="center"><strong>Dài (km)</strong></TableCell>
                  <TableCell align="center"><strong>Trạng thái</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>🛣️ Chưa có tuyến đường nào. Nhấn &quot;Thêm tuyến đường&quot; để bắt đầu.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.route_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/routes/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.route_code || '—'} />
                    </TableCell>
                    <TableCell>{row.route_name}</TableCell>
                    <TableCell>{row.route_type ? getOptionLabel(ROUTE_TYPE_OPTIONS, row.route_type) : '—'}</TableCell>
                    <TableCell>{row.ward_name || '—'}</TableCell>
                    <TableCell align="center">{row.length_km ?? '—'}</TableCell>
                    <TableCell align="center"><Chip size="small" label={row.is_active === false ? 'Ngưng' : 'Hoạt động'} color={row.is_active === false ? 'default' : 'success'} /></TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      {can('Route', 'write') && (
                        <IconButton size="small" color="primary" onClick={() => router.push('/routes/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className="ri-edit-line" /></IconButton>
                      )}
                      {can('Route', 'delete') && (
                        <IconButton size="small" color="error" onClick={() => setDeleteItem(row)}><i className="ri-delete-bin-line" /></IconButton>
                      )}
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa tuyến đường &quot;{deleteItem?.route_name}&quot;?</DialogContentText></DialogContent>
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

