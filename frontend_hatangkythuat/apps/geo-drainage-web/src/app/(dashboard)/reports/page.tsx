'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { getDefaultDateRange, formatDateShortVN as formatDate } from '@/utils/datetime'
import { useDebouncedEffect } from '@/lib/hooks/useDebouncedEffect'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Chip from '@mui/material/Chip'
import Alert from '@mui/material/Alert'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'

import { drainageDashboardApi } from '@/lib/services/drainageDashboardApi'
import { reportApi } from '@/lib/services/reportApi'
import type { DrainageDashboardOverview } from '@/lib/services/drainageDashboardApi'
import type { IncidentReport } from '@/lib/types/reports'
import {
  ReportKpiCard,
  TrendChart,
  DistributionChart,
  DateRangeFilter,
  LoadingOverlay,
} from '@/components/reports'
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap'

export default function ReportsOverviewPage() {
  const incidentLevelMap = useDrainageCategoryMap('Drain Incident Level', 'incident_level')

  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ days: 30 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [overview, setOverview] = useState<DrainageDashboardOverview | null>(null)
  const [incident, setIncident] = useState<IncidentReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const fetchAll = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const [ov, inc] = await Promise.all([
        drainageDashboardApi.getOverview(range),
        reportApi.getIncidentReport(range),
      ])
      setOverview(ov)
      setIncident(inc)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu báo cáo')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchAll(dateRange), [dateRange, fetchAll], 500)

  const KpiSkeleton = () => (
    <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
      <CardContent sx={{ p: '20px' }}>
        <Skeleton variant="text" width="60%" sx={{ mb: 1 }} />
        <Skeleton variant="rectangular" width="40%" height={36} sx={{ borderRadius: '6px' }} />
      </CardContent>
    </Card>
  )

  const isFirstLoad = loading && !overview

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>

      <Box sx={{ 
        display: 'flex', 
        flexDirection: 'column',
        mb: 4
      }}>
        <Box sx={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          flexWrap: 'wrap', 
          gap: 2 
        }}>
          <Box>
            <Typography variant="h5" fontWeight={750} sx={{ letterSpacing: '-0.5px', color: 'text.primary', mb: 0.5 }}>
              Thống kê &amp; Báo cáo
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Tổng quan thông tin vận hành hệ thống thoát nước đô thị
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <DateRangeFilter 
              value={dateRange} 
              onChange={setDateRange} 
              activePreset={activePreset} 
              onActivePresetChange={setActivePreset}
              hideInputs={true}
            />
          </Box>
        </Box>

        {/* Row 2: Report Time Display & Custom Date range inputs */}
        <Box sx={{ 
          mt: 2.5, 
          pt: 2, 
          borderTop: '1px dashed', 
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2
        }}>
          <Typography variant="body2" color="primary.main" fontWeight={600} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <i className="ri-calendar-check-line" style={{ fontSize: '1.2rem', color: 'var(--mui-palette-primary-main)' }} />
            Thời gian báo cáo: {formatDate(dateRange.from_date)} – {formatDate(dateRange.to_date)}
          </Typography>

          {(activePreset === 'custom' || activePreset === null) && (
            <Box sx={{ 
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}>
              <Typography variant="body2" fontWeight={600} color="text.secondary">
                Khoảng thời gian:
              </Typography>
              <Stack direction="row" gap={1.5} alignItems="center">
                <TextField
                  size="small"
                  type="date"
                  label="Từ ngày"
                  value={dateRange.from_date}
                  onChange={e => setDateRange(prev => ({ ...prev, from_date: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 150 }}
                />
                <Box sx={{ color: 'text.secondary', fontSize: 14 }}>–</Box>
                <TextField
                  size="small"
                  type="date"
                  label="Đến ngày"
                  value={dateRange.to_date}
                  onChange={e => setDateRange(prev => ({ ...prev, to_date: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 150 }}
                />
              </Stack>
            </Box>
          )}
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 3, borderRadius: '8px' }}>{error}</Alert>}

      {/* KPI Section 1 */}
      {isFirstLoad ? (
        <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
          {[0, 1, 2, 3].map((idx) => (
            <Grid item xs={6} sm={3} key={idx}>
              <KpiSkeleton />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Box sx={{ mb: 2.5 }}>
          <LoadingOverlay loading={loading}>
            <Grid container spacing={2.5}>
              {[
                {
                  title: 'Tổng tài sản',
                  value: (overview?.total_assets ?? 0).toLocaleString(),
                  color: 'info' as const,
                  icon: 'ri-database-2-line',
                },
                {
                  title: 'Sự cố đang xử lý',
                  value: (overview?.active_incidents ?? 0),
                  color: 'danger' as const,
                  icon: 'ri-error-warning-line',
                },
                {
                  title: 'Sự kiện ngập đang diễn ra',
                  value: (overview?.active_flood_events ?? 0),
                  color: 'warning' as const,
                  icon: 'ri-eye-line',
                },
                {
                  title: 'Tỷ lệ hoàn thành KH',
                  value: `${Math.round(overview?.plan_completion_rate ?? 0)}%`,
                  color: (overview?.plan_completion_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
                  icon: 'ri-checkbox-circle-line',
                },
              ].map((kpi, idx) => (
                <Grid item xs={6} sm={3} key={idx}>
                  <ReportKpiCard {...kpi} />
                </Grid>
              ))}
            </Grid>
          </LoadingOverlay>
        </Box>
      )}

      {/* KPI Section 2 */}
      {isFirstLoad ? (
        <Grid container spacing={2.5} sx={{ mb: 3 }}>
          {[0, 1, 2, 3].map((idx) => (
            <Grid item xs={6} sm={3} key={idx}>
              <KpiSkeleton />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Box sx={{ mb: 3 }}>
          <LoadingOverlay loading={loading}>
            <Grid container spacing={2.5}>
              {[
                {
                  title: 'Sự cố mới',
                  value: (overview?.new_incidents ?? 0),
                  color: 'danger' as const,
                  icon: 'ri-alarm-warning-line',
                },
                {
                  title: 'Kế hoạch đang triển khai',
                  value: (overview?.active_plans ?? 0),
                  color: 'info' as const,
                  icon: 'ri-calendar-line',
                },
                {
                  title: 'Phiếu quá hạn',
                  value: (overview?.overdue_work_orders ?? 0),
                  color: (overview?.overdue_work_orders ?? 0) > 0 ? 'warning' as const : 'success' as const,
                  icon: 'ri-time-line',
                },
                {
                  title: 'Chờ nghiệm thu',
                  value: (overview?.pending_acceptance ?? 0),
                  color: 'warning' as const,
                  icon: 'ri-file-check-line',
                },
              ].map((kpi, idx) => (
                <Grid item xs={6} sm={3} key={idx}>
                  <ReportKpiCard {...kpi} />
                </Grid>
              ))}
            </Grid>
          </LoadingOverlay>
        </Box>
      )}

      {/* Charts Section */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid item xs={12} md={7}>
          {isFirstLoad ? (
            <Skeleton variant="rectangular" height={260} sx={{ borderRadius: '12px' }} />
          ) : (
            <LoadingOverlay loading={loading}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 3 }}>
                  <TrendChart
                    title="Xu hướng sự cố"
                    type="bar"
                    labels={incident?.trend.labels ?? []}
                    datasets={[{
                      label: 'Sự cố',
                      data: incident?.trend.values ?? [],
                      color: 'var(--mui-palette-error-main)',
                    }]}
                    height={200}
                  />
                </CardContent>
              </Card>
            </LoadingOverlay>
          )}
        </Grid>
        <Grid item xs={12} md={5}>
          {isFirstLoad ? (
            <Skeleton variant="rectangular" height={260} sx={{ borderRadius: '12px' }} />
          ) : (
            <LoadingOverlay loading={loading}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 3 }}>
                  <DistributionChart
                    title="Phân bổ theo mức độ sự cố"
                    labels={(incident?.by_level.labels ?? []).map(lbl => incidentLevelMap[lbl] || lbl)}
                    values={incident?.by_level.values ?? []}
                    colors={['#D32F2F', '#F57C00', '#1976D2']}
                    height={200}
                  />
                </CardContent>
              </Card>
            </LoadingOverlay>
          )}
        </Grid>
      </Grid>

    </Box>
  )
}
