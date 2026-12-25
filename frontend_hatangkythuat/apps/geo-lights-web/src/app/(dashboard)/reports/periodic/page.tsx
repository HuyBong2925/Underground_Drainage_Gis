'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Divider from '@mui/material/Divider'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import Chip from '@mui/material/Chip'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableRow from '@mui/material/TableRow'

import { reportApi } from '@/lib/services/reportApi'
import { areaApi, unitApi } from '@/lib/services/greenTreeApi'
import type { PeriodicReport, ReportFilter } from '@/lib/types/reports'
import type { Area } from '@/models/area'
import type { Unit } from '@/models/unit'
import { ReportKpiCard, DateRangeFilter, ExportButton } from '@/components/reports'
import { exportPeriodicReport } from '@/lib/utils/exportExcel'

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setMonth(from.getMonth() - 3)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

function ChangePct({ value }: { value: number }) {
  const isPos = value > 0
  const isZero = value === 0
  return (
    <Chip
      label={isZero ? '—' : `${isPos ? '+' : ''}${value}%`}
      size="small"
      color={isZero ? 'default' : isPos ? 'error' : 'success'}
      variant="outlined"
    />
  )
}

function SummaryRow({ label, value, prev }: { label: string; value: React.ReactNode; prev?: React.ReactNode }) {
  return (
    <TableRow>
      <TableCell sx={{ color: 'text.secondary', fontSize: 13, py: 0.75 }}>{label}</TableCell>
      <TableCell align="right" sx={{ fontWeight: 600, fontSize: 13, py: 0.75 }}>{value}</TableCell>
      {prev !== undefined && <TableCell align="right" sx={{ fontSize: 12, color: 'text.secondary', py: 0.75 }}>{prev}</TableCell>}
    </TableRow>
  )
}

