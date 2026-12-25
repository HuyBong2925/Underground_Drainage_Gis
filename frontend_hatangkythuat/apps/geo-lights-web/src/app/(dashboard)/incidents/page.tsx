'use client';
import React, { useState, useEffect, useCallback } from 'react';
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
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';
import { incidentApi } from '@/lib/services/greenTreeApi';
import { INCIDENT_STATUS_OPTIONS } from '@/utils/streetlightOptions';
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeIncident } from '@/models/greenTree';

import Collapse from '@mui/material/Collapse';

export default function IncidentPage() {
  const router = useRouter();
  const incidentTypeMap = useCategoryMap('Incident Type Light', 'incident_type');
  const incidentLevelMap = useCategoryMap('Incident Level Light', 'incident_level');
  const [data, setData] = useState<GreenTreeIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [deleteItem, setDeleteItem] = useState<GreenTreeIncident | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // States quản lý trạng thái bộ lọc
  const [showFilters, setShowFilters] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await incidentApi.list({ fields: ['name', 'incident_code', 'incident_datetime', 'incident_type', 'incident_level', 'status', 'reporter_name', 'assigned_unit'], order_by: 'incident_datetime desc', limit_page_length: 100 });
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

    return matchSearch && matchStatus && matchType && matchLevel;
  });

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setTypeFilter('');
    setLevelFilter('');
  };

  const hasActiveFilters = search || statusFilter || typeFilter || levelFilter;

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await incidentApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box display='flex' alignItems='center' justifyContent='space-between' mb={3}>
        <Typography variant='h4' fontWeight='600'>Quản lý sự cố đèn đường</Typography>
        <Box display='flex' gap={1}>
          <Tooltip title="Ẩn/Hiện bộ lọc">
            <IconButton onClick={() => setShowFilters(!showFilters)} color={hasActiveFilters ? "primary" : "default"}>
              <i className="ri-filter-3-line" />
            </IconButton>
          </Tooltip>
          <Button variant='contained' color='primary' startIcon={<i className='ri-add-line' />} onClick={() => router.push('/incidents/create')}>
            Báo sự cố
          </Button>
        </Box>
      </Box>

      {error && <Alert severity='error' sx={{ mb: 2 }}>{error}</Alert>}

      <Collapse in={showFilters}>
        <Card sx={{ mb: 3, pt: 1, pb: 1, backgroundColor: 'background.paper', boxShadow: 1 }}>
          <CardContent>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6} md={3}>
                <TextField 
                  fullWidth   label='Tìm kiếm mã/cây/người báo...'
                  value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} 
                  InputProps={{
                    startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <CategorySelect doctype="Incident Type Light" labelField="incident_type" label="Loại sự cố" value={typeFilter} onChange={v => { setTypeFilter(v); setPage(0); }} />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <CategorySelect doctype="Incident Level Light" labelField="incident_level" label="Mức độ" value={levelFilter} onChange={v => { setLevelFilter(v); setPage(0); }} />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box display="flex" gap={1}>
                  <FormControl fullWidth>
                    <InputLabel>Trạng thái</InputLabel>
                    <Select value={statusFilter} label='Trạng thái' onChange={e => { setStatusFilter(e.target.value); setPage(0); }}>
                      <MenuItem value=''><em>Tất cả</em></MenuItem>
                      {INCIDENT_STATUS_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                    </Select>
                  </FormControl>
                  {hasActiveFilters && (
                    <Tooltip title="Xóa bộ lọc">
                      <IconButton color="error" onClick={clearFilters}>
                        <i className="ri-filter-off-line" />
                      </IconButton>
                    </Tooltip>
                  )}
                </Box>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Collapse>

      {error && <Alert severity='error' className='mbe-4'>{error}</Alert>}
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small'>
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell><strong>Mã SC</strong></TableCell>
                  <TableCell><strong>Thời gian</strong></TableCell>
                  <TableCell><strong>Loại SC</strong></TableCell>
                  <TableCell align='center'><strong>Mức độ</strong></TableCell>
                  <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                  <TableCell><strong>Người báo</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 7 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={7} align='center' sx={{ py: 6, color: 'text.secondary' }}>⚠️ Chưa có sự cố nào.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.incident_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/incidents/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{row.incident_code}</TableCell>
                    <TableCell>{row.incident_datetime ? new Date(row.incident_datetime).toLocaleString('vi-VN') : '—'}</TableCell>
                    <TableCell>{row.incident_type ? (incidentTypeMap[row.incident_type] || row.incident_type) : '—'}</TableCell>
                    <TableCell align='center'>
                      {row.incident_level ? <Chip size='small' label={incidentLevelMap[row.incident_level] || row.incident_level} /> : '—'}
                    </TableCell>
                    <TableCell align='center'>
                      {(() => { const opt = INCIDENT_STATUS_OPTIONS.find(o => o.value === row.status); return opt ? <Chip size='small' label={opt.label} color={opt.color} /> : '—'; })()}
                    </TableCell>
                    <TableCell>{row.reporter_name || '—'}</TableCell>
                    <TableCell align='center' onClick={e => e.stopPropagation()}>
                      <IconButton size='small' color='primary' onClick={() => router.push('/incidents/' + encodeURIComponent(row.name || ''))}><i className='ri-edit-line' /></IconButton>
                      <IconButton size='small' color='error' onClick={() => setDeleteItem(row)}><i className='ri-delete-bin-line' /></IconButton>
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
