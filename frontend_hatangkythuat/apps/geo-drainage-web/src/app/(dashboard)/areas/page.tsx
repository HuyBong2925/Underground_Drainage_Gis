'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { areaApi } from '@/lib/services/greenTreeApi';
import { AREA_TYPE_OPTIONS, getOptionLabel, generateCode } from '@/utils/undergroundOptions';
import type { Area } from '@/models/area';
import * as XLSX from 'xlsx';
import { useUser } from '@/lib/store/UserContext';
import CopyableCode from '@/components/common/CopyableCode';

export default function AreaPage() {
  const router = useRouter();
  const { can } = useUser();
  const importRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deleteItem, setDeleteItem] = useState<Area | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await areaApi.list({ fields: ['name', 'area_code', 'area_name', 'area_type', 'ward_name', 'province_name', 'is_active'], order_by: 'modified desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi tải dữ liệu: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item => !search || item.area_code?.toLowerCase().includes(search.toLowerCase()) || item.area_name?.toLowerCase().includes(search.toLowerCase()));

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await areaApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    const rows = filteredData.map(r => ({
      'Mã khu vực': r.area_code || '',
      'Tên khu vực': r.area_name || '',
      'Loại khu vực': r.area_type ? getOptionLabel(AREA_TYPE_OPTIONS, r.area_type) : '',
      'Phường/Xã': (r as any).ward_name || '',
      'Tỉnh/TP': (r as any).province_name || '',
      'Trạng thái': r.is_active === false ? 'Ngưng' : 'Hoạt động',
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
            description: String(row['Mô tả'] || ''),
            app_name: process.env.NEXT_PUBLIC_APP_NAME,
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
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3} gap={2} flexWrap="wrap">
        <Typography variant="h5" fontWeight="600" sx={{ color: 'text.primary' }}>Quản lý khu vực</Typography>
        <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
          <TextField
            size="small"
            placeholder="Tìm theo mã, tên khu vực..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }}
            sx={{ width: 260 }}
          />
          <input ref={importRef} type="file" accept=".xlsx,.xls" hidden onChange={handleImport} />
          <Tooltip title="Import dữ liệu từ file Excel">
            <span>
              <Button
                variant="outlined"
                startIcon={<i className="ri-file-excel-2-line" style={{ fontSize: 16 }} />}
                onClick={() => importRef.current?.click()}
                disabled={importing}
                size="small"
                sx={{ height: 32, textTransform: 'none', fontWeight: 600 }}
              >
                {importing ? 'Đang nhập...' : 'Nhập Excel'}
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={filteredData.length === 0 ? 'Chưa có dữ liệu để xuất' : 'Tải về file Excel (.xlsx)'}>
            <span>
              <Button
                variant="outlined"
                color="success"
                startIcon={<i className="ri-file-excel-2-line" style={{ fontSize: 16 }} />}
                onClick={handleExport}
                disabled={filteredData.length === 0}
                size="small"
                sx={{ height: 32, textTransform: 'none', fontWeight: 600 }}
              >
                Xuất Excel
              </Button>
            </span>
          </Tooltip>
          {can('Area', 'create') && (
            <Button variant="contained" size="small" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/areas/create')} sx={{ height: 32, textTransform: 'none', fontWeight: 600 }}>
              Thêm khu vực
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
                  <TableCell><strong>Mã khu vực</strong></TableCell>
                  <TableCell><strong>Tên khu vực</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell align="center"><strong>Trạng thái</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>🗺️ Chưa có khu vực nào. Nhấn &quot;Thêm khu vực&quot; để bắt đầu.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.area_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/areas/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.area_code || '—'} />
                    </TableCell>
                    <TableCell>{row.area_name}</TableCell>
                    <TableCell>{row.area_type ? getOptionLabel(AREA_TYPE_OPTIONS, row.area_type) : '-'}</TableCell>
                    {/* <TableCell>{row.ward_name || '-'}</TableCell>
                    <TableCell>{row.province_name || '-'}</TableCell> */}
                    <TableCell align="center"><Chip size="small" label={row.is_active === false ? 'Ngưng' : 'Hoạt động'} color={row.is_active === false ? 'default' : 'success'} /></TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      {can('Area', 'write') && (
                        <IconButton size="small" color="primary" onClick={() => router.push('/areas/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className="ri-edit-line" /></IconButton>
                      )}
                      {can('Area', 'delete') && (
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa khu vực &quot;{deleteItem?.area_name}&quot;?</DialogContentText></DialogContent>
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