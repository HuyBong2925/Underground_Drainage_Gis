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
import Grid from '@mui/material/Grid';
import Collapse from '@mui/material/Collapse';
import Tooltip from '@mui/material/Tooltip';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import { useRouter } from 'next/navigation';
import { inspectionApi } from '@/lib/services/greenTreeApi';
import { SAFETY_LEVEL_OPTIONS, INSPECTION_TYPE_OPTIONS, RECOMMENDED_ACTION_OPTIONS, INSPECTION_STATUS_OPTIONS, getOptionLabel } from '@/utils/streetlightOptions';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MuiSelect from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import { userApi } from '@/lib/services/userApi'; 
import type { User } from '@/models/user'; 
import CategorySelect from '@/components/CategorySelect';
import { useCategoryMap } from '@/lib/hooks/useCategoryMap';
import type { GreenTreeInspection } from '@/models/greenTree';

const formatUserName = (user: any) => {
  if (!user) return '';
  const nameParts = [user.last_name, user.middle_name, user.first_name].filter(Boolean);
  return nameParts.join(' ') || user.name || '';
};

export default function InspectionPage() {
  const router = useRouter();
  const inspectionTypeMap = useCategoryMap('Inspection Type', 'inspection_type');
  const safetyLevelMap = useCategoryMap('Safety Level', 'safety_level_name');
  const workActionTypeMap = useCategoryMap('Streetlight Work Action Type', 'action_type_name');
  const [data, setData] = useState<GreenTreeInspection[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteItem, setDeleteItem] = useState<GreenTreeInspection | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  // States lọc
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [inspectorFilter, setInspectorFilter] = useState('');
  const [safetyFilter, setSafetyFilter] = useState('');
  const [actionFilter, setActionFilter] = useState('');

  // States Autocomplete User
  const [userOptions, setUserOptions] = useState<User[]>([]);
  const [userSearchText, setUserSearchText] = useState('');
  const [userLoading, setUserLoading] = useState(false);
  const [userPage, setUserPage] = useState(0);
  const [hasMoreUsers, setHasMoreUsers] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await inspectionApi.list({
        fields: [
          'name',
          'inspection_code',
          'inspection_date',
          'inspection_type',
          'safety_level',
          'inspector_name',
          'recommended_action',
          'status'
        ],
        order_by: 'inspection_date desc',
        limit_page_length: 100
      });
      setData(result);
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // --- Fetch danh sách User ---
  const fetchUsers = async (searchText: string, start: number) => {
    setUserLoading(true);
    try {
      const filters: any = {};
      if (searchText) {
        filters.full_name = ['like', `%${searchText}%`];
      }
      
      const resData = await userApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'first_name', 'middle_name', 'last_name']
      });

      setHasMoreUsers(resData.length === 10);

      if (start === 0) {
        setUserOptions(resData);
      } else {
        setUserOptions((prev) => {
          const existingNames = new Set(prev.map(p => p.name));
          const newItems = resData.filter(d => !existingNames.has(d.name));
          return [...prev, ...newItems];
        });
      }
    } catch (err) {
      console.error('Lỗi tải danh sách người dùng:', err);
    } finally {
      setUserLoading(false);
    }
  };

  useEffect(() => {
    setUserPage(0);
    const timer = setTimeout(() => fetchUsers(userSearchText, 0), 500);
    return () => clearTimeout(timer);
  }, [userSearchText]);

  const handleUserScroll = (event: React.SyntheticEvent) => {
    const listboxNode = event.currentTarget;
    const isAtBottom = listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10;
    
    if (isAtBottom && !userLoading && hasMoreUsers) {
      const nextPage = userPage + 1;
      setUserPage(nextPage);
      fetchUsers(userSearchText, nextPage * 10);
    }
  };

  const selectedUserOption = userOptions.find(opt => opt.name === inspectorFilter) || null;

  // Logic filter nhiều điều kiện
  const filteredData = data.filter(item => {
    // Lọc theo tìm kiếm chung (mã KT)
    const matchSearch = !search || 
      item.inspection_code?.toLowerCase().includes(search.toLowerCase());

    const matchType = !typeFilter || item.inspection_type === typeFilter;
    
    // Lọc đích xác theo inspector_name (ID user)
    const matchInspector = !inspectorFilter || item.inspector_name === inspectorFilter;
    
    const matchSafety = !safetyFilter || item.safety_level === safetyFilter;
    const matchAction = !actionFilter || item.recommended_action === actionFilter;

    return matchSearch && matchType && matchInspector && matchSafety && matchAction;
  });

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('');
    setInspectorFilter('');
    setSafetyFilter('');
    setActionFilter('');
  };

  const hasActiveFilters = search || typeFilter || inspectorFilter || safetyFilter || actionFilter;

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setDeleting(true);
    try {
      await inspectionApi.delete(deleteItem.name);
      setToast({ open: true, message: 'Xóa thành công', severity: 'success' });
      setDeleteItem(null); fetchData();
    } catch (err: any) {
      setToast({ open: true, message: `Lỗi: ${err.message}`, severity: 'error' });
    } finally { setDeleting(false); }
  };

  return (
    <div>
      <Box display='flex' alignItems='center' justifyContent='space-between' mb={3}>
        <Typography variant='h4' fontWeight='600'>Kiểm tra kỹ thuật điện & chiếu sáng</Typography>
        <Box display='flex' gap={1}>
          <Tooltip title="Ẩn/Hiện bộ lọc">
            <IconButton onClick={() => setShowFilters(!showFilters)} color={hasActiveFilters ? "primary" : "default"}>
              <i className="ri-filter-3-line" />
            </IconButton>
          </Tooltip>
          <Button variant="contained" startIcon={<i className="ri-add-line" />} onClick={() => router.push('/inspections/create')}>
            Tạo phiếu kiểm tra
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
                  fullWidth   label='Tìm kiếm mã/đèn...'
                  value={search} onChange={e => setSearch(e.target.value)} 
                  InputProps={{
                    startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment>,
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Loại KT</InputLabel>
                  <MuiSelect value={typeFilter} label='Loại KT' onChange={e => setTypeFilter(e.target.value)}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {INSPECTION_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </MuiSelect>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>An toàn</InputLabel>
                  <MuiSelect value={safetyFilter} label='An toàn' onChange={e => setSafetyFilter(e.target.value)}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {SAFETY_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </MuiSelect>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={2}>
                <FormControl fullWidth>
                  <InputLabel>Đề xuất xử lý</InputLabel>
                  <MuiSelect value={actionFilter} label='Đề xuất xử lý' onChange={e => setActionFilter(e.target.value)}>
                    <MenuItem value=''><em>Tất cả</em></MenuItem>
                    {RECOMMENDED_ACTION_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                  </MuiSelect>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <Box display="flex" gap={1}>
                  <Autocomplete
                    fullWidth
                    options={userOptions}
                    getOptionLabel={(option) => formatUserName(option)}
                    isOptionEqualToValue={(option, value) => option.name === value.name}
                    value={selectedUserOption}
                    onInputChange={(event, newInputValue, reason) => {
                      if (reason === 'input' || reason === 'clear') {
                        setUserSearchText(newInputValue);
                      }
                    }}
                    onChange={(event, newValue) => {
                      setInspectorFilter(newValue ? newValue.name : ''); 
                    }}
                    ListboxProps={{
                      onScroll: handleUserScroll,
                      style: { maxHeight: 250 }
                    }}
                    loading={userLoading}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Người kiểm tra"
                        InputProps={{
                          ...params.InputProps,
                          endAdornment: (
                            <React.Fragment>
                              {userLoading ? <CircularProgress color="inherit" size={20} /> : null}
                              {params.InputProps.endAdornment}
                            </React.Fragment>
                          ),
                        }}
                      />
                    )}
                  />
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

      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell><strong>Mã phiếu</strong></TableCell>
                  <TableCell><strong>Ngày KT</strong></TableCell>
                  <TableCell><strong>Loại KT</strong></TableCell>
                  <TableCell><strong>Người KT</strong></TableCell>
                  <TableCell align="center"><strong>An toàn</strong></TableCell>
                  <TableCell align="center"><strong>Trạng thái</strong></TableCell>
                  <TableCell><strong>Đề xuất</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 8 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filteredData.length === 0 ? (
                  <TableRow><TableCell colSpan={8} align="center" sx={{ py: 6, color: 'text.secondary' }}>🔍 Không tìm thấy kết quả nào phù hợp.</TableCell></TableRow>
                ) : filteredData.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name || row.inspection_code} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/inspections/' + encodeURIComponent(row.name || ''))}>
                    <TableCell>{row.inspection_code}</TableCell>
                    <TableCell>{row.inspection_date ? new Date(row.inspection_date).toLocaleString('vi-VN') : '—'}</TableCell>
                    <TableCell>{row.inspection_type ? getOptionLabel(INSPECTION_TYPE_OPTIONS, row.inspection_type) : '—'}</TableCell>
                    <TableCell>
                      {[
                        (row as any).last_name, 
                        (row as any).middle_name, 
                        (row as any).first_name
                      ].filter(Boolean).join(' ') || row.inspector_name || '—'}
                    </TableCell>
                    <TableCell align="center">
                      {(() => { const opt = SAFETY_LEVEL_OPTIONS.find(o => o.value === row.safety_level); return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : row.safety_level ? <Chip size="small" label={safetyLevelMap[row.safety_level] || row.safety_level} /> : '—'; })()}
                    </TableCell>
                    <TableCell align="center">
                      {(() => { const opt = INSPECTION_STATUS_OPTIONS.find(o => o.value === (row as any).status); return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : (row as any).status || '—'; })()}
                    </TableCell>
                    <TableCell>{row.recommended_action ? getOptionLabel(RECOMMENDED_ACTION_OPTIONS, row.recommended_action) : '—'}</TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      <IconButton size="small" color="primary" onClick={() => router.push('/inspections/' + encodeURIComponent(row.name || ''))}><i className="ri-edit-line" /></IconButton>
                      <IconButton size="small" color="error" onClick={() => setDeleteItem(row)}><i className="ri-delete-bin-line" /></IconButton>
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
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu kiểm tra &quot;{deleteItem?.inspection_code}&quot;?</DialogContentText></DialogContent>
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