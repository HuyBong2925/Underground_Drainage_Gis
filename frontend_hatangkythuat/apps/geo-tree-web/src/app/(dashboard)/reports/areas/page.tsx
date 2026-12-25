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
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'

import { reportApi } from '@/lib/services/reportApi'
import { areaApi } from '@/lib/services/greenTreeApi'
import type { TreeStatusReport, AreaTreeStatus } from '@/lib/types/reports'
import type { Area } from '@/models/area'
import { ReportKpiCard, RankingTable, PctBar, ExportButton } from '@/components/reports'
import { exportTreeStatusReport } from '@/lib/utils/exportExcel'
import type { RankingColumn } from '@/components/reports/RankingTable'
import { AREA_TYPE_OPTIONS } from '@/utils/greenTreeOptions';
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

// const AREA_TYPES = [
//   { value: '', label: 'Tất cả' },
//   { value: 'Ward', label: 'Phường/Xã' },
//   { value: 'Road Segment', label: 'Tuyến đường' },
//   { value: 'Park', label: 'Công viên' },
//   { value: 'District', label: 'Quận/Huyện' },
// ]

export default function AreasReportPage() {
  const [areaType, setAreaType] = useState('')
  const [data, setData] = useState<TreeStatusReport | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debounceRef = useRef<NodeJS.Timeout | null>(null)

  // Fetch danh mục khu vực quản lý để lấy tên chính xác
  useEffect(() => {
    areaApi.list({ fields: ['name', 'area_code', 'area_name', 'area_type'], limit_page_length: 500 })
      .then(setAreas)
      .catch(() => {/* silent */})
  }, [])

  // Map area_code / name → area_name
  const areaNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    areas.forEach(a => {
      if (a.area_code) map[a.area_code] = a.area_name
      if (a.name) map[a.name] = a.area_name
    })
    return map
  }, [areas])

  // Khu vực nguy hiểm nhất — lấy từ dữ liệu cây (inspections cập nhật latest_safety_level)
  const highestRiskAreaName = useMemo(() => {
    if (!data) return '-'
    const code = data.summary.highest_risk_area
    if (!code) return '-'
    return areaNameMap[code] || code
  }, [data, areaNameMap])

  const fetchData = useCallback(async (at: string) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getTreeStatusReport({ area_type: at || undefined })
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => fetchData(areaType), 500)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [areaType, fetchData])

  const columns: RankingColumn<AreaTreeStatus>[] = [
    {
      field: 'area_code',
      header: 'Khu vực',
      render: (val, row) => (
        <Box>
          <Typography variant="body2" fontWeight={500}>
            {row.area_name || areaNameMap[val] || val}
          </Typography>
          <Typography variant="caption" color="text.secondary">{val} · {row.area_type || '-'}</Typography>
        </Box>
      ),
    },
    { field: 'total_trees', header: 'Tổng cây', align: 'right' },
    {
      field: 'normal_count',
      header: 'An toàn',
      align: 'right',
      render: (val: number) => (
        <Typography variant="body2" color="success.main">{val ?? 0}</Typography>
      ),
    },
    {
      field: 'monitoring',
      header: 'Theo dõi',
      align: 'right',
      render: (val: number) => val > 0
        ? <Chip label={val} color="warning" size="small" variant="outlined" />
        : <Typography variant="body2">{val}</Typography>,
    },
    {
      field: 'dangerous',
      header: 'Nguy hiểm',
      align: 'right',
      render: (val: number) => val > 0
        ? <Chip label={val} color="error" size="small" />
        : <Typography variant="body2">{val}</Typography>,
    },
    {
      field: 'inspection_count',
      header: 'Kiểm tra',
      align: 'right',
      render: (val: number, row) => (
        <Box sx={{ textAlign: 'right' }}>
          <Typography variant="body2">{val ?? 0}</Typography>
          {(row.trees_inspected ?? 0) > 0 && (
            <Typography variant="caption" color="text.secondary">
              {row.trees_inspected} cây
            </Typography>
          )}
        </Box>
      ),
    },
    {
      field: 'incident_count',
      header: 'Sự cố',
      align: 'right',
      render: (val: number) => val > 0
        ? <Chip label={val} color="error" size="small" variant="outlined" />
        : <Typography variant="body2">{val ?? 0}</Typography>,
    },
    {
      field: 'risk_index',
      header: 'Chỉ số rủi ro',
      align: 'right',
      width: 140,
      render: (val: number) => <PctBar pct={val} color={val >= 5 ? '#D32F2F' : val >= 2 ? '#F57C00' : '#388E3C'} />,
    },
  ]

  // Chart top 10 by dangerous count — dùng area_name từ danh mục khu vực
  const chartData = (data?.by_area ?? [])
    .slice(0, 10)
    .map(r => ({
      name: (r.area_name || areaNameMap[r.area_code] || r.area_code || '-').slice(0, 18),
      'Nguy hiểm': r.dangerous || 0,
      'Theo dõi': r.monitoring || 0,
      'Sự cố': r.incident_count || 0,
    }))

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2, mb: 3 }}>
        <Box>
          <Typography variant="h5" fontWeight={700}>Tình trạng Cây theo Khu vực</Typography>
          <Typography variant="body2" color="text.secondary">Phân bổ và mức độ rủi ro cây xanh theo từng khu vực</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField
            select
            size="small"
            label="Loại khu vực"
            value={areaType}
            onChange={e => setAreaType(e.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem key="001" value=''>Tất cả</MenuItem>
            {AREA_TYPE_OPTIONS.map(opt => (
              <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
            ))}
          </TextField>
          <ExportButton
            disabled={!data}
            onExport={() => data && exportTreeStatusReport(data, { area_type: areaType || undefined })}
          />
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {/* KPIs */}
      <Grid container spacing={2} sx={{ mb: 4 }}>
        {[
          { title: 'Tổng khu vực', value: loading ? '…' : data?.summary.total_areas ?? 0, color: 'info' as const, icon: 'ri-map-pin-line' },
          { title: 'Tổng cây', value: loading ? '…' : (data?.summary.total_trees ?? 0).toLocaleString(), color: 'info' as const, icon: 'ri-plant-line' },
          // { title: 'Khu vực nguy hiểm nhất', value: loading ? '…' : highestRiskAreaName, color: 'danger' as const, icon: 'ri-error-warning-line' },
          { title: 'Chỉ số rủi ro TB', value: loading ? '…' : `${data?.summary.avg_risk_index ?? 0}%`, color: (data?.summary.avg_risk_index ?? 0) >= 5 ? 'danger' as const : 'success' as const, icon: 'ri-bar-chart-line' },
        ].map((kpi, idx) => (
          <Grid item xs={6} sm={4} key={idx}>
            {loading ? <Card><CardContent><Skeleton height={60} /></CardContent></Card> : <ReportKpiCard {...kpi} />}
          </Grid>
        ))}
      </Grid>

      {/* Bar chart top 10 risky areas */}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
            Top 10 khu vực có cây nguy hiểm
          </Typography>
          {loading ? (
            <Skeleton variant="rectangular" height={280} />
          ) : chartData.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
              <Typography variant="body2">Không có dữ liệu</Typography>
            </Box>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" width={160} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Nguy hiểm" fill="#D32F2F" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Theo dõi" fill="#F57C00" radius={[0, 2, 2, 0]} />
                <Bar dataKey="Sự cố" fill="#7B1FA2" radius={[0, 2, 2, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Area table — chi tiết theo khu vực */}
      <Card>
        <CardContent>
          {loading ? (
            <Skeleton variant="rectangular" height={300} />
          ) : (
            <RankingTable
              title={`Danh sách khu vực (${data?.by_area.length ?? 0})`}
              rows={data?.by_area ?? []}
              columns={columns}
              maxHeight={560}
            />
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
