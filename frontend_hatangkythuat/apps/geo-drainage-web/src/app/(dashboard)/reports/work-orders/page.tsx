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
import Tooltip from '@mui/material/Tooltip'

import { drainageReportApi as reportApi } from '@/lib/services/drainageReportApi'
import { areaApi, unitApi } from '@/lib/services/greenTreeApi'
import type { DrainageWorkOrderReport as WorkOrderReport } from '@/lib/types/drainage-reports'
import type { Area } from '@/models/area'
import type { Unit } from '@/models/unit'
import { ReportKpiCard, TrendChart, DistributionChart, DateRangeFilter, ExportButton, InfraTypeToggle, LoadingOverlay } from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportWorkOrderReport } from '@/lib/utils/exportExcel'
import { useDrainageCategoryMap } from '@/lib/hooks/useDrainageCategoryMap'

const WO_STATUS_MAP: Record<string, string> = {
  New: 'Chưa xử lý',
  Assigned: 'Đã phân công',
  Accepted: 'Đã tiếp nhận',
  'In Progress': 'Đang thi công',
  'On Hold': 'Tạm dừng',
  'Completed Pending Acceptance': 'Chờ nghiệm thu',
  'Accepted Completed': 'Đã nghiệm thu',
  Failed: 'Không đạt',
  Closed: 'Đã đóng',
  Cancelled: 'Đã hủy',
}

export default function WorkOrdersReportPage() {
  const workTypeMap = useDrainageCategoryMap('Drain Maintenance Action', 'action_type_name')
  const [dateRange, setDateRange] = useState(() => getDefaultDateRange({ months: 3 }))
  const [activePreset, setActivePreset] = useState<any>(null)
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<WorkOrderReport | null>(null)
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

  const fetchData = useCallback(async (range: typeof dateRange, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getWorkOrderReport({ ...range, infrastructure_type })
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(dateRange, infraType), [dateRange, infraType, fetchData], 500)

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
              Hiệu suất Phiếu Công việc
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Phân tích tiến độ và chất lượng phiếu công việc xử lý {infraType === 'DRAINAGE' ? 'thoát nước' : infraType === 'WATER_SUPPLY' ? 'cấp nước' : infraType === 'ELECTRIC_CABLE' ? 'cáp điện ngầm' : infraType === 'TELECOM_CABLE' ? 'cáp viễn thông' : 'hạ tầng ngầm'}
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
                onExport={() => data && exportWorkOrderReport(data, dateRange, workTypeMap)}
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
          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid item xs={12} md={6}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={6}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
                </CardContent>
              </Card>
            </Grid>
          </Grid>
          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Skeleton variant="rectangular" height={200} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
        </Box>
      ) : (
        <LoadingOverlay loading={loading}>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            {[
              { title: 'Đã hoàn thành', value: data?.summary?.total_completed ?? 0, color: 'success' as const, icon: 'ri-checkbox-circle-line' },
              { title: 'Tỷ lệ đúng hạn', value: `${Math.round(data?.summary?.on_time_rate ?? 0)}%`, color: (data?.summary?.on_time_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const, icon: 'ri-time-line' },
              { title: 'Tỷ lệ làm lại', value: `${Math.round(data?.summary?.rework_rate ?? 0)}%`, color: (data?.summary?.rework_rate ?? 0) > 10 ? 'danger' as const : 'success' as const, icon: 'ri-refresh-line' },
            ].map((kpi, idx) => (
              <Grid item xs={12} sm={4} key={idx}>
                <ReportKpiCard {...kpi} />
              </Grid>
            ))}
          </Grid>

          <Grid container spacing={2} sx={{ mb: 2 }}>
            <Grid item xs={12} md={6}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <DistributionChart
                    title="Phân bổ theo trạng thái"
                    labels={(data?.by_status.labels ?? []).map(lbl => WO_STATUS_MAP[lbl] || lbl)}
                    values={data?.by_status.values ?? []}
                    colors={['#9E9E9E', '#1976D2', '#388E3C', '#F57C00', '#D32F2F', '#7B1FA2']}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} md={6}>
              <Card sx={{ height: '100%', borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                <CardContent sx={{ p: 2 }}>
                  <TrendChart
                    title="Phân theo loại công việc"
                    type="bar"
                    labels={(data?.by_type.labels ?? []).map(lbl => workTypeMap[lbl] || lbl)}
                    datasets={[{ label: 'Số phiếu', data: data?.by_type.values ?? [], color: '#1976D2' }]}
                    height={200}
                  />
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 2, letterSpacing: '-0.1px' }}>
                Phiếu tồn đọng lâu nhất
              </Typography>
              <TableContainer sx={{ maxHeight: 320 }}>
                <Table size="small" stickyHeader sx={{ '& .MuiTableCell-root': { verticalAlign: 'middle' } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Phiếu công việc</TableCell>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Khu vực</TableCell>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Đơn vị</TableCell>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Loại CV</TableCell>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }}>Trạng thái</TableCell>
                      <TableCell sx={{ fontWeight: 650, py: 1.5 }} align="right">Số ngày mở</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(data?.overdue_backlog ?? []).length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} align="center" sx={{ color: 'text.disabled', py: 3 }}>
                          Không có phiếu tồn đọng
                        </TableCell>
                      </TableRow>
                    ) : (
                      (data?.overdue_backlog ?? []).map((row, idx) => (
                        <TableRow key={idx} hover>
                          <TableCell sx={{ py: 0.75, maxWidth: 90 }}>
                            <Tooltip title={row.work_order_code || ''} placement="top">
                              <Typography variant='body2' fontWeight={600} color='primary.main' noWrap sx={{ maxWidth: 88, overflow: 'hidden', textOverflow: 'ellipsis' }}>{row.work_order_code}</Typography>
                            </Tooltip>
                          </TableCell>
                          <TableCell>{(row.area ? (areaNameMap[row.area] || row.area) : '-')}</TableCell>
                          <TableCell>{ (row.assigned_unit ? (unitNameMap[row.assigned_unit] || row.assigned_unit) : '-')}</TableCell>
                          <TableCell>{workTypeMap[row.work_type] || row.work_type || '-'}</TableCell>
                          <TableCell>
                            <Chip label={WO_STATUS_MAP[row.status] || row.status} size="small" variant="outlined" sx={{ fontWeight: 600 }} />
                          </TableCell>
                          <TableCell align="right">
                            <Chip
                              label={`${row.days_open} ngày`}
                              size="small"
                              color={row.days_open > 30 ? 'error' : row.days_open > 14 ? 'warning' : 'default'}
                              sx={{ fontWeight: 600 }}
                            />
                          </TableCell>
                        </TableRow>
                      ))
                    )}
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
