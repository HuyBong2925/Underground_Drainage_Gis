'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Chip from '@mui/material/Chip';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import CircularProgress from '@mui/material/CircularProgress';
import dynamic from 'next/dynamic';
import { WO_TERMINAL_STATUSES, canBypassStatusLock, canEditRecord, notOwnerMessage, canDeleteRecord, noDeleteMessage } from '@/utils/statusLock';
import { getInfrastructureTypeLabel, formatChangeHistoryNote } from '@/utils/undergroundOptions';
import { drainageAcceptanceApi, undergroundWorkOrderApi, undergroundIncidentApi, undergroundInspectionApi, drainageWorkLogApi, drainageAssetApi } from '@/lib/services/drainageApi';
import { drainageApi, resolveAttachmentUrl } from '@/lib/services/api';
import { undergroundApi } from '@/lib/services/undergroundApi';
import { waterSupplyAssetApi, waterSupplyGisApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi, electricCableGisApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi, telecomCableGisApi } from '@/lib/services/telecomCableApi';
import type { DrainageAcceptance } from '@/models/drainage-acceptance';
import type { DrainageWorkLog } from '@/models/drainage-work-log';
import { DetailPageHeader, DetailSection, DetailField, DetailTimeline, type DetailTimelineEvent } from '@/components/detail';
import CategorySelect from '@/components/CategorySelect';
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import { useUser } from '@/lib/store/UserContext';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { formatDateVN, formatDateTimeVN } from '@/utils/datetime'

