'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Grid from '@mui/material/Grid';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import { useRouter } from 'next/navigation';
import { useTheme } from '@mui/material/styles';
import dynamic from 'next/dynamic';
import CircularProgress from '@mui/material/CircularProgress';

const DashboardMiniMap = dynamic(
  () => import('@/components/dashboard/DashboardMiniMap'),
  { ssr: false, loading: () => <Box py={3} display="flex" justifyContent="center"><CircularProgress /></Box> }
);

import { drainageDashboardApi } from '@/lib/services/drainageDashboardApi';
import type {
  DrainageDashboardFilters,
  DrainageDashboardOverview,
  StatusDistribution,
  IncidentTrend,
  DrainageUnitPerformance,
  DrainageUpcomingWorkOrder,
} from '@/lib/services/drainageDashboardApi';

import {
  ReportKpiCard,
  DistributionChart,
  LoadingOverlay,
  InfraTypeToggle,
} from '@/components/reports';
import type { InfraTypeValue } from '@/components/reports/InfraTypeToggle';

import { DrainageAssetStatusChart } from '@/components/dashboard/DrainageAssetStatusChart';
import { IncidentTrendChart } from '@/components/dashboard/IncidentTrendChart';
import { WorkOrderStatusChart } from '@/components/dashboard/WorkOrderStatusChart';
import { UnitPerformanceChart } from '@/components/dashboard/UnitPerformanceChart';
import { CriticalIncidentTable } from '@/components/dashboard/CriticalIncidentTable';
import { OverdueWorkOrderTable } from '@/components/dashboard/OverdueWorkOrderTable';
import { UpcomingWorkOrdersTable } from '@/components/dashboard/UpcomingWorkOrdersTable';

function getDefaultFilters(infraType?: InfraTypeValue): DrainageDashboardFilters {
  const now = new Date();
  const to = now.toISOString().split('T')[0];
  const from = new Date(now);
  from.setDate(from.getDate() - 30);
  return {
    from_date: from.toISOString().split('T')[0],
    to_date: to,
    infrastructure_type: infraType,
  };
}

