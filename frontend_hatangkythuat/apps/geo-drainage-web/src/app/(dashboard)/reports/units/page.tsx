'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { getDefaultDateRange, formatDateShortVN as formatDate } from '@/utils/datetime'
import { useDebouncedEffect } from '@/lib/hooks/useDebouncedEffect'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'
import { useTheme } from '@mui/material/styles'

import { drainageReportApi as reportApi } from '@/lib/services/drainageReportApi'
import { unitApi } from '@/lib/services/greenTreeApi'
import type { DrainageUnitPerformanceItem as UnitPerformanceItem } from '@/lib/types/drainage-reports'
import type { Unit } from '@/models/unit'
import { ReportKpiCard, DateRangeFilter, RankingTable, ScoreBadge, PctBar, ExportButton, InfraTypeToggle, LoadingOverlay } from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportUnitPerformanceReport } from '@/lib/utils/exportExcel'
import type { RankingColumn } from '@/components/reports/RankingTable'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'

export default function UnitsReportPage() {
  const theme = useTheme()
  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ months: 3 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<UnitPerformanceItem[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    unitApi.list({ fields: ['name', 'unit_code', 'unit_name'], limit_page_length: 500 })
      .then(setUnits)
      .catch(() => {})
  }, [])


  const unitNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    units.forEach(u => {
      if (u.unit_code) map[u.unit_code] = u.unit_name
      if (u.name) map[u.name] = u.unit_name
    })
    return map
  }, [units])


  const getUnitName = (code: string) => unitNameMap[code] || code

  const fetchData = useCallback(async (range: typeof dateRange, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getUnitPerformanceReport({ ...range, infrastructure_type })
      setData(Array.isArray(result) ? result : [])
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(dateRange, infraType), [dateRange, infraType, fetchData], 500)

  const avgScore = data.length
    ? Math.round(data.reduce((s, u) => s + u.score, 0) / data.length * 10) / 10
    : 0
  const topUnit = data[0]?.unit_name ? getUnitName(data[0].unit_name) : '-'

  const columns: RankingColumn<UnitPerformanceItem>[] = [
    {
      field: 'unit_name',
      header: 'Đơn vị',
      render: (val: string) => getUnitName(val),
    },
    { field: 'total_assigned', header: 'Giao', align: 'right' },
    {
      field: 'on_time_rate',
      header: 'Đúng hạn',
      align: 'right',
      width: 130,
      render: (val: number) => <PctBar pct={val} color="#388E3C" />,
    },
    {
      field: 'pass_rate',
      header: 'N. Thu Pass',
      align: 'right',
      width: 130,
      render: (val: number) => <PctBar pct={val} color="#1976D2" />,
    },
    {
      field: 'overdue_rate',
      header: 'Quá hạn',
      align: 'right',
      width: 130,
      render: (val: number) => <PctBar pct={val} color="#D32F2F" />,
    },
    {
      field: 'score',
      header: 'Điểm',
      align: 'center',
      render: (val: number) => <ScoreBadge score={val} />,
    },
  ]

  const chartData = data.slice(0, 8).map(u => {
    const name = getUnitName(u.unit_name)
    return {
      name: name?.length > 20 ? name.slice(0, 20) + '…' : name,
      'Đúng hạn': u.on_time_rate,
      'Quá hạn': u.overdue_rate,
    }
  })

  const isFirstLoad = loading && data.length === 0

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
              Hiệu suất Đơn vị Thực hiện
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Xếp hạng và đánh giá các đơn vị thi công {infraType === 'DRAINAGE' ? 'thoát nước' : infraType === 'WATER_SUPPLY' ? 'cấp nước' : infraType === 'ELECTRIC_CABLE' ? 'cáp điện ngầm' : infraType === 'TELECOM_CABLE' ? 'cáp viễn thông' : 'hạ tầng ngầm'}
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
                disabled={!data?.length}
                variant="contained"
                color="success"
                onExport={() => data?.length && exportUnitPerformanceReport(data, dateRange)}
                sx={{ 
                  fontWeight: 600,
                  backgroundColor: '#2e7d32', // green color
                  color: '#ffffff',
                  '&:hover': {
                    backgroundColor: '#1b5e20'
                  }
                }}
              />
            </Box>
          </Box>
        </Box>

        {/* Row 2: Report Time Display & Custom Date range inputs */}
        <Box sx={{ 
          mt: 2, 
          pt: 2, 
          borderTop: '1px dashed', 
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2
        }}>
          <Typography variant="body2" color="primary.main" fontWeight={600} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <i className="ri-calendar-check-line" style={{ fontSize: '1.1rem', color: '#1E88E5' }} />
            Thời gian báo cáo: {formatDate(dateRange.from_date)} – {formatDate(dateRange.to_date)}
          </Typography>

          {(activePreset === 'custom' || activePreset === null) && (
            <Box sx={{ 
              display: 'flex',
              alignItems: 'center',
              gap: 2,
            }}>
              <Typography variant="body2" fontWeight={600} color="text.secondary">
                Chọn khoảng thời gian:
              </Typography>
              <Stack direction="row" gap={1.5} alignItems="center">
                <TextField
                  size="small"
                  type="date"
                  label="Từ ngày"
                  value={dateRange.from_date}
                  onChange={e => setDateRange(prev => ({ ...prev, from_date: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 160 }}
                />
                <Box sx={{ color: 'text.secondary', fontSize: 14 }}>–</Box>
                <TextField
                  size="small"
                  type="date"
                  label="Đến ngày"
                  value={dateRange.to_date}
                  onChange={e => setDateRange(prev => ({ ...dateRange, to_date: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                  sx={{ width: 160 }}
                />
              </Stack>
            </Box>
          )}
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {isFirstLoad ? (
        <Box>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {[0, 1, 2].map((idx) => (
              <Grid item xs={12} sm={4} key={idx}>
                <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: '20px' }}>
                    <Skeleton variant="text" width="60%" sx={{ mb: 1 }} />
                    <Skeleton variant="rectangular" width="40%" height={32} sx={{ borderRadius: '6px' }} />
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          <Card sx={{ mb: 2, borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent>
              <Skeleton variant="rectangular" height={260} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent>
              <Skeleton variant="rectangular" height={300} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
        </Box>
      ) : (
        <LoadingOverlay loading={loading}>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {[
              { title: 'Tổng đơn vị', value: data.length, color: 'info' as const, icon: 'ri-building-line' },
              { title: 'Điểm TB', value: avgScore, color: avgScore >= 70 ? 'success' as const : 'warning' as const, icon: 'ri-star-line' },
              { title: 'Đơn vị dẫn đầu', value: topUnit, color: 'success' as const, icon: 'ri-trophy-line' },
            ].map((kpi, idx) => (
              <Grid item xs={12} sm={4} key={idx}>
                <ReportKpiCard {...kpi} />
              </Grid>
            ))}
          </Grid>

          <Card sx={{ mb: 2, borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                So sánh Đúng hạn vs Quá hạn (%)
              </Typography>
              <Box sx={{ 
                '& .recharts-cartesian-grid-horizontal line, & .recharts-cartesian-grid-vertical line': {
                  stroke: `${theme.palette.divider} !important`,
                },
                '& .recharts-text': {
                  fill: `${theme.palette.text.secondary} !important`,
                },
                '& .recharts-legend-item-text': {
                  color: `${theme.palette.text.primary} !important`,
                }
              }}>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={chartData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                    <YAxis dataKey="name" type="category" width={160} tick={{ fontSize: 11 }} />
                    <Tooltip 
                      formatter={(v: number) => `${v}%`}
                      contentStyle={{
                        backgroundColor: theme.palette.background.paper,
                        borderColor: theme.palette.divider,
                        borderRadius: 8,
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                      }}
                      labelStyle={{ color: theme.palette.text.secondary }}
                      itemStyle={{ color: theme.palette.text.primary }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Đúng hạn" fill="#388E3C" radius={[0, 2, 2, 0]} />
                    <Bar dataKey="Quá hạn" fill="#D32F2F" radius={[0, 2, 2, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>

          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <RankingTable
                title="Bảng xếp hạng đơn vị"
                rows={data}
                columns={columns}
                maxHeight={480}
              />
            </CardContent>
          </Card>
        </LoadingOverlay>
      )}
    </Box>
  )
}
