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
import type { GreenTreeSpecies } from '@/models/green-tree-species'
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
  const [speciesList, setSpeciesList] = useState<GreenTreeSpecies[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Fetch danh mục loài cây để chuyển mã thành tên
  useEffect(() => {
    speciesApi.list({ fields: ['name', 'species_code', 'species_name'], limit_page_length: 500 })
      .then(setSpeciesList)
      .catch(() => {/* silent */})
  }, [])

  // Map species_code / name → species_name
  const speciesNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    speciesList.forEach(s => {
      if (s.species_code) map[s.species_code] = s.species_name
      if (s.name) map[s.name] = s.species_name
    })
    return map
  }, [speciesList])

  const getSpeciesName = (id: string) => speciesNameMap[id] || id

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

  const species = data?.by_species ?? []

  // Chart data — top 10 by total_trees, dùng tên loài từ danh mục
  const barData = species.slice(0, 10).map(s => {
    const displayName = getSpeciesName(s.species_id)
    return {
      name: displayName?.length > 18 ? displayName.slice(0, 18) + '…' : displayName,
      'Tổng cây': s.total_trees,
      'Nguy hiểm': s.dangerous_count,
      'Sự cố': s.incident_count,
    }
  })

  // Distribution data (danger rate buckets)
  const highDanger = species.filter(s => s.danger_rate >= 10).length
  const midDanger = species.filter(s => s.danger_rate >= 3 && s.danger_rate < 10).length
  const lowDanger = species.filter(s => s.danger_rate < 3).length

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Phân tích theo Loại cây</Typography>
          <Typography variant="body2" color="text.secondary">
            Thống kê tình trạng, sự cố và kiểm tra theo loài cây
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
            title: 'Tổng loài cây',
            value: loading ? '…' : (data?.summary.total_species ?? 0),
            color: 'info' as const,
            icon: 'ri-leaf-line',
          },
          {
            title: 'Loài nguy hiểm nhất',
            value: loading ? '…' : getSpeciesName(data?.summary.most_dangerous_species ?? '-'),
            color: 'danger' as const,
            icon: 'ri-error-warning-line',
          },
          {
            title: 'Loài rủi ro cao (≥10%)',
            value: loading ? '…' : highDanger,
            color: highDanger > 0 ? 'danger' as const : 'success' as const,
            icon: 'ri-alarm-warning-line',
          },
          {
            title: 'Loài rủi ro trung bình',
            value: loading ? '…' : midDanger,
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
            Top 10 loài cây — Số lượng & Nguy hiểm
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
                <Bar dataKey="Tổng cây" fill="#1976D2" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Nguy hiểm" fill="#D32F2F" radius={[0, 2, 2, 0]} />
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
                  title="Phân bổ mức rủi ro loài"
                  labels={['Rủi ro cao (≥10%)', 'Rủi ro TB (3–10%)', 'Rủi ro thấp (<3%)']}
                  values={[highDanger, midDanger, lowDanger]}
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
                Chi tiết theo loài cây
              </Typography>
              {loading ? (
                <Skeleton variant="rectangular" height={300} />
              ) : (
                <TableContainer sx={{ maxHeight: 380 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>#</TableCell>
                        <TableCell>Loài cây</TableCell>
                        <TableCell align="right">Số cây</TableCell>
                        <TableCell align="right">Nguy hiểm</TableCell>
                        <TableCell align="right">Tỷ lệ nguy hiểm</TableCell>
                        <TableCell align="right">Sự cố</TableCell>
                        <TableCell align="right">KT tốt</TableCell>
                        <TableCell align="right">Sâu bệnh</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {species.map((row, idx) => (
                        <TableRow key={idx} hover>
                          <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                          <TableCell>{getSpeciesName(row.species_id) || '-'}</TableCell>
                          <TableCell align="right">{row.total_trees.toLocaleString()}</TableCell>
                          <TableCell align="right">
                            {row.dangerous_count > 0
                              ? <Chip label={row.dangerous_count} color="error" size="small" />
                              : row.dangerous_count}
                          </TableCell>
                          <TableCell align="right">
                            <Chip
                              label={`${row.danger_rate}%`}
                              size="small"
                              color={row.danger_rate >= 10 ? 'error' : row.danger_rate >= 3 ? 'warning' : 'success'}
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell align="right">{row.incident_count}</TableCell>
                          <TableCell align="right">
                            {row.total_inspections > 0
                              ? <Chip label={`${row.good_inspection_rate}%`} size="small" color="success" variant="outlined" />
                              : '-'}
                          </TableCell>
                          <TableCell align="right">
                            {row.total_inspections > 0
                              ? <Chip label={`${row.pest_rate}%`} size="small" color={row.pest_rate > 20 ? 'warning' : 'default'} variant="outlined" />
                              : '-'}
                          </TableCell>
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
