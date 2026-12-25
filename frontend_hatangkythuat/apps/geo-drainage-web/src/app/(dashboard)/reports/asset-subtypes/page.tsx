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
import { useTheme } from '@mui/material/styles'

import { drainageReportApi } from '@/lib/services/drainageReportApi'
import type { SubtypeReport, DrainageReportFilter } from '@/lib/types/drainage-reports'
import {
  ReportKpiCard,
  DistributionChart,
  DateRangeFilter,
  ExportButton,
  InfraTypeToggle,
  LoadingOverlay,
} from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportSubtypeReport } from '@/lib/utils/exportExcel'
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

const SUBTYPE_MAP: Record<string, string> = {
  'Drain Pipe': 'Đường cống',
  'Catch Basin': 'Hố ga thu nước',
  'Drain Inlet': 'Miệng thu nước',
  'Drainage Channel': 'Mương/kênh',
  'Drainage Outfall': 'Cửa xả',
  'Retention Pond': 'Hồ điều hòa',
  'Pumping Station': 'Trạm bơm',
  'Water Pipe': 'Tuyến ống cấp nước',
  'Water Valve': 'Van chặn',
  'Water Hydrant': 'Trụ cứu hỏa',
  'Air Valve': 'Van xả khí',
  'PRV Valve': 'Van giảm áp',
}

