'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { useRouter } from 'next/navigation';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { CriticalIncidentTable } from '@/components/dashboard/CriticalIncidentTable';
import { DangerousTreeTable } from '@/components/dashboard/DangerousTreeTable';
import { DashboardFilterBar } from '@/components/dashboard/DashboardFilterBar';
import { OverdueWorkOrderTable } from '@/components/dashboard/OverdueWorkOrderTable';
import { dashboardApi } from '@/lib/services/dashboardApi';
import { api as streetlightApi } from '@/lib/services/api';
import { dashboardV2Api, type AggregateBucket } from '@/lib/services/dashboardV2Api';
import type {
  DashboardFilters,
  CriticalIncident,
  DangerousTree,
  DashboardOverview,
  DangerousTreeByArea,
  ExpiringPlan,
  IncidentTrend,
  OverdueWorkOrder,
  TreeStatusDistribution,
  UnitPerformance,
  WorkOrderStatusDistribution,
} from '@/lib/services/dashboardApi';

const CARD_SX = {
  height: '100%',
  borderRadius: '12px',
  border: '1px solid',
  borderColor: 'divider',
  boxShadow: '0 4px 18px rgba(0,0,0,0.03)',
  overflow: 'hidden',
};

const DONUT_COLORS = ['#00cfe8', '#28c76f', '#ff9f43', '#ea5455', '#7367f0', '#9e9e9e', '#5270f6', '#ff6b9b'];
const AREA_COLORS = ['#5270f6', '#00cfe8', '#28c76f', '#ff9f43', '#ea5455'];
const DEFAULT_MAP_CENTER: [number, number] = [
  Number(process.env.NEXT_PUBLIC_MAP_CENTER_LNG || 108.2068),
  Number(process.env.NEXT_PUBLIC_MAP_CENTER_LAT || 16.0471),
];

type AlertCategory = 'light' | 'incident' | 'work_order';

type AlertPoint = {
  id: string;
  lng: number;
  lat: number;
  title: string;
  subtitle?: string;
  severity: 'warning' | 'danger' | 'info';
  category: AlertCategory;
};

