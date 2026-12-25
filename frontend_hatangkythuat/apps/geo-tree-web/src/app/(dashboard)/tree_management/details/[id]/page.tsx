'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link';
import IconButton from '@mui/material/IconButton';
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
import { api } from '@/lib/services/api';
import { inspectionApi, incidentApi, treeMappingApi, categoryApi } from '@/lib/services/greenTreeApi';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';
import {
  INSPECTION_TYPE_OPTIONS,
  SAFETY_LEVEL_OPTIONS,
  RECOMMENDED_ACTION_OPTIONS,
  INCIDENT_TYPE_OPTIONS,
  INCIDENT_LEVEL_OPTIONS,
  INCIDENT_STATUS_OPTIONS,
  getOptionLabel,
} from '@/utils/greenTreeOptions';
import type { GreenTreeInspection, GreenTreeIncident } from '@/models/greenTree';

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

export default function TreeDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const treeId = params.id as string;

  const [tabValue, setTabValue] = useState(0);

  // Tab 1 - Tree info
  const [fieldsData, setFieldsData] = useState<any[]>([]);
  const [treeGeometry, setTreeGeometry] = useState<any>(null);
  const [treeObject3D, setTreeObject3D] = useState<any>(null);
  const [treeName, setTreeName] = useState<string>('');
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeError, setTreeError] = useState('');

  // Tab 2 - Inspections
  const [inspections, setInspections] = useState<GreenTreeInspection[]>([]);
  const [inspLoading, setInspLoading] = useState(true);

  // Tab 3 - Incidents
  const [incidents, setIncidents] = useState<GreenTreeIncident[]>([]);
  const [incLoading, setIncLoading] = useState(true);

  // Fetch tree details
  useEffect(() => {
    const fetchTree = async () => {
      setTreeLoading(true);
      try {
        const res = await api.getTree(treeId);
        const fields = res.fields;
        console.log(fields);
        if (fields) {
          // --- Extract codes from base fields (prefer) or matching listProperty ---
          const projectCode =
            fields.find((f: any) => f.name === 'projectId' && f.value)?.value ||
            fields.find((f: any) => f.name === 'IDPROJECT' && f.value)?.value || null;
          const routeCode =
            fields.find((f: any) => f.name === 'roadId' && f.value)?.value ||
            fields.find((f: any) => f.name === 'IDROAD' && f.value)?.value || null;
          const areaCode =
            fields.find((f: any) => f.name === 'area_code' && f.value)?.value ||
            fields.find((f: any) => f.name === 'IDAREA' && f.value)?.value || null;
          const directoryId =
            fields.find((f: any) => f.name === 'idDirectory' && f.value)?.value ||
            fields.find((f: any) => f.name === 'IDDIRECTORY' && f.value)?.value || null;
          const executionUnitId =
            fields.find((f: any) => f.name === 'EXECUTIONUNITSID' && f.value)?.value || null;
          const managementUnitId =
            fields.find((f: any) => f.name === 'MANAGEMENTUNITSID' && f.value)?.value || null;

          // --- Parallel lookups for all display names ---
          const [projResult, routeResult, areaResult, dirsResult, execUnitsResult, mgmtUnitsResult] =
            await Promise.allSettled([
              projectCode ? appgeoProjectApi.get(projectCode).catch(() => null) : Promise.resolve(null),
              routeCode
                ? categoryApi.list('Route', { filters: { name: routeCode }, fields: ['name', 'route_name'], limit_page_length: 1 })
                : Promise.resolve([]),
              areaCode
                ? categoryApi.list('Area', { filters: { name: areaCode }, fields: ['name', 'area_name'], limit_page_length: 1 })
                : Promise.resolve([]),
              directoryId ? api.getDirectories().catch(() => []) : Promise.resolve([]),
              executionUnitId ? api.getExecutionUnits().catch(() => []) : Promise.resolve([]),
              managementUnitId ? api.getManagementUnits().catch(() => []) : Promise.resolve([]),
            ]);

          const resolvedProject =
            projResult.status === 'fulfilled' && projResult.value
              ? (projResult.value.project_name || projectCode)
              : projectCode;
          const resolvedRoute =
            routeResult.status === 'fulfilled' && Array.isArray(routeResult.value) && routeResult.value.length > 0
              ? (routeResult.value[0].route_name || routeCode)
              : routeCode;
          const resolvedArea =
            areaResult.status === 'fulfilled' && Array.isArray(areaResult.value) && areaResult.value.length > 0
              ? (areaResult.value[0].area_name || areaCode)
              : areaCode;
          const resolvedDirectory = (() => {
            if (dirsResult.status !== 'fulfilled' || !directoryId) return directoryId;
            const dirs = dirsResult.value as any[];
            const match = dirs.find((d: any) => d.id === directoryId);
            return match?.name || directoryId;
          })();
          const resolvedExecutionUnit = (() => {
            if (execUnitsResult.status !== 'fulfilled' || !executionUnitId) return executionUnitId;
            const units = execUnitsResult.value as any[];
            const match = units.find((u: any) => u.id === executionUnitId);
            return match?.name || executionUnitId;
          })();
          const resolvedManagementUnit = (() => {
            if (mgmtUnitsResult.status !== 'fulfilled' || !managementUnitId) return managementUnitId;
            const units = mgmtUnitsResult.value as any[];
            const match = units.find((u: any) => u.id === managementUnitId);
            return match?.name || managementUnitId;
          })();

          // Deduplicate: remove listProperty fields whose base counterpart already exists
          const DUPE_NAMES = new Set(['IDPROJECT', 'IDROAD', 'IDREGION', 'IDAREA', 'IDDIRECTORY']);

          const cleanFields = fields
            .filter((f: any) => {
              if (DUPE_NAMES.has(f.name)) return false;          // remove duplicates
              if (f.name === 'projectId' && !f.value) return false;
              if (f.name === 'roadId' && !f.value) return false;
              if (f.name === 'area_code' && !f.value) return false;
              if (f.name === 'idDirectory' && !f.value) return false;
              return true;
            })
            .map((f: any) => {
              if (f.name === 'projectId' && resolvedProject) return { ...f, value: resolvedProject };
              if (f.name === 'roadId' && resolvedRoute) return { ...f, value: resolvedRoute };
              if (f.name === 'area_code' && resolvedArea) return { ...f, value: resolvedArea };
              if (f.name === 'idDirectory' && resolvedDirectory) return { ...f, value: resolvedDirectory };
              if (f.name === 'EXECUTIONUNITSID' && resolvedExecutionUnit) return { ...f, value: resolvedExecutionUnit };
              if (f.name === 'MANAGEMENTUNITSID' && resolvedManagementUnit) return { ...f, value: resolvedManagementUnit };
              return f;
            });

          setFieldsData(cleanFields);
          const nameField = cleanFields.find((f: any) => f.name === 'Name' || f.label === 'Tên');
          if (nameField) setTreeName(nameField.value || '');
        }
        if (res.geometry) setTreeGeometry(res.geometry);
        if (res.object3D) setTreeObject3D(res.object3D);
      } catch (err: any) {
        setTreeError('Không thể tải dữ liệu cây.');
        console.error('Failed to fetch tree details', err);
      } finally {
        setTreeLoading(false);
      }
    };
    if (treeId) fetchTree();
  }, [treeId]);

  // Fetch inspections
  const fetchInspections = useCallback(async () => {
    setInspLoading(true);
    try {
      const treeMapping = await treeMappingApi.getByTreeId(treeId);
      if (!treeMapping?.name) { setInspLoading(false); return; }
      const result = await inspectionApi.list({
        filters: [['Green Tree Inspection Tree', 'tree_mapping', '=', treeMapping.name]],
        fields: [
          'name',
          'inspection_code',
          'inspection_date',
          'inspection_type',
          'safety_level',
          'inspector_name',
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
  }, [treeId]);

  // Fetch incidents
  const fetchIncidents = useCallback(async () => {
    setIncLoading(true);
    try {
      const treeMapping = await treeMappingApi.getByTreeId(treeId);
      if (!treeMapping?.name) { setIncLoading(false); return; }
      const result = await incidentApi.list({
        filters: [['Green Tree Incident Tree', 'tree_mapping', '=', treeMapping.name]],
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
  }, [treeId]);

  // Fetch tab data on tab change (lazy load)
  useEffect(() => {
    if (tabValue === 1 && inspections.length === 0 && inspLoading) {
      fetchInspections();
    }
    if (tabValue === 2 && incidents.length === 0 && incLoading) {
      fetchIncidents();
    }
  }, [tabValue, fetchInspections, fetchIncidents, inspections.length, incidents.length, inspLoading, incLoading]);

  const renderSkeletonRows = (cols: number) =>
    Array.from({ length: 5 }).map((_, i) => (
      <TableRow key={i}>
        {Array.from({ length: cols }).map((_, j) => (
          <TableCell key={j}><Skeleton variant="text" /></TableCell>
        ))}
      </TableRow>
    ));

  return (
    <Box p={3}>
      {/* Breadcrumbs */}
      <Box display="flex" alignItems="center" gap={1} mb={3}>
        <IconButton size="small" onClick={() => router.push('/tree_management')}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/tree_management')}>
            Quản lý cây xanh
          </Link>
          <Typography color="text.primary">Chi tiết cây {treeName ? `— ${treeName}` : ''}</Typography>
        </Breadcrumbs>
      </Box>

      {treeError && <Alert severity="error" sx={{ mb: 2 }}>{treeError}</Alert>}

      {/* Tabs */}
      <Card>
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ px: 2, pt: 1 }}>
          <Tab label="Thông tin cây xanh" />
          <Tab label="Lịch sử kiểm tra" />
          <Tab label="Lịch sử sự cố" />
        </Tabs>
        <Divider />
        <CardContent>
          {/* ====== TAB 1: Thông tin cây xanh ====== */}
          <TabPanel value={tabValue} index={0}>
            {treeLoading ? (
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
              <>
                <Grid container spacing={2}>
                  {fieldsData.map((field: any, index: number) => (
                    <Grid
                      item
                      xs={12}
                      sm={field.type === 'text' || field.type === 'image' ? 12 : 6}
                      md={field.type === 'text' || field.type === 'image' ? 12 : 4}
                      key={index}
                    >
                      <Typography variant="caption" color="text.secondary" display="block">
                        {field.label}
                      </Typography>
                      {field.type === 'image' ? (
                        field.value
                          ? <Box mt={0.5}><img src={field.value} alt={field.label} style={{ maxHeight: 200, maxWidth: '100%', borderRadius: 4, objectFit: 'contain' }} /></Box>
                          : <Typography variant="body2" color="text.disabled">—</Typography>
                      ) : field.type === 'text' ? (
                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>
                          {field.value || '—'}
                        </Typography>
                      ) : (
                        <Typography variant="body1">
                          {field.value !== null && field.value !== undefined && field.value !== '' ? String(field.value) : '—'}
                        </Typography>
                      )}
                    </Grid>
                  ))}
                </Grid>

                {/* Geometry info hidden intentionally */}

                {/* 3D object info */}
                {treeObject3D && (
                  <Box mt={2}>
                    <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                      Mô hình 3D
                    </Typography>
                    <Typography variant="body2">
                      URL: {treeObject3D.model_3d_file || treeObject3D.model_url || '—'}
                    </Typography>
                  </Box>
                )}
              </>
            )}
          </TabPanel>

          {/* ====== TAB 2: Lịch sử kiểm tra ====== */}
          <TabPanel value={tabValue} index={1}>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
                    <TableCell><strong>Mã phiếu</strong></TableCell>
                    <TableCell><strong>Ngày KT</strong></TableCell>
                    <TableCell><strong>Loại KT</strong></TableCell>
                    <TableCell><strong>Người KT</strong></TableCell>
                    <TableCell align="center"><strong>An toàn</strong></TableCell>
                    <TableCell><strong>Đề xuất</strong></TableCell>
                    <TableCell align="center"><strong>Thao tác</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {inspLoading ? renderSkeletonRows(7) : inspections.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                        Chưa có lịch sử kiểm tra nào.
                      </TableCell>
                    </TableRow>
                  ) : inspections.map(row => (
                    <TableRow key={row.name || row.inspection_code} hover>
                      <TableCell>{row.inspection_code}</TableCell>
                      <TableCell>{row.inspection_date ? new Date(row.inspection_date).toLocaleDateString('vi-VN') : '—'}</TableCell>
                      <TableCell>{row.inspection_type ? getOptionLabel(INSPECTION_TYPE_OPTIONS, row.inspection_type) : '—'}</TableCell>
                      <TableCell>
                        {[(row as any).last_name, (row as any).middle_name, (row as any).first_name].filter(Boolean).join(' ') || row.inspector_name || '—'}
                      </TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = SAFETY_LEVEL_OPTIONS.find(o => o.value === row.safety_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
                        })()}
                      </TableCell>
                      <TableCell>{row.recommended_action ? getOptionLabel(RECOMMENDED_ACTION_OPTIONS, row.recommended_action) : '—'}</TableCell>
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

          {/* ====== TAB 3: Lịch sử sự cố ====== */}
          <TabPanel value={tabValue} index={2}>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: 'grey.50' }}>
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
                      <TableCell>{row.incident_code}</TableCell>
                      <TableCell>{row.incident_datetime ? new Date(row.incident_datetime).toLocaleString('vi-VN') : '—'}</TableCell>
                      <TableCell>{row.incident_type ? getOptionLabel(INCIDENT_TYPE_OPTIONS, row.incident_type) : '—'}</TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = INCIDENT_LEVEL_OPTIONS.find(o => o.value === row.incident_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
                        })()}
                      </TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = INCIDENT_STATUS_OPTIONS.find(o => o.value === row.status);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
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
        </CardContent>
      </Card>
    </Box>
  );
}
