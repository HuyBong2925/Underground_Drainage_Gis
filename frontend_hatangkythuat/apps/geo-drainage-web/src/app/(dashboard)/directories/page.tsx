'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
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
import IconButton from '@mui/material/IconButton';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Alert from '@mui/material/Alert';
import Divider from '@mui/material/Divider';
import Tooltip from '@mui/material/Tooltip';
import MenuItem from '@mui/material/MenuItem';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import { gisLayerApi } from '@/lib/services/gisLayerApi';
import type { GISLayer, GISLayerProperty } from '@/models/gis-layer';
import { useUser } from '@/lib/store/UserContext';
import CopyableCode from '@/components/common/CopyableCode';
import { getInfrastructureConfig } from '@/config/infrastructure';

const EMPTY_PROPERTY: GISLayerProperty = {
  name_properties: '',
  code_properties: '',
  type_properties: 'string',
  default_value: '',
  order_properties: 0,
  is_show: 1,
};

const TYPE_OPTIONS: GISLayerProperty['type_properties'][] = ['string', 'text', 'float', 'int', 'bool', 'date'];

export default function DirectoriesPage() {
  const pathname = usePathname();
  const { can } = useUser();
  const config = getInfrastructureConfig(pathname);
  const infrastructureType = config.type;
  const isWaterSupply = infrastructureType === 'WATER_SUPPLY';
  const typeLabel = config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase();

  const [layers, setLayers] = useState<GISLayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  // Create/Edit dialog
  const [editing, setEditing] = useState<GISLayer | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formAssetSubtype, setFormAssetSubtype] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formDirectoryId, setFormDirectoryId] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formProperties, setFormProperties] = useState<GISLayerProperty[]>([]);

  // Delete confirm
  const [deleting, setDeleting] = useState<GISLayer | null>(null);

  const fetchLayers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await gisLayerApi.list(infrastructureType);
      setLayers(res.data || []);
    } catch (err: any) {
      console.error('Failed to fetch GIS layers:', err);
      setError(`Không thể tải danh sách lớp ${typeLabel}.`);
    } finally {
      setLoading(false);
    }
  }, [infrastructureType, isWaterSupply]);

  useEffect(() => {
    fetchLayers();
  }, [fetchLayers]);

  const openCreate = () => {
    setEditing(null);
    setFormAssetSubtype('');
    setFormDisplayName('');
    setFormDirectoryId('');
    setFormIsActive(true);
    setFormProperties([{ ...EMPTY_PROPERTY }]);
    setShowForm(true);
  };

  const openEdit = async (layer: GISLayer) => {
    try {
      const res = await gisLayerApi.get(layer.name);
      const detail = res.data;
      setEditing(detail);
      setFormAssetSubtype(detail.asset_subtype);
      setFormDisplayName(detail.display_name_vi || '');
      setFormDirectoryId(detail.gis_directory_id);
      setFormIsActive(!!detail.is_active);
      setFormProperties(detail.layer_properties?.length ? detail.layer_properties : [{ ...EMPTY_PROPERTY }]);
      setShowForm(true);
    } catch (err) {
      console.error('Failed to load layer detail:', err);
    }
  };

  const handlePropertyChange = (index: number, field: keyof GISLayerProperty, value: any) => {
    setFormProperties((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const addPropertyRow = () => setFormProperties((prev) => [...prev, { ...EMPTY_PROPERTY }]);
  const removePropertyRow = (index: number) =>
    setFormProperties((prev) => prev.filter((_, i) => i !== index));

  const handleSave = async () => {
    if (!formAssetSubtype.trim()) return;
    setSaving(true);
    try {
      const cleanedProperties = formProperties.filter((p) => p.name_properties.trim() || p.code_properties.trim());
      if (editing) {
        await gisLayerApi.update({
          name: editing.name,
          display_name_vi: formDisplayName,
          is_active: formIsActive ? 1 : 0,
          layer_properties: cleanedProperties,
        });
      } else {
        await gisLayerApi.create({
          infrastructure_type: infrastructureType,
          asset_subtype: formAssetSubtype,
          display_name_vi: formDisplayName,
          gis_directory_id: formDirectoryId || undefined,
          layer_properties: cleanedProperties,
        });
      }
      setShowForm(false);
      fetchLayers();
    } catch (err: any) {
      console.error('Failed to save GIS layer:', err);
      setError(err?.message || 'Không thể lưu lớp bản đồ.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await gisLayerApi.delete(deleting.name);
      setDeleting(null);
      fetchLayers();
    } catch (err: any) {
      console.error('Failed to delete GIS layer:', err);
      setError(err?.message || 'Không thể xoá lớp bản đồ.');
    }
  };

  const filteredLayers = layers.filter(
    (l) =>
      !search ||
      l.display_name_vi?.toLowerCase().includes(search.toLowerCase()) ||
      l.asset_subtype.toLowerCase().includes(search.toLowerCase()) ||
      l.gis_directory_id.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <Box>
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={2} mb={2.5} flexWrap="wrap">
        <Box>
          <Typography variant="h5" fontWeight="600" sx={{ color: 'text.primary', mb: 0.5 }}>
            Quản lý Lớp {typeLabel} (GIS)
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Tự quản lý lớp bản đồ và thuộc tính động khi thêm/sửa tài sản {typeLabel}.
          </Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
          <TextField
            placeholder="Tìm theo tên/mã lớp..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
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
              ) : null,
            }}
            sx={{ width: 260 }}
          />
          {can('Underground GIS Layer', 'create') && (
            <Button variant="contained" startIcon={<i className="ri-add-line" />} onClick={openCreate}>
              Thêm lớp
            </Button>
          )}
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} action={
          <Button color="inherit" size="small" onClick={fetchLayers}>Thử lại</Button>
        }>
          {error}
        </Alert>
      )}

      <Card>
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ py: 1.5, pl: 3 }}><strong>Tên lớp {typeLabel}</strong></TableCell>
                  <TableCell sx={{ py: 1.5 }}><strong>Asset Subtype</strong></TableCell>
                  <TableCell sx={{ py: 1.5 }}><strong>Mã ID lớp</strong></TableCell>
                  <TableCell align="center" sx={{ py: 1.5 }}><strong>Trạng thái</strong></TableCell>
                  <TableCell align="center" sx={{ py: 1.5, pr: 3 }}><strong>Hành động</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell sx={{ pl: 3, py: 2 }}><CircularProgress size={16} sx={{ mr: 1 }} /> Đang tải...</TableCell>
                      <TableCell>—</TableCell>
                      <TableCell>—</TableCell>
                      <TableCell align="center">—</TableCell>
                      <TableCell align="center">—</TableCell>
                    </TableRow>
                  ))
                ) : filteredLayers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                      Không tìm thấy lớp {typeLabel} nào phù hợp.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredLayers.map((layer) => (
                    <TableRow key={layer.name} hover>
                      <TableCell sx={{ fontWeight: 500, py: 1.5, pl: 3 }}>
                        <Box display="flex" alignItems="center" gap={1}>
                          <i className="ri-folder-shield-2-line" style={{ color: '#1976d2', fontSize: '1.1rem' }} />
                          {layer.display_name_vi || layer.asset_subtype}
                        </Box>
                      </TableCell>
                      <TableCell sx={{ py: 1.5 }}>{layer.asset_subtype}</TableCell>
                      <TableCell sx={{ py: 1.5 }}>
                        <CopyableCode code={layer.gis_directory_id} />
                      </TableCell>
                      <TableCell align="center" sx={{ py: 1.5 }}>
                        <Chip
                          size="small"
                          label={layer.is_active ? 'Đang dùng' : 'Tạm ẩn'}
                          color={layer.is_active ? 'success' : 'default'}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="center" sx={{ py: 1.5, pr: 3 }}>
                        {can('Underground GIS Layer', 'write') && (
                          <Tooltip title="Sửa lớp / thuộc tính">
                            <IconButton size="small" color="primary" onClick={() => openEdit(layer)}>
                              <i className="ri-pencil-line" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {can('Underground GIS Layer', 'delete') && (
                          <Tooltip title="Xoá lớp">
                            <IconButton size="small" color="error" onClick={() => setDeleting(layer)}>
                              <i className="ri-delete-bin-line" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog open={showForm} onClose={() => setShowForm(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <i className="ri-folder-open-fill" style={{ color: '#1976d2' }} />
          {editing ? 'Sửa lớp bản đồ' : 'Thêm lớp bản đồ mới'}
        </DialogTitle>
        <Divider />
        <DialogContent>
          <Box display="flex" flexDirection="column" gap={2} sx={{ mt: 1 }}>
            <Box display="flex" gap={2} flexWrap="wrap">
              <TextField
                label="Asset Subtype"
                value={formAssetSubtype}
                onChange={(e) => setFormAssetSubtype(e.target.value)}
                disabled={!!editing}
                size="small"
                sx={{ flex: 1, minWidth: 200 }}
                required
                helperText={editing ? 'Không thể đổi sau khi tạo' : 'Khớp với asset_subtype của tài sản'}
              />
              <TextField
                label="Tên hiển thị (Tiếng Việt)"
                value={formDisplayName}
                onChange={(e) => setFormDisplayName(e.target.value)}
                size="small"
                sx={{ flex: 1, minWidth: 200 }}
              />
              <TextField
                label="Mã ID lớp (gis_directory_id)"
                value={formDirectoryId}
                onChange={(e) => setFormDirectoryId(e.target.value)}
                disabled={!!editing}
                size="small"
                sx={{ flex: 1, minWidth: 200 }}
                helperText={editing ? 'Không thể đổi sau khi tạo' : 'Để trống sẽ tự sinh mã'}
              />
            </Box>

            {editing && (
              <FormControlLabel
                control={<Switch checked={formIsActive} onChange={(e) => setFormIsActive(e.target.checked)} />}
                label="Đang sử dụng (hiển thị trên form/map)"
              />
            )}

            <Divider />
            <Box display="flex" alignItems="center" justifyContent="space-between">
              <Typography variant="subtitle2">Thuộc tính động của lớp</Typography>
              <Button size="small" startIcon={<i className="ri-add-line" />} onClick={addPropertyRow}>
                Thêm thuộc tính
              </Button>
            </Box>

            <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell>Tên thuộc tính</TableCell>
                    <TableCell>Mã thuộc tính</TableCell>
                    <TableCell>Kiểu dữ liệu</TableCell>
                    <TableCell>Giá trị mặc định</TableCell>
                    <TableCell align="center">Hiển thị</TableCell>
                    <TableCell align="center"></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {formProperties.map((prop, idx) => (
                    <TableRow key={idx}>
                      <TableCell>
                        <TextField
                          size="small"
                          variant="standard"
                          value={prop.name_properties}
                          onChange={(e) => handlePropertyChange(idx, 'name_properties', e.target.value)}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          variant="standard"
                          value={prop.code_properties}
                          onChange={(e) => handlePropertyChange(idx, 'code_properties', e.target.value)}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          select
                          size="small"
                          variant="standard"
                          value={prop.type_properties}
                          onChange={(e) => handlePropertyChange(idx, 'type_properties', e.target.value)}
                          sx={{ minWidth: 90 }}
                        >
                          {TYPE_OPTIONS.map((t) => (
                            <MenuItem key={t} value={t}>{t}</MenuItem>
                          ))}
                        </TextField>
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          variant="standard"
                          value={prop.default_value || ''}
                          onChange={(e) => handlePropertyChange(idx, 'default_value', e.target.value)}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Switch
                          size="small"
                          checked={!!prop.is_show}
                          onChange={(e) => handlePropertyChange(idx, 'is_show', e.target.checked)}
                        />
                      </TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="error" onClick={() => removePropertyRow(idx)}>
                          <i className="ri-close-line" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        </DialogContent>
        <Divider />
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setShowForm(false)} variant="outlined">Đóng</Button>
          <Button onClick={handleSave} variant="contained" disabled={saving || !formAssetSubtype.trim()}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!deleting} onClose={() => setDeleting(null)}>
        <DialogTitle>Xoá lớp bản đồ?</DialogTitle>
        <DialogContent>
          <Typography>
            Bạn có chắc muốn xoá lớp <b>{deleting?.display_name_vi || deleting?.asset_subtype}</b>? Tài sản đang dùng
            lớp này có thể không hiển thị đúng thuộc tính sau khi xoá.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setDeleting(null)} variant="outlined">Hủy</Button>
          <Button onClick={handleDelete} variant="contained" color="error">Xoá</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
