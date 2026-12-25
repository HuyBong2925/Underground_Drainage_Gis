'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { getDefaultDateRange, formatDateShortVN as formatDate } from '@/utils/datetime'
import { useDebouncedEffect } from '@/lib/hooks/useDebouncedEffect'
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
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'

import { drainageReportApi as reportApi } from '@/lib/services/drainageReportApi'
import { areaApi, unitApi } from '@/lib/services/greenTreeApi'
import type { DrainagePeriodicReport as PeriodicReport, DrainageReportFilter as ReportFilter } from '@/lib/types/drainage-reports'
import type { Area } from '@/models/area'
import type { Unit } from '@/models/unit'
import { ReportKpiCard, DateRangeFilter, ExportButton, InfraTypeToggle, LoadingOverlay } from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportPeriodicReport } from '@/lib/utils/exportExcel'

function ChangePct({ value }: { value: number }) {
  const isPos = value > 0
  const isZero = value === 0
  return (
    <Chip
      label={isZero ? '—' : `${isPos ? '+' : ''}${value}%`}
      size="small"
      color={isZero ? 'default' : isPos ? 'error' : 'success'}
      variant="outlined"
      sx={{ fontWeight: 600, fontSize: '0.75rem' }}
    />
  )
}

function SummaryRow({ label, value, prev }: { label: string; value: React.ReactNode; prev?: React.ReactNode }) {
  return (
    <TableRow sx={{ '&:last-child td': { borderBottom: 0 } }}>
      <TableCell sx={{ color: 'text.secondary', fontSize: 13, py: 1, pl: 0 }}>{label}</TableCell>
      <TableCell align="right" sx={{ fontWeight: 600, fontSize: 13, py: 1 }}>{value}</TableCell>
      {prev !== undefined && <TableCell align="right" sx={{ fontSize: 12, color: 'text.secondary', py: 1, pr: 0 }}>{prev}</TableCell>}
    </TableRow>
  )
}

