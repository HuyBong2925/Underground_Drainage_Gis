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
import { speciesApi } from '@/lib/services/greenTreeApi'
import type { SpeciesReport, ReportFilter } from '@/lib/types/reports'
import type { StreetlightType } from '@/models/streetlight-type'
import {
  ReportKpiCard,
  DistributionChart,
  DateRangeFilter,
  ExportButton,
} from '@/components/reports'
import { exportSpeciesReport } from '@/lib/utils/exportExcel'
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

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setFullYear(from.getFullYear() - 1)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

export default function SpeciesReportPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [data, setData] = useState<SpeciesReport | null>(null)
  const [typeList, setTypeList] = useState<StreetlightType[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Fetch danh mục loại đèn để chuyển mã thành tên
  useEffect(() => {
    speciesApi.list({ fields: ['name', 'type_code', 'type_name', 'lamp_type', 'wattage'], limit_page_length: 500 })
      .then(setTypeList)
      .catch(() => {/* silent */})
  }, [])

  // Map type_code / name → type_name
  const typeNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    typeList.forEach(s => {
      if (s.type_code) map[s.type_code] = s.type_name
      if (s.name) map[s.name] = s.type_name
    })
    return map
  }, [typeList])

  const getTypeName = (id: string) => typeNameMap[id] || id

  const fetchData = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getSpeciesReport(range as ReportFilter)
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

  const types = data?.by_type ?? []

  // Chart data — top 10 by total_lights, dùng tên loại từ danh mục
  const barData = types.slice(0, 10).map(s => {
    const displayName = s.type_name || getTypeName(s.type_id)
    return {
      name: displayName?.length > 18 ? displayName.slice(0, 18) + '…' : displayName,
      'Tổng đèn': s.total_lights,
      'Bị lỗi': s.faulty_count,
      'Không hoạt động': s.inactive_count,
      'Sự cố': s.incident_count,
    }
  })

  // Distribution data (faulty rate buckets)
  const highFault = types.filter(s => s.faulty_rate >= 10).length
  const midFault = types.filter(s => s.faulty_rate >= 3 && s.faulty_rate < 10).length
  const lowFault = types.filter(s => s.faulty_rate < 3).length

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Phân tích theo Loại đèn</Typography>
          <Typography variant="body2" color="text.secondary">
            Thống kê tình trạng, sự cố và tỷ lệ lỗi theo loại đèn
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          <ExportButton
            disabled={!data}
            onExport={() => data && exportSpeciesReport(data, dateRange)}
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* KPI */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          {
            title: 'Tổng loại đèn',
            value: loading ? '…' : (data?.summary.total_types ?? 0),
            color: 'info' as const,
            icon: 'ri-lightbulb-line',
          },
          {
            title: 'Loại lỗi nhiều nhất',
            value: loading ? '…' : getTypeName(data?.summary.most_faulty_type ?? '-'),
            color: 'danger' as const,
            icon: 'ri-error-warning-line',
          },
          {
            title: 'Loại lỗi cao (≥10%)',
            value: loading ? '…' : highFault,
            color: highFault > 0 ? 'danger' as const : 'success' as const,
            icon: 'ri-alarm-warning-line',
          },
          {
            title: 'Loại lỗi trung bình',
            value: loading ? '…' : midFault,
            color: 'warning' as const,
            icon: 'ri-alert-line',
          },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={3} key={idx}>
            {loading
              ? <Card><CardContent><Skeleton height={60} /></CardContent></Card>
              : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Bar chart */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
            Top 10 loại đèn — Số lượng & lỗi
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={280} />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={barData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={160} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Tổng đèn" fill="#1976D2" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Bị lỗi" fill="#F57C00" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Không hoạt động" fill="#D32F2F" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Sự cố" fill="#F57C00" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Distribution + table */}
      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              {loading ? (
                <Skeleton variant="rectangular" height={220} />
              ) : (
                <DistributionChart
                  title="Phân bổ mức lỗi theo loại đèn"
                  labels={['Lỗi cao (≥10%)', 'Lỗi TB (3–10%)', 'Lỗi thấp (<3%)']}
                  values={[highFault, midFault, lowFault]}
                  colors={['#D32F2F', '#F57C00', '#388E3C']}
                />
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
                Chi tiết theo loại đèn
              </Typography>
              {loading ? (
                <Skeleton variant="rectangular" height={300} />
              ) : (
                <TableContainer sx={{ maxHeight: 380 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>#</TableCell>
                        <TableCell>Loại đèn</TableCell>
                        <TableCell>Loại bóng</TableCell>
                        <TableCell align="right">Công suất</TableCell>
                        <TableCell align="right">Số đèn</TableCell>
                        <TableCell align="right">Bị lỗi</TableCell>
                        <TableCell align="right">Không hoạt động</TableCell>
                        <TableCell align="right">Tỷ lệ lỗi</TableCell>
                        <TableCell align="right">Sự cố</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {types.map((row, idx) => (
                        <TableRow key={idx} hover>
                          <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                          <TableCell>{row.type_name || getTypeName(row.type_id) || '-'}</TableCell>
                          <TableCell>{row.lamp_type || '-'}</TableCell>
                          <TableCell align="right">{row.wattage ?? '-'}</TableCell>
                          <TableCell align="right">{row.total_lights.toLocaleString()}</TableCell>
                          <TableCell align="right">
                            {row.faulty_count > 0
                              ? <Chip label={row.faulty_count} color="warning" size="small" />
                              : row.faulty_count}
                          </TableCell>
                          <TableCell align="right">{row.inactive_count}</TableCell>
                          <TableCell align="right">
                            <Chip
                              label={`${row.faulty_rate}%`}
                              size="small"
                              color={row.faulty_rate >= 10 ? 'error' : row.faulty_rate >= 3 ? 'warning' : 'success'}
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell align="right">{row.incident_count}</TableCell>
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
    </Box>
  )
}
