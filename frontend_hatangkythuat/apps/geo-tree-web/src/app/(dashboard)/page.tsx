'use client';
import React, { useState, useEffect, useCallback } from 'react';
import Grid from '@mui/material/Grid';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Tooltip from '@mui/material/Tooltip';
import { useRouter } from 'next/navigation';

import { dashboardApi } from '@/lib/services/dashboardApi';
import type {
  DashboardFilters,
  DashboardOverview,
  DangerousTree,
  CriticalIncident,
  OverdueWorkOrder,
  IncidentTrend,
  TreeStatusDistribution,
  WorkOrderStatusDistribution,
  DangerousTreeByArea,
  UnitPerformance,
  ExpiringPlan,
} from '@/lib/services/dashboardApi';

import { KpiCard } from '@/components/dashboard/KpiCard';
import { DashboardFilterBar } from '@/components/dashboard/DashboardFilterBar';
import { DangerousTreeTable } from '@/components/dashboard/DangerousTreeTable';
import { CriticalIncidentTable } from '@/components/dashboard/CriticalIncidentTable';
import { OverdueWorkOrderTable } from '@/components/dashboard/OverdueWorkOrderTable';
import { TreeStatusChart } from '@/components/dashboard/TreeStatusChart';
import { IncidentTrendChart } from '@/components/dashboard/IncidentTrendChart';
import { WorkOrderStatusChart } from '@/components/dashboard/WorkOrderStatusChart';
import { DangerousTreeByAreaChart } from '@/components/dashboard/DangerousTreeByAreaChart';
import { UnitPerformanceChart } from '@/components/dashboard/UnitPerformanceChart';
import { ExpiringPlansTable } from '@/components/dashboard/ExpiringPlansTable';

function getDefaultFilters(): DashboardFilters {
  const now = new Date();
  const to = now.toISOString().split('T')[0];
  const from = new Date(now);
  from.setDate(from.getDate() - 30);
  return { from_date: from.toISOString().split('T')[0], to_date: to };
}

