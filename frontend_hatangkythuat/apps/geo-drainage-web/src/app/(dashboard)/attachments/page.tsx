'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Box from '@mui/material/Box';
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
import Button from '@mui/material/Button';
import Grid from '@mui/material/Grid/Grid';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import { attachmentApi } from '@/lib/services/greenTreeApi';
import { ATTACHMENT_GROUP_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import type { Attachment } from '@/models/attachment';
import { formatDateVN } from '@/utils/datetime'
import { formatFileSize } from '@/lib/types/media'

const SOURCE_DOCTYPE_OPTIONS = [
  { value: 'Underground Asset', label: 'Tài sản thoát nước' },
  { value: 'Underground Inspection', label: 'Kiểm tra thoát nước' },
  { value: 'Underground Incident', label: 'Sự cố thoát nước' },
  { value: 'Drainage Work Log', label: 'Nhật ký thi công' },
  { value: 'Drainage Acceptance', label: 'Nghiệm thu' },
];

export default function AttachmentPage() {
  const [data, setData] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [doctypeFilter, setDoctypeFilter] = useState('');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [deleteItem, setDeleteItem] = useState<Attachment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await attachmentApi.list({ fields: ['name', 'attachment_code', 'attachment_name', 'attachment_group', 'source_doctype', 'source_name', 'file_name', 'file_extension', 'file_size', 'file_url', 'thumbnail_url', 'is_public', 'uploaded_at'], order_by: 'uploaded_at desc', limit_page_length: 100 });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { fetchData(); }, [fetchData]);

  const filteredData = data.filter(item =>
    (!search || item.attachment_name?.toLowerCase().includes(search.toLowerCase()) || item.file_name?.toLowerCase().includes(search.toLowerCase()) || item.source_name?.toLowerCase().includes(search.toLowerCase())) &&
    (!groupFilter || item.attachment_group === groupFilter) &&
    (!doctypeFilter || item.source_doctype === doctypeFilter)
  );

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await attachmentApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box className='flex items-center justify-between mbe-6'>
        <Typography variant='h4' className='font-semibold'>Quản lý file đính kèm</Typography>
      </Box>

      <Card className='mbe-4'>
        <CardContent>
          <Grid container spacing={2} alignItems='center'>
            <Grid item xs={12} sm={4}>
              <TextField
                size='small'
                fullWidth
                label='Tìm kiếm theo tên file, bản ghi'
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(0); }}
              />
            </Grid>
            <Grid item xs={12} sm={3}>
              <FormControl fullWidth size='small'>
                <InputLabel>Nhóm file</InputLabel>
                <Select
                  size='small'
                  value={groupFilter}
                  label='Nhóm file'
                  onChange={e => { setGroupFilter(e.target.value); setPage(0); }}
                >
                  <MenuItem value=''>Tất cả</MenuItem>
                  {ATTACHMENT_GROUP_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={3}>
              <FormControl fullWidth size='small'>
                <InputLabel>Thuộc về</InputLabel>
                <Select
                  size='small'
                  value={doctypeFilter}
                  label='Thuộc về'
                  onChange={e => { setDoctypeFilter(e.target.value); setPage(0); }}
                >
                  <MenuItem value=''>Tất cả</MenuItem>
                  {SOURCE_DOCTYPE_OPTIONS.map(v => <MenuItem key={v.value} value={v.value}>{v.label}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={2}>
              <Button
                variant='outlined'
                size='small'
                fullWidth
                onClick={() => { setSearch(''); setGroupFilter(''); setDoctypeFilter(''); setPage(0); }}
              >
                Xóa lọc
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {error && <Alert severity='error' className='mbe-4'>{error}</Alert>}
      <Card>
        <CardContent>
          <TableContainer>
            <Table size='small'>
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Tên file</strong></TableCell>
                  <TableCell><strong>Nhóm</strong></TableCell>
                  <TableCell><strong>Thuộc về</strong></TableCell>
                  <TableCell><strong>Bản ghi</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell align='center'><strong>Kích thước</strong></TableCell>
                  <TableCell align='center'><strong>Public</strong></TableCell>
                  <TableCell><strong>Ngày tải</strong></TableCell>
                  <TableCell align='center'><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 9 }).map((_, j) => <TableCell key={j}><Skeleton variant='text' /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={9} align='center' sx={{ py: 6, color: 'text.secondary' }}>📎 Chưa có file đính kèm nào.</TableCell></TableRow>
                ) : filteredData.map(row => (
                  <TableRow key={row.name || row.attachment_code} hover>
                    <TableCell>
                      <Box display='flex' alignItems='center' gap={1}>
                        {row.thumbnail_url ? (
                          <Box component='img' src={row.thumbnail_url} sx={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 1, border: '1px solid', borderColor: 'divider' }} />
                        ) : (
                          <Box sx={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'grey.100', borderRadius: 1 }}>
                            <i className='ri-file-line' style={{ fontSize: 16 }} />
                          </Box>
                        )}
                        <Typography variant='body2' sx={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {row.attachment_name || row.file_name || '—'}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell>{row.attachment_group ? getOptionLabel(ATTACHMENT_GROUP_OPTIONS, row.attachment_group) : '—'}</TableCell>
                    <TableCell>{SOURCE_DOCTYPE_OPTIONS.find(o => o.value === row.source_doctype)?.label || row.source_doctype || '—'}</TableCell>
                    <TableCell sx={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.source_name || '—'}</TableCell>
                    <TableCell>{row.file_extension ? row.file_extension.toUpperCase() : '—'}</TableCell>
                    <TableCell align='center'>{formatFileSize(row.file_size)}</TableCell>
                    <TableCell align='center'>
                      <Chip size='small' label={row.is_public ? 'Public' : 'Private'} color={row.is_public ? 'success' : 'default'} />
                    </TableCell>
                    <TableCell>{row.uploaded_at ? formatDateVN(row.uploaded_at) : '—'}</TableCell>
                    <TableCell align='center'>
                      {row.file_url && (
                        <Tooltip title='Xem file'>
                          <IconButton size='small' color='info' component='a' href={row.file_url} target='_blank' rel='noopener noreferrer'><i className='ri-eye-line' /></IconButton>
                        </Tooltip>
                      )}
                      <IconButton size='small' color='error' onClick={() => setDeleteItem(row)}><i className='ri-delete-bin-line' /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa file &quot;{deleteItem?.attachment_name || deleteItem?.file_name}&quot;?</DialogContentText></DialogContent>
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