export default function PeriodicReportPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [data, setData] = useState<PeriodicReport | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Fetch danh mục khu vực và đơn vị để chuyển mã thành tên
  useEffect(() => {
    Promise.all([
      areaApi.list({ fields: ['name', 'area_code', 'area_name'], limit_page_length: 500 }),
      unitApi.list({ fields: ['name', 'unit_code', 'unit_name'], limit_page_length: 500 }),
    ]).then(([a, u]) => { setAreas(a); setUnits(u) }).catch(() => {/* silent */})
  }, [])

  const areaNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    areas.forEach(a => {
      if (a.area_code) map[a.area_code] = a.area_name
      if (a.name) map[a.name] = a.area_name
    })
    return map
  }, [areas])

  const unitNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    units.forEach(u => {
      if (u.unit_code) map[u.unit_code] = u.unit_name
      if (u.name) map[u.name] = u.unit_name
    })
    return map
  }, [units])

  const getAreaName = (code: string | null | undefined) => (code ? (areaNameMap[code] || code) : '-')
  const getUnitName = (code: string) => unitNameMap[code] || code

  const fetchData = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getPeriodicReport(range as ReportFilter)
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

  const incChange = data?.comparison.incident_change_pct ?? 0
  const compChange = data?.comparison.completion_rate_change_pct ?? 0
  const lightStatus = data?.light_status ?? data?.tree_status

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Báo cáo Tổng hợp Định kỳ</Typography>
          <Typography variant="body2" color="text.secondary">
            {loading || !data
              ? 'So sánh kỳ hiện tại với kỳ trước'
              : `Kỳ: ${data.period.label} so với ${data.previous_period.label}`}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          <ExportButton
            disabled={!data}
            onExport={() => data && exportPeriodicReport(data)}
            label="Xuất Excel"
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* Period comparison banner */}
      {!loading && data && (
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Kỳ báo cáo:</strong> {data.period.from} → {data.period.to} ({data.period.label})
          &nbsp;|&nbsp;
          <strong>Kỳ so sánh:</strong> {data.previous_period.from} → {data.previous_period.to} ({data.previous_period.label})
        </Alert>
      )}

      {/* KPI Comparison */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          {
            title: 'Tổng sự cố',
            value: loading ? '…' : (data?.incident_summary.total_incidents ?? 0),
            color: 'danger' as const,
            icon: 'ri-alarm-warning-line',
            extra: loading ? null : <ChangePct value={incChange} />,
          },
          {
            title: 'Tỷ lệ hoàn thành KH',
            value: loading ? '…' : `${data?.plan_summary.avg_completion_rate ?? 0}%`,
            color: (data?.plan_summary.avg_completion_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
            icon: 'ri-checkbox-circle-line',
            extra: loading ? null : <ChangePct value={compChange} />,
          },
          {
            title: 'Phiếu hoàn thành',
            value: loading ? '…' : (data?.work_order_summary.total_completed ?? 0),
            color: 'info' as const,
            icon: 'ri-file-list-3-line',
          },
          {
            title: 'Đúng hạn phiếu CV',
            value: loading ? '…' : `${data?.work_order_summary.on_time_rate ?? 0}%`,
            color: (data?.work_order_summary.on_time_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
            icon: 'ri-time-line',
          },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={3} key={idx}>
            {loading
              ? <Card><CardContent><Skeleton height={60} /></CardContent></Card>
              : <ReportKpiCard title={kpi.title} value={kpi.value} color={kpi.color} icon={kpi.icon} />}
          </Grid>
        ))}
      </Grid>

      {/* Detail cards */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {/* Light Status */}
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle2" fontWeight={700} color="primary" sx={{ mb: 1 }}>
                Tình trạng đèn đường
              </Typography>
              <Divider sx={{ mb: 1 }} />
              {loading ? <Skeleton variant="rectangular" height={120} /> : (
                <TableContainer>
                  <Table size="small">
                    <TableBody>
                      <SummaryRow label="Tổng đèn" value={(lightStatus?.total_lights ?? 0).toLocaleString()} />
                      <SummaryRow label="Đèn bị lỗi" value={lightStatus?.faulty_lights ?? 0} />
                      <SummaryRow
                        label="Tỷ lệ lỗi"
                        value={`${lightStatus?.total_lights ? Math.round((lightStatus.faulty_lights ?? 0) / lightStatus.total_lights * 1000) / 10 : 0}%`}
                      />
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Incident Summary */}
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle2" fontWeight={700} color="error" sx={{ mb: 1 }}>
                Tổng kết Sự cố
              </Typography>
              <Divider sx={{ mb: 1 }} />
              {loading ? <Skeleton variant="rectangular" height={120} /> : (
                <TableContainer>
                  <Table size="small">
                    <TableBody>
                      <SummaryRow label="Tổng sự cố" value={data?.incident_summary.total_incidents ?? 0} />
                      <SummaryRow
                        label="Khẩn cấp"
                        value={
                          <Chip
                            label={data?.incident_summary.emergency_count ?? 0}
                            size="small"
                            color={(data?.incident_summary.emergency_count ?? 0) > 0 ? 'error' : 'default'}
                          />
                        }
                      />
                      <SummaryRow label="Tỷ lệ đúng hạn" value={`${data?.incident_summary.on_time_rate ?? 0}%`} />
                      <SummaryRow label="TG xử lý TB (h)" value={data?.incident_summary.avg_resolution_hours ?? 0} />
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Plan Summary */}
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle2" fontWeight={700} color="warning.dark" sx={{ mb: 1 }}>
                Kế hoạch
              </Typography>
              <Divider sx={{ mb: 1 }} />
              {loading ? <Skeleton variant="rectangular" height={120} /> : (
                <TableContainer>
                  <Table size="small">
                    <TableBody>
                      <SummaryRow label="Tổng kế hoạch" value={data?.plan_summary.total_plans ?? 0} />
                      <SummaryRow label="Đúng tiến độ" value={data?.plan_summary.on_track ?? 0} />
                      <SummaryRow label="Chậm tiến độ" value={data?.plan_summary.delayed ?? 0} />
                      <SummaryRow label="Hoàn thành TB" value={`${data?.plan_summary.avg_completion_rate ?? 0}%`} />
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Work Order Summary */}
        <Grid item xs={12} sm={6} md={3}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle2" fontWeight={700} color="success.dark" sx={{ mb: 1 }}>
                Phiếu công việc
              </Typography>
              <Divider sx={{ mb: 1 }} />
              {loading ? <Skeleton variant="rectangular" height={120} /> : (
                <TableContainer>
                  <Table size="small">
                    <TableBody>
                      <SummaryRow label="Đã hoàn thành" value={data?.work_order_summary.total_completed ?? 0} />
                      <SummaryRow label="Đúng hạn" value={`${data?.work_order_summary.on_time_rate ?? 0}%`} />
                      <SummaryRow label="Tỷ lệ rework" value={`${data?.work_order_summary.rework_rate ?? 0}%`} />
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Unit Performance Top 5 */}
      <Card>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
            Top 5 Đơn vị thực hiện trong kỳ
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={200} />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableBody>
                  <TableRow sx={{ bgcolor: 'grey.100' }}>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12 }}>#</TableCell>
                    <TableCell sx={{ fontWeight: 600, fontSize: 12 }}>Đơn vị</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12 }}>Giao</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12 }}>Đúng hạn</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, fontSize: 12 }}>N.Thu Pass</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 600, fontSize: 12 }}>Điểm</TableCell>
                  </TableRow>
                  {(data?.unit_performance ?? []).map((unit, idx) => (
                    <TableRow key={idx} hover>
                      <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                      <TableCell sx={{ fontSize: 13 }}>{getUnitName(unit.unit_name)}</TableCell>
                      <TableCell align="right">{unit.total_assigned}</TableCell>
                      <TableCell align="right">
                        <Chip
                          label={`${unit.on_time_rate}%`}
                          size="small"
                          color={unit.on_time_rate >= 70 ? 'success' : unit.on_time_rate >= 50 ? 'warning' : 'error'}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Chip
                          label={`${unit.pass_rate}%`}
                          size="small"
                          color={unit.pass_rate >= 80 ? 'success' : 'warning'}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          label={unit.score}
                          size="small"
                          color={unit.score >= 75 ? 'success' : unit.score >= 50 ? 'warning' : 'error'}
                        />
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
