'use client'

import { useEffect, useState } from 'react'
import Grid from '@mui/material/Grid'
import Card from '@mui/material/Card'
import CardHeader from '@mui/material/CardHeader'
import CardContent from '@mui/material/CardContent'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import LinearProgress from '@mui/material/LinearProgress'
import Chip from '@mui/material/Chip'
import { useTheme } from '@mui/material/styles'

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip as RTooltip, CartesianGrid, Cell } from 'recharts'

import { dashboardV2Api, type AggregateBucket, type SummaryV2 } from '@/lib/services/dashboardV2Api'
import type { DashboardOverview, IncidentTrend, TreeStatusDistribution, WorkOrderStatusDistribution } from '@/lib/services/dashboardApi'

const STATUS_LABEL_VN: Record<string, string> = {
  'Under Management': 'Đang quản lý',
  'Faulty': 'Hỏng',
  'Needs Repair': 'Cần sửa chữa',
  'New': 'Mới',
  'In Progress': 'Đang xử lý',
  'Completed Pending Acceptance': 'Chờ nghiệm thu',
  'Accepted Completed': 'Hoàn thành',
  Resolved: 'Đã giải quyết',
  Closed: 'Đã đóng',
  Cancelled: 'Đã hủy',
  Draft: 'Nháp',
  'Pending Approval': 'Chờ duyệt',
  Approved: 'Đã duyệt',
  Completed: 'Hoàn thành',
}

const labelize = (s: string) => STATUS_LABEL_VN[s] || s

const StatCard = ({
  title,
  value,
  total,
  color,
  icon,
  subtitle,
}: {
  title: string
  value: number
  total?: number
  color: 'primary' | 'success' | 'warning' | 'error' | 'info'
  icon: string
  subtitle?: string
}) => {
  const theme = useTheme()
  const pct = total ? Math.round((value / total) * 100) : null
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction='row' alignItems='flex-start' justifyContent='space-between' gap={1.5}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant='caption' color='text.secondary' sx={{ display: 'block' }}>
              {title}
            </Typography>
            <Typography variant='h4' fontWeight={700} sx={{ mt: 0.25, lineHeight: 1.1 }}>
              {value.toLocaleString('vi-VN')}
              {total != null && (
                <Typography component='span' variant='body2' color='text.secondary' fontWeight={400}>
                  {' '}
                  / {total.toLocaleString('vi-VN')}
                </Typography>
              )}
            </Typography>
            {subtitle && (
              <Typography variant='caption' color='text.secondary' display='block' sx={{ mt: 0.25 }}>
                {subtitle}
              </Typography>
            )}
            {pct !== null && (
              <Box sx={{ mt: 1 }}>
                <LinearProgress
                  variant='determinate'
                  value={pct}
                  color={color}
                  sx={{ height: 6, borderRadius: 3 }}
                />
                <Typography variant='caption' color='text.secondary' sx={{ mt: 0.25, display: 'block' }}>
                  {pct}%
                </Typography>
              </Box>
            )}
          </Box>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: (theme.palette[color] as any).lighter || theme.palette.action.hover,
              color: (theme.palette[color] as any).main,
              fontSize: 22,
              flexShrink: 0,
            }}
          >
            <i className={icon} />
          </Box>
        </Stack>
      </CardContent>
    </Card>
  )
}

