'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import * as XLSX from 'xlsx';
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
import TablePagination from '@mui/material/TablePagination';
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
import { useRouter } from 'next/navigation';
import { areaApi } from '@/lib/services/greenTreeApi';
import { myTasksApi } from '@/lib/services/myTasksApi';
import Tooltip from '@mui/material/Tooltip';
import { AREA_TYPE_OPTIONS, getOptionLabel, generateCode } from '@/utils/streetlightOptions';
import type { Area } from '@/models/greenTree';

export default function AreaPage() {
  const router = useRouter();
  const [data, setData] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteItem, setDeleteItem] = useState<Area | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [importing, setImporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const rows = filteredData.map(r => ({
      'Mã khu vực': r.area_code || '',
      'Tên khu vực': r.area_name || '',
      'Loại khu vực': r.area_type ? getOptionLabel(AREA_TYPE_OPTIONS, r.area_type) : '',
      'Phường/Xã': (r as any).ward_name || '',
      'Tỉnh/TP': (r as any).province_name || '',
      'Trạng thái': Number(r.is_active) === 1 || (r.is_active as any) === true ? 'Hoạt động' : 'Ngưng',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Khu vực');
    XLSX.writeFile(wb, `DanhSach_KhuVuc_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
          await areaApi.create({
            area_code: String(row['Mã khu vực'] || generateCode('KV')),
            area_name: String(row['Tên khu vực'] || ''),
            area_type: String(row['Loại khu vực'] || ''),
            ward_name: String(row['Phường/Xã'] || ''),
            province_name: String(row['Tỉnh/TP'] || ''),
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

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await areaApi.list({ fields: ['name', 'area_code', 'area_name', 'area_type', 'ward_name', 'province_name', 'is_active'], order_by: 'modified desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Loi tai du lieu: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item => !search || item.area_code?.toLowerCase().includes(search.toLowerCase()) || item.area_name?.toLowerCase().includes(search.toLowerCase()));

  const [cascadeLinked, setCascadeLinked] = useState<Record<string, number> | null>(null);

  const handleDeactivate = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      // is_active là smallint (0/1) — gửi số nguyên thay vì boolean
      await areaApi.update(deleteItem.name, { is_active: 0 as any });
      setToast({ open: true, message: 'Đã ngừng hoạt động khu vực', severity: 'success' });
      setDeleteItem(null); setCascadeLinked(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const handleReactivate = async (row: Area) => {
    if (!row.name) return;
    try {
      await areaApi.update(row.name, { is_active: 1 as any });
      setToast({ open: true, message: 'Đã kích hoạt lại khu vực', severity: 'success' });
      fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    }
  };

  // is_active là smallint trên DB → có thể là 0/1, false/true. Coerce thành boolean:
  const isActive = (row: Area) => Number(row.is_active) === 1 || row.is_active === true as any;

  /** Hard delete với cascade unlink. */
  const handleHardDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      if (!cascadeLinked) {
        // Bước 1: probe
        const probe = await myTasksApi.deleteAreaCascade(deleteItem.name, 0);
        if (probe.needs_confirmation && probe.linked && Object.keys(probe.linked).length > 0) {
          setCascadeLinked(probe.linked);
          setDeleting(false);
          return;
        }
        // Không có link → xóa thẳng
        await myTasksApi.deleteAreaCascade(deleteItem.name, 1);
      } else {
        // Bước 2: force
        await myTasksApi.deleteAreaCascade(deleteItem.name, 1);
      }
      setToast({ open: true, message: 'Đã xóa khu vực', severity: 'success' });
      setDeleteItem(null); setCascadeLinked(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <Box p={3}>
      <Card>
        <CardContent>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6" fontWeight={700}>Quan ly khu vuc</Typography>
            <Box display="flex" gap={1}>
              <input ref={importRef} type="file" accept=".xlsx,.xls" hidden onChange={handleImport} />
              <Button variant="outlined" startIcon={<i className="ri-upload-2-line" />} onClick={() => importRef.current?.click()} disabled={importing}>{importing ? 'Đang import...' : 'Import Excel'}</Button>
              <Button variant="outlined" color="success" startIcon={<i className="ri-download-2-line" />} onClick={handleExport} disabled={filteredData.length === 0}>Export Excel</Button>
              <Button variant="contained" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/areas/create')}>Them khu vuc</Button>
            </Box>
          </Box>
          <Box mb={2}>
            <TextField placeholder="Tim theo ma, ten khu vuc..." value={search} onChange={e => { setSearch(e.target.value); setPage(0); }}
              InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }} sx={{ width: 320 }} />
          </Box>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell><strong>Ma khu vuc</strong></TableCell>
                  <TableCell><strong>Ten khu vuc</strong></TableCell>
                  <TableCell><strong>Loai</strong></TableCell>
                  {/* <TableCell><strong>Phuong/Xa</strong></TableCell>
                  <TableCell><strong>Tinh/TP</strong></TableCell> */}
                  <TableCell align="center"><strong>Trang thai</strong></TableCell>
                  <TableCell align="center"><strong>Thao tac</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>Chua co khu vuc nao.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.area_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/areas/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{row.area_code}</TableCell>
                    <TableCell>{row.area_name}</TableCell>
                    <TableCell>{row.area_type ? getOptionLabel(AREA_TYPE_OPTIONS, row.area_type) : '-'}</TableCell>
                    {/* <TableCell>{row.ward_name || '-'}</TableCell>
                    <TableCell>{row.province_name || '-'}</TableCell> */}
                    <TableCell align="center">
                      <Chip
                        size="small"
                        label={isActive(row) ? 'Hoạt động' : 'Ngừng hoạt động'}
                        color={isActive(row) ? 'success' : 'default'}
                      />
                    </TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      <Tooltip title='Chỉnh sửa'>
                        <IconButton size="small" color="primary" onClick={() => router.push('/areas/' + encodeURIComponent(row.name || ''))}>
                          <i className="ri-edit-line" />
                        </IconButton>
                      </Tooltip>
                      {isActive(row) ? (
                        <Tooltip title='Ngừng hoạt động / Xóa'>
                          <IconButton size="small" color="error" onClick={() => setDeleteItem(row)}>
                            <i className="ri-delete-bin-line" />
                          </IconButton>
                        </Tooltip>
                      ) : (
                        <Tooltip title='Kích hoạt lại'>
                          <IconButton size="small" color="success" onClick={() => handleReactivate(row)}>
                            <i className="ri-restart-line" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={filteredData.length}
            page={page}
            onPageChange={(_, newPage) => setPage(newPage)}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={e => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
            rowsPerPageOptions={[10, 20, 50, 100]}
            labelRowsPerPage="Hiển thị:"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} / ${count}`}
          />
        </CardContent>
      </Card>
      <Dialog open={!!deleteItem} onClose={() => { setDeleteItem(null); setCascadeLinked(null); }} maxWidth='sm' fullWidth>
        <DialogTitle>{cascadeLinked ? 'Xác nhận xóa khu vực' : 'Xử lý khu vực'}</DialogTitle>
        <DialogContent>
          {!cascadeLinked ? (
            <DialogContentText>
              Khu vực <strong>{deleteItem?.area_name || deleteItem?.area_code}</strong>:
              <br />• <strong>Ngừng hoạt động</strong> — chỉ đánh dấu inactive, giữ nguyên dữ liệu liên kết (an toàn).
              <br />• <strong>Xóa hẳn</strong> — xóa khu vực và bỏ liên kết khỏi đèn / sự cố / phiếu CV / ... (không xóa các record đó).
            </DialogContentText>
          ) : (
            <Box>
              <Alert severity='warning' sx={{ mb: 2 }}>
                Khu vực <strong>{deleteItem?.area_code}</strong> đang được liên kết với các dữ liệu sau. Sau khi xóa, các bản ghi đó sẽ MẤT liên kết khu vực (nhưng KHÔNG bị xóa):
              </Alert>
              <Box component='ul' sx={{ pl: 2, m: 0 }}>
                {Object.entries(cascadeLinked).map(([dt, n]) => (
                  <li key={dt}><strong>{n}</strong> bản ghi {dt}</li>
                ))}
              </Box>
              <DialogContentText sx={{ mt: 2 }}>Bạn chắc chắn muốn xóa hẳn khu vực này?</DialogContentText>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setDeleteItem(null); setCascadeLinked(null); }}>Hủy</Button>
          {!cascadeLinked && (
            <Button variant='outlined' color='warning' onClick={handleDeactivate} disabled={deleting}>
              {deleting ? 'Đang xử lý...' : 'Ngừng hoạt động'}
            </Button>
          )}
          <Button variant='contained' color='error' onClick={handleHardDelete} disabled={deleting}>
            {deleting ? 'Đang xử lý...' : (cascadeLinked ? 'Vẫn xóa (cascade)' : 'Xóa hẳn')}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