function normalizeKey(value?: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function pickMapCoordinates(item: any): [number, number] | null {
  const coordinates = item?.geometry?.coordinates;
  if (Array.isArray(coordinates)) {
    if (Number.isFinite(coordinates[0]) && Number.isFinite(coordinates[1])) return [Number(coordinates[0]), Number(coordinates[1])];
    const first = Array.isArray(coordinates[0]?.[0]) ? coordinates[0][0] : coordinates[0];
    if (Array.isArray(first) && Number.isFinite(first[0]) && Number.isFinite(first[1])) return [Number(first[0]), Number(first[1])];
  }

  const lng = Number(item?.longitude ?? item?.lng ?? item?.lon);
  const lat = Number(item?.latitude ?? item?.lat);
  if (Number.isFinite(lng) && Number.isFinite(lat)) return [lng, lat];

  return null;
}

function getMapArea(item: any): string {
  return normalizeKey(item?.area_code ?? item?.area ?? item?.raw?.area_code ?? item?.raw?.area);
}

function buildMapIndexes(mapLights: any[]) {
  const byKey = new Map<string, any>();
  const areaBuckets = new Map<string, Array<[number, number]>>();

  for (const light of mapLights) {
    const coordinates = pickMapCoordinates(light);
    if (!coordinates) continue;

    const keys = [
      light?.id,
      light?.name,
      light?.light_code,
      light?.tree_code,
      light?.nameObject,
      light?.treeMappingName,
      light?.raw?.name,
      light?.raw?.name1,
      light?.raw?.light_code,
      light?.raw?.tree_id,
    ];

    for (const key of keys) {
      const normalized = normalizeKey(key);
      if (normalized && !byKey.has(normalized)) byKey.set(normalized, light);
    }

    const area = getMapArea(light);
    if (area) areaBuckets.set(area, [...(areaBuckets.get(area) || []), coordinates]);
  }

  const areaCentroids = new Map<string, [number, number]>();
  for (const [area, coordinates] of areaBuckets.entries()) {
    const total = coordinates.reduce<[number, number]>((sum, coord) => [sum[0] + coord[0], sum[1] + coord[1]], [0, 0]);
    areaCentroids.set(area, [total[0] / coordinates.length, total[1] / coordinates.length]);
  }

  return { byKey, areaCentroids };
}

function findAlertCoordinates(keys: unknown[], area: unknown, indexes: ReturnType<typeof buildMapIndexes>): [number, number] | null {
  for (const key of keys) {
    const light = indexes.byKey.get(normalizeKey(key));
    const coordinates = pickMapCoordinates(light);
    if (coordinates) return coordinates;
  }

  return indexes.areaCentroids.get(normalizeKey(area)) || null;
}

function buildAlertPoints(
  tab: number,
  mapLights: any[],
  faultyLights: DangerousTree[],
  criticalIncidents: CriticalIncident[],
  overdueWorkOrders: OverdueWorkOrder[],
): AlertPoint[] {
  const indexes = buildMapIndexes(mapLights);

  if (tab === 0) {
    return faultyLights.flatMap((light, index) => {
      const coordinates = findAlertCoordinates([light.light_code, light.name, light.tree_code, light.tree_name], light.area, indexes);
      if (!coordinates) return [];
      return [{
        id: `light-${light.name || light.light_code || index}`,
        lng: coordinates[0],
        lat: coordinates[1],
        title: light.light_code || light.name || 'Đèn cần xử lý',
        subtitle: light.light_status || light.latest_safety_level || light.area,
        severity: light.light_status === 'Faulty' ? 'danger' : 'warning',
        category: 'light' as const,
      }];
    });
  }

  if (tab === 1) {
    return criticalIncidents.flatMap((incident, index) => {
      const coordinates = findAlertCoordinates([incident.tree_asset, incident.incident_code], incident.area, indexes);
      if (!coordinates) return [];
      return [{
        id: `incident-${incident.incident_code || index}`,
        lng: coordinates[0],
        lat: coordinates[1],
        title: incident.incident_code || 'Sự cố nghiêm trọng',
        subtitle: incident.incident_type || incident.incident_level || incident.area,
        severity: incident.incident_level === 'Critical' || incident.incident_level === 'Khẩn cấp' ? 'danger' : 'warning',
        category: 'incident' as const,
      }];
    });
  }

  return overdueWorkOrders.flatMap((workOrder, index) => {
    const coordinates = findAlertCoordinates([workOrder.work_order_code], workOrder.area, indexes);
    if (!coordinates) return [];
    return [{
      id: `work-order-${workOrder.work_order_code || index}`,
      lng: coordinates[0],
      lat: coordinates[1],
      title: workOrder.work_order_code || 'Phiếu quá hạn',
      subtitle: `${workOrder.overdue_days || 0} ngày quá hạn`,
      severity: 'danger' as const,
      category: 'work_order' as const,
    }];
  });
}

const LABEL_VI: Record<string, string> = {
  Active: 'Đang hoạt động',
  Inactive: 'Không hoạt động',
  Faulty: 'Hư hỏng',
  'Needs Repair': 'Cần xử lý',
  'Under Maintenance': 'Đang sửa chữa',
  Decommissioned: 'Ngừng sử dụng',
  Replaced: 'Đã thay thế',
  New: 'Mới tạo',
  Assigned: 'Đã tiếp nhận',
  Accepted: 'Đã tiếp nhận',
  'In Progress': 'Đang thực hiện',
  'Completed Pending Acceptance': 'Chờ nghiệm thu',
  'Accepted Completed': 'Đã nghiệm thu',
  Failed: 'Không đạt',
  Closed: 'Đóng phiếu',
  'Chưa xử lý': 'Chưa xử lý',
  'Đang thực hiện': 'Đang thực hiện',
  'Chờ nghiệm thu': 'Chờ nghiệm thu',
  'Đã nghiệm thu đạt': 'Đã nghiệm thu',
  'Nghiệm thu không đạt': 'Nghiệm thu không đạt',
};

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function getDefaultFilters(): DashboardFilters {
  const now = new Date();
  const to = formatDateInput(now);
  const from = new Date(now);
  from.setDate(from.getDate() - 29);
  return { from_date: formatDateInput(from), to_date: to };
}

function compactNumber(value?: number | null): string {
  return typeof value === 'number' ? value.toLocaleString('vi-VN') : '—';
}

function normalizeLabel(label: string): string {
  return LABEL_VI[label] || label || 'Chưa xác định';
}

function toDonutData(series?: { labels: string[]; values: number[] } | null) {
  return (series?.labels || [])
    .map((label, index) => ({ name: normalizeLabel(label), value: Number(series?.values?.[index] || 0) }))
    .filter(item => item.value > 0);
}

function aggregateToDonutData(items: AggregateBucket[]) {
  return items
    .map(item => ({ name: normalizeLabel(item.label), value: Number(item.count || 0) }))
    .filter(item => item.value > 0);
}

function daysUntil(dateValue?: string): number | null {
  if (!dateValue) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dateValue);
  if (Number.isNaN(due.getTime())) return null;
  due.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / 86400000);
}

const CardTitle = ({ icon, title, color = '#5270f6' }: { icon: string; title: string; color?: string }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2.5, py: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
    <i className={icon} style={{ color, fontSize: '1.2rem' }} />
    <Typography variant='subtitle1' fontWeight={700}>{title}</Typography>
  </Box>
);