export default function DrainageDashboardPage() {
  const router = useRouter();
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined);
  const [overview, setOverview] = useState<DrainageDashboardOverview | null>(null);
  const [assetSubtype, setAssetSubtype] = useState<StatusDistribution | null>(null);
  const [assetCondition, setAssetCondition] = useState<StatusDistribution | null>(null);
  const [incidentTrend, setIncidentTrend] = useState<IncidentTrend | null>(null);
  const [workOrderStatus, setWorkOrderStatus] = useState<StatusDistribution | null>(null);
  const [unitPerf, setUnitPerf] = useState<DrainageUnitPerformance[]>([]);
  const [upcomingWorkOrders, setUpcomingWorkOrders] = useState<DrainageUpcomingWorkOrder[]>([]);
  const [alerts, setAlerts] = useState<{
    blocked_assets: any[];
    critical_incidents: any[];
    overdue_work_orders: any[];
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [alertTab, setAlertTab] = useState(0);

  const fetchAll = useCallback(async (type: InfraTypeValue) => {
    setLoading(true);
    const f = getDefaultFilters(type);

    const [ovRes, chartsRes, alertsRes, upcomingRes] = await Promise.allSettled([
      drainageDashboardApi.getOverview(f),
      drainageDashboardApi.getCharts(f),
      drainageDashboardApi.getAlerts(f),
      drainageDashboardApi.getUpcomingWorkOrders(f),
    ]);

    setOverview(ovRes.status === 'fulfilled' ? ovRes.value : null);

    const charts = chartsRes.status === 'fulfilled' ? chartsRes.value : null;
    setAssetSubtype(charts?.asset_subtype_distribution ?? null);
    setAssetCondition(charts?.asset_condition_distribution ?? null);
    setIncidentTrend(charts?.incident_trend ?? null);
    setWorkOrderStatus(charts?.work_order_by_status ?? null);
    setUnitPerf(charts?.unit_performance ?? []);

    setAlerts(alertsRes.status === 'fulfilled' ? alertsRes.value : null);
    setUpcomingWorkOrders(upcomingRes.status === 'fulfilled' ? upcomingRes.value : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll(infraType);
  }, [infraType, fetchAll]);

  // Determine title based on infraType
  const getPageTitle = () => {
    if (infraType === 'DRAINAGE') return 'Hạ tầng Thoát nước';
    if (infraType === 'WATER_SUPPLY') return 'Hạ tầng Cấp nước';
    if (infraType === 'ELECTRIC_CABLE') return 'Hạ tầng Cáp điện ngầm';
    if (infraType === 'TELECOM_CABLE') return 'Hạ tầng Cáp viễn thông';
    return 'Hạ tầng Ngầm';
  };

  // Build KPI card details based on selected type
  const kpiCards = React.useMemo(() => {
    if (infraType === 'WATER_SUPPLY') {
      return [
        { title: 'Tài sản cấp nước', value: overview?.total_assets?.toLocaleString() ?? '—', color: 'info' as const, icon: 'ri-drop-fill', href: '/water-management' },
        { title: 'Sự cố đang xử lý', value: overview?.active_incidents?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-alarm-warning-line', href: '/incidents?status=In+Progress' },
        { title: 'Sự cố trong kỳ (30n)', value: overview?.new_incidents?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-fire-line', href: '/incidents' },
        { title: 'Công việc quá hạn', value: overview?.overdue_work_orders?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-time-line', href: '/work-orders' },
        { title: 'Công việc chờ nghiệm thu', value: overview?.pending_acceptance?.toLocaleString() ?? '—', color: 'success' as const, icon: 'ri-checkbox-circle-line', href: '/acceptances' },
      ];
    }

    if (infraType === 'DRAINAGE') {
      return [
        { title: 'Tài sản thoát nước', value: overview?.total_assets?.toLocaleString() ?? '—', color: 'info' as const, icon: 'ri-water-flash-fill', href: '/drainage-management' },
        { title: 'Sự cố đang xử lý', value: overview?.active_incidents?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-alarm-warning-line', href: '/incidents?status=In+Progress' },
        { title: 'Sự cố trong kỳ (30n)', value: overview?.new_incidents?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-fire-line', href: '/incidents' },
        { title: 'Sự kiện ngập active', value: overview?.active_flood_events?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-flood-line', href: '/flood-events' },
        { title: 'Công việc quá hạn', value: overview?.overdue_work_orders?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-time-line', href: '/work-orders' },
        { title: 'Công việc chờ nghiệm thu', value: overview?.pending_acceptance?.toLocaleString() ?? '—', color: 'success' as const, icon: 'ri-checkbox-circle-line', href: '/acceptances' },
      ];
    }

    if (infraType === 'ELECTRIC_CABLE') {
      return [
        { title: 'Tài sản cáp điện', value: overview?.total_assets?.toLocaleString() ?? '—', color: 'info' as const, icon: 'ri-flashlight-fill', href: '/cable-management' },
        { title: 'Sự cố đang xử lý', value: overview?.active_incidents?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-alarm-warning-line', href: '/incidents?status=In+Progress' },
        { title: 'Sự cố trong kỳ (30n)', value: overview?.new_incidents?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-fire-line', href: '/incidents' },
        { title: 'Công việc quá hạn', value: overview?.overdue_work_orders?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-time-line', href: '/work-orders' },
        { title: 'Công việc chờ nghiệm thu', value: overview?.pending_acceptance?.toLocaleString() ?? '—', color: 'success' as const, icon: 'ri-checkbox-circle-line', href: '/acceptances' },
      ];
    }

    if (infraType === 'TELECOM_CABLE') {
      return [
        { title: 'Tài sản viễn thông', value: overview?.total_assets?.toLocaleString() ?? '—', color: 'info' as const, icon: 'ri-broadcast-line', href: '/telecom-management' },
        { title: 'Sự cố đang xử lý', value: overview?.active_incidents?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-alarm-warning-line', href: '/incidents?status=In+Progress' },
        { title: 'Sự cố trong kỳ (30n)', value: overview?.new_incidents?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-fire-line', href: '/incidents' },
        { title: 'Công việc quá hạn', value: overview?.overdue_work_orders?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-time-line', href: '/work-orders' },
        { title: 'Công việc chờ nghiệm thu', value: overview?.pending_acceptance?.toLocaleString() ?? '—', color: 'success' as const, icon: 'ri-checkbox-circle-line', href: '/acceptances' },
      ];
    }

    // Default / ALL
    return [
      { title: 'Tổng tài sản ngầm', value: overview?.total_assets?.toLocaleString() ?? '—', color: 'info' as const, icon: 'ri-stack-line', href: '/maps' },
      { title: 'Sự cố đang xử lý', value: overview?.active_incidents?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-alarm-warning-line', href: '/incidents?status=In+Progress' },
      { title: 'Sự cố trong kỳ (30n)', value: overview?.new_incidents?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-fire-line', href: '/incidents' },
      { title: 'Sự kiện ngập active', value: overview?.active_flood_events?.toLocaleString() ?? '—', color: 'warning' as const, icon: 'ri-flood-line', href: '/flood-events' },
      { title: 'Công việc quá hạn', value: overview?.overdue_work_orders?.toLocaleString() ?? '—', color: 'danger' as const, icon: 'ri-time-line', href: '/work-orders' },
      { title: 'Công việc chờ nghiệm thu', value: overview?.pending_acceptance?.toLocaleString() ?? '—', color: 'success' as const, icon: 'ri-checkbox-circle-line', href: '/acceptances' },
    ];
  }, [infraType, overview]);

  const isFirstLoad = loading && !overview;

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 2,
        mb: 4
      }}>
        <Box>
          <Typography variant="h4" fontWeight={750} sx={{ letterSpacing: '-0.5px', color: 'text.primary', mb: 0.5 }}>
            Tổng quan {getPageTitle()}
          </Typography>
          <Typography variant="body2" color="text.secondary" fontWeight={500}>
            Trang tổng quan thông tin điều hành dành cho Lãnh đạo
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <InfraTypeToggle value={infraType} onChange={setInfraType} />
          <Tooltip title="Làm mới toàn bộ dữ liệu">
            <Button
              variant="outlined"
              size="small"
              startIcon={<i className="ri-refresh-line" />}
              onClick={() => fetchAll(infraType)}
              sx={{ fontWeight: 600, textTransform: 'none' }}
            >
              Làm mới
            </Button>
          </Tooltip>
          <Button
            variant="contained"
            size="small"
            startIcon={<i className="ri-map-pin-2-line" />}
            onClick={() => router.push('/maps')}
            sx={{ fontWeight: 600, textTransform: 'none' }}
          >
            Xem Bản đồ
          </Button>
        </Box>
      </Box>

      {isFirstLoad ? (
        <Box>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(3, 1fr)' },
              gap: 3,
              mb: 4,
              width: '100%',
            }}
          >
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <Box key={idx} sx={{ minWidth: 0 }}>
                <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider' }}>
                  <Box p={2.5}>
                    <Box display="flex" justifyContent="space-between" mb={1}>
                      <Box sx={{ width: '40%', height: 16, bgcolor: 'action.hover', borderRadius: 1 }} />
                      <Box sx={{ width: 24, height: 24, bgcolor: 'action.hover', borderRadius: '50%' }} />
                    </Box>
                    <Box sx={{ width: '60%', height: 28, bgcolor: 'action.hover', borderRadius: 1 }} />
                  </Box>
                </Card>
              </Box>
            ))}
          </Box>
          <Grid container spacing={3} sx={{ mb: 4 }}>
            {[0, 1, 2].map((idx) => (
              <Grid item xs={12} md={4} key={idx}>
                <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', height: 260 }} />
              </Grid>
            ))}
          </Grid>
        </Box>
      ) : (
        <LoadingOverlay loading={loading}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(6, 1fr)' },
              gap: 3,
              mb: 4,
              width: '100%',
            }}
          >
            {kpiCards.map((card, idx) => (
              <Box key={idx} sx={{ minWidth: 0 }}>
                <ReportKpiCard
                  title={card.title}
                  value={card.value}
                  color={card.color}
                  icon={card.icon}
                />
              </Box>
            ))}
          </Box>

          <Typography variant="subtitle1" fontWeight={750} sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1.25 }}>
            <i className="ri-bar-chart-grouped-line" style={{ color: '#7367f0' }} />
            Phân tích & Thống kê
          </Typography>

          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid item xs={12} md={4}>
              <DrainageAssetStatusChart data={assetSubtype} loading={loading} />
            </Grid>
            <Grid item xs={12} md={4}>
              <Card sx={{
                height: '100%',
                borderRadius: '12px',
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 18px rgba(0,0,0,0.02)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}>
                <Box sx={{
                  display: 'flex',
                  alignItems: 'center',
                  px: 3,
                  py: 2.5,
                  borderBottom: '1px solid',
                  borderColor: 'divider'
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <i className="ri-heart-pulse-line" style={{ fontSize: '1.25rem', color: '#28c76f' }} />
                    <Typography variant="subtitle1" fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
                      Tình trạng kỹ thuật tài sản
                    </Typography>
                  </Box>
                </Box>
                <CardContent sx={{ p: 3, flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <DistributionChart
                    title=""
                    labels={assetCondition?.labels ?? []}
                    values={assetCondition?.values ?? []}
                    colors={['#28c76f', '#00cfe8', '#ff9f43', '#ea5455', '#9e9e9e']}
                    height={240}
                  />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={4}>
              <WorkOrderStatusChart data={workOrderStatus} loading={loading} />
            </Grid>
          </Grid>

          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid item xs={12} md={7}>
              <IncidentTrendChart data={incidentTrend} loading={loading} />
            </Grid>
            <Grid item xs={12} md={5}>
              <UnitPerformanceChart data={unitPerf} loading={loading} />
            </Grid>
          </Grid>

          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid item xs={12}>
              <UpcomingWorkOrdersTable data={upcomingWorkOrders} loading={loading} />
            </Grid>
          </Grid>

          <Card sx={{
            borderRadius: '12px',
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 18px rgba(0,0,0,0.02)',
            mb: 2,
            overflow: 'hidden'
          }}>
            <Box sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              px: 3,
              pt: 2,
              borderBottom: '1px solid',
              borderColor: 'divider',
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.01)' : 'rgba(0, 0, 0, 0.005)'
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pb: 1.5 }}>
                <i className="ri-error-warning-line text-2xl" style={{ color: '#ea5455' }} />
                <Typography variant="h6" fontWeight={750} sx={{ letterSpacing: '-0.1px', color: 'text.primary' }}>
                  Cảnh báo Vận hành Khẩn cấp
                </Typography>
              </Box>
              <Tabs
                value={alertTab}
                onChange={(e, val) => setAlertTab(val)}
                textColor="primary"
                indicatorColor="primary"
                sx={{
                  '& .MuiTab-root': {
                    fontWeight: 650,
                    fontSize: '13px',
                    textTransform: 'none',
                    minWidth: 'auto',
                    px: 2,
                    pb: 1.5,
                  }
                }}
              >
                <Tab label={`Sự cố khẩn cấp (${alerts?.critical_incidents?.length ?? 0})`} />
                <Tab label={`Phiếu việc quá hạn (${alerts?.overdue_work_orders?.length ?? 0})`} />
              </Tabs>
            </Box>
            <CardContent sx={{ p: 2 }}>
              <Grid container spacing={3}>
                <Grid item xs={12} md={7}>
                  {alertTab === 0 && <CriticalIncidentTable data={alerts?.critical_incidents ?? []} loading={loading} />}
                  {alertTab === 1 && <OverdueWorkOrderTable data={alerts?.overdue_work_orders ?? []} loading={loading} />}
                </Grid>
                <Grid item xs={12} md={5}>
                  <DashboardMiniMap
                    incidents={alerts?.critical_incidents ?? []}
                    blockedAssets={alerts?.blocked_assets ?? []}
                    infrastructureType={infraType}
                  />
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </LoadingOverlay>
      )}
    </Box>
  );
}
