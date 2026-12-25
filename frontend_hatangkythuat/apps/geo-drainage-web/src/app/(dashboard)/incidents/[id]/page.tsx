'use client';
import React, { useState, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import { validatePhone } from '@/utils/validators';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Tooltip from '@mui/material/Tooltip';
import {
  DRAIN_INCIDENT_STATUS_OPTIONS,
  DRAIN_INCIDENT_ACTION_STATUS_OPTIONS,
  getOptionLabel,
  getInfrastructureTypeLabel,
  formatChangeHistoryNote,
} from '@/utils/undergroundOptions';
import {
  INCIDENT_LOCKED_STATUSES,
  canBypassStatusLock,
  canEditRecord,
  lockedMessage,
  notOwnerMessage,
  canDeleteRecord,
  noDeleteMessage,
} from '@/utils/statusLock';
import { DetailPageHeader, DetailSection, DetailField, DetailTimeline, type DetailTimelineEvent } from '@/components/detail';
import CategorySelect from '@/components/CategorySelect';
import UndergroundAssetInspectionSelect from '@/components/UndergroundAssetInspectionSelect';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import type { UndergroundIncident, UndergroundIncidentAction, UndergroundIncidentAsset } from '@/models/drainage-incident';
import { undergroundIncidentApi, workOrderSourceApi, drainageAssetApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetApi, waterSupplyGisApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi, electricCableGisApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi, telecomCableGisApi } from '@/lib/services/telecomCableApi';
import { myTasksApi, type MyWorkOrderDetail } from '@/lib/services/myTasksApi';
import { unitApi } from '@/lib/services/greenTreeApi';
import { drainageApi } from '@/lib/services/api';
import { undergroundApi } from '@/lib/services/undergroundApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { useUser } from '@/lib/store/UserContext';
import dynamic from 'next/dynamic';
import { formatDateTimeVN } from '@/utils/datetime'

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

const AssetSelectionMap = dynamic(
  () => import('@/components/maps/AssetSelectionMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

const AssetViewMap = dynamic(
  () => import('@/components/maps/AssetViewMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

export default function UndergroundIncidentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const { roles, hasPerm, user } = useUser();

  const incidentTypeMap = useDrainageCategoryMap('Drain Incident Type', 'incident_type');
  const incidentLevelMap = useDrainageCategoryMap('Drain Incident Level', 'incident_level');
  const incidentSourceMap = useDrainageCategoryMap('Drain Incident Source', 'incident_source');

  const [data, setData] = useState<UndergroundIncident | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<number>(0);

  const statusLocked = !canBypassStatusLock(roles) && INCIDENT_LOCKED_STATUSES.includes(data?.status || '');
  const ownerEditable = canEditRecord(roles, user, (data as any)?.owner);
  const canModify = !statusLocked && ownerEditable;
  const lockTooltip = statusLocked
    ? lockedMessage(getOptionLabel(DRAIN_INCIDENT_STATUS_OPTIONS, data?.status) || data?.status || '')
    : !ownerEditable ? notOwnerMessage : '';

  const deleteAllowed = canDeleteRecord(roles, user, (data as any)?.owner);
  const canDelete = !statusLocked && deleteAllowed;
  const deleteTooltip = statusLocked
    ? lockedMessage(getOptionLabel(DRAIN_INCIDENT_STATUS_OPTIONS, data?.status) || data?.status || '')
    : !deleteAllowed ? noDeleteMessage : '';

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('edit') === 'true') {
      setEditing(true);
    }
  }, []);

  // Đang ở edit mode (kể cả vào bằng ?edit=true) mà dữ liệu tải về cho thấy đã
  // khóa -> thoát edit mode.
  useEffect(() => {
    if (editing && data && !canModify) setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, canModify]);
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  useBreadcrumb(data?.incident_code || data?.name || id);
  const [actions, setActions] = useState<UndergroundIncidentAction[]>([]);

  const [woTimelines, setWoTimelines] = useState<MyWorkOrderDetail[]>([]);
  const [woTimelineLoading, setWoTimelineLoading] = useState(false);
  const [changeHistory, setChangeHistory] = useState<DetailTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [relatedWorkOrders, setRelatedWorkOrders] = useState<Array<{ name: string; work_order_code?: string; work_type?: string; status?: string; assigned_unit?: string; expected_end_date?: string }>>([]);
  const [relatedWorkOrdersLoading, setRelatedWorkOrdersLoading] = useState(false);

  const [selectedAssets, setSelectedAssets] = useState<any[]>([]);
  const [mapOpen, setMapOpen] = useState(false);

  const [unitOptions, setUnitOptions] = useState<any[]>([]);
  const [unitSearchText, setUnitSearchText] = useState('');
  const [unitLoading, setUnitLoading] = useState(false);
  const [unitPage, setUnitPage] = useState(0);
  const [hasMoreUnits, setHasMoreUnits] = useState(true);
  const [assignedUnitObj, setAssignedUnitObj] = useState<any>(null);

  useEffect(() => {
    if (!id) return;
    const fetchIncident = async () => {
      let resolvedId = id;
      if (id.startsWith('DI-')) {
        try {
          const list = await undergroundIncidentApi.list({
            filters: [['incident_code', '=', id]],
            fields: ['name'],
            limit_page_length: 1
          });
          if (list && list.length > 0) {
            resolvedId = list[0].name;
          }
        } catch (e) {
          console.error("Failed to resolve incident_code", e);
        }
      }
      undergroundIncidentApi.get(resolvedId).then(async (r: any) => {
        setData(r);

        let parsedDetails: Record<string, any> = {};
        const details = typeof r.incident_details === 'string' ? JSON.parse(r.incident_details || '{}') : r.incident_details;
        if (r.infrastructure_type === 'WATER_SUPPLY') {
          parsedDetails = {
            leakage_level: details?.leakage_level || '',
            pressure_affected: !!details?.pressure_affected,
            water_quality_issue: !!details?.water_quality_issue,
            estimated_loss_m3_h: details?.estimated_loss_m3_h || '',
          };
        } else if (r.infrastructure_type === 'ELECTRIC_CABLE') {
          parsedDetails = {
            power_cut: !!details?.power_cut,
            voltage_level: details?.voltage_level || '',
            cables_damaged: details?.cables_damaged || '',
            fire_hazard: !!details?.fire_hazard,
          };
        } else if (r.infrastructure_type === 'TELECOM_CABLE') {
          parsedDetails = {
            service_disrupted: !!details?.service_disrupted,
            subscribers_affected: details?.subscribers_affected || '',
            cables_damaged: details?.cables_damaged || '',
          };
        }

        setValues({ ...r, ...parsedDetails });
        setActions(r.incident_actions || []);

        if (r.asset_list && r.asset_list.length > 0) {
          try {
            const details = await Promise.all(
              r.asset_list.map(async (row: UndergroundIncidentAsset) => {
                const name = row.asset || row.water_supply_asset || row.drainage_asset;
                if (!name) return null;

                const assetApi = assetApiByInfraType(r.infrastructure_type);
                const doc = await assetApi.get(name).catch(() => null);
                if (doc && doc.gis_id) {
                  const gisDoc = await gisAssetByInfraType(r.infrastructure_type, doc.gis_id).catch(() => null);
                  if (gisDoc) {
                    return {
                      ...doc,
                      ...gisDoc,
                      geometry: gisDoc.geometry || doc.geometry
                    };
                  }
                }
                return doc;
              })
            );
            setSelectedAssets(details.filter(Boolean));
          } catch { /* ignore */ }
        }

        if (r.assigned_unit) {
          try {
            const unitDetail = await unitApi.get(r.assigned_unit);
            setAssignedUnitObj(unitDetail);
            setUnitOptions([unitDetail]);
          } catch { /* ignore */ }
        }

        setLoading(false);
      }).catch((e) => {
        console.error(e);
        setData(null);
        setLoading(false);
      });
    };
    fetchIncident();
  }, [id]);

  // Lịch sử thay đổi (audit trail)
  useEffect(() => {
    if (!data?.name) return;
    setHistoryLoading(true);
    undergroundApi.getChangeHistory('Underground Incident', data.name)
      .then((result) => setChangeHistory(result.map((r) => ({
        datetime: r.datetime,
        by: r.by,
        note: formatChangeHistoryNote('Underground Incident', r.changes),
      }))))
      .catch((e) => console.error('Failed to fetch change history', e))
      .finally(() => setHistoryLoading(false));
  }, [data?.name]);

  // Tự động đồng bộ và lấy chi tiết cho tất cả các phiếu công việc liên quan (bao gồm cả nhập tay và tạo tự động)
  useEffect(() => {
    const woNames = new Set<string>();
    if (data?.related_work_order) {
      woNames.add(data.related_work_order);
    }
    relatedWorkOrders.forEach((wo) => {
      if (wo.name) woNames.add(wo.name);
    });

    if (woNames.size === 0) {
      setWoTimelines([]);
      setWoTimelineLoading(false);
      return;
    }

    setWoTimelineLoading(true);
    Promise.all(
      Array.from(woNames).map((name) =>
        myTasksApi.getDetail(name).catch(() => null)
      )
    )
      .then((details) => {
        setWoTimelines(details.filter(Boolean) as MyWorkOrderDetail[]);
      })
      .catch(() => { })
      .finally(() => setWoTimelineLoading(false));
  }, [data?.related_work_order, relatedWorkOrders]);

  // Tự lấy TOÀN BỘ Work Order được tạo trực tiếp từ sự cố này (qua source_incident)
  useEffect(() => {
    if (!id) return;
    setRelatedWorkOrdersLoading(true);
    workOrderSourceApi.getWorkOrdersForSource('incident', id)
      .then((wos) => setRelatedWorkOrders(wos))
      .catch(() => setRelatedWorkOrders([]))
      .finally(() => setRelatedWorkOrdersLoading(false));
  }, [id]);

  type WoTimelineEvent = {
    datetime?: string;
    by?: string;
    note?: string;
    statusLabel?: string;
    statusColor?: 'default' | 'info' | 'primary' | 'success' | 'warning' | 'error';
  };

  const autoEventsLoading = woTimelineLoading;

  const autoEvents = useMemo<WoTimelineEvent[]>(() => {
    const events: WoTimelineEvent[] = [];

    if (data?.incident_datetime || (data as any)?.creation) {
      events.push({
        datetime: data!.incident_datetime || (data as any).creation,
        by: data!.reporter_name,
        note: `Tiếp nhận sự cố ${data.incident_code || ''}`.trim(),
        statusLabel: 'Tiếp nhận',
        statusColor: 'default',
      });
    }

    woTimelines.forEach((wo) => {
      const woCode = wo.work_order_code || '';
      if (wo.issue_date) {
        events.push({
          datetime: wo.issue_date,
          by: wo.assigned_person || wo.assigned_unit,
          note: `Giao phiếu công việc ${woCode}`,
          statusLabel: 'Giao việc',
          statusColor: 'default',
        });
      }

      if (wo.accepted_date) {
        events.push({
          datetime: wo.accepted_date,
          by: wo.assigned_person || wo.assigned_unit,
          note: `Tiếp nhận phiếu công việc ${woCode}`,
          statusLabel: 'Đã tiếp nhận',
          statusColor: 'info',
        });
      }

      (wo.logs || []).forEach((l) => {
        const progressText = l.progress_percent != null ? `Hoàn thành công việc nhỏ (${Math.round(l.progress_percent)}%)` : `Cập nhật nhật ký thi công`;
        const extraNote = [l.work_result, l.issue_found ? `Vấn đề: ${l.issue_found}` : null].filter(Boolean).join(' — ');
        const finalNote = `[Nhật ký ${woCode}] ${progressText}${extraNote ? ` — ${extraNote}` : ''}`;
        events.push({
          datetime: l.log_datetime,
          by: l.executor_name,
          note: finalNote,
          statusLabel: 'Thi công',
          statusColor: 'primary',
        });
      });

      if (wo.completion_date) {
        events.push({
          datetime: wo.completion_date,
          by: wo.assigned_person,
          note: `Hoàn thành toàn bộ phiếu công việc ${woCode}`,
          statusLabel: 'Hoàn thành',
          statusColor: 'success',
        });
      }

      (wo.acceptances || []).forEach((a) => {
        const resultText = `Kết quả: ${a.acceptance_result || 'Nghiệm thu'}`;
        const extraNote = a.acceptance_note ? ` — Ghi chú: ${a.acceptance_note}` : '';
        const finalNote = `[Nghiệm thu ${woCode}] ${resultText}${extraNote}`;
        events.push({
          datetime: a.acceptance_date,
          by: a.accepted_by,
          note: finalNote,
          statusLabel: 'Nghiệm thu',
          statusColor: a.acceptance_result === 'Không đạt' ? 'error' : 'success',
        });
      });
    });

    return events.sort((a, b) => new Date(a.datetime || 0).getTime() - new Date(b.datetime || 0).getTime());
  }, [data, woTimelines]);

  const set = (field: string, value: any) => setValues((p) => ({ ...p, [field]: value }));

  const fetchUnits = async (search: string, start: number) => {
    setUnitLoading(true);
    try {
      const filters: any = {};
      if (search) filters.unit_name = ['like', `%${search}%`];
      const res = await unitApi.list({
        limit_start: start,
        limit_page_length: 10,
        filters,
        fields: ['name', 'unit_name'],
      });
      setHasMoreUnits(res.length === 10);
      if (start === 0) setUnitOptions(res);
      else setUnitOptions((prev) => {
        const ex = new Set(prev.map((p: any) => p.name));
        return [...prev, ...res.filter((r: any) => !ex.has(r.name))];
      });
    } catch { /* ignore */ }
    finally { setUnitLoading(false); }
  };

  useEffect(() => {
    if (!editing) return;
    setUnitPage(0);
    const t = setTimeout(() => fetchUnits(unitSearchText, 0), 500);
    return () => clearTimeout(t);
  }, [unitSearchText, editing]);

  const handleUnitScroll = (e: React.SyntheticEvent) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 10 && !unitLoading && hasMoreUnits) {
      const next = unitPage + 1;
      setUnitPage(next);
      fetchUnits(unitSearchText, next * 10);
    }
  };

  const selectedUnitOption = unitOptions.find((u: any) => u.name === values.assigned_unit) || null;

  const addAction = () =>
    setActions((prev) => [...prev, { action_datetime: new Date().toISOString().slice(0, 16), action_by: '', action_note: '', action_status: 'Received' }]);
  const updateAction = (idx: number, field: string, value: any) =>
    setActions((prev) => prev.map((a, i) => (i === idx ? { ...a, [field]: value } : a)));
  const removeAction = (idx: number) => setActions((prev) => prev.filter((_, i) => i !== idx));

  const showDrainageOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Drainage') || role.startsWith('Underground'));

  const showWaterOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Water Supply'));

  const showElectricOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Electric Cable'));

  const showTelecomOptions = !roles || roles.length === 0 ||
    roles.includes('System Manager') ||
    roles.includes('Administrator') ||
    roles.includes('App Super Admin') ||
    roles.includes('Infrastructure Viewer') ||
    roles.some(role => role.startsWith('Telecom Cable'));

  const permittedOptions = useMemo(() => {
    const list = [];
    if (showDrainageOptions) list.push({ value: 'DRAINAGE', label: 'Thoát nước' });
    if (showWaterOptions) list.push({ value: 'WATER_SUPPLY', label: 'Cấp nước' });
    if (showElectricOptions) list.push({ value: 'ELECTRIC_CABLE', label: 'Cáp điện ngầm' });
    if (showTelecomOptions) list.push({ value: 'TELECOM_CABLE', label: 'Cáp viễn thông' });
    return list;
  }, [showDrainageOptions, showWaterOptions, showElectricOptions, showTelecomOptions]);

  const handleSave = async () => {
    if (selectedAssets.length === 0) {
      setToast({
        open: true,
        message: values.infrastructure_type === 'WATER_SUPPLY'
          ? 'Vui lòng chọn ít nhất một đối tượng cấp nước để báo sự cố'
          : values.infrastructure_type === 'ELECTRIC_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp điện để báo sự cố'
          : values.infrastructure_type === 'TELECOM_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp viễn thông để báo sự cố'
          : 'Vui lòng chọn ít nhất một đối tượng thoát nước để báo sự cố',
        severity: 'error'
      });
      return;
    }
    const phoneError = validatePhone(values.reporter_phone);
    if (phoneError) {
      setToast({ open: true, message: phoneError, severity: 'error' });
      return;
    }
    setSaving(true);
    try {
      const basePayload: Record<string, any> = {
        incident_code: values.incident_code,
        incident_datetime: values.incident_datetime,
        incident_source: values.incident_source,
        incident_type: values.incident_type,
        incident_level: values.incident_level,
        status: values.status,
        assigned_unit: values.assigned_unit,
        description: values.description,
        location_description: values.location_description,
        reporter_name: values.reporter_name,
        reporter_phone: values.reporter_phone,
        infrastructure_type: values.infrastructure_type || 'DRAINAGE',
        resolved_datetime: values.resolved_datetime,
        resolution_note: values.resolution_note,
        related_work_order: values.related_work_order,
        related_flood_event: values.related_flood_event,
        incident_actions: actions,
      };

      if (values.infrastructure_type === 'WATER_SUPPLY') {
        basePayload.incident_details = JSON.stringify({
          leakage_level: values.leakage_level || null,
          pressure_affected: !!values.pressure_affected,
          water_quality_issue: !!values.water_quality_issue,
          estimated_loss_m3_h: values.estimated_loss_m3_h ? Number(values.estimated_loss_m3_h) : null,
        });
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      } else if (values.infrastructure_type === 'ELECTRIC_CABLE') {
        basePayload.incident_details = JSON.stringify({
          power_cut: !!values.power_cut,
          voltage_level: values.voltage_level ? Number(values.voltage_level) : null,
          cables_damaged: values.cables_damaged ? Number(values.cables_damaged) : null,
          fire_hazard: !!values.fire_hazard,
        });
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      } else if (values.infrastructure_type === 'TELECOM_CABLE') {
        basePayload.incident_details = JSON.stringify({
          service_disrupted: !!values.service_disrupted,
          subscribers_affected: values.subscribers_affected ? Number(values.subscribers_affected) : null,
          cables_damaged: values.cables_damaged ? Number(values.cables_damaged) : null,
        });
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      } else {
        basePayload.flooding_confirmed = values.flooding_confirmed ? 1 : 0;
        if (values.flooding_confirmed) {
          basePayload.flooding_depth_cm = values.flooding_depth_cm ? Number(values.flooding_depth_cm) : null;
          basePayload.flooding_area_m2 = values.flooding_area_m2 ? Number(values.flooding_area_m2) : null;
        }
        basePayload.asset_list = selectedAssets.map((a) => ({
          asset: a.name,
          asset_subtype: a.asset_subtype || '',
        }));
      }

      const updated = await undergroundIncidentApi.update(id, basePayload) as any;
      setData(updated);

      let parsedDetails: Record<string, any> = {};
      const details = typeof updated.incident_details === 'string' ? JSON.parse(updated.incident_details || '{}') : updated.incident_details;
      if (updated.infrastructure_type === 'WATER_SUPPLY') {
        parsedDetails = {
          leakage_level: details?.leakage_level || '',
          pressure_affected: !!details?.pressure_affected,
          water_quality_issue: !!details?.water_quality_issue,
          estimated_loss_m3_h: details?.estimated_loss_m3_h || '',
        };
      } else if (updated.infrastructure_type === 'ELECTRIC_CABLE') {
        parsedDetails = {
          power_cut: !!details?.power_cut,
          voltage_level: details?.voltage_level || '',
          cables_damaged: details?.cables_damaged || '',
          fire_hazard: !!details?.fire_hazard,
        };
      } else if (updated.infrastructure_type === 'TELECOM_CABLE') {
        parsedDetails = {
          service_disrupted: !!details?.service_disrupted,
          subscribers_affected: details?.subscribers_affected || '',
          cables_damaged: details?.cables_damaged || '',
        };
      }
      setValues({ ...updated, ...parsedDetails });
      setActions(updated.incident_actions || []);

      if (updated.asset_list && updated.asset_list.length > 0) {
        try {
          const details = await Promise.all(
            updated.asset_list.map((row: UndergroundIncidentAsset) => {
              const assetName = row.asset || row.water_supply_asset || row.drainage_asset || '';
              return assetApiByInfraType(updated.infrastructure_type).get(assetName);
            })
          );
          setSelectedAssets(details.filter(Boolean));
        } catch { /* ignore */ }
      } else {
        setSelectedAssets([]);
      }

      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    if (data) {
      let parsedDetails: Record<string, any> = {};
      const details = typeof data.incident_details === 'string' ? JSON.parse(data.incident_details || '{}') : data.incident_details;
      if (data.infrastructure_type === 'WATER_SUPPLY') {
        parsedDetails = {
          leakage_level: details?.leakage_level || '',
          pressure_affected: !!details?.pressure_affected,
          water_quality_issue: !!details?.water_quality_issue,
          estimated_loss_m3_h: details?.estimated_loss_m3_h || '',
        };
      } else if (data.infrastructure_type === 'ELECTRIC_CABLE') {
        parsedDetails = {
          power_cut: !!details?.power_cut,
          voltage_level: details?.voltage_level || '',
          cables_damaged: details?.cables_damaged || '',
          fire_hazard: !!details?.fire_hazard,
        };
      } else if (data.infrastructure_type === 'TELECOM_CABLE') {
        parsedDetails = {
          service_disrupted: !!details?.service_disrupted,
          subscribers_affected: details?.subscribers_affected || '',
          cables_damaged: details?.cables_damaged || '',
        };
      }
      setValues({ ...data, ...parsedDetails });
      setActions(data.incident_actions || []);
    }
  };

  const handleDelete = async () => {
    try {
      await undergroundIncidentApi.delete(id);
      router.push('/incidents');
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi xảy ra', severity: 'error' });
      setDeleteOpen(false);
    }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy sự cố.</Alert></Box>;

  const statusOpt = DRAIN_INCIDENT_STATUS_OPTIONS.find((o) => o.value === data.status);

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.incident_code || data.name}
        icon="ri-alert-line"
        statusChips={
          <>
            {statusOpt && !editing && <Chip size="small" label={statusOpt.label} color={statusOpt.color} variant="outlined" />}
            <Chip
              size="small"
              label={getInfrastructureTypeLabel(data.infrastructure_type)}
              color={data.infrastructure_type === 'WATER_SUPPLY' ? 'info' : 'secondary'}
              variant={data.infrastructure_type === 'WATER_SUPPLY' ? 'filled' : 'outlined'}
            />
            {data.flooding_confirmed && !editing && <Chip size="small" label="Có ngập" color="error" />}
          </>
        }
        actions={
          editing ? (
            <>
              <Button variant="outlined" onClick={handleCancelEdit}>Hủy</Button>
              <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu'}</Button>
            </>
          ) : (
            <>
              {hasPerm('work_orders:assign') && (
                <Button
                  variant="contained"
                  startIcon={<i className="ri-tools-line" />}
                  onClick={() => router.push(`/work-orders/create-from-source?type=incident&source=${encodeURIComponent(id)}`)}
                >
                  Tạo công việc
                </Button>
              )}
              <Tooltip title={lockTooltip} disableHoverListener={canModify}>
                <span>
                  <Button variant="outlined" disabled={!canModify} startIcon={<i className="ri-edit-line" />} onClick={() => setEditing(true)}>Chỉnh sửa</Button>
                </span>
              </Tooltip>
              <Tooltip title={deleteTooltip} disableHoverListener={canDelete}>
                <span>
                  <Button variant="outlined" color="error" disabled={!canDelete} startIcon={<i className="ri-delete-bin-line" />} onClick={() => setDeleteOpen(true)}>Xóa</Button>
                </span>
              </Tooltip>
            </>
          )
        }
      />

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2.5, borderBottom: 1, borderColor: 'divider' }}>
        <Tab label="Thông tin sự cố" />
        <Tab label={`Đối tượng liên quan (${selectedAssets.length})`} />
        <Tab label={`Lịch sử xử lý (${actions.length + autoEvents.length})`} />
        <Tab label="Lịch sử thay đổi" />
      </Tabs>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {tab === 0 && (
          <>
            <DetailSection
              title={
                values.infrastructure_type === 'WATER_SUPPLY'
                  ? "Thông tin sự cố cấp nước"
                  : values.infrastructure_type === 'ELECTRIC_CABLE'
                  ? "Thông tin sự cố cáp điện ngầm"
                  : values.infrastructure_type === 'TELECOM_CABLE'
                  ? "Thông tin sự cố cáp viễn thông"
                  : "Thông tin sự cố thoát nước"
              }
              icon="ri-file-list-3-line"
            >
              {editing ? (
                <Grid container spacing={2} mb={3}>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã sự cố" value={values.incident_code || ''} InputProps={{ readOnly: true }} /></Grid>

                  {permittedOptions.length > 1 && (
                    <Grid item xs={12} sm={4}>
                      <TextField
                        size="small"
                        fullWidth
                        select
                        label="Loại hạ tầng"
                        value={values.infrastructure_type || permittedOptions[0].value}
                        onChange={(e) => {
                          const newType = e.target.value;
                          setValues((p) => {
                            const next: Record<string, any> = { ...p, infrastructure_type: newType };
                            // Clean up all type-specific fields
                            delete next.flooding_confirmed;
                            delete next.flooding_depth_cm;
                            delete next.flooding_area_m2;
                            
                            delete next.leakage_level;
                            delete next.pressure_affected;
                            delete next.water_quality_issue;
                            delete next.estimated_loss_m3_h;
                            
                            delete next.power_cut;
                            delete next.voltage_level;
                            delete next.cables_damaged;
                            delete next.fire_hazard;
                            
                            delete next.service_disrupted;
                            delete next.subscribers_affected;
                            return next;
                          });
                          setSelectedAssets([]);
                        }}
                      >
                        {permittedOptions.map(opt => (
                          <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                  )}

                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Thời gian xảy ra" type="datetime-local" value={values.incident_datetime || ''} onChange={(e) => set('incident_datetime', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Incident Source" labelField="incident_source" label="Nguồn báo" value={values.incident_source || ''} onChange={v => set('incident_source', v)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Incident Type" labelField="incident_type" label="Loại sự cố" value={values.incident_type || ''} onChange={v => set('incident_type', v)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Incident Level" labelField="incident_level" label="Mức độ" value={values.incident_level || ''} onChange={v => set('incident_level', v)} /></Grid>
                  <Grid item xs={12} sm={4} >
                    <TextField size="small" fullWidth select label="Trạng thái" value={values.status || ''} onChange={(e) => set('status', e.target.value)}>
                      {DRAIN_INCIDENT_STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={4}>
                    <Autocomplete
                      size="small"
                      fullWidth
                      options={unitOptions}
                      getOptionLabel={(opt: any) => opt.unit_name || opt.name || ''}
                      isOptionEqualToValue={(opt: any, val: any) => opt.name === val.name}
                      value={selectedUnitOption}
                      onInputChange={(_, v, reason) => { if (reason === 'input' || reason === 'clear') setUnitSearchText(v); }}
                      onChange={(_, newVal: any) => { set('assigned_unit', newVal ? newVal.name : ''); setAssignedUnitObj(newVal); }}
                      ListboxProps={{ onScroll: handleUnitScroll, style: { maxHeight: 250 } }}
                      loading={unitLoading}
                      renderInput={(params) => <TextField {...params} label="Đơn vị xử lý" />}
                    />
                  </Grid>

                  {values.infrastructure_type === 'WATER_SUPPLY' ? (
                    <>
                      <Grid item xs={12} sm={4}>
                        <TextField
                          size="small"
                          fullWidth
                          select
                          label="Mức độ rò rỉ"
                          value={values.leakage_level || ''}
                          onChange={(e) => set('leakage_level', e.target.value)}
                        >
                          <MenuItem value=""><em>Không chọn</em></MenuItem>
                          <MenuItem value="LIGHT">Rò rỉ nhỏ</MenuItem>
                          <MenuItem value="MEDIUM">Rò rỉ vừa</MenuItem>
                          <MenuItem value="HEAVY">Rò rỉ lớn</MenuItem>
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Thất thoát ước tính (m³/h)" type="number" value={values.estimated_loss_m3_h || ''} onChange={(e) => set('estimated_loss_m3_h', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={4} display="flex" alignItems="center">
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={!!values.pressure_affected}
                              onChange={(e) => set('pressure_affected', e.target.checked)}
                            />
                          }
                          label="Ảnh hưởng áp lực"
                          sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                        />
                      </Grid>
                      <Grid item xs={12} sm={4} display="flex" alignItems="center">
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={!!values.water_quality_issue}
                              onChange={(e) => set('water_quality_issue', e.target.checked)}
                            />
                          }
                          label="Vấn đề chất lượng nước"
                          sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                        />
                      </Grid>
                    </>
                  ) : values.infrastructure_type === 'ELECTRIC_CABLE' ? (
                    <>
                      <Grid item xs={12} sm={4} display="flex" alignItems="center">
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={!!values.power_cut}
                              onChange={(e) => set('power_cut', e.target.checked)}
                            />
                          }
                          label="Mất điện diện rộng"
                          sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                        />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Điện áp sự cố (kV)" type="number" value={values.voltage_level || ''} onChange={(e) => set('voltage_level', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Số lượng dây cáp bị hỏng" type="number" value={values.cables_damaged || ''} onChange={(e) => set('cables_damaged', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={4} display="flex" alignItems="center">
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={!!values.fire_hazard}
                              onChange={(e) => set('fire_hazard', e.target.checked)}
                            />
                          }
                          label="Nguy cơ cháy nổ"
                          sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                        />
                      </Grid>
                    </>
                  ) : values.infrastructure_type === 'TELECOM_CABLE' ? (
                    <>
                      <Grid item xs={12} sm={4} display="flex" alignItems="center">
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={!!values.service_disrupted}
                              onChange={(e) => set('service_disrupted', e.target.checked)}
                            />
                          }
                          label="Mất kết nối / dịch vụ"
                          sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                        />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Số thuê bao bị ảnh hưởng" type="number" value={values.subscribers_affected || ''} onChange={(e) => set('subscribers_affected', e.target.value)} />
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField size="small" fullWidth label="Số lượng cáp bị đứt/hỏng" type="number" value={values.cables_damaged || ''} onChange={(e) => set('cables_damaged', e.target.value)} />
                      </Grid>
                    </>
                  ) : (
                    <>
                      <Grid item xs={12} sm={4} display="flex" alignItems="center">
                        <FormControlLabel
                          control={
                            <Switch
                              size="small"
                              checked={!!values.flooding_confirmed}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setValues((p) => {
                                  const next: Record<string, any> = { ...p, flooding_confirmed: checked };
                                  if (!checked) {
                                    delete next.flooding_depth_cm;
                                    delete next.flooding_area_m2;
                                  }
                                  return next;
                                });
                              }}
                            />
                          }
                          label="Xác nhận có ngập"
                          sx={{ '& .MuiFormControlLabel-label': { fontSize: '0.875rem' } }}
                        />
                      </Grid>
                      {!!values.flooding_confirmed && (
                        <>
                          <Grid item xs={12} sm={4}>
                            <TextField size="small" fullWidth label="Chiều sâu ngập (cm)" type="number" value={values.flooding_depth_cm || ''} onChange={(e) => set('flooding_depth_cm', e.target.value)} />
                          </Grid>
                          <Grid item xs={12} sm={4}>
                            <TextField size="small" fullWidth label="Diện tích ngập (m²)" type="number" value={values.flooding_area_m2 || ''} onChange={(e) => set('flooding_area_m2', e.target.value)} />
                          </Grid>
                        </>
                      )}
                    </>
                  )}

                  <Grid item xs={12}>
                    <TextField
                      size="small"
                      fullWidth
                      label="Mô tả vị trí"
                      placeholder="Nhập địa chỉ chi tiết, mốc lộ giới hoặc hướng dẫn đường đi..."
                      value={values.location_description || ''}
                      onChange={(e) => set('location_description', e.target.value)}
                    />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField
                      size="small"
                      fullWidth
                      multiline
                      rows={2}
                      label="Mô tả sự cố"
                      placeholder="Nhập chi tiết diễn biến sự cố, hiện trạng hư hỏng hoặc các thông tin bổ sung khác..."
                      value={values.description || ''}
                      onChange={(e) => set('description', e.target.value)}
                    />
                  </Grid>
                </Grid>
              ) : (
                <Grid container spacing={3}>
                  {(() => {
                    const commonRows = [
                      ['Mã sự cố', data.incident_code],
                      ['Thời gian', data.incident_datetime ? formatDateTimeVN(data.incident_datetime) : null],
                      ['Nguồn báo', incidentSourceMap[data.incident_source || ''] || data.incident_source],
                      ['Loại sự cố', incidentTypeMap[data.incident_type || ''] || data.incident_type],
                      ['Mức độ', incidentLevelMap[data.incident_level || ''] || data.incident_level],
                      ['Trạng thái', DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === data.status)?.label || data.status],
                      ['Đơn vị xử lý', assignedUnitObj?.unit_name || data.assigned_unit],
                    ];

                    if (data.infrastructure_type === 'WATER_SUPPLY') {
                      const details = typeof data.incident_details === 'string' ? JSON.parse(data.incident_details || '{}') : data.incident_details;
                      return [
                        ...commonRows,
                        ['Mức độ rò rỉ', details?.leakage_level === 'HEAVY' ? 'Rò rỉ lớn' : details?.leakage_level === 'MEDIUM' ? 'Rò rỉ vừa' : details?.leakage_level === 'LIGHT' ? 'Rò rỉ nhỏ' : null],
                        ['Thất thoát nước', details?.estimated_loss_m3_h ? `${details.estimated_loss_m3_h} m³/h` : null],
                        ['Ảnh hưởng áp lực', details?.pressure_affected ? 'Có' : 'Không'],
                        ['Vấn đề chất lượng nước', details?.water_quality_issue ? 'Có' : 'Không'],
                      ];
                    } else if (data.infrastructure_type === 'ELECTRIC_CABLE') {
                      const details = typeof data.incident_details === 'string' ? JSON.parse(data.incident_details || '{}') : data.incident_details;
                      return [
                        ...commonRows,
                        ['Mất điện diện rộng', details?.power_cut ? 'Có' : 'Không'],
                        ['Điện áp sự cố', details?.voltage_level ? `${details.voltage_level} kV` : null],
                        ['Số dây cáp bị hỏng', details?.cables_damaged ? `${details.cables_damaged} dây` : null],
                        ['Nguy cơ cháy nổ', details?.fire_hazard ? 'Có' : 'Không'],
                      ];
                    } else if (data.infrastructure_type === 'TELECOM_CABLE') {
                      const details = typeof data.incident_details === 'string' ? JSON.parse(data.incident_details || '{}') : data.incident_details;
                      return [
                        ...commonRows,
                        ['Mất kết nối/dịch vụ', details?.service_disrupted ? 'Có' : 'Không'],
                        ['Số thuê bao bị ảnh hưởng', details?.subscribers_affected ? `${details.subscribers_affected} thuê bao` : null],
                        ['Số cáp bị đứt/hỏng', details?.cables_damaged ? `${details.cables_damaged} cáp` : null],
                      ];
                    } else {
                      return [
                        ...commonRows,
                        ['Xác nhận ngập', data.flooding_confirmed ? 'Có' : 'Không'],
                        ['Chiều sâu ngập', data.flooding_depth_cm ? `${data.flooding_depth_cm} cm` : null],
                        ['Diện tích ngập', data.flooding_area_m2 ? `${data.flooding_area_m2} m²` : null],
                      ];
                    }
                  })().map(([label, value]) => (
                    <DetailField key={label as string} label={label as string} value={value as ReactNode} />
                  ))}
                  {data.description && <DetailField fullWidth label="Mô tả sự cố" value={data.description} />}
                  {data.location_description && <DetailField fullWidth label="Mô tả vị trí" value={data.location_description} />}
                </Grid>
              )}
            </DetailSection>

            <DetailSection title="Thông tin người báo sự cố" icon="ri-user-line">
              {editing ? (
                <Grid container spacing={2} mb={3}>
                  <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Họ tên" value={values.reporter_name || ''} onChange={(e) => set('reporter_name', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={6}><TextField size="small" fullWidth label="Số điện thoại" value={values.reporter_phone || ''} onChange={(e) => set('reporter_phone', e.target.value)} error={!!validatePhone(values.reporter_phone)} helperText={validatePhone(values.reporter_phone)} /></Grid>
                </Grid>
              ) : (
                <Grid container spacing={3}>
                  <DetailField label="Họ tên" value={data.reporter_name} />
                  <DetailField label="Số điện thoại" value={data.reporter_phone} />
                </Grid>
              )}
            </DetailSection>
          </>
        )}

        {tab === 1 && (
          <DetailSection
            title={
              values.infrastructure_type === 'WATER_SUPPLY'
                ? 'Đối tượng cấp nước liên quan'
                : values.infrastructure_type === 'ELECTRIC_CABLE'
                  ? 'Đối tượng cáp điện liên quan'
                  : values.infrastructure_type === 'TELECOM_CABLE'
                    ? 'Đối tượng cáp viễn thông liên quan'
                    : 'Đối tượng thoát nước liên quan'
            }
            icon="ri-map-pin-2-line"
          >
            <div>
              {editing ? (
                <>
                  <UndergroundAssetInspectionSelect
                    infrastructureType={values.infrastructure_type || 'DRAINAGE'}
                    value={selectedAssets}
                    onChange={setSelectedAssets}
                  />
                  <Box display="flex" alignItems="center" gap={2} mt={2}>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<i className="ri-map-pin-line" />}
                      onClick={() => setMapOpen(true)}
                    >
                      Chọn trên bản đồ
                    </Button>
                    {selectedAssets.length > 0 && (
                      <Typography variant="body2" color="text.secondary">
                        Đã chọn {selectedAssets.length} tài sản
                      </Typography>
                    )}
                  </Box>
                </>
              ) : (
                <>
                  {selectedAssets.length === 0 ? (
                    <Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có đối tượng liên quan.</Typography>
                  ) : (
                    <Box display="flex" flexWrap="wrap" gap={1} mb={2} alignItems="center">
                      {selectedAssets.map((a) => (
                        <Chip
                          key={a.name}
                          label={a.asset_name || a.name}
                          size="small"
                          color="primary"
                          variant="outlined"
                        />
                      ))}
                      <Button
                        variant="outlined"
                        size="small"
                        startIcon={<i className="ri-map-2-line" />}
                        onClick={() => setMapOpen(true)}
                        sx={{ ml: 1 }}
                      >
                        Xem trên bản đồ
                      </Button>
                    </Box>
                  )}
                </>
              )}
            </div>
          </DetailSection>
        )}

        {tab === 0 && (
          <DetailSection title="Kết quả xử lý" icon="ri-checkbox-circle-line">
            {editing ? (
              <Grid container spacing={2} mb={3}>
                <Grid item xs={12} sm={6}>
                  <TextField size="small" fullWidth label="Thời gian giải quyết" type="datetime-local" value={values.resolved_datetime || ''} onChange={(e) => set('resolved_datetime', e.target.value)} InputLabelProps={{ shrink: true }} />
                </Grid>
                <Grid item xs={12}>
                  <TextField size="small" fullWidth multiline rows={2} label="Ghi chú giải quyết" value={values.resolution_note || ''} onChange={(e) => set('resolution_note', e.target.value)} />
                </Grid>
              </Grid>
            ) : (
              <Grid container spacing={3}>
                <DetailField label="Thời gian giải quyết" value={data.resolved_datetime ? formatDateTimeVN(data.resolved_datetime) : null} />
                {data.resolution_note && <DetailField fullWidth label="Ghi chú giải quyết" value={data.resolution_note} />}
              </Grid>
            )}
          </DetailSection>
        )}

        {tab === 1 && (
          <DetailSection title="Liên kết" icon="ri-links-line">
            {editing ? (
              <Grid container spacing={2} mb={3}>
                <Grid item xs={12} sm={6}>
                  <TextField size="small" fullWidth label="Sự kiện ngập liên quan" value={values.related_flood_event || ''} onChange={(e) => set('related_flood_event', e.target.value)} placeholder="Mã sự kiện ngập" />
                </Grid>
              </Grid>
            ) : (
              <Grid container spacing={3}>
                <DetailField
                  fullWidth
                  label="Công việc liên quan (tự động)"
                  value={
                    relatedWorkOrdersLoading ? (
                      <Typography variant="body2" color="text.disabled">Đang tải...</Typography>
                    ) : relatedWorkOrders.length === 0 ? (
                      <Typography variant="body2" color="text.disabled" fontStyle="italic">
                        Chưa có phiếu công việc nào được lập cho sự cố này.
                      </Typography>
                    ) : (
                      <Box display="flex" flexWrap="wrap" gap={2} mt={1}>
                        {relatedWorkOrders.map((wo) => {
                          const statusColor =
                            wo.status === 'Accepted Completed' || wo.status === 'Closed' ? 'success' :
                              wo.status === 'Completed Pending Acceptance' ? 'warning' :
                                wo.status === 'In Progress' ? 'primary' :
                                  wo.status === 'Accepted' || wo.status === 'Assigned' ? 'info' :
                                    wo.status === 'Cancelled' ? 'error' : 'default';

                          const statusLabel =
                            wo.status === 'New' ? 'Mới tạo' :
                              wo.status === 'Assigned' ? 'Đã giao' :
                                wo.status === 'Accepted' ? 'Đã tiếp nhận' :
                                  wo.status === 'In Progress' ? 'Đang thi công' :
                                    wo.status === 'Completed Pending Acceptance' ? 'Chờ nghiệm thu' :
                                      wo.status === 'Accepted Completed' ? 'Đã nghiệm thu' :
                                        wo.status === 'Closed' ? 'Đã đóng' :
                                          wo.status === 'Cancelled' ? 'Đã hủy' : wo.status || 'Chưa rõ';

                          return (
                            <Box
                              key={wo.name}
                              onClick={() => router.push(`/work-orders/${encodeURIComponent(wo.name)}`)}
                              sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 1.5,
                                py: 0.8,
                                px: 1.8,
                                borderRadius: '8px',
                                border: '1px solid',
                                borderColor: 'divider',
                                bgcolor: 'background.paper',
                                cursor: 'pointer',
                                transition: 'all 0.2s ease-in-out',
                                boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.02)',
                                '&:hover': {
                                  transform: 'translateY(-1px)',
                                  borderColor: 'primary.main',
                                  bgcolor: 'rgba(25, 118, 210, 0.04)',
                                  boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.06)',
                                },
                              }}
                            >
                              <i className="ri-task-line" style={{ fontSize: '1.1rem', color: '#1976d2' }} />
                              <Typography variant="body2" fontWeight={600} sx={{ color: 'text.primary', fontFamily: 'monospace' }}>
                                {wo.work_order_code || wo.name}
                              </Typography>
                              <Chip
                                size="small"
                                label={statusLabel}
                                color={statusColor}
                                sx={{
                                  fontWeight: 700,
                                  fontSize: '0.7rem',
                                  height: 20,
                                }}
                              />
                            </Box>
                          );
                        })}
                      </Box>
                    )
                  }
                />
                <DetailField label="SỰ KIỆN NGẬP LIÊN QUAN" value={data.related_flood_event} />
              </Grid>
            )}
          </DetailSection>
        )}

        {tab === 2 && (
          <>
            <DetailSection title="Lịch sử xử lý (tự động)" icon="ri-history-line">
              <DetailTimeline events={autoEvents} loading={autoEventsLoading} emptyText="Chưa có dữ liệu." />
            </DetailSection>

            <DetailSection
              title="Ghi chú xử lý thêm (nhập tay)"
              icon="ri-edit-2-line"
              actions={editing ? (
                <Button size="small" startIcon={<i className="ri-add-line" />} onClick={addAction}>Thêm bước</Button>
              ) : undefined}
            >
              {actions.length === 0 ? (
                <Box py={2}><Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có bước xử lý.</Typography></Box>
              ) : editing ? (
                <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}><Table size="small">
                  <TableHead><TableRow>
                    <TableCell><strong>Thời gian</strong></TableCell>
                    <TableCell><strong>Người xử lý</strong></TableCell>
                    <TableCell><strong>Ghi chú</strong></TableCell>
                    <TableCell><strong>Trạng thái</strong></TableCell>
                    <TableCell />
                  </TableRow></TableHead>
                  <TableBody>
                    {actions.map((a, i) => (
                      <TableRow key={i}>
                        <TableCell><TextField size="small" type="datetime-local" value={a.action_datetime || ''} onChange={(e) => updateAction(i, 'action_datetime', e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 190 }} /></TableCell>
                        <TableCell><TextField size="small" value={a.action_by || ''} onChange={(e) => updateAction(i, 'action_by', e.target.value)} sx={{ minWidth: 130 }} /></TableCell>
                        <TableCell><TextField size="small" value={a.action_note || ''} onChange={(e) => updateAction(i, 'action_note', e.target.value)} sx={{ minWidth: 200 }} /></TableCell>
                        <TableCell><TextField size="small" select value={a.action_status || ''} onChange={(e) => updateAction(i, 'action_status', e.target.value)} sx={{ minWidth: 140 }}>{DRAIN_INCIDENT_ACTION_STATUS_OPTIONS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></TableCell>
                        <TableCell align="center"><IconButton size="small" color="error" onClick={() => removeAction(i)}><i className="ri-delete-bin-line" /></IconButton></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table></TableContainer>
              ) : (
                <DetailTimeline
                  events={actions.map((a) => ({
                    datetime: a.action_datetime,
                    by: a.action_by,
                    note: a.action_note,
                    statusLabel: DRAIN_INCIDENT_ACTION_STATUS_OPTIONS.find((o) => o.value === a.action_status)?.label || a.action_status,
                  }))}
                />
              )}
            </DetailSection>
          </>
        )}

        {tab === 3 && (
          <DetailSection title="Lịch sử thay đổi" icon="ri-history-line">
            <DetailTimeline events={changeHistory} loading={historyLoading} emptyText="Chưa có thay đổi nào được ghi nhận." />
          </DetailSection>
        )}
      </Box>

      <MapPickerDialog
        open={mapOpen}
        onClose={() => setMapOpen(false)}
        title={editing ? 'Chọn tài sản trên bản đồ' : 'Bản đồ tài sản liên quan'}
        mode={editing ? 'select' : 'view'}
        count={selectedAssets.length}
        countLabel={editing ? `Đã chọn ${selectedAssets.length}` : `${selectedAssets.length} tài sản`}
        actions={
          <Button onClick={() => setMapOpen(false)} variant="contained" size="small">Đóng</Button>
        }
      >
        {editing ? (
          <AssetSelectionMap
            infrastructureType={values.infrastructure_type || 'DRAINAGE'}
            selectedAssets={selectedAssets}
            onChange={setSelectedAssets}
            height="100%"
          />
        ) : (
          <AssetViewMap assets={selectedAssets} height="100%" />
        )}
      </MapPickerDialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa sự cố &quot;{data.incident_code}&quot;?</DialogContentText></DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete}>Xóa</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={toast.open} autoHideDuration={4000} onClose={() => setToast((p) => ({ ...p, open: false }))} anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} onClose={() => setToast((p) => ({ ...p, open: false }))} variant="filled">{toast.message}</Alert>
      </Snackbar>
    </Box>
  );
}

