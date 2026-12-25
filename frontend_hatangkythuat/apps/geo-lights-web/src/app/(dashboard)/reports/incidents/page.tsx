'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import Chip from '@mui/material/Chip'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'

import { reportApi } from '@/lib/services/reportApi'
import { areaApi } from '@/lib/services/greenTreeApi'
import type { IncidentReport } from '@/lib/types/reports'
import type { Area } from '@/models/area'
import {
  ReportKpiCard,
  TrendChart,
  DistributionChart,
  DateRangeFilter,
  RankingTable,
  ExportButton,
} from '@/components/reports'
import { exportIncidentReport } from '@/lib/utils/exportExcel'
import type { RankingColumn } from '@/components/reports/RankingTable'
import {
  INCIDENT_LEVEL_OPTIONS,
  INCIDENT_TYPE_OPTIONS,
  INCIDENT_SOURCE_OPTIONS,
} from '@/utils/streetlightOptions'

// Build lookup maps from option arrays
const LEVEL_VI: Record<string, string> = Object.fromEntries(
  INCIDENT_LEVEL_OPTIONS.map(o => [o.value, o.label])
)
const TYPE_VI: Record<string, string> = Object.fromEntries(
  INCIDENT_TYPE_OPTIONS.map(o => [o.value, o.label])
)
const SOURCE_VI: Record<string, string> = Object.fromEntries(
  INCIDENT_SOURCE_OPTIONS.map(o => [o.value, o.label])
)

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setMonth(from.getMonth() - 3)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

export default function IncidentsReportPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [data, setData] = useState<IncidentReport | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Fetch danh mục khu vực để chuyển mã thành tên
  useEffect(() => {
    areaApi.list({ fields: ['name', 'area_code', 'area_name'], limit_page_length: 500 })
      .then(setAreas)
      .catch(() => {/* silent */})
  }, [])

  const areaNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    areas.forEach(a => {
      if (a.area_code) map[a.area_code] = a.area_name
      if (a.name) map[a.name] = a.area_name
    })
    return map
  }, [areas])

  const fetchData = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getIncidentReport(range)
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

  const areaColumns: RankingColumn[] = [
    {
      field: 'area',
      header: 'Khu vực',
      render: (val: string) => areaNameMap[val] || val,
    },
    { field: 'count', header: 'Tổng sự cố', align: 'right' },
    {
      field: 'emergency_count',
      header: 'Khẩn cấp',
      align: 'right',
      render: (val) => val > 0 ? <Chip label={val} color="error" size="small" /> : val,
    },
  ]

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Phân tích Sự cố</Typography>
          <Typography variant="body2" color="text.secondary">Thống kê sự cố đèn đường theo thời gian</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          <ExportButton
            disabled={!data}
            onExport={() => data && exportIncidentReport(data, dateRange)}
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* KPI */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { title: 'Tổng sự cố', value: loading ? '…' : data?.summary.total_incidents ?? 0, color: 'info' as const, icon: 'ri-alarm-warning-line' },
          { title: 'Khẩn cấp', value: loading ? '…' : data?.summary.emergency_count ?? 0, color: 'danger' as const, icon: 'ri-error-warning-line' },
          { title: 'Tỷ lệ đúng hạn', value: loading ? '…' : `${data?.summary.on_time_rate ?? 0}%`, color: (data?.summary.on_time_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const, icon: 'ri-time-line' },
          { title: 'TG xử lý TB (giờ)', value: loading ? '…' : data?.summary.avg_resolution_hours ?? 0, color: 'default' as const, icon: 'ri-timer-line' },
          { title: 'Chưa xử lý', value: loading ? '…' : data?.summary.open_count ?? 0, color: 'warning' as const, icon: 'ri-loader-line' },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={4} md key={idx}>
            {loading ? <Card><CardContent><Skeleton height={60} /></CardContent></Card> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Trend chart */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          {loading ? <Skeleton variant="rectangular" height={260} /> : (
            <TrendChart
              title={`Xu hướng sự cố theo ${data?.trend.group_by === 'day' ? 'ngày' : data?.trend.group_by === 'week' ? 'tuần' : 'tháng'}`}
              type="bar"
              labels={data?.trend.labels ?? []}
              datasets={[{ label: 'Sự cố', data: data?.trend.values ?? [], color: '#D32F2F' }]}
            />
          )}
        </CardContent>
      </Card>

      {/* Distribution row */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? <Skeleton variant="rectangular" height={220} /> : (
                <DistributionChart
                  title="Phân theo mức độ"
                  labels={(data?.by_level.labels ?? []).map(l => LEVEL_VI[l] || l)}
                  values={data?.by_level.values ?? []}
                  colors={['#D32F2F', '#F57C00', '#1976D2']}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? <Skeleton variant="rectangular" height={220} /> : (
                <DistributionChart
                  title="Phân theo nguồn phát hiện"
                  labels={(data?.by_source ?? []).map(r => SOURCE_VI[r.incident_source] || r.incident_source)}
                  values={(data?.by_source ?? []).map(r => r.count)}
                  colors={['#1976D2', '#388E3C', '#7B1FA2']}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? <Skeleton variant="rectangular" height={220} /> : (
                <RankingTable
                  title="Top khu vực nhiều sự cố"
                  rows={data?.by_area ?? []}
                  columns={areaColumns}
                  maxHeight={220}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* By type table */}
      <Card>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
            Top 10 loại sự cố
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={200} />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>#</TableCell>
                    <TableCell>Loại sự cố</TableCell>
                    <TableCell align="right">Số lượng</TableCell>
                    <TableCell align="right">Tỷ lệ</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(data?.by_type ?? []).map((row, idx) => (
                    <TableRow key={idx} hover>
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                      <TableCell>{TYPE_VI[row.incident_type] || row.incident_type || '-'}</TableCell>
                      <TableCell align="right">{row.count}</TableCell>
                      <TableCell align="right">
                        <Chip label={`${row.pct}%`} size="small" variant="outlined" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