const AssetViewMap = dynamic(
  () => import('@/components/maps/AssetViewMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

const assetApiByInfraType = (infraType?: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyAssetApi;
    case 'ELECTRIC_CABLE': return electricCableAssetApi;
    case 'TELECOM_CABLE': return telecomCableAssetApi;
    default: return drainageAssetApi;
  }
};

const gisAssetByInfraType = (infraType: string | undefined, gisId: string) => {
  switch (infraType) {
    case 'WATER_SUPPLY': return waterSupplyGisApi.getAsset(gisId);
    case 'ELECTRIC_CABLE': return electricCableGisApi.getAsset(gisId);
    case 'TELECOM_CABLE': return telecomCableGisApi.getAsset(gisId);
    default: return drainageApi.getDrainageAsset(gisId);
  }
};

export default function DrainageAcceptanceDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const { full_name, roles, user } = useUser();
  const resultMap = useDrainageCategoryMap('Drain Acceptance Result', 'result_name');
  const [data, setData] = useState<DrainageAcceptance | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [workOrders, setWorkOrders] = useState<{ name: string; work_order_code: string; status?: string; description?: string }[]>([]);
  const [woDetail, setWoDetail] = useState<{ name: string; work_order_code?: string; description?: string; infrastructure_type?: string; status?: string; asset_list?: any[]; source_incident?: string; source_inspection?: string } | null>(null);
  const [sourceDetail, setSourceDetail] = useState<{ type: 'incident' | 'inspection'; name: string; code: string } | null>(null);
  const [woAssets, setWoAssets] = useState<any[]>([]);
  const [workLogs, setWorkLogs] = useState<DrainageWorkLog[]>([]);
  const [tab, setTab] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [changeHistory, setChangeHistory] = useState<DetailTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    if (!data?.name) return;
    setHistoryLoading(true);
    undergroundApi.getChangeHistory('Drainage Acceptance', data.name)
      .then((result) => setChangeHistory(result.map((r) => ({
        datetime: r.datetime,
        by: r.by,
        note: formatChangeHistoryNote('Drainage Acceptance', r.changes),
      }))))
      .catch((e) => console.error('Failed to fetch change history', e))
      .finally(() => setHistoryLoading(false));
  }, [data?.name]);

  const statusLocked = !canBypassStatusLock(roles) && WO_TERMINAL_STATUSES.includes(woDetail?.status || '');
  const ownerEditable = canEditRecord(roles, user, (data as any)?.owner);
  const canModify = !statusLocked && ownerEditable;
  const lockTooltip = statusLocked
    ? 'Đã khóa — phiếu công việc liên quan đã nghiệm thu xong/đã đóng.'
    : !ownerEditable ? notOwnerMessage : '';

  const deleteAllowed = canDeleteRecord(roles, user, (data as any)?.owner);
  const canDelete = !statusLocked && deleteAllowed;
  const deleteTooltip = statusLocked
    ? 'Đã khóa — phiếu công việc liên quan đã nghiệm thu xong/đã đóng.'
    : !deleteAllowed ? noDeleteMessage : '';

  // Đang ở edit mode (kể cả vào bằng ?edit=true) mà dữ liệu tải về cho thấy đã
  // khóa -> thoát edit mode.
  useEffect(() => {
    if (editing && data && !canModify) setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, woDetail, canModify]);

  useBreadcrumb(data?.acceptance_code || data?.name || id);

  useEffect(() => {
    if (!id) return;
    const fetchAcceptance = async () => {
      let resolvedId = id;
      if (id.startsWith('AC-') || id.startsWith('NT-')) {
        try {
          const list = await drainageAcceptanceApi.list({
            filters: [['acceptance_code', '=', id]],
            fields: ['name'],
            limit_page_length: 1
          });
          if (list && list.length > 0) {
            resolvedId = list[0].name;
          }
        } catch (e) {
          console.error("Failed to resolve acceptance_code", e);
        }
      }
      drainageAcceptanceApi.get(resolvedId).then((r: any) => {
        setData(r); setValues(r); setLoading(false);
        if (r.work_order) {
          undergroundWorkOrderApi.get(r.work_order).then(async (wo: any) => {
            setWoDetail(wo);

            if (wo.source_incident) {
              const incident = await undergroundIncidentApi.get(wo.source_incident).catch(() => null);
              setSourceDetail(incident ? { type: 'incident', name: wo.source_incident, code: (incident as any).incident_code || wo.source_incident } : null);
            } else if (wo.source_inspection) {
              const inspection = await undergroundInspectionApi.get(wo.source_inspection).catch(() => null);
              setSourceDetail(inspection ? { type: 'inspection', name: wo.source_inspection, code: (inspection as any).inspection_code || wo.source_inspection } : null);
            } else {
              setSourceDetail(null);
            }

            const assetApi = assetApiByInfraType(wo.infrastructure_type);
            const assetNames: string[] = (wo.asset_list || []).map((a: any) => a.asset || a.drainage_asset || a.water_supply_asset).filter(Boolean);
            const assets = await Promise.all(assetNames.map(async (name: string) => {
              const doc = await assetApi.get(name).catch(() => null);
              if (doc && doc.gis_id) {
                const gisDoc = await gisAssetByInfraType(wo.infrastructure_type, doc.gis_id).catch(() => null);
                if (gisDoc && (gisDoc as any).geometry) {
                  return { ...doc, geometry: (gisDoc as any).geometry };
                }
              }
              return doc;
            }));
            setWoAssets(assets.filter(Boolean));

            drainageWorkLogApi.list({ filters: [['work_order', '=', wo.name]], fields: ['name'], order_by: 'creation desc', limit_page_length: 50 })
              .then((rows: any[]) => Promise.all(rows.map(row => drainageWorkLogApi.get(row.name))))
              .then((logs: any[]) => setWorkLogs(logs))
              .catch(() => {});
          }).catch(() => {});
        }
      }).catch((e) => {
        console.error(e);
        setData(null);
        setLoading(false);
      });
    };
    fetchAcceptance();
  }, [id]);

  useEffect(() => {
    undergroundWorkOrderApi.list({
      fields: ['name', 'work_order_code', 'status', 'description'],
      filters: [['status', 'in', ['Completed Pending Acceptance', 'Failed']]],
      order_by: 'work_order_code desc',
      limit_page_length: 200,
    }).then(r => setWorkOrders(r as any)).catch(() => {});
  }, []);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await drainageAcceptanceApi.update(id, values) as any;
      setData(updated); setValues(updated);
      setEditing(false); setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => { setEditing(false); if (data) setValues(data as any); };
  const handleDelete = async () => {
    try { await drainageAcceptanceApi.delete(id); router.push('/acceptances'); }
    catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); setDeleteOpen(false); }
  };


  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy phiếu nghiệm thu.</Alert></Box>;

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.acceptance_code || data.name}
        icon="ri-checkbox-circle-line"
        actions={
          editing ? (
            <><Button variant="outlined" onClick={handleCancelEdit}>Hủy</Button><Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button></>
          ) : (
            <>
              <Tooltip title={lockTooltip} disableHoverListener={canModify}>
                <span>
                  <Button variant="outlined" disabled={!canModify} startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
                </span>
              </Tooltip>
              <Tooltip title={deleteTooltip} disableHoverListener={canDelete}>
                <span>
                  <Button variant="outlined" color="error" disabled={!canDelete} onClick={() => setDeleteOpen(true)}>Xóa</Button>
                </span>
              </Tooltip>
            </>
          )
        }
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label="Thông tin nghiệm thu" />
        <Tab label={`Phiếu công việc liên quan (${woAssets.length})`} />
        <Tab label={`Nhật ký thi công (${workLogs.length})`} />
        <Tab label="Lịch sử thay đổi" />
      </Tabs>

      {tab === 0 && (
      <DetailSection title="Thông tin nghiệm thu" icon="ri-file-list-3-line">
        {editing ? (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Mã nghiệm thu" value={values.acceptance_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}>
                <TextField fullWidth size="small" select label="Phiếu công việc" value={values.work_order || ''} onChange={e => set('work_order', e.target.value)} helperText='Chỉ hiển thị "Chờ nghiệm thu" và "Không đạt"'>
                  <MenuItem value=""><em>Chọn</em></MenuItem>
                  {workOrders.map(wo => <MenuItem key={wo.name} value={wo.name}>{wo.description || wo.work_order_code} ({wo.status === 'Completed Pending Acceptance' ? 'Chờ nghiệm thu' : wo.status === 'Failed' ? 'Không đạt' : wo.status})</MenuItem>)}
                  {values.work_order && !workOrders.find(w => w.name === values.work_order) && (
                    <MenuItem value={values.work_order}>{woDetail?.description || woDetail?.work_order_code || values.work_order} (hiện tại)</MenuItem>
                  )}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Ngày nghiệm thu" type="date" value={values.acceptance_date || ''} onChange={e => set('acceptance_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Acceptance Result" labelField="result_name" label="Kết quả" value={values.acceptance_result || ''} onChange={v => set('acceptance_result', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Người nghiệm thu" value={full_name || values.accepted_by || ''} InputProps={{ readOnly: true }} /></Grid>
              {(!woDetail?.infrastructure_type || woDetail.infrastructure_type === 'DRAINAGE') && (
                <>
                  <Grid item xs={12} sm={4}><FormControlLabel control={<Switch size="small" checked={!!values.flow_test_passed} onChange={e => set('flow_test_passed', e.target.checked)} />} label="Thử nước đạt" /></Grid>
                  <Grid item xs={12} sm={4}><TextField fullWidth size="small" type="number" label="Tỷ lệ tắc nghẽn sau NT (%)" value={values.blockage_percent_after ?? ''} onChange={e => set('blockage_percent_after', e.target.value === '' ? '' : parseFloat(e.target.value))} inputProps={{ min: 0, max: 100, step: 0.1 }} /></Grid>
                  <Grid item xs={12} sm={4}><TextField fullWidth size="small" type="number" label="Bùn lắng sau NT (cm)" value={values.sediment_depth_after_cm ?? ''} onChange={e => set('sediment_depth_after_cm', e.target.value === '' ? '' : parseFloat(e.target.value))} inputProps={{ min: 0, step: 0.1 }} /></Grid>
                </>
              )}
              <Grid item xs={12} sm={4}><FormControlLabel control={<Switch size="small" checked={!!values.rework_required} onChange={e => set('rework_required', e.target.checked)} />} label="Cần làm lại" /></Grid>
              <Grid item xs={12} sm={4}><FormControlLabel control={<Switch size="small" checked={!!values.close_work_order} onChange={e => set('close_work_order', e.target.checked)} />} label="Đóng phiếu công việc" /></Grid>
              {values.rework_required && (
                <Grid item xs={12}>
                  <TextField fullWidth size="small" multiline rows={2} label="Lý do cần làm lại *" value={values.rework_note || ''} onChange={e => set('rework_note', e.target.value)} required={values.rework_required} />
                </Grid>
              )}
              <Grid item xs={12}><TextField fullWidth size="small" multiline rows={2} label="Ghi chú" value={values.acceptance_note || ''} onChange={e => set('acceptance_note', e.target.value)} /></Grid>
              <Grid item xs={12}>
                <MediaPickerMulti
                  label="Ảnh nghiệm thu"
                  value={(values.acceptance_images || []) as InspectionImageRow[]}
                  onChange={(imgs) => set('acceptance_images', imgs)}
                  accept={['image']}
                  sourceDoctype="Drainage Acceptance"
                />
              </Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {([
                ['Mã nghiệm thu', data.acceptance_code],
                ['Phiếu công việc', woDetail ? (
                  <Box
                    onClick={() => router.push(`/work-orders/${encodeURIComponent(woDetail.name)}`)}
                    sx={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 1,
                      py: 0.4,
                      px: 1,
                      borderRadius: '4px',
                      border: '1px solid',
                      borderColor: 'divider',
                      cursor: 'pointer',
                      '&:hover': {
                        borderColor: 'primary.main',
                        color: 'primary.main',
                        bgcolor: 'rgba(25, 118, 210, 0.04)',
                      }
                    }}
                  >
                    <i className="ri-task-line" />
                    <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'monospace' }}>
                      {woDetail.work_order_code}
                    </Typography>
                    {woDetail.description && (
                      <Typography variant="caption" sx={{ color: 'text.secondary', ml: 0.5 }}>
                        — {woDetail.description}
                      </Typography>
                    )}
                  </Box>
                ) : data.work_order],
                ['Ngày nghiệm thu', data.acceptance_date ? formatDateVN(data.acceptance_date) : null],
                ['Kết quả', data.acceptance_result ? (resultMap[data.acceptance_result] || data.acceptance_result) : null],
                ['Người nghiệm thu', data.accepted_by],
                ...((!woDetail?.infrastructure_type || woDetail.infrastructure_type === 'DRAINAGE') ? [
                  ['Thử nước đạt', data.flow_test_passed != null ? (data.flow_test_passed ? 'Có' : 'Không') : null],
                  ['Tỷ lệ tắc nghẽn sau NT', data.blockage_percent_after != null ? `${data.blockage_percent_after}%` : null],
                  ['Bùn lắng sau NT', data.sediment_depth_after_cm != null ? `${data.sediment_depth_after_cm} cm` : null],
                ] : []),
                ['Cần làm lại', data.rework_required != null ? (data.rework_required ? 'Có' : 'Không') : null],
                ['Lý do cần làm lại', data.rework_required && data.rework_note ? data.rework_note : null],
                ['Đóng phiếu công việc', data.close_work_order != null ? (data.close_work_order ? 'Có' : 'Không') : null],
                ['Ghi chú', data.acceptance_note],
              ] as [string, any][]).map(([lbl, val]) => (
                <DetailField key={lbl} label={lbl} value={val} />
              ))}
              <Grid item xs={12}>
                <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>
                  Ảnh nghiệm thu
                </Typography>
                {(!data.acceptance_images || data.acceptance_images.length === 0) ? (
                  <Typography variant="body2" color="text.disabled" fontStyle="italic" sx={{ mt: 0.5 }}>
                    Chưa có ảnh nghiệm thu.
                  </Typography>
                ) : (
                  <Box display="flex" flexWrap="wrap" gap={1.5} sx={{ mt: 1 }}>
                    {data.acceptance_images.map((img, idx) => (
                      <a key={idx} href={resolveAttachmentUrl(img.file_url)} target="_blank" rel="noopener noreferrer" title={img.image_label || ''}>
                        <Box
                          component="img"
                          src={resolveAttachmentUrl(img.file_url)}
                          alt={img.image_label || ''}
                          sx={{
                            width: 140,
                            height: 140,
                            objectFit: 'cover',
                            borderRadius: 1,
                            border: '1px solid',
                            borderColor: 'divider',
                          }}
                        />
                        {img.image_label && (
                          <Typography variant="caption" display="block" color="text.secondary" textAlign="center" sx={{ mt: 0.5, maxWidth: 140 }}>
                            {img.image_label}
                          </Typography>
                        )}
                      </a>
                    ))}
                  </Box>
                )}
              </Grid>
            </Grid>
          )}
      </DetailSection>
      )}

      {tab === 1 && (
        <DetailSection
          title={woDetail?.infrastructure_type ? `Tài sản/tuyến ${getInfrastructureTypeLabel(woDetail.infrastructure_type).toLowerCase()} liên quan` : 'Tài sản liên quan'}
          icon="ri-map-pin-2-line"
        >
          <Grid container spacing={3} mb={woAssets.length > 0 ? 3 : 0}>
            <DetailField
              label="Phiếu công việc"
              value={woDetail ? (
                <Box
                  onClick={() => router.push(`/work-orders/${encodeURIComponent(woDetail.name)}`)}
                  sx={{
                    display: 'inline-flex', alignItems: 'center', gap: 1, py: 0.4, px: 1,
                    borderRadius: '4px', border: '1px solid', borderColor: 'divider', cursor: 'pointer',
                    '&:hover': { borderColor: 'primary.main', color: 'primary.main', bgcolor: 'rgba(25, 118, 210, 0.04)' }
                  }}
                >
                  <i className="ri-task-line" />
                  <Typography variant="body2" fontWeight={600} sx={{ fontFamily: 'monospace' }}>{woDetail.work_order_code}</Typography>
                </Box>
              ) : null}
            />
            <DetailField label="Loại hạ tầng" value={woDetail?.infrastructure_type ? getInfrastructureTypeLabel(woDetail.infrastructure_type) : null} />
            <DetailField
              label="Nguồn gốc phiếu CV"
              value={sourceDetail ? (
                <Chip
                  size="small"
                  icon={<i className={sourceDetail.type === 'incident' ? 'ri-alarm-warning-line' : 'ri-search-eye-line'} style={{ fontSize: 14 }} />}
                  label={`${sourceDetail.type === 'incident' ? 'Sự cố' : 'Kiểm tra'}: ${sourceDetail.code}`}
                  onClick={() => router.push(`/${sourceDetail.type === 'incident' ? 'incidents' : 'inspections'}/${encodeURIComponent(sourceDetail.name)}`)}
                  sx={{ cursor: 'pointer' }}
                />
              ) : null}
            />
          </Grid>

          {woAssets.length === 0 ? (
            <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có tài sản liên quan.</Typography>
          ) : (
            <Box display="flex" flexWrap="wrap" gap={1} alignItems="center">
              {woAssets.map((a: any) => (
                <Chip key={a.name} size="small" color="primary" variant="outlined" label={a.asset_name || a.asset_code || a.name} />
              ))}
              <Button variant="outlined" size="small" startIcon={<i className="ri-map-2-line" />} onClick={() => setMapOpen(true)} sx={{ ml: 1 }}>
                Xem trên bản đồ
              </Button>
            </Box>
          )}
        </DetailSection>
      )}

      {tab === 2 && (
      <DetailSection title={`Nhật ký thi công của phiếu công việc (${workLogs.length})`} icon="ri-file-text-line" noPadding>
        <TableContainer><Table size="small">
          <TableHead>
            <TableRow sx={{ bgcolor: 'action.hover' }}>
              <TableCell><strong>Mã NKT</strong></TableCell>
              <TableCell><strong>Ngày ghi</strong></TableCell>
              <TableCell><strong>Người TH</strong></TableCell>
              <TableCell><strong>Tiến độ</strong></TableCell>
              <TableCell><strong>Kết quả</strong></TableCell>
              <TableCell><strong>Vấn đề</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {workLogs.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                  Chưa có nhật ký thi công.
                </TableCell>
              </TableRow>
            ) : (
              workLogs.map(l => (
                <TableRow key={l.name} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/work-logs/${encodeURIComponent(l.name)}`)}>
                  <TableCell>{l.work_log_code || '—'}</TableCell>
                  <TableCell>{l.log_datetime ? formatDateTimeVN(l.log_datetime) : '—'}</TableCell>
                  <TableCell>{l.executor_name || '—'}</TableCell>
                  <TableCell>{l.progress_percent != null ? `${Math.round(l.progress_percent)}%` : '—'}</TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ maxWidth: 240, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {l.work_result || '—'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {l.issue_found ? <Typography variant="caption" color="error.main">{l.issue_found}</Typography> : '—'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table></TableContainer>
      </DetailSection>
      )}

      {tab === 3 && (
        <DetailSection title="Lịch sử thay đổi" icon="ri-history-line">
          <DetailTimeline events={changeHistory} loading={historyLoading} emptyText="Chưa có thay đổi nào được ghi nhận." />
        </DetailSection>
      )}

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title="Bản đồ tài sản liên quan"
        count={woAssets.length}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Đóng</Button>
        }
      >
        <AssetViewMap assets={woAssets} height="100%" />
      </MapPickerDialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu &quot;{data.acceptance_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast(p => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast(p => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}
