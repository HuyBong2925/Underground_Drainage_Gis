'use client';
import React, { useState, useEffect, useMemo } from 'react';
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
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import MapPickerDialog from '@/components/maps/MapPickerDialog';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import { DRAIN_CONDITION_LEVEL_OPTIONS, DRAIN_INSPECTION_STATUS_OPTIONS, URGENCY_LEVEL_OPTIONS, BLOCKAGE_TYPE_OPTIONS, getOptionLabel, getInfrastructureTypeLabel, formatChangeHistoryNote } from '@/utils/undergroundOptions';
import {
  INSPECTION_LOCKED_STATUSES,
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
import { MediaPickerMulti } from '@/components/media';
import type { InspectionImageRow } from '@/components/media';
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap';
import type { UndergroundInspection, UndergroundInspectionAsset } from '@/models/drainage-inspection';
import { drainageAssetApi, undergroundInspectionApi, undergroundIncidentApi, workOrderSourceApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetApi, waterSupplyGisApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi, electricCableGisApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi, telecomCableGisApi } from '@/lib/services/telecomCableApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { drainageApi } from '@/lib/services/api';
import { undergroundApi } from '@/lib/services/undergroundApi';
import { useUser } from '@/lib/store/UserContext';
import CircularProgress from '@mui/material/CircularProgress';
import dynamic from 'next/dynamic';
import { formatDateVN } from '@/utils/datetime'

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
  { ssr: false, loading: () => <Box sx={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', borderRadius: 1 }}><CircularProgress /></Box> }
);

const AssetViewMap = dynamic(
  () => import('@/components/maps/AssetViewMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

function mapConditionToIncidentLevel(condition: string, urgency: string): string {
  if (condition === 'Emergency' || urgency === 'Khẩn cấp') return 'Emergency';
  if (['Severely Blocked', 'Structurally Damaged'].includes(condition)) return 'High';
  return 'Normal';
}

function mapConditionToDefect(condition: string): string {
  if (['Needs Cleaning', 'Partially Blocked', 'Severely Blocked'].includes(condition)) return 'Tắc nghẽn';
  if (condition === 'Structurally Damaged') return 'Hư hỏng kết cấu';
  return 'Khác';
}

export default function UndergroundInspectionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = decodeURIComponent((params?.id as string) || '');
  const { roles, hasPerm, user } = useUser();
  const inspectionTypeMap = useDrainageCategoryMap('Drain Inspection Type', 'inspection_type');
  const structuralConditionMap = useDrainageCategoryMap('Drainage Structural Condition', 'condition_name');
  const recommendedActionMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name');

  const [data, setData] = useState<UndergroundInspection | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<number>(0);
  const [changeHistory, setChangeHistory] = useState<DetailTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    if (!data?.name) return;
    setHistoryLoading(true);
    undergroundApi.getChangeHistory('Underground Inspection', data.name)
      .then((result) => setChangeHistory(result.map((r) => ({
        datetime: r.datetime,
        by: r.by,
        note: formatChangeHistoryNote('Underground Inspection', r.changes),
      }))))
      .catch((e) => console.error('Failed to fetch change history', e))
      .finally(() => setHistoryLoading(false));
  }, [data?.name]);

  const statusLocked = !canBypassStatusLock(roles) && INSPECTION_LOCKED_STATUSES.includes(data?.status || '');
  const ownerEditable = canEditRecord(roles, user, (data as any)?.owner);
  const canModify = !statusLocked && ownerEditable;
  const lockTooltip = statusLocked
    ? lockedMessage(getOptionLabel(DRAIN_INSPECTION_STATUS_OPTIONS, data?.status) || data?.status || '')
    : !ownerEditable ? notOwnerMessage : '';

  const deleteAllowed = canDeleteRecord(roles, user, (data as any)?.owner);
  const canDelete = !statusLocked && deleteAllowed;
  const deleteTooltip = statusLocked
    ? lockedMessage(getOptionLabel(DRAIN_INSPECTION_STATUS_OPTIONS, data?.status) || data?.status || '')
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
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({ open: false, message: '', severity: 'success' });
  const [assetList, setAssetList] = useState<UndergroundInspectionAsset[]>([]);
  const [selectedAssets, setSelectedAssets] = useState<any[]>([]);
  const [images, setImages] = useState<InspectionImageRow[]>([]);
  const [mapOpen, setMapOpen] = useState(false);
  const [relatedWorkOrders, setRelatedWorkOrders] = useState<Array<{ name: string; work_order_code?: string; work_type?: string; status?: string; assigned_unit?: string; expected_end_date?: string }>>([]);
  const [relatedWorkOrdersLoading, setRelatedWorkOrdersLoading] = useState(false);

  useBreadcrumb(data?.inspection_code || data?.name || id);

  // Tự lấy TOÀN BỘ Work Order được tạo trực tiếp từ phiếu kiểm tra này (qua source_inspection).
  useEffect(() => {
    if (!id) return;
    setRelatedWorkOrdersLoading(true);
    workOrderSourceApi.getWorkOrdersForSource('inspection', id)
      .then((wos) => setRelatedWorkOrders(wos))
      .catch(() => setRelatedWorkOrders([]))
      .finally(() => setRelatedWorkOrdersLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const fetchInspection = async () => {
      let resolvedId = id;
      if (id.startsWith('IN-')) {
        try {
          const list = await undergroundInspectionApi.list({
            filters: [['inspection_code', '=', id]],
            fields: ['name'],
            limit_page_length: 1
          });
          if (list && list.length > 0) {
            resolvedId = list[0].name;
          }
        } catch (e) {
          console.error("Failed to resolve inspection_code", e);
        }
      }
      undergroundInspectionApi.get(resolvedId).then(async (r: any) => {
        setData(r);

        let parsedDetails: Record<string, any> = {};
        const detailsRaw = typeof r.inspection_details === 'string' ? JSON.parse(r.inspection_details || '{}') : r.inspection_details;
        if (r.infrastructure_type === 'WATER_SUPPLY') {
          parsedDetails = {
            pipe_pressure_bar: detailsRaw?.pipe_pressure_bar || '',
            water_flow_m3h: detailsRaw?.water_flow_m3h || '',
            turbidity_ntu: detailsRaw?.turbidity_ntu || '',
            chlorine_residual_mg_l: detailsRaw?.chlorine_residual_mg_l || '',
            ph_level: detailsRaw?.ph_level || '',
            leakage_detected: !!detailsRaw?.leakage_detected,
            valve_operation_status: detailsRaw?.valve_operation_status || '',
          };
        } else if (r.infrastructure_type === 'ELECTRIC_CABLE') {
          parsedDetails = {
            insulation_resistance_mohm: detailsRaw?.insulation_resistance_mohm || '',
            load_current_a: detailsRaw?.load_current_a || '',
            cable_temperature_c: detailsRaw?.cable_temperature_c || '',
            cabinet_condition: detailsRaw?.cabinet_condition || '',
          };
        } else if (r.infrastructure_type === 'TELECOM_CABLE') {
          parsedDetails = {
            optical_loss_db: detailsRaw?.optical_loss_db || '',
            splice_box_status: detailsRaw?.splice_box_status || '',
            available_ports: detailsRaw?.available_ports || '',
          };
        }
        setValues({ ...r, ...parsedDetails });

        const rows = r.asset_list || [];
        setAssetList(rows);
        if (rows.length > 0) {
          try {
            const details = await Promise.all(
              rows.map(async (row: any) => {
                const assetName = row.asset || row.water_supply_asset || row.drainage_asset;
                if (!assetName) return null;

                const assetApi = assetApiByInfraType(r.infrastructure_type);
                const doc = await assetApi.get(assetName).catch(() => null);
                if (doc && doc.gis_id) {
                  const gisDoc = await gisAssetByInfraType(r.infrastructure_type, doc.gis_id).catch(() => null);
                  if (gisDoc && gisDoc.geometry) {
                    return { ...doc, geometry: gisDoc.geometry };
                  }
                }
                return doc;
              })
            );
            setSelectedAssets(details.filter(Boolean));
          } catch (err) {
            console.error('Không tải được chi tiết đối tượng kiểm tra:', err);
          }
        }
        setImages((r.inspection_images as any) || []);
        setLoading(false);
      }).catch((e) => {
        console.error(e);
        setData(null);
        setLoading(false);
      });
    };
    fetchInspection();
  }, [id]);

  const set = (f: string, v: any) => setValues(p => ({ ...p, [f]: v }));

  const syncSelectedAssets = (assets: any[]) => {
    setSelectedAssets(assets);
    setAssetList(prev => {
      if (values.infrastructure_type === 'WATER_SUPPLY') {
        const noteMap = new Map(prev.map(row => [row.asset || row.water_supply_asset, row.inspection_note]));
        return assets.map(asset => ({ asset: asset.name, water_supply_asset: asset.name, inspection_note: noteMap.get(asset.name) || '' }));
      } else {
        const noteMap = new Map(prev.map(row => [row.asset || row.drainage_asset, row.inspection_note]));
        return assets.map(asset => ({ asset: asset.name, drainage_asset: asset.name, inspection_note: noteMap.get(asset.name) || '' }));
      }
    });
  };

  const updAsset = (i: number, f: string, v: any) => setAssetList(p => p.map((a, idx) => idx === i ? { ...a, [f]: v } : a));
  const rmAsset = (i: number) => {
    const isWater = values.infrastructure_type === 'WATER_SUPPLY';
    const removed = assetList[i]?.asset || (isWater ? assetList[i]?.water_supply_asset : assetList[i]?.drainage_asset);
    setAssetList(p => p.filter((_, idx) => idx !== i));
    if (removed) setSelectedAssets(p => p.filter(asset => asset.name !== removed));
  };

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
    if (assetList.length === 0) {
      setToast({
        open: true,
        message: values.infrastructure_type === 'WATER_SUPPLY'
          ? 'Vui lòng chọn ít nhất một đối tượng cấp nước để kiểm tra'
          : values.infrastructure_type === 'ELECTRIC_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp điện để kiểm tra'
          : values.infrastructure_type === 'TELECOM_CABLE'
          ? 'Vui lòng chọn ít nhất một đối tượng cáp viễn thông để kiểm tra'
          : 'Vui lòng chọn ít nhất một đối tượng thoát nước để kiểm tra',
        severity: 'error'
      });
      return;
    }
    setSaving(true);
    try {
      const basePayload: Record<string, any> = {
        inspection_code: values.inspection_code,
        inspection_date: values.inspection_date,
        condition_level: values.condition_level,
        urgency_level: values.urgency_level,
        status: values.status,
        inspection_type: values.inspection_type,
        inspection_unit: values.inspection_unit,
        inspector_name: values.inspector_name,
        catchment_zone: values.catchment_zone,
        subzone: values.subzone,
        description: values.description,
        next_inspection_date: values.next_inspection_date,
        infrastructure_type: values.infrastructure_type || 'DRAINAGE',
        inspection_images: images,
      };

      if (values.infrastructure_type === 'WATER_SUPPLY') {
        basePayload.inspection_details = JSON.stringify({
          pipe_pressure_bar: values.pipe_pressure_bar ? Number(values.pipe_pressure_bar) : null,
          water_flow_m3h: values.water_flow_m3h ? Number(values.water_flow_m3h) : null,
          turbidity_ntu: values.turbidity_ntu ? Number(values.turbidity_ntu) : null,
          chlorine_residual_mg_l: values.chlorine_residual_mg_l ? Number(values.chlorine_residual_mg_l) : null,
          ph_level: values.ph_level ? Number(values.ph_level) : null,
          leakage_detected: !!values.leakage_detected,
          valve_operation_status: values.valve_operation_status || null,
        });
        basePayload.asset_list = assetList.map(a => ({
          asset: a.asset || a.water_supply_asset,
          water_supply_asset: a.asset || a.water_supply_asset,
          inspection_note: a.inspection_note,
        }));
      } else if (values.infrastructure_type === 'ELECTRIC_CABLE') {
        basePayload.inspection_details = JSON.stringify({
          insulation_resistance_mohm: values.insulation_resistance_mohm ? Number(values.insulation_resistance_mohm) : null,
          load_current_a: values.load_current_a ? Number(values.load_current_a) : null,
          cable_temperature_c: values.cable_temperature_c ? Number(values.cable_temperature_c) : null,
          cabinet_condition: values.cabinet_condition || null,
        });
        basePayload.asset_list = assetList.map(a => ({
          asset: a.asset,
          inspection_note: a.inspection_note,
        }));
      } else if (values.infrastructure_type === 'TELECOM_CABLE') {
        basePayload.inspection_details = JSON.stringify({
          optical_loss_db: values.optical_loss_db ? Number(values.optical_loss_db) : null,
          splice_box_status: values.splice_box_status || null,
          available_ports: values.available_ports ? Number(values.available_ports) : null,
        });
        basePayload.asset_list = assetList.map(a => ({
          asset: a.asset,
          inspection_note: a.inspection_note,
        }));
      } else {
        basePayload.blockage_type = values.blockage_type || null;
        basePayload.blockage_percent = values.blockage_percent ? Number(values.blockage_percent) : null;
        basePayload.sediment_depth_cm = values.sediment_depth_cm ? Number(values.sediment_depth_cm) : null;
        basePayload.sediment_fill_percent = values.sediment_fill_percent ? Number(values.sediment_fill_percent) : null;
        basePayload.flow_velocity_ms = values.flow_velocity_ms ? Number(values.flow_velocity_ms) : null;
        basePayload.measured_flow_m3s = values.measured_flow_m3s ? Number(values.measured_flow_m3s) : null;
        basePayload.water_level_m = values.water_level_m ? Number(values.water_level_m) : null;
        basePayload.rainfall_prior_24h_mm = values.rainfall_prior_24h_mm ? Number(values.rainfall_prior_24h_mm) : null;
        basePayload.pipe_condition = values.pipe_condition || null;
        basePayload.joint_condition = values.joint_condition || null;
        basePayload.cover_condition = values.cover_condition || null;
        basePayload.inlet_condition = values.inlet_condition || null;
        basePayload.erosion_condition = values.erosion_condition || null;

        basePayload.asset_list = assetList.map(a => ({
          asset: a.asset || a.drainage_asset,
          drainage_asset: a.asset || a.drainage_asset,
          inspection_note: a.inspection_note,
        }));
      }

      const updated = await undergroundInspectionApi.update(id, basePayload) as any;
      setData(updated);
      
      let parsedDetails: Record<string, any> = {};
      const updatedDetailsRaw = typeof updated.inspection_details === 'string' ? JSON.parse(updated.inspection_details || '{}') : updated.inspection_details;
      if (updated.infrastructure_type === 'WATER_SUPPLY') {
        parsedDetails = {
          pipe_pressure_bar: updatedDetailsRaw?.pipe_pressure_bar || '',
          water_flow_m3h: updatedDetailsRaw?.water_flow_m3h || '',
          turbidity_ntu: updatedDetailsRaw?.turbidity_ntu || '',
          chlorine_residual_mg_l: updatedDetailsRaw?.chlorine_residual_mg_l || '',
          ph_level: updatedDetailsRaw?.ph_level || '',
          leakage_detected: !!updatedDetailsRaw?.leakage_detected,
          valve_operation_status: updatedDetailsRaw?.valve_operation_status || '',
        };
      } else if (updated.infrastructure_type === 'ELECTRIC_CABLE') {
        parsedDetails = {
          insulation_resistance_mohm: updatedDetailsRaw?.insulation_resistance_mohm || '',
          load_current_a: updatedDetailsRaw?.load_current_a || '',
          cable_temperature_c: updatedDetailsRaw?.cable_temperature_c || '',
          cabinet_condition: updatedDetailsRaw?.cabinet_condition || '',
        };
      } else if (updated.infrastructure_type === 'TELECOM_CABLE') {
        parsedDetails = {
          optical_loss_db: updatedDetailsRaw?.optical_loss_db || '',
          splice_box_status: updatedDetailsRaw?.splice_box_status || '',
          available_ports: updatedDetailsRaw?.available_ports || '',
        };
      }
      setValues({ ...updated, ...parsedDetails });
      setAssetList(updated.asset_list || []);
      setImages((updated.inspection_images as any) || []);

      if (values.generate_incident && !data?.generate_incident) {
        try {
          const scPayload: Record<string, any> = {
            incident_code: 'SC-' + (values.inspection_code || id),
            incident_datetime: values.inspection_date,
            incident_source: 'Field Inspection',
            incident_level: mapConditionToIncidentLevel(values.condition_level, values.urgency_level),
            incident_type: values.blockage_type || values.recommended_action || 'Other',
            affected_subzone: values.subzone || '',
            affected_catchment: values.catchment_zone || '',
            assigned_unit: values.inspection_unit || '',
            status: 'New',
            description: values.description || '',
            infrastructure_type: values.infrastructure_type || 'DRAINAGE',
          };

          if (values.infrastructure_type === 'WATER_SUPPLY') {
            scPayload.incident_details = JSON.stringify({
              leakage_level: values.condition_level === 'Emergency' ? 'HEAVY' : 'MEDIUM',
              pipe_diameter_dn: null,
            });
            scPayload.asset_list = selectedAssets.map(asset => ({
              asset: asset.name,
              water_supply_asset: asset.name,
              asset_subtype: asset.asset_subtype || '',
            }));
          } else if (values.infrastructure_type === 'ELECTRIC_CABLE') {
            scPayload.incident_details = JSON.stringify({
              power_cut: values.condition_level === 'Emergency',
            });
            scPayload.asset_list = selectedAssets.map(asset => ({
              asset: asset.name,
              asset_subtype: asset.asset_subtype || '',
            }));
          } else if (values.infrastructure_type === 'TELECOM_CABLE') {
            scPayload.incident_details = JSON.stringify({
              service_disrupted: values.condition_level === 'Emergency',
            });
            scPayload.asset_list = selectedAssets.map(asset => ({
              asset: asset.name,
              asset_subtype: asset.asset_subtype || '',
            }));
          } else {
            scPayload.asset_list = selectedAssets.map(asset => ({
              asset: asset.name,
              drainage_asset: asset.name,
              asset_subtype: asset.asset_subtype || '',
              defect_description: mapConditionToDefect(values.condition_level),
            }));
          }
          await undergroundIncidentApi.create(scPayload);
        } catch (err) {
          console.error('Tạo sự cố tự động lỗi:', err);
        }
      }

      setEditing(false);
      setToast({ open: true, message: 'Cập nhật thành công', severity: 'success' });
    } catch (err: any) {
      setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' });
    } finally { setSaving(false); }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    if (data) {
      let parsedDetails: Record<string, any> = {};
      const cancelDetailsRaw = typeof data.inspection_details === 'string' ? JSON.parse(data.inspection_details || '{}') : data.inspection_details;
      if (data.infrastructure_type === 'WATER_SUPPLY') {
        parsedDetails = {
          pipe_pressure_bar: cancelDetailsRaw?.pipe_pressure_bar || '',
          water_flow_m3h: cancelDetailsRaw?.water_flow_m3h || '',
          turbidity_ntu: cancelDetailsRaw?.turbidity_ntu || '',
          chlorine_residual_mg_l: cancelDetailsRaw?.chlorine_residual_mg_l || '',
          ph_level: cancelDetailsRaw?.ph_level || '',
          leakage_detected: !!cancelDetailsRaw?.leakage_detected,
          valve_operation_status: cancelDetailsRaw?.valve_operation_status || '',
        };
      } else if (data.infrastructure_type === 'ELECTRIC_CABLE') {
        parsedDetails = {
          insulation_resistance_mohm: cancelDetailsRaw?.insulation_resistance_mohm || '',
          load_current_a: cancelDetailsRaw?.load_current_a || '',
          cable_temperature_c: cancelDetailsRaw?.cable_temperature_c || '',
          cabinet_condition: cancelDetailsRaw?.cabinet_condition || '',
        };
      } else if (data.infrastructure_type === 'TELECOM_CABLE') {
        parsedDetails = {
          optical_loss_db: cancelDetailsRaw?.optical_loss_db || '',
          splice_box_status: cancelDetailsRaw?.splice_box_status || '',
          available_ports: cancelDetailsRaw?.available_ports || '',
        };
      }
      setValues({ ...data, ...parsedDetails });
      setAssetList(data.asset_list || []);
      setImages((data.inspection_images as any) || []);
    }
  };

  const handleDelete = async () => {
    try { await undergroundInspectionApi.delete(id); router.push('/inspections'); }
    catch (err: any) { setToast({ open: true, message: err.message || 'Có lỗi', severity: 'error' }); setDeleteOpen(false); }
  };

  if (loading) return <Box p={3}><Skeleton variant="rectangular" height={400} /></Box>;
  if (!data) return <Box p={3}><Alert severity="error">Không tìm thấy phiếu kiểm tra.</Alert></Box>;

  const cond = DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === data.condition_level);
  const urg = URGENCY_LEVEL_OPTIONS.find(o => o.value === data.urgency_level);

  return (
    <Box p={3}>
      <DetailPageHeader
        title={data.inspection_code || data.name}
        icon="ri-search-eye-line"
        statusChips={
          <>
            {cond && !editing && <Chip size="small" label={cond.label} color={cond.color} />}
            {urg && !editing && <Chip size="small" label={urg.label} color={urg.color} variant="outlined" />}
            <Chip
              size="small"
              label={getInfrastructureTypeLabel(data.infrastructure_type)}
              color={data.infrastructure_type === 'WATER_SUPPLY' ? 'info' : 'secondary'}
              variant={data.infrastructure_type === 'WATER_SUPPLY' ? 'filled' : 'outlined'}
            />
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
                  onClick={() => router.push(`/work-orders/create-from-source?type=inspection&source=${encodeURIComponent(id)}`)}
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
        <Tab label="Thông tin kiểm tra" />
        <Tab label={`Đối tượng liên quan (${selectedAssets.length})`} />
        <Tab label={`Ảnh kiểm tra (${images.length})`} />
        <Tab label="Lịch sử thay đổi" />
      </Tabs>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        {tab === 0 && (
          <DetailSection
          title={
            values.infrastructure_type === 'WATER_SUPPLY'
              ? "Thông tin kiểm tra kỹ thuật cấp nước"
              : values.infrastructure_type === 'ELECTRIC_CABLE'
              ? "Thông tin kiểm tra kỹ thuật cáp điện ngầm"
              : values.infrastructure_type === 'TELECOM_CABLE'
              ? "Thông tin kiểm tra kỹ thuật cáp viễn thông"
              : "Thông tin kiểm tra kỹ thuật thoát nước"
          }
          icon="ri-file-list-3-line"
        >
          {editing ? (
            <Grid container spacing={2}>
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
                        const next = { ...p, infrastructure_type: newType };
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

              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mã kiểm tra" value={values.inspection_code || ''} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày kiểm tra" type="datetime-local" value={(values.inspection_date || '').slice(0, 16)} onChange={e => set('inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Trạng thái xử lý" value={DRAIN_INSPECTION_STATUS_OPTIONS.find(o => o.value === values.status)?.label || values.status || 'Mới tiếp nhận'} InputProps={{ readOnly: true }} /></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Inspection Type" labelField="inspection_type" label="Loại kiểm tra" value={values.inspection_type || ''} onChange={v => set('inspection_type', v)} /></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Unit" labelField="unit_name" label="Đơn vị kiểm tra" value={values.inspection_unit || ''} onChange={v => set('inspection_unit', v)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Kiểm tra viên" value={values.inspector_name || ''} onChange={e => set('inspector_name', e.target.value)} /></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth select label="Tình trạng" value={values.condition_level || ''} onChange={e => set('condition_level', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{DRAIN_CONDITION_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><TextField size="small" fullWidth select label="Mức khẩn cấp" value={values.urgency_level || ''} onChange={e => set('urgency_level', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{URGENCY_LEVEL_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
              <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drain Maintenance Action" labelField="action_type_name" label="Đề xuất xử lý" value={values.recommended_action || ''} onChange={v => set('recommended_action', v)} /></Grid>
              
              {values.infrastructure_type === 'WATER_SUPPLY' ? (
                <>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Áp suất đường ống (Bar)" type="number" value={values.pipe_pressure_bar || ''} onChange={e => set('pipe_pressure_bar', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Lưu lượng nước (m³/h)" type="number" value={values.water_flow_m3h || ''} onChange={e => set('water_flow_m3h', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ đục nước (NTU)" type="number" value={values.turbidity_ntu || ''} onChange={e => set('turbidity_ntu', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Clo dư (mg/l)" type="number" value={values.chlorine_residual_mg_l || ''} onChange={e => set('chlorine_residual_mg_l', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ pH" type="number" inputProps={{ min: 0, max: 14, step: 0.1 }} value={values.ph_level || ''} onChange={e => set('ph_level', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}>
                    <TextField
                      size="small"
                      fullWidth
                      select
                      label="Hoạt động van"
                      value={values.valve_operation_status || ''}
                      onChange={e => set('valve_operation_status', e.target.value)}
                    >
                      <MenuItem value=""><em>Chọn</em></MenuItem>
                      <MenuItem value="Good">Tốt</MenuItem>
                      <MenuItem value="Stiff">Cứng/Kẹt nhẹ</MenuItem>
                      <MenuItem value="Leaking">Rò rỉ nước ở van</MenuItem>
                      <MenuItem value="Stuck">Kẹt hoàn toàn</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={4} display="flex" alignItems="center">
                    <FormControlLabel control={<Switch size="small" checked={!!values.leakage_detected} onChange={e => set('leakage_detected', e.target.checked)} />} label="Phát hiện rò rỉ" />
                  </Grid>
                </>
              ) : (
                <>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth select label="Loại tắc nghẽn" value={values.blockage_type || ''} onChange={e => set('blockage_type', e.target.value)}><MenuItem value=""><em>Chọn</em></MenuItem>{BLOCKAGE_TYPE_OPTIONS.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}</TextField></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tỷ lệ tắc nghẽn (%)" type="number" inputProps={{ min: 0, max: 100 }} value={values.blockage_percent || ''} onChange={e => set('blockage_percent', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Độ sâu bùn cặn (cm)" type="number" inputProps={{ min: 0 }} value={values.sediment_depth_cm || ''} onChange={e => set('sediment_depth_cm', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Tỷ lệ bùn lấp (%)" type="number" inputProps={{ min: 0, max: 100 }} value={values.sediment_fill_percent || ''} onChange={e => set('sediment_fill_percent', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Vận tốc dòng chảy (m/s)" type="number" value={values.flow_velocity_ms || ''} onChange={e => set('flow_velocity_ms', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Lưu lượng đo (m³/s)" type="number" value={values.measured_flow_m3s || ''} onChange={e => set('measured_flow_m3s', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mực nước (m)" type="number" value={values.water_level_m || ''} onChange={e => set('water_level_m', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Mưa 24h trước (mm)" type="number" value={values.rainfall_prior_24h_mm || ''} onChange={e => set('rainfall_prior_24h_mm', e.target.value)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng thân cống" value={values.pipe_condition || ''} onChange={v => set('pipe_condition', v)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng mối nối" value={values.joint_condition || ''} onChange={v => set('joint_condition', v)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng nắp hố ga" value={values.cover_condition || ''} onChange={v => set('cover_condition', v)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng miệng thu" value={values.inlet_condition || ''} onChange={v => set('inlet_condition', v)} /></Grid>
                  <Grid item xs={12} sm={4}><CategorySelect size="small" doctype="Drainage Structural Condition" labelField="condition_name" label="Tình trạng xói mòn" value={values.erosion_condition || ''} onChange={v => set('erosion_condition', v)} /></Grid>
                </>
              )}

              <Grid item xs={12} sm={4}><TextField size="small" fullWidth label="Ngày KT tiếp theo" type="date" value={values.next_inspection_date || ''} onChange={e => set('next_inspection_date', e.target.value)} InputLabelProps={{ shrink: true }} /></Grid>
              <Grid item xs={12}><TextField size="small" fullWidth multiline rows={3} label="Ghi chú" value={values.description || ''} onChange={e => set('description', e.target.value)} /></Grid>
              <Grid item xs={12} sm={6}><FormControlLabel control={<Checkbox checked={!!values.generate_incident} onChange={e => set('generate_incident', e.target.checked)} />} label="Tạo sự cố tự động" /></Grid>
            </Grid>
          ) : (
            <Grid container spacing={3}>
              {(() => {
                  const commonRows = [
                    ['Mã kiểm tra', data.inspection_code],
                    ['Ngày kiểm tra', data.inspection_date ? formatDateVN(data.inspection_date) : null],
                    ['Loại kiểm tra', inspectionTypeMap[data.inspection_type || ''] || data.inspection_type],
                    ['Trạng thái xử lý', DRAIN_INSPECTION_STATUS_OPTIONS.find(o => o.value === data.status)?.label || data.status],
                    ['Đơn vị kiểm tra', data.inspection_unit],
                    ['Kiểm tra viên', data.inspector_name],
                    ['Tình trạng', cond?.label || data.condition_level],
                    ['Mức khẩn cấp', urg?.label || data.urgency_level],
                    ['Đề xuất xử lý', recommendedActionMap[data.recommended_action || ''] || data.recommended_action],
                  ];

                  if (data.infrastructure_type === 'WATER_SUPPLY') {
                    const details = typeof data.inspection_details === 'string' ? JSON.parse(data.inspection_details || '{}') : data.inspection_details;
                    return [
                      ...commonRows,
                      ['Áp suất đường ống', details?.pipe_pressure_bar ? `${details.pipe_pressure_bar} Bar` : null],
                      ['Lưu lượng nước', details?.water_flow_m3h ? `${details.water_flow_m3h} m³/h` : null],
                      ['Độ đục nước', details?.turbidity_ntu ? `${details.turbidity_ntu} NTU` : null],
                      ['Clo dư', details?.chlorine_residual_mg_l ? `${details.chlorine_residual_mg_l} mg/l` : null],
                      ['Độ pH', details?.ph_level],
                      ['Phát hiện rò rỉ', details?.leakage_detected ? 'Có' : 'Không'],
                      ['Hoạt động van', details?.valve_operation_status === 'Good' ? 'Tốt' : details?.valve_operation_status === 'Stiff' ? 'Cứng/Kẹt nhẹ' : details?.valve_operation_status === 'Leaking' ? 'Rò rỉ nước ở van' : details?.valve_operation_status === 'Stuck' ? 'Kẹt hoàn toàn' : null],
                      ['Ngày KT tiếp theo', data.next_inspection_date ? formatDateVN(data.next_inspection_date) : null],
                      ['Ghi chú', data.description],
                    ];
                  } else {
                    return [
                      ...commonRows,
                      ['Loại tắc nghẽn', data.blockage_type],
                      ['Tỷ lệ tắc nghẽn', data.blockage_percent ? `${data.blockage_percent}%` : null],
                      ['Độ sâu bùn cặn', data.sediment_depth_cm ? `${data.sediment_depth_cm} cm` : null],
                      ['Tỷ lệ bùn lấp', data.sediment_fill_percent ? `${data.sediment_fill_percent}%` : null],
                      ['Vận tốc dòng chảy', data.flow_velocity_ms ? `${data.flow_velocity_ms} m/s` : null],
                      ['Lưu lượng đo', data.measured_flow_m3s ? `${data.measured_flow_m3s} m³/s` : null],
                      ['Mực nước', data.water_level_m ? `${data.water_level_m} m` : null],
                      ['Mưa 24h trước', data.rainfall_prior_24h_mm ? `${data.rainfall_prior_24h_mm} mm` : null],
                      ['Tình trạng thân cống', structuralConditionMap[data.pipe_condition || ''] || data.pipe_condition],
                      ['Tình trạng mối nối', structuralConditionMap[data.joint_condition || ''] || data.joint_condition],
                      ['Tình trạng nắp hố ga', structuralConditionMap[data.cover_condition || ''] || data.cover_condition],
                      ['Tình trạng miệng thu', structuralConditionMap[data.inlet_condition || ''] || data.inlet_condition],
                      ['Tình trạng xói mòn', structuralConditionMap[data.erosion_condition || ''] || data.erosion_condition],
                      ['Ngày KT tiếp theo', data.next_inspection_date ? formatDateVN(data.next_inspection_date) : null],
                      ['Ghi chú', data.description],
                    ];
                  }
                })().map(([lbl, val]) => (
                <DetailField key={lbl as string} label={lbl as string} value={val} />
              ))}
            </Grid>
          )}
        </DetailSection>
        )}

        {tab === 1 && (
          <DetailSection
            title={values.infrastructure_type === 'WATER_SUPPLY' ? "Đối tượng cấp nước liên quan" : "Đối tượng thoát nước liên quan"}
          icon="ri-map-pin-2-line"
          actions={
            (editing || selectedAssets.length > 0) && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<i className={editing ? "ri-map-pin-line" : "ri-map-2-line"} />}
                onClick={() => setMapOpen(true)}
              >
                {editing ? "Chọn trên bản đồ" : "Xem trên bản đồ"}
              </Button>
            )
          }
        >
          {editing && (
            <Box mb={2}>
              <UndergroundAssetInspectionSelect
                infrastructureType={values.infrastructure_type || 'DRAINAGE'}
                value={selectedAssets}
                onChange={syncSelectedAssets}
              />
            </Box>
          )}
          {assetList.length === 0 ? <Box py={2}><Typography variant="body2" color="text.disabled" fontStyle="italic">Chưa có công trình.</Typography></Box> : (
            <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1 }}><Table size="small">
              <TableHead><TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell><strong>Đối tượng</strong></TableCell>
                <TableCell><strong>Ghi chú kiểm tra</strong></TableCell>
                {editing && <TableCell />}
              </TableRow></TableHead>
              <TableBody>
                {assetList.map((a, i) => (
                  <TableRow key={i}>
                    <TableCell>
                      {(() => {
                        const assetName = a.asset || a.water_supply_asset || a.drainage_asset;
                        return selectedAssets.find(s => s.name === assetName)?.asset_name || assetName || '—';
                      })()}
                    </TableCell>
                    <TableCell>{editing ? <TextField size="small" value={a.inspection_note || ''} onChange={e => updAsset(i, 'inspection_note', e.target.value)} sx={{ minWidth: 180 }} /> : a.inspection_note || '—'}</TableCell>
                    {editing && <TableCell align="center"><IconButton size="small" color="error" onClick={() => rmAsset(i)}><i className="ri-delete-bin-line" /></IconButton></TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table></TableContainer>
          )}
        </DetailSection>
        )}

        {tab === 2 && (
          <DetailSection title="Ảnh kiểm tra" icon="ri-image-line">
          <MediaPickerMulti
            label="Hình ảnh kiểm tra"
            value={images}
            onChange={setImages}
            accept={['image']}
            sourceDoctype="Underground Inspection"
            sourceName={id}
            disabled={!editing}
          />
        </DetailSection>
        )}

        {tab === 3 && (
          <DetailSection title="Lịch sử thay đổi" icon="ri-history-line">
            <DetailTimeline events={changeHistory} loading={historyLoading} emptyText="Chưa có thay đổi nào được ghi nhận." />
          </DetailSection>
        )}

        {tab === 1 && !editing && (
          <DetailSection title="Công việc liên quan (tự động)" icon="ri-file-list-3-line">
            {relatedWorkOrdersLoading ? (
              <Typography variant="body2" color="text.disabled">Đang tải...</Typography>
            ) : relatedWorkOrders.length === 0 ? (
              <Typography variant="body2" color="text.disabled" fontStyle="italic">
                Chưa có phiếu công việc nào được lập cho phiếu kiểm tra này.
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
                      {wo.status && (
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
                      )}
                    </Box>
                  );
                })}
              </Box>
            )}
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
            onChange={syncSelectedAssets}
            height="100%"
          />
        ) : (
          <AssetViewMap assets={selectedAssets} height="100%" />
        )}
      </MapPickerDialog>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent><DialogContentText>Bạn có chắc muốn xóa phiếu &quot;{data.inspection_code}&quot;?</DialogContentText></DialogContent>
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