export default function AssetSubtypeReportPage() {
  const theme = useTheme()
  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ years: 1 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<SubtypeReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const fetchData = useCallback(async (range: typeof dateRange, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await drainageReportApi.getSubtypeReport({ ...range, infrastructure_type } as DrainageReportFilter)
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(dateRange, infraType), [dateRange, infraType, fetchData], 500)

  const subtypes = !data
    ? []
    : 'by_subtype' in data
      ? data.by_subtype
      : [
          ...data.drainage.by_subtype,
          ...data.water_supply.by_subtype,
          ...data.electric_cable.by_subtype,
          ...data.telecom_cable.by_subtype,
        ]

  const mostBlockedSubtype = subtypes.length
    ? subtypes.reduce((max, s) => (s.blocked_count > max.blocked_count ? s : max), subtypes[0]).asset_subtype
    : null

  const exportData = {
    by_subtype: subtypes,
    summary: {
      total_subtypes: subtypes.length,
      most_blocked_subtype: mostBlockedSubtype,
      total_assets: subtypes.reduce((sum, s) => sum + s.total_assets, 0),
      total_blocked: subtypes.reduce((sum, s) => sum + s.blocked_count, 0),
    },
  }

  const barData = subtypes.map(s => ({
    name: SUBTYPE_MAP[s.asset_subtype] || s.asset_subtype,
    'Tổng tài sản': s.total_assets,
    'Tắc nghẽn': s.blocked_count,
    'Sự cố': s.incident_count,
  }))

  const pieLabels = subtypes.map(s => SUBTYPE_MAP[s.asset_subtype] || s.asset_subtype)
  const pieValues = subtypes.map(s => s.total_assets)
  const pieColors = ['#1976D2', '#388E3C', '#F57C00', '#7B1FA2', '#D32F2F', '#00838F', '#5D4037']

  const totalEmergency = subtypes.reduce((sum, s) => sum + s.emergency_count, 0)
  const avgBlockedRate = subtypes.length > 0
    ? Math.round(subtypes.reduce((sum, s) => sum + s.blocked_rate, 0) / subtypes.length * 10) / 10
    : 0

  const isFirstLoad = loading && !data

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
              Phân tích theo Loại tài sản
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Thống kê tình trạng, sự cố và kiểm tra theo loại tài sản {infraType === 'DRAINAGE' ? 'thoát nước' : infraType === 'WATER_SUPPLY' ? 'cấp nước' : 'hạ tầng ngầm'}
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
                onExport={() => data && exportSubtypeReport(exportData, dateRange)}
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
                  onChange={e => setDateRange(prev => ({ ...prev, to_date: e.target.value }))}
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
            {[0, 1, 2, 3].map((idx) => (
              <Grid item xs={6} sm={3} key={idx}>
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
              <Skeleton variant="rectangular" height={300} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={8}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 3 }}>
                  <Skeleton variant="rectangular" height={340} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Box>
      ) : (
        <LoadingOverlay loading={loading}>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {[
              {
                title: 'Tổng tài sản',
                value: subtypes.reduce((sum, s) => sum + s.total_assets, 0).toLocaleString(),
                color: 'info' as const,
                icon: 'ri-database-2-line',
              },
              {
                title: 'Loại tắc nghẽn nhiều nhất',
                value: (mostBlockedSubtype ? (SUBTYPE_MAP[mostBlockedSubtype] || mostBlockedSubtype) : '-'),
                color: 'danger' as const,
                icon: 'ri-error-warning-line',
              },
              {
                title: 'Tỷ lệ tắc nghẽn TB',
                value: `${avgBlockedRate}%`,
                color: avgBlockedRate > 10 ? 'danger' as const : avgBlockedRate > 5 ? 'warning' as const : 'success' as const,
                icon: 'ri-percent-line',
              },
              {
                title: 'Tài sản khẩn cấp',
                value: totalEmergency,
                color: totalEmergency > 0 ? 'danger' as const : 'success' as const,
                icon: 'ri-alarm-warning-line',
              },
            ].map((kpi, idx) => (
              <Grid item xs={6} sm={3} key={idx}>
                <ReportKpiCard {...kpi} />
              </Grid>
            ))}
          </Grid>

          <Card sx={{ mb: 2, borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                So sánh loại tài sản — Số lượng, Tắc nghẽn & Sự cố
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
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={barData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={130} tick={{ fontSize: 11 }} />
                    <Tooltip 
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
                    <Bar dataKey="Tổng tài sản" fill="#1976D2" radius={[0, 2, 2, 0]} />
                    <Bar dataKey="Tắc nghẽn" fill="#D32F2F" radius={[0, 2, 2, 0]} />
                    <Bar dataKey="Sự cố" fill="#F57C00" radius={[0, 2, 2, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>

          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <DistributionChart
                    title="Phân bổ tài sản theo loại"
                    labels={pieLabels}
                    values={pieValues}
                    colors={pieColors}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={8}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 2, letterSpacing: '-0.1px' }}>
                    Chi tiết theo loại tài sản
                  </Typography>
                  <TableContainer sx={{ maxHeight: 400 }}>
                    <Table size="small" stickyHeader sx={{ '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ fontWeight: 650, py: 1.5 }}>#</TableCell>
                          <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Loại tài sản</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Số lượng</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Tắc nghẽn</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Tỷ lệ tắc</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Khẩn cấp</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Sự cố</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Đã kiểm tra</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 650, py: 1.5 }}>Độ phủ KT</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {subtypes.map((row, idx) => (
                          <TableRow key={idx} hover>
                            <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                            <TableCell sx={{ fontWeight: 500 }}>{SUBTYPE_MAP[row.asset_subtype] || row.asset_subtype}</TableCell>
                            <TableCell align="right">{row.total_assets.toLocaleString()}</TableCell>
                            <TableCell align="right">
                              {row.blocked_count > 0
                                ? <Chip label={row.blocked_count} color="error" size="small" sx={{ fontWeight: 600 }} />
                                : row.blocked_count}
                            </TableCell>
                            <TableCell align="right">
                              <Chip
                                label={`${Math.round(row.blocked_rate)}%`}
                                size="small"
                                color={row.blocked_rate >= 15 ? 'error' : row.blocked_rate >= 5 ? 'warning' : 'success'}
                                variant="outlined"
                                sx={{ fontWeight: 600 }}
                              />
                            </TableCell>
                            <TableCell align="right">
                              {row.emergency_count > 0
                                ? <Chip label={row.emergency_count} color="error" size="small" variant="outlined" sx={{ fontWeight: 600 }} />
                                : 0}
                            </TableCell>
                            <TableCell align="right">{row.incident_count}</TableCell>
                            <TableCell align="right">{row.assets_inspected}</TableCell>
                            <TableCell align="right">
                              <Chip
                                label={`${row.inspection_coverage}%`}
                                size="small"
                                color={row.inspection_coverage >= 80 ? 'success' : row.inspection_coverage >= 50 ? 'warning' : 'default'}
                                variant="outlined"
                                sx={{ fontWeight: 600 }}
                              />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </LoadingOverlay>
      )}
    </Box>
  )
}