const FieldAggregateCard = ({
  title,
  icon,
  doctype,
  field,
  colorPalette,
  externalData,
  externalLoading,
}: {
  title: string
  icon: string
  doctype: string
  field: string
  colorPalette: string[]
  externalData?: AggregateBucket[]
  externalLoading?: boolean
}) => {
  const theme = useTheme()
  const [data, setData] = useState<AggregateBucket[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    setLoading(true)
    dashboardV2Api
      .aggregate(doctype, field)
      .then(res => {
        if (!active) return
        setData((res.data || []).map(d => ({ ...d, label: labelize(d.label) })))
        setTotal(res.total || 0)
      })
      .catch(() => setData([]))
      .finally(() => setLoading(false))
    return () => {
      active = false
    }
  }, [doctype, field])

  const hasExternalData = externalData !== undefined
  const displayData = externalData ?? data
  const displayTotal = hasExternalData ? displayData.reduce((sum, item) => sum + Number(item.count || 0), 0) : total
  const displayLoading = hasExternalData ? Boolean(externalLoading) : loading

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Stack direction='row' alignItems='center' gap={1}>
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'primary.lighter',
                color: 'primary.main',
                fontSize: 16,
              }}
            >
              <i className={icon} />
            </Box>
            <Typography variant='subtitle1' fontWeight={600}>
              {title}
            </Typography>
            <Chip size='small' label={`Σ ${displayTotal.toLocaleString('vi-VN')}`} sx={{ ml: 'auto' }} />
          </Stack>
        }
      />
      <CardContent sx={{ pt: 0 }}>
        {displayLoading ? (
          <Box sx={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <LinearProgress sx={{ width: '60%' }} />
          </Box>
        ) : displayData.length === 0 ? (
          <Box sx={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'text.secondary' }}>
            <Typography variant='body2'>Chưa có dữ liệu</Typography>
          </Box>
        ) : (
          <Box sx={{ width: '100%', minWidth: 0 }}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={displayData} layout='vertical' margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray='3 3' stroke={theme.palette.divider} />
                <XAxis type='number' tick={{ fontSize: 11 }} />
                <YAxis type='category' dataKey='label' width={130} tick={{ fontSize: 11 }} />
                <RTooltip />
                <Bar dataKey='count' radius={[0, 4, 4, 0]}>
                  {displayData.map((_, idx) => (
                    <Cell key={idx} fill={colorPalette[idx % colorPalette.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </CardContent>
    </Card>
  )
}

const PALETTE_PRIMARY = ['#6366f1', '#818cf8', '#a5b4fc', '#c7d2fe', '#e0e7ff', '#eef2ff']
const PALETTE_WARNING = ['#f59e0b', '#fbbf24', '#fcd34d', '#fde68a', '#fef3c7']
const PALETTE_INCIDENT = ['#ef4444', '#f87171', '#fca5a5', '#fecaca', '#fee2e2']
const PALETTE_SUCCESS = ['#10b981', '#34d399', '#6ee7b7', '#a7f3d0', '#d1fae5']

type OperationsOverviewProps = {
  overview?: DashboardOverview | null
  lightStatus?: TreeStatusDistribution | null
  incidentTrend?: IncidentTrend | null
  workOrderStatus?: WorkOrderStatusDistribution | null
  loading?: boolean
}

function bucketsFromSeries(series?: { labels: string[]; values: number[] } | null): AggregateBucket[] | undefined {
  if (!series) return undefined

  return (series.labels || []).map((label, index) => ({
    label: labelize(label),
    count: Number(series.values?.[index] || 0),
  }))
}

const OperationsOverview = ({ overview, lightStatus, incidentTrend, workOrderStatus, loading = false }: OperationsOverviewProps) => {
  const [summary, setSummary] = useState<SummaryV2 | null>(null)

  useEffect(() => {
    dashboardV2Api
      .summary()
      .then(setSummary)
      .catch(() => setSummary(null))
  }, [])

  const lightBuckets = bucketsFromSeries(lightStatus)
  const incidentBuckets = bucketsFromSeries(incidentTrend)
  const workOrderBuckets = bucketsFromSeries(workOrderStatus)
  const lightsTotal = overview?.total_lights ?? summary?.lights?.total ?? 0
  const lightsFaulty = overview?.faulty_lights ?? summary?.lights?.faulty ?? 0
  const lightsInactive = overview?.inactive_lights ?? 0
  const lightsNeedsRepair = overview ? lightsFaulty + lightsInactive : (summary?.lights?.needs_repair ?? 0)
  const newIncidents = overview?.new_incidents ?? summary?.incidents?.new ?? 0
  const activePlans = overview?.active_plans ?? summary?.plans?.in_progress ?? 0
  const pendingAcceptance = overview?.pending_acceptance ?? summary?.work_orders?.pending_acceptance ?? 0

  return (
    <Box>
      <Box sx={{ mb: 2 }}>
        <Typography variant='h6' fontWeight={600}>
          Tổng quan điều hành
        </Typography>
        <Typography variant='body2' color='text.secondary'>
          Các chỉ số chính tổng hợp theo trường dữ liệu
        </Typography>
      </Box>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <StatCard
            title='Tổng đèn'
            value={lightsTotal}
            color='primary'
            icon='ri-lightbulb-line'
            subtitle={`Đang quản lý: ${lightsTotal}`}
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard
            title='Đèn cần xử lý'
            value={lightsNeedsRepair}
            total={lightsTotal}
            color='error'
            icon='ri-alarm-warning-line'
            subtitle={`Hỏng: ${lightsFaulty} · Không hoạt động: ${lightsInactive}`}
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard
            title='Sự cố mở'
            value={newIncidents}
            color='warning'
            icon='ri-error-warning-line'
            subtitle={`Theo bộ lọc hiện tại`}
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <StatCard
            title='Kế hoạch / nghiệm thu'
            value={activePlans}
            color='info'
            icon='ri-task-line'
            subtitle={`Chờ nghiệm thu: ${pendingAcceptance}`}
          />
        </Grid>
      </Grid>

      <Typography variant='subtitle1' fontWeight={600} sx={{ mb: 2 }}>
        Phân tích nhanh
      </Typography>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <FieldAggregateCard
            title='Đèn theo trạng thái'
            icon='ri-lightbulb-line'
            doctype='Streetlight Asset'
            field='light_status'
            colorPalette={PALETTE_PRIMARY}
            externalData={lightBuckets}
            externalLoading={loading}
          />
        </Grid>
        <Grid item xs={12} md={6}>
          <FieldAggregateCard
            title={incidentBuckets ? 'Sự cố theo thời gian' : 'Sự cố theo trạng thái'}
            icon='ri-alarm-warning-line'
            doctype='Streetlight Incident'
            field='status'
            colorPalette={PALETTE_INCIDENT}
            externalData={incidentBuckets}
            externalLoading={loading}
          />
        </Grid>
        <Grid item xs={12} md={6}>
          <FieldAggregateCard
            title='Phiếu CV theo trạng thái'
            icon='ri-task-line'
            doctype='Streetlight Work Order'
            field='status'
            colorPalette={PALETTE_SUCCESS}
            externalData={workOrderBuckets}
            externalLoading={loading}
          />
        </Grid>
        <Grid item xs={12} md={6}>
          <FieldAggregateCard
            title='Kế hoạch theo trạng thái'
            icon='ri-calendar-check-line'
            doctype='Streetlight Plan'
            field='status'
            colorPalette={PALETTE_WARNING}
          />
        </Grid>
      </Grid>
    </Box>
  )
}

export default OperationsOverview
