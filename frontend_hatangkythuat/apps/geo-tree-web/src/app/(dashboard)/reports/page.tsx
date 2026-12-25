'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Chip from '@mui/material/Chip'
import Alert from '@mui/material/Alert'

import { dashboardApi } from '@/lib/services/dashboardApi'
import { reportApi } from '@/lib/services/reportApi'
import type { DashboardOverview } from '@/lib/services/dashboardApi'
import type { IncidentReport, PlanProgressReport } from '@/lib/types/reports'
import {
  ReportKpiCard,
  TrendChart,
  DistributionChart,
  DateRangeFilter,
} from '@/components/reports'

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setDate(from.getDate() - 30)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

export default function ReportsOverviewPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [overview, setOverview] = useState<DashboardOverview | null>(null)
  const [incident, setIncident] = useState<IncidentReport | null>(null)
  const [plan, setPlan] = useState<PlanProgressReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  const fetchAll = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const [ov, inc, pl] = await Promise.all([
        dashboardApi.getOverview(range),
        reportApi.getIncidentReport(range),
        reportApi.getPlanProgressReport(range),
      ])
      setOverview(ov)
      setIncident(inc)
      setPlan(pl)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu báo cáo')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => fetchAll(dateRange), 500)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [dateRange, fetchAll])

  const KpiSkeleton = () => (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Skeleton variant="text" width="60%" />
        <Skeleton variant="text" width="40%" height={40} />
      </CardContent>
    </Card>
  )

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Thống kê &amp; Báo cáo</Typography>
          <Typography variant="body2" color="text.secondary">Tổng quan hệ thống cây xanh đô thị</Typography>
        </Box>
        <DateRangeFilter value={dateRange} onChange={setDateRange} />
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* KPI Row 1 */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[
          {
            title: 'Tổng cây xanh',
            value: loading ? '…' : (overview?.total_trees ?? 0).toLocaleString(),
            color: 'info' as const,
            icon: 'ri-plant-line',
          },
          {
            title: 'Cây nguy hiểm',
            value: loading ? '…' : (overview?.dangerous_trees ?? 0),
            color: 'danger' as const,
            icon: 'ri-error-warning-line',
          },
          {
            title: 'Cây đang theo dõi',
            value: loading ? '…' : (overview?.monitoring_trees ?? 0),
            color: 'warning' as const,
            icon: 'ri-eye-line',
          },
          {
            title: 'Tỷ lệ hoàn thành KH',
            value: loading ? '…' : `${overview?.plan_completion_rate ?? 0}%`,
            color: (overview?.plan_completion_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
            icon: 'ri-checkbox-circle-line',
          },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={3} key={idx}>
            {loading ? <KpiSkeleton /> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* KPI Row 2 */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          {
            title: 'Sự cố mới',
            value: loading ? '…' : (overview?.new_incidents ?? 0),
            color: 'danger' as const,
            icon: 'ri-alarm-warning-line',
          },
          {
            title: 'Kế hoạch đang triển khai',
            value: loading ? '…' : (overview?.active_plans ?? 0),
            color: 'info' as const,
            icon: 'ri-calendar-line',
          },
          {
            title: 'Phiếu quá hạn',
            value: loading ? '…' : (overview?.overdue_work_orders ?? 0),
            color: (overview?.overdue_work_orders ?? 0) > 0 ? 'warning' as const : 'success' as const,
            icon: 'ri-time-line',
          },
          {
            title: 'Chờ nghiệm thu',
            value: loading ? '…' : (overview?.pending_acceptance ?? 0),
            color: 'warning' as const,
            icon: 'ri-file-check-line',
          },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={3} key={idx}>
            {loading ? <KpiSkeleton /> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Charts */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} md={7}>
          <Card>
            <CardContent>
              {loading ? (
                <Skeleton variant="rectangular" height={260} />
              ) : (
                <TrendChart
                  title="Xu hướng sự cố"
                  type="bar"
                  labels={incident?.trend.labels ?? []}
                  datasets={[{
                    label: 'Sự cố',
                    data: incident?.trend.values ?? [],
                    color: '#D32F2F',
                  }]}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              {loading ? (
                <Skeleton variant="rectangular" height={260} />
              ) : (
                <DistributionChart
                  title="Phân bổ theo mức độ sự cố"
                  labels={incident?.by_level.labels ?? []}
                  values={incident?.by_level.values ?? []}
                  colors={['#D32F2F', '#F57C00', '#1976D2']}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Plan summary */}
      {!loading && plan && (
        <Card>
          <CardContent>
            <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5 }}>
              Tóm tắt Tiến độ Kế hoạch
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <Chip label={`Tổng: ${plan.summary.total_plans} kế hoạch`} variant="outlined" />
              <Chip label={`✅ Đúng tiến độ: ${plan.summary.on_track}`} color="success" variant="outlined" />
              <Chip label={`⚠️ Chậm: ${plan.summary.delayed}`} color="warning" variant="outlined" />
              <Chip label={`🔴 Nguy cơ: ${plan.summary.at_risk}`} color="error" variant="outlined" />
              <Chip label={`TB: ${plan.summary.avg_completion_rate}%`} variant="outlined" />
            </Box>
          </CardContent>
        </Card>
      )}
    </Box>
  )
}