export default function GreenTreeDashboardPage() {
  const router = useRouter();
  const [filters, setFilters] = useState<DashboardFilters>(getDefaultFilters());

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [dangerousTrees, setDangerousTrees] = useState<DangerousTree[]>([]);
  const [incidents, setIncidents] = useState<CriticalIncident[]>([]);
  const [overdueTasks, setOverdueTasks] = useState<OverdueWorkOrder[]>([]);
  const [treeStatus, setTreeStatus] = useState<TreeStatusDistribution | null>(null);
  const [incidentTrend, setIncidentTrend] = useState<IncidentTrend | null>(null);
  const [workOrderStatus, setWorkOrderStatus] = useState<WorkOrderStatusDistribution | null>(null);
  const [dangerousByArea, setDangerousByArea] = useState<DangerousTreeByArea[]>([]);
  const [unitPerf, setUnitPerf] = useState<UnitPerformance[]>([]);
  const [expiringPlans, setExpiringPlans] = useState<ExpiringPlan[]>([]);

  const [overviewLoading, setOverviewLoading] = useState(true);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [chartsLoading, setChartsLoading] = useState(true);
  const [tablesLoading, setTablesLoading] = useState(true);

  const fetchAll = useCallback(async (f: DashboardFilters) => {
    setOverviewLoading(true);
    setAlertsLoading(true);
    setChartsLoading(true);
    setTablesLoading(true);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const safe = (p: Promise<any>, fallback: any): Promise<any> => p.catch(() => fallback);

    const [ovRes, alertsRes, chartsRes, quickRes] = await Promise.allSettled([
      safe(dashboardApi.getOverview(f), null),
      safe(dashboardApi.getAlerts(f), null),
      safe(dashboardApi.getCharts(f), null),
      safe(dashboardApi.getQuickTables(f), null),
    ]);

    // Overview
    setOverview(ovRes.status === 'fulfilled' ? ovRes.value : null);
    setOverviewLoading(false);

    // Alerts
    const alerts = alertsRes.status === 'fulfilled' ? alertsRes.value : null;
    setDangerousTrees(alerts?.dangerous_trees ?? []);
    setIncidents(alerts?.critical_incidents ?? []);
    setOverdueTasks(alerts?.overdue_work_orders ?? []);
    setAlertsLoading(false);

    // Charts
    const charts = chartsRes.status === 'fulfilled' ? chartsRes.value : null;
    setTreeStatus(charts?.tree_status_distribution ?? null);
    setIncidentTrend(charts?.incident_trend ?? null);
    setWorkOrderStatus(charts?.work_order_by_status ?? null);
    setDangerousByArea(charts?.dangerous_trees_by_area ?? []);
    setUnitPerf(charts?.unit_performance ?? []);
    setChartsLoading(false);

    // Quick tables
    const quick = quickRes.status === 'fulfilled' ? quickRes.value : null;
    setExpiringPlans(quick?.expiring_plans ?? []);
    setTablesLoading(false);
  }, []);

  useEffect(() => { fetchAll(filters); }, []);

  const handleApplyFilter = () => fetchAll(filters);

  const kpiCards = [
    { title: 'Tổng số cây quản lý', value: overview?.total_trees?.toLocaleString() ?? '—', icon: 'ri-plant-line', color: '#28c76f', href: '/tree-assets' },
    { title: 'Cây nguy hiểm', value: overview?.dangerous_trees?.toLocaleString() ?? '—', icon: 'ri-alarm-warning-line', color: '#ea5455', href: '/tree-assets?status=Dangerous' },
    { title: 'Cây cần theo dõi', value: overview?.monitoring_trees?.toLocaleString() ?? '—', icon: 'ri-eye-line', color: '#ff9f43', href: '/tree-assets?status=Under+Observation' },
    { title: 'Sự cố mới', value: overview?.new_incidents?.toLocaleString() ?? '—', icon: 'ri-fire-line', color: '#fd7e14', href: '/incidents' },
    { title: 'Kế hoạch đang TH', value: overview?.active_plans?.toLocaleString() ?? '—', icon: 'ri-clipboard-line', color: '#7367f0', href: '/plans' },
    { title: 'Phiếu quá hạn', value: overview?.overdue_work_orders?.toLocaleString() ?? '—', icon: 'ri-time-line', color: '#5270f6', href: '/work-orders' },
    { title: 'Chờ nghiệm thu', value: overview?.pending_acceptance?.toLocaleString() ?? '—', icon: 'ri-checkbox-circle-line', color: '#00cfe8', href: '/acceptances' },
    {
      title: 'Tỷ lệ HT kế hoạch',
      value: overview?.plan_completion_rate != null ? `${overview.plan_completion_rate.toFixed(1)}%` : '—',
      icon: 'ri-bar-chart-line',
      color: '#28c76f',
      href: '/plans',
    },
  ];

  const quickLinks = [
    { label: 'Danh sách cây xanh', icon: 'ri-plant-line', href: '/tree_management', color: '#28c76f' },
    { label: 'Kiểm tra cây', icon: 'ri-search-eye-line', href: '/inspections', color: '#00cfe8' },
    { label: 'Kế hoạch chăm sóc', icon: 'ri-clipboard-line', href: '/plans', color: '#7367f0' },
    { label: 'Phiếu công việc', icon: 'ri-task-line', href: '/work-orders', color: '#5270f6' },
    { label: 'Nhật ký thi công', icon: 'ri-file-list-3-line', href: '/work-logs', color: '#fd7e14' },
    { label: 'Nghiệm thu', icon: 'ri-checkbox-circle-line', href: '/acceptances', color: '#28c76f' },
    { label: 'Sự cố cây xanh', icon: 'ri-alarm-warning-line', href: '/incidents', color: '#ea5455' },
    { label: 'Quản lý media', icon: 'ri-attachment-line', href: '/attachments', color: '#b0b0b0' },
  ];

  return (
    <Box>
      {/* ── Header ── */}
      <Box display='flex' alignItems='flex-start' justifyContent='space-between' mb={3} flexWrap='wrap' gap={2}>
        <Box>
          <Typography variant='h4' fontWeight={700} className='font-semibold'>
            Bản điều khiển
          </Typography>
          <Typography variant='body2' color='text.secondary' mt={0.5}>
            Tổng quan vận hành
          </Typography>
        </Box>
        <Box display='flex' gap={1} alignItems='center'>
          <Tooltip title='Làm mới dữ liệu'>
            <Button variant='outlined' size='small' startIcon={<i className='ri-refresh-line' />} onClick={() => fetchAll(filters)}>
              Làm mới
            </Button>
          </Tooltip>
          <Button variant='contained' size='small' startIcon={<i className='ri-map-pin-2-line' />} onClick={() => router.push('/maps')}>
            Xem bản đồ
          </Button>
        </Box>
      </Box>

      {/* ── Filter bar ── */}
      <DashboardFilterBar filters={filters} onChange={setFilters} onRefresh={handleApplyFilter} loading={overviewLoading} />

      {/* ── KPI Cards ── */}
      <Grid container spacing={3} mb={3}>
        {kpiCards.map(card => (
          <Grid item xs={12} sm={6} md={3} key={card.title}>
            <KpiCard
              title={card.title}
              value={card.value}
              icon={card.icon}
              color={card.color}
              loading={overviewLoading}
              onClick={() => router.push(card.href)}
            />
          </Grid>
        ))}
      </Grid>

      {/* ── Alert tables ── */}
      {/* <Typography variant='h6' fontWeight={700} mb={2} display='flex' alignItems='center' gap={1}>
        <i className='ri-error-warning-line' style={{ color: '#ea5455' }} />
        Cảnh báo &amp; Ưu tiên xử lý
      </Typography>
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} md={4}>
          <DangerousTreeTable data={dangerousTrees} loading={alertsLoading} />
        </Grid>
        <Grid item xs={12} md={4}>
          <CriticalIncidentTable data={incidents} loading={alertsLoading} />
        </Grid>
        <Grid item xs={12} md={4}>
          <OverdueWorkOrderTable data={overdueTasks} loading={alertsLoading} />
        </Grid>
      </Grid> */}

      {/* ── Charts row 1 ── */}
      <Typography variant='h6' fontWeight={700} mb={2} display='flex' alignItems='center' gap={1}>
        <i className='ri-bar-chart-2-line' style={{ color: '#7367f0' }} />
        Phân tích &amp; Thống kê
      </Typography>
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} md={4}>
          <TreeStatusChart data={treeStatus} loading={chartsLoading} />
        </Grid>
        <Grid item xs={12} md={4}>
          <IncidentTrendChart data={incidentTrend} loading={chartsLoading} />
        </Grid>
        <Grid item xs={12} md={4}>
          <WorkOrderStatusChart data={workOrderStatus} loading={chartsLoading} />
        </Grid>
      </Grid>

      {/* ── Charts row 2 ── */}
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} md={5}>
          <DangerousTreeByAreaChart data={dangerousByArea} loading={chartsLoading} />
        </Grid>
        <Grid item xs={12} md={7}>
          <UnitPerformanceChart data={unitPerf} loading={chartsLoading} />
        </Grid>
      </Grid>

      {/* ── Quick tables ── */}
      <Typography variant='h6' fontWeight={700} mb={2} display='flex' alignItems='center' gap={1}>
        <i className='ri-list-check-2' style={{ color: '#28c76f' }} />
        Bảng nhanh
      </Typography>
      <Grid container spacing={3} mb={3}>
        <Grid item xs={12} md={6}>
          <ExpiringPlansTable data={expiringPlans} loading={tablesLoading} />
        </Grid>
        <Grid item xs={12} md={6}>
          <Box sx={{ p: 2, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper', height: '100%' }}>
            <Typography variant='h6' fontWeight={700} mb={2} display='flex' alignItems='center' gap={1}>
              <i className='ri-rocket-line' style={{ color: '#5270f6' }} />
              Truy cập nhanh
            </Typography>
            <Grid container spacing={1.5}>
              {quickLinks.map(item => (
                <Grid item xs={6} key={item.href}>
                  <Box
                    sx={{
                      display: 'flex', alignItems: 'center', gap: 1.5, p: 1.5,
                      borderRadius: 1.5, border: '1px solid', borderColor: 'divider',
                      cursor: 'pointer', transition: 'all 0.15s',
                      '&:hover': { bgcolor: `${item.color}10`, borderColor: item.color, transform: 'translateY(-1px)', boxShadow: 1 },
                    }}
                    onClick={() => router.push(item.href)}
                  >
                    <Box sx={{ width: 32, height: 32, borderRadius: 1, bgcolor: `${item.color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <i className={`${item.icon} text-base`} style={{ color: item.color }} />
                    </Box>
                    <Typography variant='body2' fontWeight={500} sx={{ lineHeight: 1.3 }}>{item.label}</Typography>
                  </Box>
                </Grid>
              ))}
            </Grid>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