const EmptyState = ({ message = 'Chưa có dữ liệu' }: { message?: string }) => (
  <Box sx={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'text.secondary' }}>
    <Typography variant='body2'>{message}</Typography>
  </Box>
);

const KpiCard = ({ title, value, subtitle, icon, color, loading, onClick }: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: string;
  color: string;
  loading: boolean;
  onClick?: () => void;
}) => (
  <Card sx={{ ...CARD_SX, cursor: onClick ? 'pointer' : 'default', transition: 'all 0.18s ease', '&:hover': onClick ? { transform: 'translateY(-2px)', boxShadow: 4 } : {} }} onClick={onClick}>
    <CardContent sx={{ p: 2.25 }}>
      <Stack direction='row' justifyContent='space-between' alignItems='flex-start' gap={1.5}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant='caption' color='text.secondary' fontWeight={600}>{title}</Typography>
          {loading ? (
            <LinearProgress sx={{ width: 72, mt: 1.25 }} />
          ) : (
            <Typography variant='h4' fontWeight={800} sx={{ mt: 0.5, lineHeight: 1.05 }}>{value}</Typography>
          )}
          {subtitle && <Typography variant='caption' color='text.secondary' display='block' sx={{ mt: 0.5 }}>{subtitle}</Typography>}
        </Box>
        <Box sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: color + '18', color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <i className={icon} style={{ fontSize: 19 }} />
        </Box>
      </Stack>
    </CardContent>
  </Card>
);

const DonutCard = ({ title, icon, data, loading, centerLabel, emptyMessage }: {
  title: string;
  icon: string;
  data: Array<{ name: string; value: number }>;
  loading: boolean;
  centerLabel: string;
  emptyMessage?: string;
}) => {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card sx={CARD_SX}>
      <CardTitle icon={icon} title={title} />
      <CardContent sx={{ p: 2.5 }}>
        {loading ? <LinearProgress /> : data.length === 0 ? <EmptyState message={emptyMessage} /> : (
          <>
            <Box sx={{ height: 230, minWidth: 0, position: 'relative' }}>
              <ResponsiveContainer width='100%' height='100%' minWidth={0}>
                <PieChart>
                  <Pie data={data} dataKey='value' nameKey='name' innerRadius={58} outerRadius={88} paddingAngle={2}>
                    {data.map((_, index) => <Cell key={index} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />)}
                  </Pie>
                  <RechartsTooltip formatter={(value, name) => [compactNumber(Number(value)), String(name)]} />
                </PieChart>
              </ResponsiveContainer>
              <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                <Box textAlign='center'>
                  <Typography variant='caption' color='text.secondary' fontWeight={700}>{centerLabel}</Typography>
                  <Typography variant='h6' fontWeight={800}>{compactNumber(total)}</Typography>
                </Box>
              </Box>
            </Box>
            <Stack direction='row' gap={1} flexWrap='wrap' justifyContent='center' sx={{ mt: 0.5 }}>
              {data.slice(0, 8).map((item, index) => (
                <Chip
                  key={item.name + '-' + index}
                  size='small'
                  label={item.name + ': ' + compactNumber(item.value)}
                  sx={{ bgcolor: DONUT_COLORS[index % DONUT_COLORS.length] + '14', color: 'text.primary' }}
                />
              ))}
            </Stack>
          </>
        )}
      </CardContent>
    </Card>
  );
};

