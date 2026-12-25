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
import DynamicForm from '@/components/DynamicForm';
import { api } from '@/lib/services/api';
import { inspectionApi, incidentApi, treeMappingApi } from '@/lib/services/greenTreeApi';
import {
  INSPECTION_TYPE_OPTIONS,
  SAFETY_LEVEL_OPTIONS,
  RECOMMENDED_ACTION_OPTIONS,
  INCIDENT_TYPE_OPTIONS,
  INCIDENT_LEVEL_OPTIONS,
  INCIDENT_STATUS_OPTIONS,
  getOptionLabel,
} from '@/utils/streetlightOptions';
import type { StreetlightInspection, StreetlightIncident } from '@/models';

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

export default function StreetlightDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const streetlightId = params.id as string;

  const [tabValue, setTabValue] = useState(0);

  // Tab 1 - Streetlight info
  const [fieldsData, setFieldsData] = useState<any[]>([]);
  const [streetlightGeometry, setStreetlightGeometry] = useState<any>(null);
  const [streetlightObject3D, setStreetlightObject3D] = useState<any>(null);
  const [streetlightName, setStreetlightName] = useState<string>('');
  const [streetlightLoading, setStreetlightLoading] = useState(true);
  const [streetlightError, setStreetlightError] = useState('');

  // Tab 2 - Inspections
  const [inspections, setInspections] = useState<StreetlightInspection[]>([]);
  const [inspLoading, setInspLoading] = useState(true);

  // Tab 3 - Incidents
  const [incidents, setIncidents] = useState<StreetlightIncident[]>([]);
  const [incLoading, setIncLoading] = useState(true);

  // Fetch streetlight details
  useEffect(() => {
    const fetchStreetlight = async () => {
      setStreetlightLoading(true);
      try {
        const res = await api.getTree(streetlightId);
        const fields = res.fields;
        if (fields) {
          setFieldsData(fields);
          const nameField = fields.find((f: any) => f.name === 'Name' || f.label === 'Tên');
          if (nameField) setStreetlightName(nameField.value || '');
        }
        if (res.geometry) setStreetlightGeometry(res.geometry);
        if (res.object3D) setStreetlightObject3D(res.object3D);
      } catch (err: any) {
        setStreetlightError('Không thể tải dữ liệu đèn đường.');
        console.error('Failed to fetch streetlight details', err);
      } finally {
        setStreetlightLoading(false);
      }
    };
    if (streetlightId) fetchStreetlight();
  }, [streetlightId]);

  // Fetch inspections
  const fetchInspections = useCallback(async () => {
    setInspLoading(true);
    try {
      const result = await inspectionApi.list({
        filters: [['Streetlight Inspection Light', 'streetlight_asset', '=', streetlightId]],
        fields: [
          'name',
          'inspection_code',
          'inspection_date',
          'inspection_type',
          'safety_level',
          'inspector_name',
          'inspector_name.last_name',
          'inspector_name.middle_name',
          'inspector_name.first_name',
          'recommended_action',
        ],
        order_by: 'inspection_date desc',
        limit_page_length: 100,
      });
      setInspections(result as StreetlightInspection[]);
    } catch (err) {
      console.error('Failed to fetch inspections', err);
    } finally {
      setInspLoading(false);
    }
  }, [streetlightId]);

  // Fetch incidents
  const fetchIncidents = useCallback(async () => {
    setIncLoading(true);
    try {
      const result = await incidentApi.list({
        filters: [['Streetlight Incident Light', 'streetlight_asset', '=', streetlightId]],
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
      setIncidents(result as StreetlightIncident[]);
    } catch (err) {
      console.error('Failed to fetch incidents', err);
    } finally {
      setIncLoading(false);
    }
  }, [streetlightId]);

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
        <IconButton size="small" onClick={() => router.push('/streetlight_management')}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Breadcrumbs>
          <Link sx={{ cursor: 'pointer' }} color="inherit" onClick={() => router.push('/streetlight_management')}>
            Quản lý đèn đường
          </Link>
          <Typography color="text.primary">Chi tiết đèn {streetlightName ? `— ${streetlightName}` : ''}</Typography>
        </Breadcrumbs>
      </Box>

      {streetlightError && <Alert severity="error" sx={{ mb: 2 }}>{streetlightError}</Alert>}

      {/* Tabs */}
      <Card>
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} sx={{ px: 2, pt: 1 }}>
          <Tab label="Thông tin đèn đường" />
          <Tab label="Lịch sử kiểm tra" />
          <Tab label="Lịch sử sự cố" />
        </Tabs>
        <Divider />
        <CardContent>
          {/* ====== TAB 1: Thông tin đèn đường ====== */}
          <TabPanel value={tabValue} index={0}>
            {streetlightLoading ? (
              <Grid container spacing={2}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <Grid item xs={12} sm={6} key={i}>
                    <Skeleton variant="text" width="40%" />
                    <Skeleton variant="text" width="70%" />
                  </Grid>
                ))}
              </Grid>
            ) : (
              <DynamicForm
                onSubmit={() => undefined}
                initialValues={fieldsData}
                initialObject3D={streetlightObject3D}
                initialGeometry={streetlightGeometry?.coordinates ? {
                  type: streetlightGeometry.type || 'Point',
                  coordinates: streetlightGeometry.coordinates,
                } : undefined}
                options={{
                  projects: [],
                  roads: [],
                  regions: [],
                  directories: [],
                  species: [],
                  managementUnits: [],
                  executionUnits: [],
                }}
                readOnly
                variant="dialog"
              />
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
                    <TableRow key={(row as any).name || (row as any).inspection_code} hover>
                      <TableCell>{(row as any).inspection_code}</TableCell>
                      <TableCell>{(row as any).inspection_date ? new Date((row as any).inspection_date).toLocaleDateString('vi-VN') : '—'}</TableCell>
                      <TableCell>{(row as any).inspection_type ? getOptionLabel(INSPECTION_TYPE_OPTIONS, (row as any).inspection_type) : '—'}</TableCell>
                      <TableCell>
                        {[(row as any).last_name, (row as any).middle_name, (row as any).first_name].filter(Boolean).join(' ') || (row as any).inspector_name || '—'}
                      </TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = SAFETY_LEVEL_OPTIONS.find(o => o.value === (row as any).safety_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
                        })()}
                      </TableCell>
                      <TableCell>{(row as any).recommended_action ? getOptionLabel(RECOMMENDED_ACTION_OPTIONS, (row as any).recommended_action) : '—'}</TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="primary" onClick={() => router.push('/inspections/' + encodeURIComponent((row as any).name || ''))}>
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
                    <TableRow key={(row as any).name || (row as any).incident_code} hover>
                      <TableCell>{(row as any).incident_code}</TableCell>
                      <TableCell>{(row as any).incident_datetime ? new Date((row as any).incident_datetime).toLocaleString('vi-VN') : '—'}</TableCell>
                      <TableCell>{(row as any).incident_type ? getOptionLabel(INCIDENT_TYPE_OPTIONS, (row as any).incident_type) : '—'}</TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = INCIDENT_LEVEL_OPTIONS.find(o => o.value === (row as any).incident_level);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
                        })()}
                      </TableCell>
                      <TableCell align="center">
                        {(() => {
                          const opt = INCIDENT_STATUS_OPTIONS.find(o => o.value === (row as any).status);
                          return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : '—';
                        })()}
                      </TableCell>
                      <TableCell>{(row as any).reporter_name || '—'}</TableCell>
                      <TableCell align="center">
                        <IconButton size="small" color="primary" onClick={() => router.push('/incidents/' + encodeURIComponent((row as any).name || ''))}>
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
