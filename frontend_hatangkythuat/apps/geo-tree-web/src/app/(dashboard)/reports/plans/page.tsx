'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import Chip from '@mui/material/Chip'
import LinearProgress from '@mui/material/LinearProgress'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'

import { reportApi } from '@/lib/services/reportApi'
import type { PlanProgressReport, PlanProgressItem, PlanHealth } from '@/lib/types/reports'
import { ReportKpiCard, DateRangeFilter, ExportButton } from '@/components/reports'
import { exportPlanProgressReport } from '@/lib/utils/exportExcel'

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setMonth(from.getMonth() - 6)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

const HEALTH_CHIP: Record<PlanHealth, { label: string; color: 'success' | 'warning' | 'error' | 'default' }> = {
  on_track:      { label: '✅ Đúng tiến độ', color: 'success' },
  delayed:       { label: '⚠️ Chậm tiến độ', color: 'warning' },
  at_risk:       { label: '🔴 Nguy cơ trễ',  color: 'error'   },
  expiring_soon: { label: '🟡 Sắp hết hạn',  color: 'warning' },
  completed:     { label: '✅ Hoàn thành',    color: 'success' },
}

function PlanRow({ plan }: { plan: PlanProgressItem }) {
  const h = HEALTH_CHIP[plan.health] || HEALTH_CHIP.on_track
  const pct = plan.completion_rate

  return (
    <TableRow hover>
      <TableCell>
        <Typography variant="body2" fontWeight={500}>{plan.plan_name || plan.plan_code}</Typography>
        <Typography variant="caption" color="text.secondary">{plan.plan_code} · {plan.plan_type}</Typography>
      </TableCell>
      <TableCell>
        <Box sx={{ minWidth: 120 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption">{pct.toFixed(1)}%</Typography>
            <Typography variant="caption" color="text.secondary">
              {plan.completed_wo}/{plan.total_wo} phiếu
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={Math.min(pct, 100)}
            color={pct >= 80 ? 'success' : pct >= 50 ? 'warning' : 'error'}
            sx={{ height: 6, borderRadius: 3 }}
          />
        </Box>
      </TableCell>
      <TableCell align="center">
        <Typography variant="body2">{plan.end_date}</Typography>
        {plan.days_remaining !== null && (
          <Typography variant="caption" color={plan.days_remaining < 0 ? 'error' : 'text.secondary'}>
            {plan.days_remaining < 0 ? `Quá ${Math.abs(plan.days_remaining)} ngày` : `Còn ${plan.days_remaining} ngày`}
          </Typography>
        )}
      </TableCell>
      <TableCell align="center">
        {plan.overdue_wo > 0 && (
          <Chip label={`${plan.overdue_wo} quá hạn`} color="error" size="small" sx={{ mr: 0.5 }} />
        )}
      </TableCell>
      <TableCell>
        <Chip label={h.label} color={h.color} size="small" />
      </TableCell>
    </TableRow>
  )
}

export default function PlansReportPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [data, setData] = useState<PlanProgressReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  const fetchData = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getPlanProgressReport(range)
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => fetchData(dateRange), 500)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [dateRange, fetchData])

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Tiến độ Kế hoạch</Typography>
          <Typography variant="body2" color="text.secondary">Theo dõi tiến độ và tình trạng các kế hoạch chăm sóc cây xanh</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <DateRangeFilter value={dateRange} onChange={setDateRange} presets={['month', 'quarter', 'year', 'custom']} />
          <ExportButton
            disabled={!data}
            onExport={() => data && exportPlanProgressReport(data, dateRange)}
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* Summary KPIs */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { title: 'Tổng kế hoạch', value: loading ? '…' : data?.summary.total_plans ?? 0, color: 'info' as const, icon: 'ri-calendar-2-line' },
          { title: 'Đúng tiến độ', value: loading ? '…' : data?.summary.on_track ?? 0, color: 'success' as const, icon: 'ri-checkbox-circle-line' },
          { title: 'Chậm tiến độ', value: loading ? '…' : data?.summary.delayed ?? 0, color: 'warning' as const, icon: 'ri-time-line' },
          { title: 'Nguy cơ / Sắp hết hạn', value: loading ? '…' : data?.summary.at_risk ?? 0, color: 'danger' as const, icon: 'ri-error-warning-line' },
          { title: 'TB tiến độ', value: loading ? '…' : `${data?.summary.avg_completion_rate ?? 0}%`, color: 'default' as const, icon: 'ri-percent-line' },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={4} md key={idx}>
            {loading ? <Card><CardContent><Skeleton height={60} /></CardContent></Card> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Plans table */}
      <Card>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5 }}>
            Chi tiết các kế hoạch ({data?.plans.length ?? 0})
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={300} />
          ) : (
            <TableContainer sx={{ maxHeight: 480 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Kế hoạch</TableCell>
                    <TableCell sx={{ fontWeight: 600, minWidth: 160 }}>Tiến độ</TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="center">Hạn</TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="center">Phiếu quá hạn</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Tình trạng</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.plans ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ color: 'text.disabled', py: 4 }}>
                        Không có kế hoạch nào trong khoảng thời gian này
                      </TableCell>
                    </TableRow>
                  ) : (
                    (data?.plans ?? []).map((plan, idx) => (
                      <PlanRow key={plan.plan_code || idx} plan={plan} />
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
