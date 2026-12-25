'use client'

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Grid from '@mui/material/Grid'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Skeleton from '@mui/material/Skeleton'
import Alert from '@mui/material/Alert'

import { reportApi } from '@/lib/services/reportApi'
import { unitApi } from '@/lib/services/greenTreeApi'
import type { UnitPerformanceItem } from '@/lib/types/reports'
import type { Unit } from '@/models/unit'
import { ReportKpiCard, DateRangeFilter, RankingTable, ScoreBadge, PctBar, ExportButton } from '@/components/reports'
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

function getDefaultRange() {
  const now = new Date()
  const to = now.toISOString().slice(0, 10)
  const from = new Date(now)
  from.setMonth(from.getMonth() - 3)
  return { from_date: from.toISOString().slice(0, 10), to_date: to }
}

export default function UnitsReportPage() {
  const [dateRange, setDateRange] = useState(getDefaultRange)
  const [data, setData] = useState<UnitPerformanceItem[]>([])
  const [units, setUnits] = useState<Unit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Fetch danh mục đơn vị để chuyển mã thành tên
  useEffect(() => {
    unitApi.list({ fields: ['name', 'unit_code', 'unit_name'], limit_page_length: 500 })
      .then(setUnits)
      .catch(() => {/* silent */})
  }, [])

  // Map unit_code / name → unit_name
  const unitNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    units.forEach(u => {
      if (u.unit_code) map[u.unit_code] = u.unit_name
      if (u.name) map[u.name] = u.unit_name
    })
    return map
  }, [units])

  // Hàm lấy tên đơn vị (fallback về giá trị gốc nếu không tìm thấy)
  const getUnitName = (code: string) => unitNameMap[code] || code

  const fetchData = useCallback(async (range: typeof dateRange) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getUnitPerformanceReport(range)
      setData(Array.isArray(result) ? result : [])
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

  // Chart data (top 8) — dùng tên đơn vị từ danh mục
  const chartData = data.slice(0, 8).map(u => {
    const name = getUnitName(u.unit_name)
    return {
      name: name?.length > 20 ? name.slice(0, 20) + '…' : name,
      'Đúng hạn': u.on_time_rate,
      'Quá hạn': u.overdue_rate,
    }
  })

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Hiệu suất Đơn vị Thực hiện</Typography>
          <Typography variant="body2" color="text.secondary">Xếp hạng và đánh giá các đơn vị thi công đèn đường</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <DateRangeFilter value={dateRange} onChange={setDateRange} />
          <ExportButton
            disabled={!data?.length}
            onExport={() => data?.length && exportUnitPerformanceReport(data, dateRange)}
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* KPIs */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        {[
          { title: 'Tổng đơn vị', value: loading ? '…' : data.length, color: 'info' as const, icon: 'ri-building-line' },
          { title: 'Điểm TB', value: loading ? '…' : avgScore, color: avgScore >= 70 ? 'success' as const : 'warning' as const, icon: 'ri-star-line' },
          { title: 'Đơn vị dẫn đầu', value: loading ? '…' : topUnit, color: 'success' as const, icon: 'ri-trophy-line' },
        ].map((kpi, idx) => (
          <Grid item xs={12} sm={4} key={idx}>
            {loading ? <Card><CardContent><Skeleton height={60} /></CardContent></Card> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Comparison chart */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
            So sánh Đúng hạn vs Quá hạn (%)
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={260} />
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <YAxis dataKey="name" type="category" width={160} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v: number) => `${v}%`} />
                <Legend />
                <Bar dataKey="Đúng hạn" fill="#388E3C" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Quá hạn" fill="#D32F2F" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Ranking table */}
      <Card>
        <CardContent>
          {loading ? (
            <Skeleton variant="rectangular" height={300} />
          ) : (
            <RankingTable
              title="Bảng xếp hạng đơn vị"
              rows={data}
              columns={columns}
              maxHeight={480}
            />
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