export default function PeriodicReportPage() {
  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ months: 3 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<PeriodicReport | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      areaApi.list({ fields: ['name', 'area_code', 'area_name'], limit_page_length: 500 }),
      unitApi.list({ fields: ['name', 'unit_code', 'unit_name'], limit_page_length: 500 }),
    ]).then(([a, u]) => { setAreas(a); setUnits(u) }).catch(() => {})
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

  const fetchData = useCallback(async (range: typeof dateRange, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getPeriodicReport({ ...range, infrastructure_type } as ReportFilter)
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(dateRange, infraType), [dateRange, infraType, fetchData], 500)

  const isAssetStatusAll = !infraType
  const assetStatusSingle = !isAssetStatusAll
    ? (data?.asset_status as { total_areas: number; total_assets: number; highest_risk_area: string | null; avg_blocked_rate: number } | undefined)
    : undefined
  const assetStatusAll = isAssetStatusAll
    ? (data?.asset_status as {
        drainage: typeof assetStatusSingle
        water_supply: typeof assetStatusSingle
        electric_cable: typeof assetStatusSingle
        telecom_cable: typeof assetStatusSingle
      } | undefined)
    : undefined

  const incChange = data?.comparison.incident_change_pct ?? 0
  const compChange = data?.comparison.completion_rate_change_pct ?? 0

  const isFirstLoad = loading && !data

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      {/* Premium Page Header */}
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
              Báo cáo Tổng hợp Định kỳ
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              {isFirstLoad
                ? 'So sánh kỳ hiện tại với kỳ trước'
                : `Kỳ: ${data?.period.label} so với ${data?.previous_period.label}`}
            </Typography>
          </Box>
          <Box 
            sx={{ 
              display: 'flex', 
              flexDirection: 'column', 
              gap: 1, 
              alignItems: 'flex-start' 
            }}
          >
            <InfraTypeToggle value={infraType} onChange={setInfraType} />
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'nowrap' }}>
              <DateRangeFilter
                value={dateRange}
                onChange={setDateRange}
                activePreset={activePreset}
                onActivePresetChange={setActivePreset}
                hideInputs={true}
              />
              <ExportButton
                disabled={!data}
                variant="contained"
                color="success"
                onExport={() => data && exportPeriodicReport(data)}
                sx={{ 
                  fontWeight: 600,
                  borderRadius: '8px',
                  px: 2,
                  backgroundColor: 'var(--mui-palette-success-main)',
                  color: '#ffffff',
                  '&:hover': {
                    backgroundColor: 'var(--mui-palette-success-dark)'
                  }
                }}
              />
            </Box>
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

      {!isFirstLoad && data && (
        <Alert severity="info" sx={{ mb: 3, borderRadius: '8px', fontWeight: 500 }}>
          <strong>Kỳ báo cáo:</strong> {data.period.from} → {data.period.to} ({data.period.label})
          &nbsp;|&nbsp;
          <strong>Kỳ so sánh:</strong> {data.previous_period.from} → {data.previous_period.to} ({data.previous_period.label})
        </Alert>
      )}

      {/* KPI Section */}
      {isFirstLoad ? (
        <Grid container spacing={2.5} sx={{ mb: 3 }}>
          {[0, 1, 2, 3].map((idx) => (
            <Grid item xs={6} sm={3} key={idx}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: '20px' }}>
                  <Skeleton variant="text" width="60%" sx={{ mb: 1 }} />
                  <Skeleton variant="rectangular" width="40%" height={36} sx={{ borderRadius: '6px' }} />
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : (
        <Box sx={{ mb: 3 }}>
          <LoadingOverlay loading={loading}>
            <Grid container spacing={2.5}>
              {[
                {
                  title: 'Tổng sự cố',
                  value: data?.incident_summary.total_incidents ?? 0,
                  color: 'danger' as const,
                  icon: 'ri-alarm-warning-line',
                  trend: incChange,
                  trendLabel: 'so với kỳ trước'
                },
                {
                  title: 'Tỷ lệ hoàn thành KH',
                  value: `${Math.round(data?.plan_summary.avg_completion_rate ?? 0)}%`,
                  color: (data?.plan_summary.avg_completion_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
                  icon: 'ri-checkbox-circle-line',
                  trend: compChange,
                  trendLabel: 'so với kỳ trước'
                },
                {
                  title: 'Phiếu hoàn thành',
                  value: data?.work_order_summary.total_completed ?? 0,
                  color: 'info' as const,
                  icon: 'ri-file-list-3-line',
                },
                {
                  title: 'Đúng hạn phiếu CV',
                  value: `${Math.round(data?.work_order_summary.on_time_rate ?? 0)}%`,
                  color: (data?.work_order_summary.on_time_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
                  icon: 'ri-time-line',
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

      {/* Summary grid */}
      {isFirstLoad ? (
        <Grid container spacing={2.5} sx={{ mb: 2.5 }}>
          {[0, 1, 2, 3].map((idx) => (
            <Grid item xs={12} sm={6} md={3} key={idx}>
              <Skeleton variant="rectangular" height={160} sx={{ borderRadius: '12px' }} />
            </Grid>
          ))}
        </Grid>
      ) : (
        <Box sx={{ mb: 2.5 }}>
          <LoadingOverlay loading={loading}>
            <Grid container spacing={2.5}>
              <Grid item xs={12} sm={6} md={3}>
                <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="primary" sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                      Tình trạng tài sản
                    </Typography>
                    <Divider sx={{ mb: 1 }} />
                    {isAssetStatusAll ? (
                      <Stack gap={1.5}>
                        {([
                          { label: 'Thoát nước', s: assetStatusAll?.drainage },
                          { label: 'Cấp nước', s: assetStatusAll?.water_supply },
                          { label: 'Cáp điện ngầm', s: assetStatusAll?.electric_cable },
                          { label: 'Cáp viễn thông', s: assetStatusAll?.telecom_cable },
                        ] as const).map(({ label, s }) => (
                          <Box key={label}>
                            <Typography variant="caption" fontWeight={700} color="text.secondary">{label}</Typography>
                            <TableContainer sx={{ border: 'none' }}>
                              <Table size="small">
                                <TableBody>
                                  <SummaryRow label="Tổng tài sản" value={(s?.total_assets ?? 0).toLocaleString()} />
                                  <SummaryRow label="Tỷ lệ tắc nghẽn TB (%)" value={`${Math.round(s?.avg_blocked_rate ?? 0)}%`} />
                                </TableBody>
                              </Table>
                            </TableContainer>
                          </Box>
                        ))}
                      </Stack>
                    ) : (
                      <TableContainer sx={{ border: 'none' }}>
                        <Table size="small">
                          <TableBody>
                            <SummaryRow label="Tổng khu vực" value={assetStatusSingle?.total_areas ?? 0} />
                            <SummaryRow label="Tổng tài sản" value={(assetStatusSingle?.total_assets ?? 0).toLocaleString()} />
                            <SummaryRow label="Khu vực rủi ro cao nhất" value={getAreaName(assetStatusSingle?.highest_risk_area)} />
                            <SummaryRow label="Tỷ lệ tắc nghẽn TB (%)" value={`${Math.round(assetStatusSingle?.avg_blocked_rate ?? 0)}%`} />
                          </TableBody>
                        </Table>
                      </TableContainer>
                    )}
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} sm={6} md={3}>
                <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="error" sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                      Tổng kết Sự cố
                    </Typography>
                    <Divider sx={{ mb: 1 }} />
                    <TableContainer sx={{ border: 'none' }}>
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
                                sx={{ fontWeight: 600, fontSize: '0.75rem', height: 20 }}
                              />
                            }
                          />
                          <SummaryRow label="Tỷ lệ đúng hạn" value={`${Math.round(data?.incident_summary.on_time_rate ?? 0)}%`} />
                          <SummaryRow label="TG xử lý TB (h)" value={data?.incident_summary.avg_resolution_hours ?? 0} />
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} sm={6} md={3}>
                <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="warning.dark" sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                      Kế hoạch vận hành
                    </Typography>
                    <Divider sx={{ mb: 1 }} />
                    <TableContainer sx={{ border: 'none' }}>
                      <Table size="small">
                        <TableBody>
                          <SummaryRow label="Tổng kế hoạch" value={data?.plan_summary.total_plans ?? 0} />
                          <SummaryRow label="Đúng tiến độ" value={data?.plan_summary.on_track ?? 0} />
                          <SummaryRow label="Chậm tiến độ" value={data?.plan_summary.delayed ?? 0} />
                          <SummaryRow label="Hoàn thành TB" value={`${Math.round(data?.plan_summary.avg_completion_rate ?? 0)}%`} />
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </CardContent>
                </Card>
              </Grid>

              <Grid item xs={12} sm={6} md={3}>
                <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: 2.5 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="success.dark" sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                      Phiếu công việc
                    </Typography>
                    <Divider sx={{ mb: 1 }} />
                    <TableContainer sx={{ border: 'none' }}>
                      <Table size="small">
                        <TableBody>
                          <SummaryRow label="Đã hoàn thành" value={data?.work_order_summary.total_completed ?? 0} />
                          <SummaryRow label="Đúng hạn" value={`${Math.round(data?.work_order_summary.on_time_rate ?? 0)}%`} />
                          <SummaryRow label="Tỷ lệ làm lại (rework)" value={`${Math.round(data?.work_order_summary.rework_rate ?? 0)}%`} />
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </CardContent>
                </Card>
              </Grid>
            </Grid>
          </LoadingOverlay>
        </Box>
      )}

      {/* Top 5 Units Table */}
      {isFirstLoad ? (
        <Skeleton variant="rectangular" height={260} sx={{ borderRadius: '12px' }} />
      ) : (
        <LoadingOverlay loading={loading}>
          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle1" fontWeight={750} sx={{ mb: 2, color: 'text.primary', letterSpacing: '-0.2px' }}>
                Top 5 Đơn vị thực hiện hiệu quả nhất trong kỳ
              </Typography>
              <TableContainer sx={{ maxHeight: 400 }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, fontSize: 13, color: 'text.secondary', bgcolor: 'background.paper', py: 1.5 }}>#</TableCell>
                      <TableCell sx={{ fontWeight: 700, fontSize: 13, color: 'text.secondary', bgcolor: 'background.paper', py: 1.5 }}>Đơn vị</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 13, color: 'text.secondary', bgcolor: 'background.paper', py: 1.5 }}>Giao</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 13, color: 'text.secondary', bgcolor: 'background.paper', py: 1.5 }}>Đúng hạn</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700, fontSize: 13, color: 'text.secondary', bgcolor: 'background.paper', py: 1.5 }}>N.Thu Đạt</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700, fontSize: 13, color: 'text.secondary', bgcolor: 'background.paper', py: 1.5 }}>Đánh giá</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.unit_performance ?? []).map((unit, idx) => (
                      <TableRow key={idx} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                        <TableCell sx={{ fontSize: 13, fontWeight: 500 }}>{getUnitName(unit.unit_name)}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 500 }}>{unit.total_assigned}</TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${Math.round(unit.on_time_rate)}%`}
                            size="small"
                            color={unit.on_time_rate >= 70 ? 'success' : unit.on_time_rate >= 50 ? 'warning' : 'error'}
                            variant="outlined"
                            sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${Math.round(unit.pass_rate)}%`}
                            size="small"
                            color={unit.pass_rate >= 80 ? 'success' : 'warning'}
                            variant="outlined"
                            sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                          />
                        </TableCell>
                        <TableCell align="center">
                          <Chip
                            label={unit.score}
                            size="small"
                            color={unit.score >= 75 ? 'success' : unit.score >= 50 ? 'warning' : 'error'}
                            sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </LoadingOverlay>
      )}
    </Box>
  )
}
