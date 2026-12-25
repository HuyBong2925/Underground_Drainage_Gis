'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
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
import Switch from '@mui/material/Switch';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import FormControlLabel from '@mui/material/FormControlLabel';
import Tooltip from '@mui/material/Tooltip';
import Collapse from '@mui/material/Collapse';
import { drainageCategoryApi as categoryApi } from '@/lib/services/drainageApi';
import { CATEGORY_CONFIGS } from '@/lib/categoryConfig';
import { useUser } from '@/lib/store/UserContext';

export default function CategoryManagePage() {
  const params = useParams();
  const router = useRouter();
  const { can } = useUser();
  const slug = params?.slug as string;
  const config = CATEGORY_CONFIGS[slug];

  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<any | null>(null);
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteItem, setDeleteItem] = useState<any | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (message: string, severity: 'success' | 'error' = 'success') =>
    setToast({ open: true, message, severity });

  const fetchData = useCallback(async () => {
    if (!config) return;
    setLoading(true);
    try {
      const result = await categoryApi.list(config.doctype, {
        fields: ['name', config.labelField, 'display_name_vi', 'description', 'is_active'],
        order_by: 'modified desc',
        limit_page_length: 500,
      });
      setData(result);
    } catch (err: any) {
      showToast(`Lỗi tải dữ liệu: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (!config) {
    return (
      <Box p={3}>
        <Alert severity="error">Không tìm thấy cấu hình danh mục &quot;{slug}&quot;.</Alert>
      </Box>
    );
  }

  const filteredData = data.filter(item =>
    !search ||
    (item.display_name_vi || item[config.labelField] || item.name)?.toLowerCase().includes(search.toLowerCase()) ||
    item.description?.toLowerCase().includes(search.toLowerCase())
  );

  const openCreate = () => {
    setEditItem(null);
    setFormValues({ [config.labelField]: '', display_name_vi: '', description: '', is_active: 1 });
    setDialogOpen(true);
  };

  const openEdit = (item: any) => {
    setEditItem(item);
    setFormValues({ [config.labelField]: item[config.labelField] || item.name, display_name_vi: item.display_name_vi || '', description: item.description || '', is_active: item.is_active ?? 1 });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const label = formValues[config.labelField]?.trim();
    if (!label) { showToast('Vui lòng nhập tên', 'error'); return; }
    setSaving(true);
    try {
      if (editItem) {
        await categoryApi.update(config.doctype, editItem.name, formValues);
        showToast('Cập nhật thành công');
      } else {
        await categoryApi.create(config.doctype, formValues);
        showToast('Thêm mới thành công');
      }
      setDialogOpen(false);
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      await categoryApi.delete(config.doctype, deleteItem.name);
      showToast('Xóa thành công');
      setDeleteItem(null);
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleActive = async (item: any) => {
    try {
      await categoryApi.update(config.doctype, item.name, { is_active: item.is_active ? 0 : 1 });
      showToast(item.is_active ? 'Đã vô hiệu hóa' : 'Đã kích hoạt');
      fetchData();
    } catch (err: any) {
      showToast(err.message || 'Có lỗi xảy ra', 'error');
    }
  };

  return (
    <Box>
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={2} mb={2.5} flexWrap="wrap">
        <Typography variant="h5" fontWeight="600" sx={{ color: 'text.primary' }}>
          {config.title}
        </Typography>
        <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
          <TextField
            placeholder={`Tìm theo ${config.labelTitle.toLowerCase()}...`}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            size="small"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <i className="ri-search-line" style={{ color: '#888' }} />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setSearch('')}>
                    <i className="ri-close-line" />
                  </IconButton>
                </InputAdornment>
              ) : null
            }}
            sx={{ width: 240 }}
          />
          {can(config.doctype, 'create') && (
            <Button
              variant="contained"
              color="primary"
              startIcon={<i className="ri-add-line" />}
              onClick={openCreate}
              size="small"
            >
              Thêm mới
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
                  <TableCell sx={{ py: 1 }}><strong>Tên hiển thị</strong></TableCell>
                  <TableCell sx={{ py: 1 }}><strong>{config.labelTitle} (EN)</strong></TableCell>
                  <TableCell sx={{ py: 1 }}><strong>Mô tả</strong></TableCell>
                  <TableCell align="center" sx={{ py: 1 }}><strong>Trạng thái</strong></TableCell>
                  <TableCell align="center" sx={{ py: 1 }}><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 5 }).map((_, j) => (
                        <TableCell key={j}><Skeleton variant="text" /></TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : filteredData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                      Chưa có dữ liệu nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredData
                    .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                    .map(row => (
                      <TableRow key={row.name} hover>
                        <TableCell sx={{ fontWeight: 500, py: 0.75 }}>
                          {row.display_name_vi || row[config.labelField] || row.name}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', py: 0.75 }}>
                          {row[config.labelField] || row.name}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', maxWidth: 360, py: 0.75 }}>
                          {row.description || '—'}
                        </TableCell>
                        <TableCell align="center" sx={{ py: 0.75 }}>
                            <Chip
                              size="small"
                              label={row.is_active !== 0 ? 'Đang dùng' : 'Ngừng dùng'}
                              color={row.is_active !== 0 ? 'success' : 'default'}
                              onClick={() => can(config.doctype, 'write') && handleToggleActive(row)}
                              sx={{ cursor: can(config.doctype, 'write') ? 'pointer' : 'default' }}
                            />
                          </TableCell>
                          <TableCell align="center" sx={{ py: 0.75 }}>
                            {can(config.doctype, 'write') && (
                              <IconButton size="small" color="primary" onClick={() => openEdit(row)}>
                                <i className="ri-edit-line" />
                              </IconButton>
                            )}
                            {can(config.doctype, 'delete') && (
                              <IconButton size="small" color="error" onClick={() => setDeleteItem(row)}>
                                <i className="ri-delete-bin-line" />
                              </IconButton>
                            )}
                          </TableCell>
                      </TableRow>
                    ))
                )}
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

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editItem ? `Chỉnh sửa: ${editItem.name}` : `Thêm ${config.title}`}</DialogTitle>
        <Divider />
        <DialogContent sx={{ pt: 2 }}>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                size="small"
                fullWidth
                label={`${config.labelTitle} *`}
                value={formValues[config.labelField] || ''}
                onChange={e => setFormValues(p => ({ ...p, [config.labelField]: e.target.value }))}
                disabled={!!editItem}
                helperText={editItem ? 'Tên không thể thay đổi sau khi tạo' : ''}
                autoFocus
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                size="small"
                fullWidth
                label="Tên hiển thị (Tiếng Việt)"
                value={formValues.display_name_vi || ''}
                onChange={e => setFormValues(p => ({ ...p, display_name_vi: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                size="small"
                fullWidth
                multiline
                rows={3}
                label="Mô tả"
                value={formValues.description || ''}
                onChange={e => setFormValues(p => ({ ...p, description: e.target.value }))}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={formValues.is_active !== 0}
                    onChange={e => setFormValues(p => ({ ...p, is_active: e.target.checked ? 1 : 0 }))}
                  />
                }
                label="Đang sử dụng"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDialogOpen(false)}>Hủy</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Đang lưu...' : editItem ? 'Lưu thay đổi' : 'Thêm mới'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Dialog */}
      <Dialog open={!!deleteItem} onClose={() => setDeleteItem(null)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa <strong>&quot;{deleteItem?.display_name_vi || deleteItem?.[config.labelField] || deleteItem?.name}&quot;</strong>?
            Thao tác này không thể hoàn tác.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteItem(null)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Đang xóa...' : 'Xóa'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={toast.open}
        autoHideDuration={4000}
        onClose={() => setToast(p => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
