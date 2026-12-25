'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
import { Tooltip } from '@mui/material';
import CopyableCode from '@/components/common/CopyableCode';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import { useRouter, usePathname } from 'next/navigation';
import { drainageAssetSpecApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetSpecApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetSpecApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetSpecApi } from '@/lib/services/telecomCableApi';
import { useUser } from '@/lib/store/UserContext';
import type { DrainageAssetSpec } from '@/models/drainage-asset';
import {
  DRAIN_ASSET_SUBTYPE_OPTIONS,
  WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS,
  ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS,
  TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS,
} from '@/utils/undergroundOptions';
import { getInfrastructureConfig } from '@/config/infrastructure';

// pathSegmentPrefix -> (specApi, assetTypeOptions, basePath, label) cho các loại
// KHÔNG dùng route /asset-specs hoặc /water-asset-specs mặc định.
const SPEC_PAGE_CONFIG: Record<string, { specApi: typeof waterSupplyAssetSpecApi; options: typeof WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS; basePath: string; label: string }> = {
  ELECTRIC_CABLE: { specApi: electricCableAssetSpecApi, options: ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS, basePath: '/cable-asset-specs', label: 'cáp điện ngầm' },
  TELECOM_CABLE: { specApi: telecomCableAssetSpecApi, options: TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS, basePath: '/telecom-asset-specs', label: 'cáp viễn thông' },
};

interface UIState {
  loading: boolean;
  deleting: boolean;
  deleteItem: DrainageAssetSpec | null;
  toast: { open: boolean; message: string; severity: 'success' | 'error' };
}

export default function AssetSpecPage() {
  const router = useRouter();
  const { can } = useUser();
  const pathname = usePathname();
  const config = getInfrastructureConfig(pathname);
  const newTypeSpec = SPEC_PAGE_CONFIG[config.type];
  const isWaterSupply = !newTypeSpec && config.type === 'WATER_SUPPLY';
  const specApi = newTypeSpec ? newTypeSpec.specApi : isWaterSupply ? waterSupplyAssetSpecApi : drainageAssetSpecApi;
  const assetTypeOptions = newTypeSpec ? newTypeSpec.options : isWaterSupply ? WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS : DRAIN_ASSET_SUBTYPE_OPTIONS;
  const basePath = newTypeSpec ? newTypeSpec.basePath : isWaterSupply ? '/water-asset-specs' : '/asset-specs';
  const typeLabel = newTypeSpec ? newTypeSpec.label : isWaterSupply ? 'cấp nước' : 'thoát nước';

  const [data, setData] = useState<DrainageAssetSpec[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  const [uiState, setUiState] = useState<UIState>({
    loading: true,
    deleting: false,
    deleteItem: null,
    toast: { open: false, message: '', severity: 'success' },
  });

  const { loading, deleting, deleteItem, toast } = uiState;
  const setUi = (updates: Partial<UIState>) => setUiState(p => ({ ...p, ...updates }));

  const fetchData = useCallback(async () => {
    setUi({ loading: true });
    try {
      const result = await specApi.list({ fields: ['name', 'spec_code', 'spec_name', 'asset_subtype', 'manufacturer'], order_by: 'spec_code asc', limit_page_length: 200 }) as any;
      setData(result);
    } catch (err: any) {
      setUi({ toast: { open: true, message: `Lỗi: ${err.message}`, severity: 'error' } });
    } finally {
      setUi({ loading: false });
    }
  }, [specApi]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return data;
    return data.filter(item =>
      item.spec_code?.toLowerCase().includes(query) ||
      item.spec_name?.toLowerCase().includes(query)
    );
  }, [data, search]);

  const handleDelete = async () => {
    if (!deleteItem?.name) return;
    setUi({ deleting: true });
    try {
      await specApi.delete(deleteItem.name);
      setUi({ toast: { open: true, message: 'Xóa thành công', severity: 'success' }, deleteItem: null });
      fetchData();
    } catch (err: any) {
      setUi({ toast: { open: true, message: `Lỗi: ${err.message}`, severity: 'error' } });
    } finally {
      setUi({ deleting: false });
    }
  };

  return (
    <div>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3} gap={2} flexWrap="wrap">
        <Typography variant="h5" fontWeight="600" sx={{ color: 'text.primary' }}>
          Thông số kỹ thuật tài sản {typeLabel}
        </Typography>
        <Box display="flex" alignItems="center" gap={1.5}>
          <TextField
            size="small"
            placeholder="Tìm kiếm mã/tên thông số..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
            InputProps={{ startAdornment: <InputAdornment position="start"><i className="ri-search-line" /></InputAdornment> }}
            sx={{ width: 280 }}
          />
          {can('Underground Asset Spec', 'create') && (
            <Button variant="contained" size="small" startIcon={<i className="ri-add-line" />} onClick={() => router.push(basePath + '/create')}>Thêm thông số</Button>
          )}
        </Box>
      </Box>
      <Card>
        <CardContent>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell><strong>Mã TS</strong></TableCell>
                  <TableCell><strong>Tên TS</strong></TableCell>
                  <TableCell><strong>Loại</strong></TableCell>
                  <TableCell><strong>Nhà SX</strong></TableCell>
                  <TableCell align="center"><strong>Thao tác</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>{Array.from({ length: 5 }).map((_, j) => <TableCell key={j}><Skeleton variant="text" /></TableCell>)}</TableRow>
                )) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>Chưa có thông số kỹ thuật nào.</TableCell></TableRow>
                ) : filtered.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map(row => (
                  <TableRow key={row.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(basePath + '/' + encodeURIComponent(row.name || ''))}>
                    <TableCell sx={{ py: 0.75 }}>
                      <CopyableCode code={row.spec_code || '—'} />
                    </TableCell>
                    <TableCell>{row.spec_name || '—'}</TableCell>
                    <TableCell>{assetTypeOptions.find(o => o.value === row.asset_subtype)?.label || row.asset_subtype || '—'}</TableCell>
                    <TableCell>{row.manufacturer || '—'}</TableCell>
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      {can('Underground Asset Spec', 'write') && (
                        <IconButton size="small" color="primary" onClick={() => router.push(basePath + '/' + encodeURIComponent(row.name || '') + '?edit=true')}><i className="ri-edit-line" /></IconButton>
                      )}
                      {can('Underground Asset Spec', 'delete') && (
                        <IconButton size="small" color="error" onClick={() => setUi({ deleteItem: row })}><i className="ri-delete-bin-line" /></IconButton>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <DataTablePagination
            count={filtered.length}
            page={page}
            onPageChange={setPage}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={n => { setRowsPerPage(n); setPage(0) }}
            rowsPerPageOptions={[10, 20, 50, 100]}
          />
        </CardContent>
      </Card>
      <Dialog open={!!deleteItem} onClose={() => setUi({ deleteItem: null })}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa thông số này?</DialogContentText></DialogContent>
        <DialogActions><Button onClick={() => setUi({ deleteItem: null })}>Hủy</Button><Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>{deleting ? 'Đang xóa...' : 'Xóa'}</Button></DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setUi({ toast: { ...toast, open: false } })} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setUi({ toast: { ...toast, open: false } })} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </div>
  );
}