const IncidentTrendCard = ({ data, loading }: { data: IncidentTrend | null; loading: boolean }) => {
  const rows = (data?.labels || []).map((label, index) => ({ label, value: Number(data?.values?.[index] || 0) }));
  const total = rows.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card sx={CARD_SX}>
      <CardTitle icon='ri-line-chart-line' title='Xu hướng sự cố phát sinh' color='#ff9f43' />
      <CardContent sx={{ p: 2.5 }}>
        {loading ? <LinearProgress /> : rows.length === 0 ? <EmptyState /> : (
          <>
            <Box sx={{ height: 260, minWidth: 0 }}>
              <ResponsiveContainer width='100%' height='100%' minWidth={0}>
                <BarChart data={rows} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray='3 3' vertical={false} />
                  <XAxis dataKey='label' tick={{ fontSize: 11 }} interval='preserveStartEnd' />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <RechartsTooltip formatter={(value) => [compactNumber(Number(value)), 'Sự cố']} />
                  <Bar dataKey='value' fill='#ff9f43' radius={[5, 5, 0, 0]} maxBarSize={38} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
            <Box sx={{ pt: 1.5, mt: 1.5, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant='body2' color='text.secondary'>Tổng số sự cố phát sinh</Typography>
              <Typography variant='body2' fontWeight={800}>{compactNumber(total)}</Typography>
            </Box>
          </>
        )}
      </CardContent>
    </Card>
  );
};

const UnitPerformanceCard = ({ data, loading }: { data: UnitPerformance[]; loading: boolean }) => (
  <Card sx={CARD_SX}>
    <CardTitle icon='ri-team-line' title='Hiệu quả xử lý theo đơn vị' color='#28c76f' />
    <CardContent sx={{ p: 2.5 }}>
      {loading ? <LinearProgress /> : data.length === 0 ? <EmptyState /> : (
        <Table size='small'>
          <TableHead>
            <TableRow>
              <TableCell>Đơn vị</TableCell>
              <TableCell align='right'>Tổng</TableCell>
              <TableCell align='right'>Đúng hạn</TableCell>
              <TableCell align='right'>Trễ hạn</TableCell>
              <TableCell align='right'>Tỷ lệ</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {data.slice(0, 8).map(unit => {
              const rate = unit.total ? Math.round((unit.on_time / unit.total) * 100) : 0;
              return (
                <TableRow key={unit.unit} hover>
                  <TableCell sx={{ maxWidth: 190 }}>
                    <Typography variant='body2' noWrap>{unit.unit || 'Chưa xác định'}</Typography>
                  </TableCell>
                  <TableCell align='right'>{compactNumber(unit.total)}</TableCell>
                  <TableCell align='right' sx={{ color: 'success.main', fontWeight: 700 }}>{compactNumber(unit.on_time)}</TableCell>
                  <TableCell align='right' sx={{ color: unit.overdue > 0 ? 'error.main' : 'text.secondary', fontWeight: 700 }}>{compactNumber(unit.overdue)}</TableCell>
                  <TableCell align='right'>
                    <Stack direction='row' spacing={1} alignItems='center' justifyContent='flex-end'>
                      <LinearProgress variant='determinate' value={rate} color={rate >= 80 ? 'success' : rate >= 50 ? 'warning' : 'error'} sx={{ width: 54, height: 6, borderRadius: 4 }} />
                      <Typography variant='caption' fontWeight={700}>{rate}%</Typography>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </CardContent>
  </Card>
);

const AreaLightsCard = ({ data, loading }: { data: DangerousTreeByArea[]; loading: boolean }) => {
  const rows = data.map(item => ({ area: item.area || 'Chưa xác định', count: Number(item.count || 0) })).filter(item => item.count > 0);

  return (
    <Card sx={CARD_SX}>
      <CardTitle icon='ri-map-pin-line' title='Đèn chiếu sáng theo khu vực' color='#ea5455' />
      <CardContent sx={{ p: 2.5 }}>
        {loading ? <LinearProgress /> : rows.length === 0 ? <EmptyState /> : (
          <Box sx={{ height: 260, minWidth: 0 }}>
            <ResponsiveContainer width='100%' height='100%' minWidth={0}>
              <BarChart data={rows} layout='vertical' margin={{ top: 8, right: 16, left: 12, bottom: 0 }}>
                <CartesianGrid strokeDasharray='3 3' horizontal={false} />
                <XAxis type='number' allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type='category' dataKey='area' width={135} tick={{ fontSize: 11 }} />
                <RechartsTooltip formatter={(value) => [compactNumber(Number(value)), 'Đèn']} />
                <Bar dataKey='count' radius={[0, 5, 5, 0]} maxBarSize={28}>
                  {rows.map((_, index) => <Cell key={index} fill={AREA_COLORS[index % AREA_COLORS.length]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};


const AlertMapCard = ({ points, loading }: { points: AlertPoint[]; loading: boolean }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [DEFAULT_MAP_CENTER[1], DEFAULT_MAP_CENTER[0]],
      zoom: 13,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '© Google Maps',
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.whenReady(() => {
      setMapReady(true);
      setTimeout(() => map.invalidateSize(), 120);
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 300);

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const bounds = L.latLngBounds([]);
    points.forEach(point => {
      const color = point.severity === 'danger' ? '#ea5455' : point.severity === 'warning' ? '#ff9f43' : '#5270f6';
      const iconClass = point.category === 'work_order' ? 'ri-time-line' : point.category === 'incident' ? 'ri-error-warning-line' : 'ri-lightbulb-flash-line';
      const markerIcon = L.divIcon({
        className: 'geo-light-alert-marker-wrap',
        html: `<div class="geo-light-alert-marker" style="--alert-color:${color}"><i class="${iconClass}"></i></div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      const popupContent = document.createElement('div');
      popupContent.style.cssText = 'font-family:Inter,Arial,sans-serif;min-width:170px';
      const title = document.createElement('div');
      title.style.cssText = 'font-weight:700;color:#2f2b43;margin-bottom:4px';
      title.textContent = point.title;
      const subtitle = document.createElement('div');
      subtitle.style.cssText = 'font-size:12px;color:#6f6b7d';
      subtitle.textContent = point.subtitle || 'Cảnh báo vận hành';
      popupContent.append(title, subtitle);

      const marker = L.marker([point.lat, point.lng], { icon: markerIcon, title: point.title })
        .bindPopup(popupContent)
        .addTo(layer);

      bounds.extend(marker.getLatLng());
    });

    if (points.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16, animate: true });
    } else if (points.length === 1) {
      map.flyTo([points[0].lat, points[0].lng], 16, { animate: true, duration: 0.7 });
    } else {
      map.setView([DEFAULT_MAP_CENTER[1], DEFAULT_MAP_CENTER[0]], 13);
    }

    setTimeout(() => map.invalidateSize(), 80);
  }, [points]);

  return (
    <Box sx={{ position: 'relative', height: { xs: 280, md: 346 }, borderRadius: 1.5, overflow: 'hidden', border: '1px solid', borderColor: 'divider', bgcolor: 'action.hover' }}>
      <style>{`
        .geo-light-alert-marker-wrap { background: transparent; border: 0; }
        .geo-light-alert-marker {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          border: 2px solid #fff;
          background: var(--alert-color);
          color: #fff;
          box-shadow: 0 0 0 8px color-mix(in srgb, var(--alert-color) 25%, transparent), 0 4px 14px rgba(0,0,0,.25);
          display: flex;
          align-items: center;
          justify-content: center;
          animation: geo-light-alert-glow 1.6s ease-in-out infinite;
        }
        .geo-light-alert-marker i { font-size: 17px; line-height: 1; }
        @keyframes geo-light-alert-glow {
          0%, 100% { transform: scale(1); filter: brightness(1); }
          50% { transform: scale(1.12); filter: brightness(1.12); }
        }
      `}</style>
      <Box ref={containerRef} sx={{ position: 'absolute', inset: 0, '.leaflet-container': { width: '100%', height: '100%' } }} />
      <Box sx={{ position: 'absolute', top: 10, right: 10, px: 1.25, py: 0.75, borderRadius: 1, bgcolor: 'rgba(255,255,255,.94)', boxShadow: 2, zIndex: 500 }}>
        <Typography variant='caption' fontWeight={800}>{points.length} điểm cảnh báo</Typography>
      </Box>
      {loading && (
        <Box sx={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 600 }}>
          <LinearProgress />
        </Box>
      )}
      {!loading && points.length === 0 && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'rgba(255,255,255,.75)', zIndex: 500 }}>
          <Typography variant='body2' color='text.secondary'>Chưa có tọa độ cảnh báo để hiển thị trên bản đồ</Typography>
        </Box>
      )}
      {!mapReady && points.length > 0 && (
        <Box sx={{ position: 'absolute', left: 12, bottom: 12, px: 1, py: 0.5, borderRadius: 1, bgcolor: 'rgba(255,255,255,.92)', zIndex: 500 }}>
          <Typography variant='caption' color='text.secondary'>Đang tải bản đồ...</Typography>
        </Box>
      )}
    </Box>
  );
};

const OperationsAlertCard = ({ faultyLights, criticalIncidents, overdueWorkOrders, mapLights, loading }: {
  faultyLights: DangerousTree[];
  criticalIncidents: CriticalIncident[];
  overdueWorkOrders: OverdueWorkOrder[];
  mapLights: any[];
  loading: boolean;
}) => {
  const [tab, setTab] = useState(0);
  const tabSx = { textTransform: 'none', fontWeight: 700, minHeight: 44 };
  const alertPoints = useMemo(
    () => buildAlertPoints(tab, mapLights, faultyLights, criticalIncidents, overdueWorkOrders),
    [tab, mapLights, faultyLights, criticalIncidents, overdueWorkOrders],
  );

  return (
    <Card sx={{ ...CARD_SX, mb: 3 }}>
      <Box sx={{ px: 2.5, pt: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} justifyContent='space-between' alignItems={{ xs: 'flex-start', md: 'center' }} gap={1.5}>
          <Box>
            <Typography variant='h6' fontWeight={800} display='flex' alignItems='center' gap={1}>
              <i className='ri-error-warning-line' style={{ color: '#ea5455' }} />
              Cảnh báo vận hành khẩn cấp
            </Typography>
            <Typography variant='body2' color='text.secondary'>Theo dõi nhanh các điểm cần ưu tiên xử lý trong hệ thống đèn đường</Typography>
          </Box>
          <Tabs value={tab} onChange={(_, value) => setTab(value)} variant='scrollable' scrollButtons='auto' sx={{ minHeight: 44 }}>
            <Tab sx={tabSx} label={'Đèn cần xử lý (' + faultyLights.length + ')'} />
            <Tab sx={tabSx} label={'Sự cố nghiêm trọng (' + criticalIncidents.length + ')'} />
            <Tab sx={tabSx} label={'Phiếu quá hạn (' + overdueWorkOrders.length + ')'} />
          </Tabs>
        </Stack>
      </Box>
      <Box sx={{ p: 2 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={7}>
            {tab === 0 && <DangerousTreeTable data={faultyLights} loading={loading} />}
            {tab === 1 && <CriticalIncidentTable data={criticalIncidents} loading={loading} />}
            {tab === 2 && <OverdueWorkOrderTable data={overdueWorkOrders} loading={loading} />}
          </Grid>
          <Grid item xs={12} md={5}>
            <AlertMapCard points={alertPoints} loading={loading && alertPoints.length === 0} />
          </Grid>
        </Grid>
      </Box>
    </Card>
  );
};

const ExpiringPlansCard = ({ data, loading, onViewAll }: { data: ExpiringPlan[]; loading: boolean; onViewAll: () => void }) => (
  <Card sx={CARD_SX}>
    <CardTitle icon='ri-calendar-check-line' title='Kế hoạch bảo trì gần đến hạn' color='#7367f0' />
    <CardContent sx={{ p: 2.5 }}>
      {loading ? <LinearProgress /> : data.length === 0 ? <EmptyState message='Chưa có kế hoạch gần đến hạn' /> : (
        <Stack spacing={1.5}>
          {data.slice(0, 5).map(plan => {
            const remaining = daysUntil(plan.end_date);
            return (
              <Box key={(plan.plan_code || 'plan') + '-' + (plan.end_date || '')} sx={{ p: 1.5, borderRadius: 1.5, border: '1px solid', borderColor: 'divider' }}>
                <Stack direction='row' justifyContent='space-between' gap={1.5}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant='body2' fontWeight={800} color='primary.main'>{plan.plan_code || 'Chưa có mã'}</Typography>
                    <Typography variant='body2' noWrap>{plan.plan_name || 'Kế hoạch bảo trì'}</Typography>
                    <Typography variant='caption' color='text.secondary'>Hạn: {plan.end_date || 'Chưa xác định'}</Typography>
                  </Box>
                  <Chip
                    size='small'
                    color={remaining != null && remaining < 0 ? 'error' : remaining != null && remaining <= 7 ? 'warning' : 'primary'}
                    label={remaining == null ? 'Chưa rõ' : remaining < 0 ? 'Trễ ' + Math.abs(remaining) + ' ngày' : remaining + ' ngày'}
                    sx={{ flexShrink: 0 }}
                  />
                </Stack>
              </Box>
            );
          })}
          <Button type='button' variant='outlined' size='small' onClick={onViewAll} sx={{ alignSelf: 'flex-end' }}>
            Xem tất cả
          </Button>
        </Stack>
      )}
    </CardContent>
  </Card>
);

export default function StreetlightDashboardPage() {
  const router = useRouter();
  const theme = useTheme();
  const [filters, setFilters] = useState<DashboardFilters>(getDefaultFilters());

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [faultyLights, setFaultyLights] = useState<DangerousTree[]>([]);
  const [criticalIncidents, setCriticalIncidents] = useState<CriticalIncident[]>([]);
  const [overdueWorkOrders, setOverdueWorkOrders] = useState<OverdueWorkOrder[]>([]);
  const [lightStatus, setLightStatus] = useState<TreeStatusDistribution | null>(null);
  const [incidentTrend, setIncidentTrend] = useState<IncidentTrend | null>(null);
  const [workOrderStatus, setWorkOrderStatus] = useState<WorkOrderStatusDistribution | null>(null);
  const [lightsByArea, setLightsByArea] = useState<DangerousTreeByArea[]>([]);
  const [unitPerf, setUnitPerf] = useState<UnitPerformance[]>([]);
  const [expiringPlans, setExpiringPlans] = useState<ExpiringPlan[]>([]);
  const [typeDistribution, setTypeDistribution] = useState<AggregateBucket[]>([]);
  const [mapLights, setMapLights] = useState<any[]>([]);

  const [dashboardRefreshing, setDashboardRefreshing] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);

  const fetchAll = useCallback(async (nextFilters: DashboardFilters) => {
    setDashboardRefreshing(true);
    try {
      const safe = <T, F>(label: string, promise: Promise<T>, fallback: F): Promise<T | F> =>
        promise.catch((error) => {
          console.error(`dashboard ${label} failed`, error);
          return fallback;
        });

      const [overviewData, alertsData, chartsData, quickData, typeData, mapData] = await Promise.all([
        safe('overview', dashboardApi.getOverview(nextFilters), null),
        safe('alerts', dashboardApi.getAlerts(nextFilters), null),
        safe('charts', dashboardApi.getCharts(nextFilters), null),
        safe('quick tables', dashboardApi.getQuickTables(nextFilters), null),
        safe('light types', dashboardV2Api.aggregate('Streetlight Mapping', 'species_id'), { doctype: 'Streetlight Mapping', field: 'species_id', total: 0, data: [] }),
        safe('map lights', streetlightApi.getTrees({ limit: 0 }), { data: [], total: 0 }),
      ]);

      setOverview(overviewData);
      setFaultyLights(alertsData?.dangerous_trees ?? []);
      setCriticalIncidents(alertsData?.critical_incidents ?? []);
      setOverdueWorkOrders(alertsData?.overdue_work_orders ?? []);
      setLightStatus(chartsData?.tree_status_distribution ?? null);
      setIncidentTrend(chartsData?.incident_trend ?? null);
      setWorkOrderStatus(chartsData?.work_order_by_status ?? null);
      setLightsByArea(chartsData?.dangerous_trees_by_area ?? []);
      setUnitPerf(chartsData?.unit_performance ?? []);
      setExpiringPlans(quickData?.expiring_plans ?? []);
      setTypeDistribution(typeData.data ?? []);
      setMapLights(mapData.data ?? []);
    } finally {
      setDashboardRefreshing(false);
      setLastRefreshedAt(new Date());
    }
  }, []);

  useEffect(() => {
    fetchAll(filters);
  }, [fetchAll]);

  const handleRefresh = () => {
    console.log('dashboard refresh clicked', filters);
    fetchAll(filters);
  };

  const handleApplyFilter = (nextFilters?: DashboardFilters) => {
    const appliedFilters = nextFilters ?? filters;
    setFilters(appliedFilters);
    fetchAll(appliedFilters);
  };

  const activeLights = overview?.active_lights ?? 0;
  const lightsNeedAction = (overview?.faulty_lights || 0) + (overview?.inactive_lights || 0);
  const lightStatusData = toDonutData(lightStatus);
  const workOrderData = toDonutData(workOrderStatus);
  const typeData = aggregateToDonutData(typeDistribution);

  const kpiCards = useMemo(() => [
    { title: 'Tổng số đèn', value: compactNumber(overview?.total_lights), subtitle: 'Tài sản đang quản lý', icon: 'ri-lightbulb-line', color: '#5270f6', href: '/streetlight_management' },
    { title: 'Đèn đang hoạt động', value: compactNumber(activeLights), subtitle: overview?.unclassified_lights ? 'Chưa đồng bộ trạng thái: ' + compactNumber(overview.unclassified_lights) : 'Đã đồng bộ trạng thái', icon: 'ri-flashlight-line', color: '#28c76f', href: '/streetlight_management?status=Active' },
    { title: 'Đèn cần xử lý', value: compactNumber(lightsNeedAction), subtitle: 'Hỏng: ' + compactNumber(overview?.faulty_lights) + ' · Tắt: ' + compactNumber(overview?.inactive_lights), icon: 'ri-alarm-warning-line', color: '#ea5455', href: '/streetlight_management?status=Faulty' },
    { title: 'Sự cố đang xử lý', value: compactNumber(overview?.new_incidents), subtitle: 'Theo bộ lọc hiện tại', icon: 'ri-error-warning-line', color: '#ff9f43', href: '/incidents' },
    { title: 'Phiếu quá hạn', value: compactNumber(overview?.overdue_work_orders), subtitle: 'Cần ưu tiên xử lý', icon: 'ri-time-line', color: '#ea5455', href: '/work-orders' },
    { title: 'Phiếu chờ nghiệm thu', value: compactNumber(overview?.pending_acceptance), subtitle: 'Cần xác nhận kết quả', icon: 'ri-checkbox-circle-line', color: '#00cfe8', href: '/acceptances' },
  ], [activeLights, lightsNeedAction, overview]);

  const quickLinks = [
    { label: 'Bản đồ', icon: 'ri-map-pin-2-line', href: '/maps', color: '#5270f6' },
    { label: 'Tạo sự cố', icon: 'ri-add-circle-line', href: '/incidents/create', color: '#ea5455' },
    { label: 'Tạo kiểm tra', icon: 'ri-search-eye-line', href: '/inspections/create', color: '#00cfe8' },
    { label: 'Phiếu công việc', icon: 'ri-task-line', href: '/work-orders', color: '#28c76f' },
    { label: 'Báo cáo', icon: 'ri-file-chart-line', href: '/reports/periodic', color: '#7367f0' },
  ];

  const refreshStatusText = dashboardRefreshing
    ? 'Đang tải lại dữ liệu...'
    : lastRefreshedAt
      ? 'Đã cập nhật lúc ' + lastRefreshedAt.toLocaleTimeString('vi-VN')
      : '';

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, bgcolor: theme.palette.mode === 'dark' ? 'background.default' : '#f6f7fb', minHeight: '100%' }}>
      <Box display='flex' alignItems='flex-start' justifyContent='space-between' mb={3} flexWrap='wrap' gap={2}>
        <Box>
          <Typography variant='h4' fontWeight={800} sx={{ letterSpacing: '-0.5px' }}>
            Tổng quan chiếu sáng
          </Typography>
          <Typography variant='body2' color='text.secondary' mt={0.5}>
            Theo dõi tài sản đèn, sự cố, phiếu công việc và kế hoạch bảo trì
          </Typography>
          {refreshStatusText && (
            <Typography variant='caption' color={dashboardRefreshing ? 'primary.main' : 'text.disabled'} mt={0.5} display='block'>
              {refreshStatusText}
            </Typography>
          )}
        </Box>
        <Box display='flex' gap={1} alignItems='center'>
          <Tooltip title='Làm mới dữ liệu'>
            <span>
              <Button
                type='button'
                variant='outlined'
                size='small'
                startIcon={<i className={dashboardRefreshing ? 'ri-loader-4-line' : 'ri-refresh-line'} />}
                onClick={handleRefresh}
                disabled={dashboardRefreshing}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                {dashboardRefreshing ? 'Đang tải...' : 'Làm mới'}
              </Button>
            </span>
          </Tooltip>
          <Button
            type='button'
            variant='contained'
            size='small'
            startIcon={<i className='ri-map-pin-2-line' />}
            onClick={() => router.push('/maps')}
            sx={{ textTransform: 'none', fontWeight: 700 }}
          >
            Xem bản đồ
          </Button>
        </Box>
      </Box>

      <DashboardFilterBar filters={filters} onChange={setFilters} onRefresh={handleApplyFilter} loading={dashboardRefreshing} />

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {kpiCards.map(card => (
          <Grid item xs={12} sm={6} md={2} key={card.title}>
            <KpiCard {...card} loading={dashboardRefreshing && !overview} onClick={() => router.push(card.href)} />
          </Grid>
        ))}
      </Grid>

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} md={4}>
          <DonutCard
            title='Phân bố loại đèn'
            icon='ri-pie-chart-2-line'
            data={typeData}
            loading={dashboardRefreshing && typeDistribution.length === 0}
            centerLabel='Tổng loại'
            emptyMessage='Chưa có dữ liệu phân bố loại đèn từ API'
          />
        </Grid>
        <Grid item xs={12} md={4}>
          <DonutCard
            title='Tình trạng kỹ thuật đèn'
            icon='ri-heart-pulse-line'
            data={lightStatusData}
            loading={dashboardRefreshing && !lightStatus}
            centerLabel='Tổng đèn'
          />
        </Grid>
        <Grid item xs={12} md={4}>
          <DonutCard
            title='Trạng thái phiếu công việc'
            icon='ri-task-line'
            data={workOrderData}
            loading={dashboardRefreshing && !workOrderStatus}
            centerLabel='Tổng phiếu'
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} md={7.5}>
          <IncidentTrendCard data={incidentTrend} loading={dashboardRefreshing && !incidentTrend} />
        </Grid>
        <Grid item xs={12} md={4.5}>
          <UnitPerformanceCard data={unitPerf} loading={dashboardRefreshing && unitPerf.length === 0} />
        </Grid>
      </Grid>

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <AreaLightsCard data={lightsByArea} loading={dashboardRefreshing && lightsByArea.length === 0} />
        </Grid>
        <Grid item xs={12} md={6}>
          <ExpiringPlansCard data={expiringPlans} loading={dashboardRefreshing && expiringPlans.length === 0} onViewAll={() => router.push('/plans')} />
        </Grid>
      </Grid>

      <OperationsAlertCard
        faultyLights={faultyLights}
        criticalIncidents={criticalIncidents}
        overdueWorkOrders={overdueWorkOrders}
        mapLights={mapLights}
        loading={dashboardRefreshing && faultyLights.length === 0 && criticalIncidents.length === 0 && overdueWorkOrders.length === 0}
      />

      <Card sx={{ ...CARD_SX, mb: 1 }}>
        <CardContent sx={{ p: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'flex-start', sm: 'center' }} justifyContent='space-between' gap={2}>
            <Box>
              <Typography variant='subtitle1' fontWeight={800} display='flex' alignItems='center' gap={1}>
                <i className='ri-rocket-line' style={{ color: '#7367f0' }} />
                Truy cập nhanh
              </Typography>
              <Typography variant='body2' color='text.secondary'>Các thao tác thường dùng trong vận hành đèn đường</Typography>
            </Box>
            <Stack direction='row' gap={1} flexWrap='wrap'>
              {quickLinks.map(item => (
                <Button
                  key={item.href}
                  type='button'
                  size='small'
                  variant='outlined'
                  startIcon={<i className={item.icon} style={{ color: item.color }} />}
                  onClick={() => router.push(item.href)}
                  sx={{ textTransform: 'none', fontWeight: 700 }}
                >
                  {item.label}
                </Button>
              ))}
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
