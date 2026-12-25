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
import { areaApi, unitApi } from '@/lib/services/greenTreeApi'
import type { WorkOrderReport } from '@/lib/types/reports'
import type { Area } from '@/models/area'
import type { Unit } from '@/models/unit'
import { ReportKpiCard, TrendChart, DistributionChart, DateRangeFilter, ExportButton } from '@/components/reports'
import { exportWorkOrderReport } from '@/lib/utils/exportExcel'

// Bản dịch trạng thái phiếu công việc đèn đường
const STATUS_VI: Record<string, string> = {
  'New': 'Mới tạo',
  'Assigned': 'Đã giao',
  'Accepted': 'Đã tiếp nhận',
  'In Progress': 'Đang thực hiện',
  'Completed Pending Acceptance': 'Chờ nghiệm thu',
  'Accepted Completed': 'Hoàn thành',
  'Closed': 'Đã đóng',
  'Cancelled': 'Đã hủy',
  'On Hold': 'Tạm dừng',
  'Rework Required': 'Cần làm lại',
}

// Bản dịch loại công việc đèn đường (Streetlight Work Order DocType Select values)
const WORK_TYPE_VI: Record<string, string> = {
  'Repair': 'Sửa chữa',
  'Replace': 'Thay thế',
  'Inspect': 'Kiểm tra',
  'Clean': 'Vệ sinh',
  'Upgrade': 'Nâng cấp',
  'Install': 'Lắp đặt mới',
  'Decommission': 'Tháo dỡ',
}

function translateLabels(labels: string[], map: Record<string, string>): string[] {
  return labels.map(l => map[l] || l)
}

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setMonth(from.getMonth() - 3)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

export default function WorkOrdersReportPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [data, setData] = useState<WorkOrderReport | null>(null)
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

  const fetchData = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getWorkOrderReport(range)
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
          <Typography variant="h5" fontWeight={700}>Hiệu suất Phiếu Công việc</Typography>
          <Typography variant="body2" color="text.secondary">Phân tích tiến độ và chất lượng phiếu công việc</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          <ExportButton
            disabled={!data}
            onExport={() => data && exportWorkOrderReport(data, dateRange)}
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* KPI */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { title: 'Đã hoàn thành', value: loading ? '…' : data?.summary.total_completed ?? 0, color: 'success' as const, icon: 'ri-checkbox-circle-line' },
          { title: 'Tỷ lệ đúng hạn', value: loading ? '…' : `${data?.summary.on_time_rate ?? 0}%`, color: (data?.summary.on_time_rate ?? 0) >= 70 ? 'success' as const : 'warning' as const, icon: 'ri-time-line' },
          { title: 'Tỷ lệ làm lại', value: loading ? '…' : `${data?.summary.rework_rate ?? 0}%`, color: (data?.summary.rework_rate ?? 0) > 10 ? 'danger' as const : 'success' as const, icon: 'ri-refresh-line' },
        ].map((kpi, idx) => (
          <Grid item xs={12} sm={4} key={idx}>
            {loading ? <Card><CardContent><Skeleton height={60} /></CardContent></Card> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Charts row */}
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              {loading ? <Skeleton variant="rectangular" height={240} /> : (
                <DistributionChart
                  title="Phân bổ theo trạng thái"
                  labels={translateLabels(data?.by_status.labels ?? [], STATUS_VI)}
                  values={data?.by_status.values ?? []}
                  colors={['#9E9E9E', '#1976D2', '#388E3C', '#F57C00', '#D32F2F', '#7B1FA2']}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              {loading ? <Skeleton variant="rectangular" height={240} /> : (
                <TrendChart
                  title="Phân theo loại công việc"
                  type="bar"
                  labels={translateLabels(data?.by_type.labels ?? [], WORK_TYPE_VI)}
                  datasets={[{ label: 'Số phiếu', data: data?.by_type.values ?? [], color: '#1976D2' }]}
                />
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Overdue backlog */}
      <Card>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5 }}>
            Phiếu tồn đọng lâu nhất
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={200} />
          ) : (
            <TableContainer sx={{ maxHeight: 320 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Mã phiếu</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Khu vực</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Đơn vị</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Loại CV</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Trạng thái</TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">Số ngày mở</TableCell>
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
                        <TableCell>
                          <Typography variant="body2" fontWeight={500}>{row.work_order_code}</Typography>
                        </TableCell>
                        <TableCell>{row.area ? (areaNameMap[row.area] || row.area) : '-'}</TableCell>
                        <TableCell>{row.assigned_unit ? (unitNameMap[row.assigned_unit] || row.assigned_unit) : '-'}</TableCell>
                        <TableCell>{WORK_TYPE_VI[row.work_type] || row.work_type || '-'}</TableCell>
                        <TableCell>
                          <Chip label={STATUS_VI[row.status] || row.status} size="small" variant="outlined" />
                        </TableCell>
                        <TableCell align="right">
                          <Chip
                            label={`${row.days_open} ngày`}
                            size="small"
                            color={row.days_open > 30 ? 'error' : row.days_open > 14 ? 'warning' : 'default'}
                          />
                        </TableCell>
                      </TableRow>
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
