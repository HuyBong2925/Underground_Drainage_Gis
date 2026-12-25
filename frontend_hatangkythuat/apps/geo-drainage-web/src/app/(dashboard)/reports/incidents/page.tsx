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
import Chip from '@mui/material/Chip'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'
import GlobalStyles from '@mui/material/GlobalStyles'

import { drainageReportApi as reportApi } from '@/lib/services/drainageReportApi'
import { areaApi } from '@/lib/services/greenTreeApi'
import type { DrainageIncidentReport as IncidentReport } from '@/lib/types/drainage-reports'
import type { Area } from '@/models/area'
import {
  ReportKpiCard,
  TrendChart,
  DistributionChart,
  DateRangeFilter,
  RankingTable,
  ExportButton,
  PctBar,
  InfraTypeToggle,
  LoadingOverlay,
} from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportIncidentReport } from '@/lib/utils/exportExcel'
import type { RankingColumn } from '@/components/reports/RankingTable'
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap'

export default function IncidentsReportPage() {
  const incidentLevelMap = useDrainageCategoryMap('Drain Incident Level', 'incident_level')
  const incidentSourceMap = useDrainageCategoryMap('Drain Incident Source', 'incident_source')
  const incidentTypeMap = useDrainageCategoryMap('Drain Incident Type', 'incident_type')

  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ months: 3 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<IncidentReport | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    areaApi.list({ fields: ['name', 'area_code', 'area_name'], limit_page_length: 500 })
      .then(setAreas)
      .catch(() => {})
  }, [])

  const areaNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    areas.forEach(a => {
      if (a.area_code) map[a.area_code] = a.area_name
      if (a.name) map[a.name] = a.area_name
    })
    return map
  }, [areas])

  const fetchData = useCallback(async (range: typeof dateRange, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getIncidentReport({ ...range, infrastructure_type })
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(dateRange, infraType), [dateRange, infraType, fetchData], 500)

  const areaColumns: RankingColumn[] = [
    {
      field: 'area',
      header: 'Khu vực',
      render: (val: string, row: any) => row.area_name || areaNameMap[val] || val,
    },
    { field: 'count', header: 'Tổng sự cố', align: 'right' },
    {
      field: 'emergency_count',
      header: 'Khẩn cấp',
      align: 'right',
      render: (val) => val > 0 ? <Chip label={val} color="error" size="small" sx={{ fontWeight: 600 }} /> : val,
    },
  ]

  const isFirstLoad = loading && !data

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      {/* Premium Page Header */}
      <Box sx={{ 
        display: 'flex', 
        flexDirection: 'column',
        mb: 4
      }}>
        {/* Top Row: Title, Filters & Export */}
        <Box sx={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          flexWrap: 'wrap', 
          gap: 2 
        }}>
          <Box>
            <Typography variant="h5" fontWeight={750} sx={{ letterSpacing: '-0.5px', color: 'text.primary', mb: 0.5 }}>
              Phân tích Sự cố{infraType === 'DRAINAGE' ? ' Thoát nước' : infraType === 'WATER_SUPPLY' ? ' Cấp nước' : infraType === 'ELECTRIC_CABLE' ? ' Cáp điện ngầm' : infraType === 'TELECOM_CABLE' ? ' Viễn thông' : ' Hạ tầng ngầm'}
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Thống kê sự cố theo thời gian và khu vực địa lý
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
                onExport={() => data && exportIncidentReport(data, dateRange)}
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

      {error && <Alert severity="error" sx={{ mb: 3, borderRadius: '12px' }}>{error}</Alert>}

      {isFirstLoad ? (
        <Box>
          <Grid container spacing={3} sx={{ mb: 4 }}>
            {[0, 1, 2, 3, 4].map((idx) => (
              <Grid item xs={6} sm={4} md key={idx}>
                <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: '20px !important' }}>
                    <Skeleton variant="text" width="60%" height={20} sx={{ mb: 1 }} />
                    <Skeleton variant="rectangular" width="40%" height={32} sx={{ borderRadius: '6px' }} />
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)', mb: 4 }}>
            <CardContent sx={{ p: 2 }}>
              <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
          <Grid container spacing={3} sx={{ mb: 4 }}>
            {[0, 1, 2].map((idx) => (
              <Grid item xs={12} md={4} key={idx}>
                <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)', height: '100%' }}>
                  <CardContent sx={{ p: 2 }}>
                    <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
        </Box>
      ) : (
        <LoadingOverlay loading={loading}>
          <Grid container spacing={3} sx={{ mb: 4 }}>
            {[
              { title: 'Tổng sự cố', value: data?.summary?.total_incidents ?? 0, color: 'info' as const, icon: 'ri-alarm-warning-line' },
              { title: 'Khẩn cấp', value: data?.summary?.emergency_count ?? 0, color: 'danger' as const, icon: 'ri-error-warning-line' },
              { title: 'Tỷ lệ đúng hạn', value: `${Math.round(data?.summary?.on_time_rate ?? 0)}%`, color: (data?.summary?.on_time_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const, icon: 'ri-checkbox-circle-line' },
              { title: 'TG xử lý TB (giờ)', value: data?.summary?.avg_resolution_hours ?? 0, color: 'default' as const, icon: 'ri-time-line' },
              { title: 'Chưa xử lý', value: data?.summary?.open_count ?? 0, color: 'warning' as const, icon: 'ri-loader-3-line' },
            ].map((kpi, idx) => (
              <Grid item xs={6} sm={4} md key={idx}>
                <ReportKpiCard {...kpi} />
              </Grid>
            ))}
          </Grid>

          <Card sx={{ 
            borderRadius: '12px', 
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: '0 4px 18px 0 rgba(0, 0, 0, 0.02)',
            mb: 4,
            overflow: 'hidden'
          }}>
            <Box sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              px: 3, 
              py: 2, 
              borderBottom: '1px solid', 
              borderColor: 'divider',
              backgroundColor: 'rgba(0, 0, 0, 0.005)'
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <i className="ri-bar-chart-line" style={{ fontSize: '1.25rem', color: '#1E88E5' }} />
                <Typography variant="subtitle1" fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
                  Xu hướng sự cố theo thời gian
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                {data?.trend.group_by === 'day' ? 'Thống kê theo ngày' : data?.trend.group_by === 'week' ? 'Thống kê theo tuần' : 'Thống kê theo tháng'}
              </Typography>
            </Box>
            <CardContent sx={{ p: 3 }}>
              <TrendChart
                title=""
                type="bar"
                labels={data?.trend.labels ?? []}
                datasets={[{ label: 'Sự cố', data: data?.trend.values ?? [], color: '#1E88E5' }]}
                height={200}
              />
            </CardContent>
          </Card>

          <Grid container spacing={3} sx={{ mb: 4 }}>
            <Grid item xs={12} md={4}>
              <Card sx={{ 
                borderRadius: '12px', 
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: '0 4px 18px 0 rgba(0, 0, 0, 0.02)',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}>
                <Box sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  px: 3, 
                  py: 2, 
                  borderBottom: '1px solid', 
                  borderColor: 'divider',
                  backgroundColor: 'rgba(0, 0, 0, 0.005)'
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <i className="ri-shield-flash-line" style={{ fontSize: '1.25rem', color: '#E53935' }} />
                    <Typography variant="subtitle1" fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
                      Phân theo mức độ
                    </Typography>
                  </Box>
                </Box>
                <CardContent sx={{ p: 3, flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <DistributionChart
                    title=""
                    labels={(data?.by_level.labels ?? []).map(lbl => incidentLevelMap[lbl] || lbl)}
                    values={data?.by_level.values ?? []}
                    colors={['#FF4D4F', '#FFA940', '#1890FF']}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={4}>
              <Card sx={{ 
                borderRadius: '12px', 
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: '0 4px 18px 0 rgba(0, 0, 0, 0.02)',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}>
                <Box sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  px: 3, 
                  py: 2, 
                  borderBottom: '1px solid', 
                  borderColor: 'divider',
                  backgroundColor: 'rgba(0, 0, 0, 0.005)'
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <i className="ri-radar-line" style={{ fontSize: '1.25rem', color: '#43A047' }} />
                    <Typography variant="subtitle1" fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
                      Phân theo nguồn phát hiện
                    </Typography>
                  </Box>
                </Box>
                <CardContent sx={{ p: 3, flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                  <DistributionChart
                    title=""
                    labels={(data?.by_source ?? []).map(r => {
                      const src = (r as any).incident_source_name || r.incident_source
                      return incidentSourceMap[src] || src
                    })}
                    values={(data?.by_source ?? []).map(r => r.count)}
                    colors={['#1890FF', '#52C41A', '#722ED1', '#13C2C2']}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={4}>
              <Card sx={{ 
                borderRadius: '12px', 
                border: '1px solid',
                borderColor: 'divider',
                boxShadow: '0 4px 18px 0 rgba(0, 0, 0, 0.02)',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden'
              }}>
                <Box sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  px: 3, 
                  py: 2, 
                  borderBottom: '1px solid', 
                  borderColor: 'divider',
                  backgroundColor: 'rgba(0, 0, 0, 0.005)'
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <i className="ri-map-pin-2-line" style={{ fontSize: '1.25rem', color: '#FB8C00' }} />
                    <Typography variant="subtitle1" fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
                      Top khu vực nhiều sự cố
                    </Typography>
                  </Box>
                </Box>
                <CardContent sx={{ p: 3, flexGrow: 1 }}>
                  <RankingTable
                    title=""
                    rows={data?.by_area ?? []}
                    columns={areaColumns}
                    maxHeight={200}
                  />
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Card sx={{ 
            borderRadius: '12px', 
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: '0 4px 18px 0 rgba(0, 0, 0, 0.02)',
            overflow: 'hidden'
          }}>
            <Box sx={{ 
              display: 'flex', 
              alignItems: 'center', 
              px: 3, 
              py: 2, 
              borderBottom: '1px solid', 
              borderColor: 'divider',
              backgroundColor: 'rgba(0, 0, 0, 0.005)'
            }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                <i className="ri-list-ordered" style={{ fontSize: '1.25rem', color: '#616161' }} />
                <Typography variant="subtitle1" fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
                  Top 10 loại sự cố phổ biến
                </Typography>
              </Box>
            </Box>
            <CardContent sx={{ p: 3 }}>
              <TableContainer sx={{ overflowY: 'auto' }}>
                <Table size="small" sx={{ '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 650, py: 1.5, width: 60 }}>Hạng</TableCell>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Loại sự cố</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 650, py: 1.5, width: 120 }}>Số lượng</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 650, py: 1.5, width: 220 }}>Tỷ lệ phần trăm</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.by_type ?? []).map((row, idx) => (
                      <TableRow key={idx} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                        <TableCell sx={{ color: 'text.secondary', fontSize: '0.85rem' }}>{idx + 1}</TableCell>
                        <TableCell sx={{ fontWeight: 500, fontSize: '0.875rem' }}>
                          {incidentTypeMap[row.incident_type] || (row as any).incident_type_name || row.incident_type || '-'}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600, fontSize: '0.875rem' }}>{row.count}</TableCell>
                        <TableCell align="right">
                          <PctBar pct={row.pct} color="#1E88E5" />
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
