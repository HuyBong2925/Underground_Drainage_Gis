'use client';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';

const AssetViewMap3D = dynamic(() => import('@/components/maps/AssetViewMap3D'), { ssr: false });
import { useParams, useRouter, usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Tooltip from '@mui/material/Tooltip';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import { toast } from 'react-toastify';
import { drainageApi } from '@/lib/services/api';
import { drainageAssetApi, undergroundInspectionApi, undergroundIncidentApi, drainageGisApi } from '@/lib/services/drainageApi';
import { waterSupplyAssetApi, waterSupplyGisApi, waterSupplyDirectoryApi, waterSupplyAssetSpecApi } from '@/lib/services/waterSupplyApi';
import { electricCableAssetApi, electricCableGisApi, electricCableAssetSpecApi } from '@/lib/services/electricCableApi';
import { telecomCableAssetApi, telecomCableGisApi, telecomCableAssetSpecApi } from '@/lib/services/telecomCableApi';
import { getInfrastructureConfig, InfrastructureConfig } from '@/config/infrastructure';
import { undergroundApi } from '@/lib/services/undergroundApi';
import {
  DRAIN_CONDITION_LEVEL_OPTIONS,
  DRAIN_INCIDENT_STATUS_OPTIONS,
  URGENCY_LEVEL_OPTIONS,
  DRAIN_INSPECTION_TYPE_OPTIONS,
  DRAIN_INCIDENT_TYPE_OPTIONS,
  DRAIN_INCIDENT_LEVEL_OPTIONS,
  getOptionLabel,
  formatChangeHistoryNote,
} from '@/utils/undergroundOptions';
import type { UndergroundInspection } from '@/models/drainage-inspection';
import type { UndergroundIncident } from '@/models/drainage-incident';
import { DetailField, DetailTimeline, type DetailTimelineEvent } from '@/components/detail';
import { formatDateVN, formatDateTimeVN } from '@/utils/datetime'

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  return (
    <div role="tabpanel" hidden={value !== index}>
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
}

// Bộ API GIS/Asset/Spec riêng cho ELECTRIC_CABLE/TELECOM_CABLE — cùng "shape"
// với waterSupplyGisApi/waterSupplyAssetApi/waterSupplyAssetSpecApi (xem D2:
// electricCableApi.ts/telecomCableApi.ts), dùng để tổng quát hoá các nhánh
// isWaterSupply ? ... : ... trước đây chỉ xử lý đúng 2 loại.
const NEW_TYPE_APIS: Partial<Record<InfrastructureConfig['type'], {
  gisApi: typeof electricCableGisApi;
  assetApi: typeof waterSupplyAssetApi;
  specApi: typeof waterSupplyAssetSpecApi;
  label: string;
}>> = {
  ELECTRIC_CABLE: { gisApi: electricCableGisApi, assetApi: electricCableAssetApi, specApi: electricCableAssetSpecApi, label: 'cáp điện ngầm' },
  TELECOM_CABLE: { gisApi: telecomCableGisApi, assetApi: telecomCableAssetApi, specApi: telecomCableAssetSpecApi, label: 'cáp viễn thông' },
};

export default function DrainageAssetDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const gisId = params.id as string;
  const config = getInfrastructureConfig(pathname || '');
  const isWaterSupply = config.type === 'WATER_SUPPLY';
  const newTypeApi = NEW_TYPE_APIS[config.type];
  const basePath = config.basePath;

  const [tabValue, setTabValue] = useState(0);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      if (newTypeApi) {
        await newTypeApi.gisApi.deleteAsset(gisId);
      } else if (isWaterSupply) {
        await waterSupplyGisApi.deleteAsset(gisId);
      } else {
        await drainageGisApi.deleteAsset(gisId);
      }
      toast.success('Xóa tài sản thành công!');
      router.push(basePath);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Xóa tài sản thất bại.');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  // Tab 1 - Asset info (from GIS API)
  const [fieldsData, setFieldsData] = useState<any[]>([]);
  const [assetGeometry, setAssetGeometry] = useState<any>(null);
  const [assetObject3D, setAssetObject3D] = useState<any>(null);
  const [assetName, setAssetName] = useState<string>('');
  const [assetLoading, setAssetLoading] = useState(true);
  const [assetError, setAssetError] = useState('');

  // Lookup tables to resolve IDs → display names
  const [lookupProjects, setLookupProjects] = useState<any[]>([]);
  const [lookupRoads, setLookupRoads] = useState<any[]>([]);
  const [lookupRegions, setLookupRegions] = useState<any[]>([]);
  const [lookupDirectories, setLookupDirectories] = useState<any[]>([]);
  const [lookupSpecs, setLookupSpecs] = useState<any[]>([]);
  const [lookupMgmtUnits, setLookupMgmtUnits] = useState<any[]>([]);
  const [lookupExecutionUnits, setLookupExecutionUnits] = useState<any[]>([]);
  const [lookupCatchmentZones, setLookupCatchmentZones] = useState<any[]>([]);
  const [lookupDrainageSubzones, setLookupDrainageSubzones] = useState<any[]>([]);

  // Frappe asset name (used to filter inspections/incidents)
  const [frappeAssetName, setFrappeAssetName] = useState<string>('');

  // Tab 2 - Inspections
  const [inspections, setInspections] = useState<UndergroundInspection[]>([]);
  const [inspLoading, setInspLoading] = useState(true);

  // Tab 3 - Incidents
  const [incidents, setIncidents] = useState<UndergroundIncident[]>([]);
  const [incLoading, setIncLoading] = useState(true);

  // Tab lịch sử thay đổi (audit trail)
  const [changeHistory, setChangeHistory] = useState<DetailTimelineEvent[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Fetch GIS asset details + Frappe asset name in parallel
  useEffect(() => {
    const fetchAsset = async () => {
      setAssetLoading(true);
      try {
        const SPEC_FIELDS = [
          'name', 'spec_code', 'spec_name', 'asset_subtype', 'default_2d',
          'default_model_3d_url', 'default_3d_properties', 'render_geometry_type',
          'cesium_render_type', 'line_color', 'line_width', 'line_dash',
          'pipe_diameter_m', 'default_depth_m', 'pipe_3d_color', 'pipe_3d_opacity',
          'polygon_fill_color', 'polygon_stroke_color', 'polygon_fill_opacity', 'is_active',
        ];
        const assetPromise = newTypeApi
          ? newTypeApi.gisApi.getAsset(gisId)
          : isWaterSupply ? waterSupplyGisApi.getAsset(gisId) : drainageApi.getDrainageAsset(gisId);
        const frappePromise = newTypeApi
          ? newTypeApi.assetApi.list({
              filters: { gis_id: gisId },
              fields: ['name', 'asset_name', 'asset_code'],
              limit_page_length: 1,
            })
          : isWaterSupply
          ? waterSupplyAssetApi.list({
              filters: { gis_id: gisId },
              fields: ['name', 'asset_name', 'asset_code'],
              limit_page_length: 1,
            })
          : drainageAssetApi.list({
              filters: { gis_id: gisId },
              fields: ['name', 'asset_name', 'asset_code'],
              limit_page_length: 1,
            });
        const directoriesPromise = newTypeApi
          ? newTypeApi.gisApi.getDirectories().catch(() => [])
          : isWaterSupply ? waterSupplyDirectoryApi.list().catch(() => []) : drainageApi.getDirectories().catch(() => []);
        const specsPromise = newTypeApi
          ? newTypeApi.specApi.list({ fields: SPEC_FIELDS, limit_page_length: 0 }).catch(() => [])
          : isWaterSupply
          ? waterSupplyAssetSpecApi.list({ fields: SPEC_FIELDS, limit_page_length: 0 }).catch(() => [])
          : drainageApi.getAssetSpecs().catch(() => []);

        const [gisRes, frappeAssets, projs, rds, regs, dirs, specList, mgmtUnits, catchmentZones, subzones, execUnits] = await Promise.all([
          assetPromise,
          frappePromise,
          drainageApi.getProjects().catch(() => []),
          drainageApi.getRoads().catch(() => []),
          drainageApi.getRegions().catch(() => []),
          directoriesPromise,
          specsPromise,
          drainageApi.getManagementUnits().catch(() => []),
          drainageApi.getCatchmentZones().catch(() => []),
          drainageApi.getDrainageSubzones().catch(() => []),
          drainageApi.getExecutionUnits().catch(() => []),
        ]);

        setLookupProjects(projs);
        setLookupRoads(rds);
        setLookupRegions(regs);
        setLookupDirectories(dirs);
        setLookupSpecs(specList);
        setLookupMgmtUnits(mgmtUnits);
        setLookupCatchmentZones(catchmentZones);
        setLookupDrainageSubzones(subzones);
        setLookupExecutionUnits(execUnits);

        const fields = gisRes.fields;
        if (fields) {
          setFieldsData(fields);
          const nameField = fields.find((f: any) => f.name === 'Name' || f.label === 'Tên');
          if (nameField) setAssetName(nameField.value || '');
        }
        if (gisRes.geometry) setAssetGeometry(gisRes.geometry);
        if (gisRes.object3D) setAssetObject3D(gisRes.object3D);

        if (frappeAssets.length > 0) {
          setFrappeAssetName(frappeAssets[0].name || '');
        }
      } catch (err: any) {
        setAssetError(`Không thể tải dữ liệu tài sản ${config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase()}.`);
        console.error('Failed to fetch asset details', err);
      } finally {
        setAssetLoading(false);
      }
    };
    if (gisId) fetchAsset();
  }, [gisId, config]);

  // Fetch inspections (filter by Frappe asset name via child table)
  const fetchInspections = useCallback(async () => {
    if (isWaterSupply) return;
    setInspLoading(true);
    try {
      const filters: any = frappeAssetName
        ? [['Underground Inspection Asset', 'asset', '=', frappeAssetName]]
        : [];
      const result = await undergroundInspectionApi.list({
        filters,
        fields: [
          'name',
          'inspection_code',
          'inspection_date',
          'inspection_type',
          'condition_level',
          'inspector_name',
          'urgency_level',
          'recommended_action',
        ],
        order_by: 'inspection_date desc',
        limit_page_length: 100,
      });
      setInspections(result);
    } catch (err) {
      console.error('Failed to fetch inspections', err);
    } finally {
      setInspLoading(false);
    }
  }, [frappeAssetName, isWaterSupply]);

  // Fetch incidents (filter by Frappe asset name via child table)
  const fetchIncidents = useCallback(async () => {
    if (isWaterSupply) return;
    setIncLoading(true);
    try {
      const filters: any = frappeAssetName
        ? [['Underground Incident Asset', 'asset', '=', frappeAssetName]]
        : [];
      const result = await undergroundIncidentApi.list({
        filters,
        fields: [
          'name',
          'incident_code',
          'incident_datetime',
          'incident_type',
          'incident_level',
          'status',
          'reporter_name',
          'assigned_unit',
        ],
        order_by: 'incident_datetime desc',
        limit_page_length: 100,
      });
      setIncidents(result);
    } catch (err) {
      console.error('Failed to fetch incidents', err);
    } finally {
      setIncLoading(false);
    }
  }, [frappeAssetName, isWaterSupply]);

  // Chỉ số tab "Lịch sử thay đổi" — nằm cuối, khác nhau giữa cấp nước (2 tab) và các loại còn lại (4 tab)
  const historyTabIndex = isWaterSupply ? 1 : 3;

  // Fetch lịch sử thay đổi (audit trail) — dựa trên docname Frappe thật (frappeAssetName), không
  // phải gis_id.
  const fetchChangeHistory = useCallback(async () => {
    if (!frappeAssetName) return;
    setHistoryLoading(true);
    try {
      const result = await undergroundApi.getChangeHistory('Underground Asset', frappeAssetName);
      setChangeHistory(result.map((r) => ({
        datetime: r.datetime,
        by: r.by,
        note: formatChangeHistoryNote('Underground Asset', r.changes),
      })));
    } catch (err) {
      console.error('Failed to fetch change history', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [frappeAssetName]);

  // Lazy-load tab data when switching tabs
  useEffect(() => {
    if (tabValue === 1 && inspections.length === 0 && inspLoading) {
      fetchInspections();
    }
    if (tabValue === 2 && incidents.length === 0 && incLoading) {
      fetchIncidents();
    }
    if (tabValue === historyTabIndex && changeHistory.length === 0 && historyLoading && frappeAssetName) {
      fetchChangeHistory();
    }
  }, [tabValue, fetchInspections, fetchIncidents, fetchChangeHistory, inspections.length, incidents.length, changeHistory.length, inspLoading, incLoading, historyLoading, historyTabIndex, frappeAssetName]);

  // Canonical key dùng để loại trùng các field có cùng semantic (IDPROJECT vs PROJECTID, v.v.)
  const FIELD_CANONICAL_KEY: Record<string, string> = {
    PROJECTID: 'project', IDPROJECT: 'project',
    ROADID: 'road', IDROAD: 'road',
    AREA_CODE: 'area', IDAREA: 'area',
    IDDIRECTORY: 'directory',
    SPEC_ID: 'spec', IDSPEC: 'spec',
    MANAGEMENT_UNITS_ID: 'mgmt_units', MANAGEMENTUNITSID: 'mgmt_units', DONVIQUANLY: 'mgmt_units',
    EXECUTION_UNITS_ID: 'exec_units', EXECUTIONUNITSID: 'exec_units', DONVIVANHANH: 'exec_units',
    CATCHMENT_ZONE: 'catchment_zone', CATCHMENTZONE: 'catchment_zone',
    DRAINAGE_SUBZONE: 'drainage_subzone', DRAINAGESUBZONE: 'drainage_subzone',
  };

  const deduplicatedFields = useMemo(() => {
    const seen = new Set<string>();
    return fieldsData.filter((field: any) => {
      const key = (field.name ?? '').toUpperCase();
      const canonical = FIELD_CANONICAL_KEY[key] ?? `_${key}`;
      if (seen.has(canonical)) return false;
      seen.add(canonical);
      return true;
    });
  }, [fieldsData]);

  // Resolve raw GIS IDs → human-readable display names using lookup tables.
  // Handles both base field names (camelCase/snake_case) and GIS code names (UPPERCASE).
  const resolveFieldValue = (field: any): string => {
    const raw = field.value;
    if (raw === null || raw === undefined || raw === '') return '—';
    const key = (field.name ?? '').toUpperCase();
    switch (key) {
      case 'PROJECTID':
      case 'IDPROJECT':
        return lookupProjects.find((p: any) => p.id === raw)?.name || raw;
      case 'ROADID':
      case 'IDROAD':
        return lookupRoads.find((r: any) => r.id === raw)?.name || raw;
      case 'AREA_CODE':
      case 'IDAREA':
        return lookupRegions.find((r: any) => r.id === raw)?.name || raw;
      case 'IDDIRECTORY':
        return lookupDirectories.find((d: any) => d.id === raw)?.name || raw;
      case 'SPEC_ID':
      case 'IDSPEC': {
        const spec = lookupSpecs.find((s: any) => s.name === raw);
        return spec ? (spec.spec_name || spec.spec_code || raw) : raw;
      }
      case 'MANAGEMENT_UNITS_ID':
      case 'MANAGEMENTUNITSID':
      case 'DONVIQUANLY':
        return lookupMgmtUnits.find((u: any) => u.id === raw)?.name || raw;
      case 'EXECUTION_UNITS_ID':
      case 'EXECUTIONUNITSID':
      case 'DONVIVANHANH':
        return lookupExecutionUnits.find((u: any) => u.id === raw)?.name || raw;
      case 'CATCHMENT_ZONE':
      case 'CATCHMENTZONE':
        return lookupCatchmentZones.find((c: any) => c.id === raw)?.name || raw;
      case 'DRAINAGE_SUBZONE':
      case 'DRAINAGESUBZONE':
        return lookupDrainageSubzones.find((s: any) => s.id === raw)?.name || raw;
      default:
        return String(raw);
    }
  };

  // Tra spec của tài sản (qua field SPEC_ID/IDSPEC) để lấy model 3D mặc định + icon 2D mặc định
  const assetSpec = useMemo(() => {
    const specField = fieldsData.find((f: any) => {
      const key = (f.name ?? '').toUpperCase();
      return key === 'SPEC_ID' || key === 'IDSPEC';
    });
    if (!specField?.value) return null;
    return lookupSpecs.find((s: any) => s.name === specField.value) || null;
  }, [fieldsData, lookupSpecs]);

  const assetModel3D = useMemo(() => {
    const modelUrl = assetObject3D?.model_3d_file || assetSpec?.default_model_3d_url;
    if (!modelUrl) return undefined;
    let extra: any = {};
    try {
      extra = typeof assetSpec?.default_3d_properties === 'string'
        ? JSON.parse(assetSpec.default_3d_properties)
        : (assetSpec?.default_3d_properties || {});
    } catch { /* keep defaults */ }
    return {
      modelUrl,
      bearing: assetObject3D?.bearing ?? extra.bearing ?? 0,
      scale: assetObject3D?.scale ?? extra.scale ?? 1,
      elevation: assetObject3D?.elevation ?? extra.elevation ?? 0,
    };
  }, [assetObject3D, assetSpec]);

  const renderSkeletonRows = (cols: number) =>
    Array.from({ length: 5 }).map((_, i) => (
      <TableRow key={i}>
        {Array.from({ length: cols }).map((_, j) => (
          <TableCell key={j}><Skeleton variant="text" /></TableCell>
        ))}
      </TableRow>
    ));

  const showMap = isWaterSupply || tabValue === 0;

  return (
    <Box p={3}>
      {assetError && <Alert severity="error" sx={{ mb: 2 }}>{assetError}</Alert>}

      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          gap: 2.5,
          alignItems: 'flex-start',
          minHeight: 'calc(100vh - 120px)',
        }}
      >
        {/* Left column: Information and tabs */}
        <Box
          sx={{
            width: showMap ? { xs: '100%', lg: '40%' } : '100%',
            minWidth: showMap ? { lg: 380 } : 0,
            maxWidth: showMap ? { lg: 540 } : 'none',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: 0,
          }}
        >
          <Card
            elevation={0}
            sx={{
              borderRadius: 2,
              border: '1px solid',
              borderColor: 'divider',
              borderLeft: `4px solid ${
                config.type === 'WATER_SUPPLY' ? '#1e88e5'
                : config.type === 'ELECTRIC_CABLE' ? '#f9a825'
                : config.type === 'TELECOM_CABLE' ? '#8e24aa'
                : '#2e7d32'
              }`,
              boxShadow: '0 1px 4px rgba(15, 23, 42, 0.05)',
              overflow: 'visible',
              width: '100%',
            }}
          >
            {/* Header */}
            <Box
              sx={{
                px: 2.5,
                pt: 2,
                pb: 1.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <IconButton size="small" onClick={() => router.push(basePath)} sx={{ mr: 0.5 }}>
                  <i className="ri-arrow-left-line" />
                </IconButton>
                <Box>
                  <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                    {assetName || `Chi tiết tài sản ${config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase()}`}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<i className="ri-edit-line" />}
                  onClick={() => router.push(`${basePath}/edit/${gisId}`)}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Chỉnh sửa
                </Button>
                <Button
                  variant="outlined"
                  size="small"
                  color="error"
                  startIcon={<i className="ri-delete-bin-line" />}
                  onClick={() => setDeleteOpen(true)}
                  sx={{ textTransform: 'none', fontWeight: 600 }}
                >
                  Xóa
                </Button>
              </Box>
            </Box>

            <Divider />

            {/* Tabs Header */}
            {!isWaterSupply ? (
              <>
                <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ px: 2, pt: 1 }}>
                  <Tab label="Thông tin tài sản" />
                  <Tab label="Lịch sử kiểm tra" />
                  <Tab label="Lịch sử sự cố" />
                  <Tab label="Lịch sử thay đổi" />
                </Tabs>
                <Divider />
              </>
            ) : (
              <>
                <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ px: 2, pt: 1 }}>
                  <Tab label="Thông tin tài sản cấp nước" />
                  <Tab label="Lịch sử thay đổi" />
                </Tabs>
                <Divider />
              </>
            )}

            <CardContent>
              <TabPanel value={tabValue} index={0}>
                {assetLoading ? (
                  <Grid container spacing={2}>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <Grid item xs={12} sm={6} key={i}>
                        <Skeleton variant="text" width="40%" />
                        <Skeleton variant="text" width="70%" />
                      </Grid>
                    ))}
                  </Grid>
                ) : fieldsData.length === 0 ? (
                  <Typography color="text.secondary" fontStyle="italic">Không có dữ liệu thuộc tính.</Typography>
                ) : (
                  <Grid container spacing={3}>
                    {deduplicatedFields
                      .filter((field: any) => {
                        const hideKeys: string[] = [];
                        const name = (field.name || '').toLowerCase();
                        const code = (field.code || '').toLowerCase();
                        return !hideKeys.includes(name) && !hideKeys.includes(code);
                      })
                      .map((field: any, index: number) => {
                        const val = resolveFieldValue(field);
                        const isLongTextOrImage = field.type === 'text' || field.type === 'image';
                        return (
                          <DetailField
                            key={index}
                            fullWidth={isLongTextOrImage}
                            xs={12}
                            sm={6}
                            md={6}
                            label={field.label}
                            value={
                              field.type === 'image' ? (
                                field.value ? (
                                  <img src={field.value} alt={field.label} style={{ maxHeight: 200, maxWidth: '100%', borderRadius: 4, objectFit: 'contain' }} />
                                ) : undefined
                              ) : (val && val !== '—' ? val : undefined)
                            }
                          />
                        );
                      })}
                  </Grid>
                )}
              </TabPanel>

          {!isWaterSupply && (
          <TabPanel value={tabValue} index={1}>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Mã phiếu</strong></TableCell>
                    <TableCell><strong>Ngày KT</strong></TableCell>
                    <TableCell><strong>Loại KT</strong></TableCell>
                    <TableCell><strong>Người KT</strong></TableCell>
                    <TableCell align="center"><strong>Tình trạng</strong></TableCell>
                    <TableCell align="center"><strong>Mức khẩn</strong></TableCell>
                    <TableCell><strong>Đề xuất</strong></TableCell>
                    <TableCell align="center"><strong>Thao tác</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {inspLoading ? renderSkeletonRows(8) : inspections.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                        Chưa có lịch sử kiểm tra nào.
                      </TableCell>
                    </TableRow>
                  ) : inspections.map(row => (
                    <TableRow key={row.name || row.inspection_code} hover>
                      <TableCell sx={{ py: 0.75, maxWidth: 90 }}>
                        <Tooltip title={row.inspection_code || ''} placement="top">
                          <Typography variant='body2' fontWeight={600} color='primary.main' noWrap sx={{ maxWidth: 88, overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.inspection_code}</Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell>{row.inspection_date ? formatDateVN(row.inspection_date) : '—'}</TableCell>
                      <TableCell>{row.inspection_type ? getOptionLabel(DRAIN_INSPECTION_TYPE_OPTIONS, row.inspection_type) : '—'}</TableCell>
                      <TableCell>{row.inspector_name || '—'}</TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === row.condition_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
                        })()}
                      </TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = URGENCY_LEVEL_OPTIONS.find(o => o.value === row.urgency_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : (row.urgency_level || '—');
                        })()}
                      </TableCell>
                      <TableCell>{row.recommended_action || '—'}</TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="primary" onClick={() => router.push('/inspections/' + encodeURIComponent(row.name || ''))}>
                          <i className="ri-eye-line" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
          )}

          {!isWaterSupply && (
          <TabPanel value={tabValue} index={2}>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'action.hover' }}>
                    <TableCell><strong>Mã SC</strong></TableCell>
                    <TableCell><strong>Thời gian</strong></TableCell>
                    <TableCell><strong>Loại SC</strong></TableCell>
                    <TableCell align="center"><strong>Mức độ</strong></TableCell>
                    <TableCell align="center"><strong>Trạng thái</strong></TableCell>
                    <TableCell><strong>Người báo</strong></TableCell>
                    <TableCell align="center"><strong>Thao tác</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {incLoading ? renderSkeletonRows(7) : incidents.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                        Chưa có sự cố nào được ghi nhận.
                      </TableCell>
                    </TableRow>
                  ) : incidents.map(row => (
                    <TableRow key={row.name || row.incident_code} hover>
                      <TableCell sx={{ py: 0.75, maxWidth: 90 }}>
                        <Tooltip title={row.incident_code || ''} placement="top">
                          <Typography variant='body2' fontWeight={600} color='primary.main' noWrap sx={{ maxWidth: 88, overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.incident_code}</Typography>
                        </Tooltip>
                      </TableCell>
                      <TableCell>{row.incident_datetime ? formatDateTimeVN(row.incident_datetime) : '—'}</TableCell>
                      <TableCell>{row.incident_type ? getOptionLabel(DRAIN_INCIDENT_TYPE_OPTIONS, row.incident_type) : '—'}</TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = DRAIN_INCIDENT_LEVEL_OPTIONS.find(o => o.value === row.incident_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : (row.incident_level || '—');
                        })()}
                      </TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === row.status);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : (row.status || '—');
                        })()}
                      </TableCell>
                      <TableCell>{row.reporter_name || '—'}</TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="primary" onClick={() => router.push('/incidents/' + encodeURIComponent(row.name || ''))}>
                          <i className="ri-eye-line" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
          )}

          <TabPanel value={tabValue} index={historyTabIndex}>
            <DetailTimeline
              events={changeHistory}
              loading={historyLoading}
              emptyText="Chưa có thay đổi nào được ghi nhận."
            />
          </TabPanel>
        </CardContent>
      </Card>
    </Box>

    {/* Right column: Map view */}
    {showMap && (
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          width: { xs: '100%', lg: 'auto' },
          position: { lg: 'sticky' },
          top: { lg: 16 },
          borderRadius: 2,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: '0 1px 4px rgba(15, 23, 42, 0.05)',
          minHeight: 600,
          height: { xs: 600, lg: 'calc(100vh - 120px)' },
          alignSelf: { lg: 'stretch' },
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {assetGeometry ? (
          <AssetViewMap3D
            assets={[{
              geometry: assetGeometry,
              asset_name: assetName,
              image2D: assetSpec?.default_2d,
              model3D: assetModel3D,
            }]}
            height="100%"
          />
        ) : (
          <Box display="flex" alignItems="center" justifyContent="center" height="100%" bgcolor="action.hover" p={3}>
            <Typography color="text.secondary">Không có dữ liệu bản đồ cho tài sản này</Typography>
          </Box>
        )}
      </Box>
    )}
  </Box>

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa tài sản này? Thao tác này không thể hoàn tác.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Đang xóa...' : 'Xóa'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
