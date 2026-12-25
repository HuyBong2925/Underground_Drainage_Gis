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
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Collapse from '@mui/material/Collapse';
import { useRouter } from 'next/navigation';
import { unitApi } from '@/lib/services/greenTreeApi';
import { UNIT_TYPE_OPTIONS, getOptionLabel, generateCode } from '@/utils/undergroundOptions';
import type { Unit } from '@/models/unit';
import * as XLSX from 'xlsx';
import { useUser } from '@/lib/store/UserContext';
import CopyableCode from '@/components/common/CopyableCode';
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

export default function UnitPage() {
  const router = useRouter();
  const { can } = useUser();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const importRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<Unit | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await unitApi.list({ fields: ['name', 'unit_code', 'unit_name', 'unit_type', 'contact_person', 'phone_number', 'is_active'], order_by: 'modified desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item =>
    (!search || item.unit_code?.toLowerCase().includes(search.toLowerCase()) || item.unit_name?.toLowerCase().includes(search.toLowerCase())) &&
    (!typeFilter || item.unit_type === typeFilter)
  );

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await unitApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  const handleExport = () => {
    const rows = filteredData.map(r => ({
      'Mã đơn vị': r.unit_code || '',
      'Tên đơn vị': r.unit_name || '',
      'Loại đơn vị': r.unit_type ? getOptionLabel(UNIT_TYPE_OPTIONS, r.unit_type) : '',
      'Người liên hệ': (r as any).contact_person || '',
      'Số điện thoại': (r as any).phone_number || '',
      'Trạng thái': r.is_active === false ? 'Ngưng' : 'Hoạt động',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Đơn vị');
    XLSX.writeFile(wb, `DanhSach_DonVi_${new Date().toISOString().slice(0, 10)}.xlsx`);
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
          await unitApi.create({
            unit_code: String(row['Mã đơn vị'] || generateCode('DV')),
            unit_name: String(row['Tên đơn vị'] || ''),
            unit_type: String(row['Loại đơn vị'] || ''),
            phone: String(row['Số điện thoại'] || ''),
            email: String(row['Email'] || ''),
            address: String(row['Địa chỉ'] || ''),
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
          Quản lý đơn vị
        </Typography>
        <Box sx={headerActionsBoxSx}>
          <Tooltip title="Bộ lọc nâng cao">
            <Button
              variant="outlined"
              color={search || typeFilter ? "primary" : "inherit"}
              onClick={() => setShowFilters(!showFilters)}
              size="small"
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Bộ lọc
            </Button>
          </Tooltip>
          <input ref={importRef} type='file' accept='.xlsx,.xls' hidden onChange={handleImport} />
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
            <Tooltip title={filteredData.length === 0 ? 'Chưa có dữ liệu để xuất' : 'Tải về file Excel (.xlsx)'}>
              <span style={{ display: 'inline-flex', width: '100%' }}>
                <Button
                  variant="outlined"
                  color="success"
                  onClick={handleExport}
                  disabled={filteredData.length === 0}
                  size="small"
                  sx={{ ...actionBtnSquareSx, width: '100%' }}
                >
                  Xuất Excel
                </Button>
              </span>
            </Tooltip>
          </Box>
          {can('Unit', 'create') && (
            <Button
              variant='contained'
              size="small"
              onClick={() => router.push('/units/create')}
              sx={{ ...actionBtnSquareSx, flex: { xs: 1, sm: 'initial' } }}
            >
              Thêm đơn vị
            </Button>
          )}
        </Box>
      </Box>

      <Collapse in={showFilters}>
        <Card sx={filterBarCardSx}>
          <CardContent sx={filterBarContentSx}>
            <Box display="flex" alignItems="center" gap={2} flexWrap="wrap">
              <TextField
                size="small"
                placeholder="Tìm mã, tên đơn vị"
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(0); }}
                sx={{ ...searchInputSx, width: 280 }}
              />
              <FormControl size="small" sx={{ ...filterFormControlSx, width: 200 }}>
                <InputLabel>Loại đơn vị</InputLabel>
                <Select
                  value={typeFilter}
                  label="Loại đơn vị"
                  onChange={e => { setTypeFilter(e.target.value); setPage(0); }}
                >
                  <MenuItem value=""><em>Tất cả</em></MenuItem>
                  {UNIT_TYPE_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                </Select>
              </FormControl>
              <Box sx={{ visibility: (search || typeFilter) ? 'visible' : 'hidden' }}>
                <Button
                  variant="text"
                  color="error"
                  startIcon={<i className="ri-restart-line" />}
                  onClick={() => { setSearch(''); setTypeFilter(''); setPage(0); }}
                  sx={resetFilterButtonSx(!!(search || typeFilter))}
                >
                  Xóa bộ lọc
                </Button>
              </Box>
            </Box>
          </CardContent>
      </Card>
      </Collapse>

      {error && <Alert severity='error' className='mbe-4'>{error}</Alert>}
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small'>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã ĐV</strong></TableCell>
                  <TableCell><strong>Tên đơn vị</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell><strong>Người liên hệ</strong></TableCell>
                  <TableCell><strong>SĐT</strong></TableCell>
                  <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align='center' sx={{ py: 6, color: 'text.secondary' }}>🏢 Chưa có đơn vị nào. Nhấn &quot;Thêm đơn vị&quot; để bắt đầu.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.unit_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/units/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.unit_code || '—'} />
                    </TableCell>
                    <TableCell>{row.unit_name}</TableCell>
                    <TableCell>{row.unit_type ? getOptionLabel(UNIT_TYPE_OPTIONS, row.unit_type) : '—'}</TableCell>
                    <TableCell>{row.contact_person || '—'}</TableCell>
                    <TableCell>{row.phone_number || '—'}</TableCell>
                    <TableCell align='center'>
                      <Chip size='small' label={row.is_active === false ? 'Ngưng' : 'Hoạt động'} color={row.is_active === false ? 'default' : 'success'} />
                    </TableCell>
                    <TableCell align='center' onClick={e => e.stopPropagation()}>
                      {can('Unit', 'write') && (
                        <IconButton size='small' color='primary' onClick={() => router.push('/units/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className='ri-edit-line' /></IconButton>
                      )}
                      {can('Unit', 'delete') && (
                        <IconButton size='small' color='error' onClick={() => setDeleteItem(row)}><i className='ri-delete-bin-line' /></IconButton>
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa đơn vị &quot;{deleteItem?.unit_name}&quot;?</DialogContentText></DialogContent>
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
