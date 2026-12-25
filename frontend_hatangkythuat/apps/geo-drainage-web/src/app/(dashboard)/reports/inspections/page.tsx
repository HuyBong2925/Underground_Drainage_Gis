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
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'

import { drainageReportApi } from '@/lib/services/drainageReportApi'
import type { DrainageInspectionReport, DrainageReportFilter } from '@/lib/types/drainage-reports'
import { ReportKpiCard, TrendChart, DistributionChart, DateRangeFilter, ExportButton, InfraTypeToggle, LoadingOverlay } from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportInspectionReport } from '@/lib/utils/exportExcel'
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap'

const SUBTYPE_MAP: Record<string, string> = {
  'Drain Pipe': 'Đường cống thoát nước',
  'Catch Basin': 'Hố ga thu nước',
  'Drain Inlet': 'Miệng thu nước',
  'Drainage Channel': 'Mương/kênh thoát nước',
  'Drainage Outfall': 'Cửa xả',
  'Retention Pond': 'Hồ điều hòa',
  'Pumping Station': 'Trạm bơm',
  'Water Pipe': 'Tuyến ống cấp nước',
  'Water Valve': 'Van chặn',
  'Water Hydrant': 'Trụ cứu hỏa',
  'Air Valve': 'Van xả khí',
  'PRV Valve': 'Van giảm áp',
}

export default function InspectionReportPage() {
  const conditionLevelMap = useDrainageCategoryMap('Drain Condition Level', 'condition_level_name')
  const actionMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name')

  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ months: 3 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<DrainageInspectionReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const fetchData = useCallback(async (range: typeof dateRange, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await drainageReportApi.getInspectionReport({ ...range, infrastructure_type } as DrainageReportFilter)
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu báo cáo kiểm tra')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(dateRange, infraType), [dateRange, infraType, fetchData], 500)


  const actionLabels = useMemo(() => {
    if (!data?.recommended_actions) return []
    return data.recommended_actions.map(item => actionMap[item.recommended_action] || item.recommended_action)
  }, [data, actionMap])

  const actionValues = useMemo(() => {
    if (!data?.recommended_actions) return []
    return data.recommended_actions.map(item => item.count)
  }, [data])

  const KpiSkeleton = () => (
    <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
      <CardContent sx={{ p: '20px' }}>
        <Skeleton variant="text" width="60%" sx={{ mb: 1 }} />
        <Skeleton variant="rectangular" width="40%" height={32} sx={{ borderRadius: '6px' }} />
      </CardContent>
    </Card>
  )

  const isFirstLoad = loading && !data

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', mb: 4 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" fontWeight={750} sx={{ letterSpacing: '-0.5px', color: 'text.primary', mb: 0.5 }}>
              Kết quả kiểm tra {infraType === 'DRAINAGE' ? 'thoát nước' : infraType === 'WATER_SUPPLY' ? 'cấp nước' : infraType === 'ELECTRIC_CABLE' ? 'cáp điện ngầm' : infraType === 'TELECOM_CABLE' ? 'cáp viễn thông' : 'hạ tầng ngầm'}
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Báo cáo thống kê tần suất và kết quả kiểm tra hạ tầng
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
                onExport={() => data && exportInspectionReport(data, dateRange)}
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
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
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
                <KpiSkeleton />
              </Grid>
            ))}
          </Grid>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} md={7}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={5}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
          </Grid>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={7}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 3 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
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
                title: 'Tổng lượt kiểm tra',
                value: (data?.summary?.total_inspections ?? 0).toLocaleString(),
                color: 'info' as const,
                icon: 'ri-search-eye-line',
              },
              {
                title: 'Tài sản đã kiểm tra',
                value: `${data?.summary?.assets_inspected ?? 0}/${data?.summary?.total_managed ?? 0}`,
                color: 'success' as const,
                icon: 'ri-checkbox-circle-line',
              },
              {
                title: 'Tỷ lệ bao phủ kiểm tra',
                value: `${Math.round(data?.summary?.coverage_rate ?? 0)}%`,
                color: (data?.summary?.coverage_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const,
                icon: 'ri-pie-chart-line',
              },
              {
                title: 'Chưa kiểm tra (>90 ngày)',
                value: (data?.summary?.uninspected_90d ?? 0).toLocaleString(),
                color: (data?.summary?.uninspected_90d ?? 0) > 0 ? 'warning' as const : 'success' as const,
                icon: 'ri-time-line',
              },
            ].map((kpi, idx) => (
              <Grid item xs={6} sm={3} key={idx}>
                <ReportKpiCard {...kpi} />
              </Grid>
            ))}
          </Grid>

          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} md={7}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <TrendChart
                    title="Xu hướng kiểm tra"
                    type="bar"
                    labels={data?.trend.labels ?? []}
                    datasets={[{
                      label: 'Lượt kiểm tra',
                      data: data?.trend.values ?? [],
                      color: '#1976D2',
                    }]}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={5}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <DistributionChart
                    title="Phân bổ theo mức độ tình trạng"
                    labels={(data?.by_condition_level?.labels ?? []).map(lbl => conditionLevelMap[lbl] || lbl)}
                    values={data?.by_condition_level.values ?? []}
                    colors={['#388E3C', '#1976D2', '#F57C00', '#F57C00', '#D32F2F', '#D32F2F', '#7B1FA2']}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <DistributionChart
                    title="Đề xuất xử lý bảo trì"
                    labels={actionLabels}
                    values={actionValues}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={7}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 2, letterSpacing: '-0.1px' }}>
                    Chi tiết lượt kiểm tra theo loại tài sản
                  </Typography>
                  {!data?.by_subtype?.length ? (
                    <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
                      Không có dữ liệu loại tài sản
                    </Box>
                  ) : (
                    <TableContainer sx={{ maxHeight: 200, overflowY: 'auto' }}>
                      <Table size="small" stickyHeader sx={{ '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
                        <TableHead>
                          <TableRow>
                            <TableCell sx={{ fontWeight: 650, py: 1 }}>Loại tài sản</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 650, py: 1 }}>Số lượt kiểm tra</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 650, py: 1 }}>Số tài sản đã kiểm tra</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {data.by_subtype.map((item, idx) => (
                            <TableRow key={idx} hover>
                              <TableCell sx={{ py: 1 }}>{SUBTYPE_MAP[item.asset_subtype] || item.asset_subtype || '-'}</TableCell>
                              <TableCell align="right" sx={{ py: 1 }}>{item.inspection_count.toLocaleString()}</TableCell>
                              <TableCell align="right" sx={{ py: 1 }}>{item.assets_inspected.toLocaleString()}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </LoadingOverlay>
      )}
    </Box>
  )
}
