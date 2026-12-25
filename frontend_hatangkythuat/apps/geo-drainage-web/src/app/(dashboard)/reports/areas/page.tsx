'use client'

import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useDebouncedEffect } from '@/lib/hooks/useDebouncedEffect'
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
import { useTheme } from '@mui/material/styles'

import { drainageReportApi as reportApi } from '@/lib/services/drainageReportApi'
import { areaApi } from '@/lib/services/greenTreeApi'
import type { AssetStatusReport as TreeStatusReport, AssetStatusReportSingle, AreaAssetStatus as AreaTreeStatus } from '@/lib/types/drainage-reports'
import type { Area } from '@/models/area'
import { ReportKpiCard, RankingTable, PctBar, ExportButton, InfraTypeToggle, LoadingOverlay } from '@/components/reports'
import type { InfraTypeValue } from '@/components/reports'
import { exportAssetStatusReport } from '@/lib/utils/exportExcel'
import type { RankingColumn } from '@/components/reports/RankingTable'
import { AREA_TYPE_OPTIONS } from '@/utils/undergroundOptions';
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

export default function AreasReportPage() {
  const theme = useTheme()
  const [areaType, setAreaType] = useState('')
  const [infraType, setInfraType] = useState<InfraTypeValue>(undefined)
  const [data, setData] = useState<TreeStatusReport | null>(null)
  const [areas, setAreas] = useState<Area[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    areaApi.list({ fields: ['name', 'area_code', 'area_name', 'area_type'], limit_page_length: 500 })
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

  const fetchData = useCallback(async (at: string, infrastructure_type: InfraTypeValue) => {
    setLoading(true)
    setError(null)
    try {
      const result = await reportApi.getAssetStatusReport({ area_type: at || undefined, infrastructure_type })
      setData(result)
    } catch (e: any) {
      setError(e?.message || 'Không thể tải dữ liệu')
    } finally {
      setLoading(false)
    }
  }, [])

  useDebouncedEffect(() => fetchData(areaType, infraType), [areaType, infraType, fetchData], 500)

  const isAll = !infraType
  const drainageReport = data ? ('by_area' in data ? undefined : data.drainage) : undefined
  const waterReport = data ? ('by_area' in data ? undefined : data.water_supply) : undefined
  const electricReport = data ? ('by_area' in data ? undefined : data.electric_cable) : undefined
  const telecomReport = data ? ('by_area' in data ? undefined : data.telecom_cable) : undefined
  const singleReport = data && 'by_area' in data ? data : undefined

  const columns: RankingColumn<AreaTreeStatus>[] = [
    {
      field: 'area_code',
      header: 'Khu vực',
      render: (val, row) => (
        <Box>
          <Typography variant="body2" fontWeight={500}>
            {row.area_name || areaNameMap[val] || val}
          </Typography>
          <Typography variant="caption" color="text.secondary">{val}</Typography>
        </Box>
      ),
    },
    { field: 'total_assets', header: 'Tổng tài sản', align: 'right' },
    {
      field: 'normal_count',
      header: 'Bình thường',
      align: 'right',
      render: (val: number) => (
        <Typography variant="body2" color="success.main">{val ?? 0}</Typography>
      ),
    },
    {
      field: 'needs_cleaning',
      header: 'Cần nạo vét',
      align: 'right',
      render: (val: number) => val > 0
        ? <Chip label={val} color="warning" size="small" variant="outlined" />
        : <Typography variant="body2">{val}</Typography>,
    },
    {
      field: 'blocked_count',
      header: 'Tắc nghẽn',
      align: 'right',
      render: (val: number) => val > 0
        ? <Chip label={val} color="error" size="small" variant="outlined" />
        : <Typography variant="body2">{val}</Typography>,
    },
    {
      field: 'emergency_count',
      header: 'Khẩn cấp',
      align: 'right',
      render: (val: number) => val > 0
        ? <Chip label={val} color="error" size="small" />
        : <Typography variant="body2">{val}</Typography>,
    },
    {
      field: 'blocked_rate',
      header: 'Tỷ lệ tắc nghẽn',
      align: 'right',
      width: 140,
      render: (val: number) => { const v = val ?? 0; return <PctBar pct={v} color={v >= 15 ? '#D32F2F' : v >= 5 ? '#F57C00' : '#388E3C'} /> },
    },
    {
      field: 'availability_rate',
      header: 'Khả dụng',
      align: 'right',
      width: 140,
      render: (val: number) => { const v = val ?? 0; return <PctBar pct={v} color={v >= 90 ? '#388E3C' : v >= 70 ? '#F57C00' : '#D32F2F'} /> },
    },
  ]

  const buildChartData = (report?: AssetStatusReportSingle) => (report?.by_area ?? [])
    .slice(0, 10)
    .map(r => ({
      name: (r.area_name || areaNameMap[r.area_code] || r.area_code || '-').slice(0, 18),
      'Khẩn cấp': (r as any).emergency_count || 0,
      'Tắc nghẽn': (r as any).blocked_count || 0,
      'Cần nạo vét': (r as any).needs_cleaning || 0,
    }))

  const renderReportSection = (report: AssetStatusReportSingle | undefined, sectionLabel?: string) => {
    const chartData = buildChartData(report)
    return (
      <Box sx={{ mb: 4 }}>
        {sectionLabel && (
          <Typography variant="subtitle1" fontWeight={750} color="primary.main" sx={{ mb: 1.5, letterSpacing: '-0.2px' }}>
            {sectionLabel}
          </Typography>
        )}
        <LoadingOverlay loading={loading}>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {[
              { title: 'Tổng khu vực', value: report?.summary?.total_areas ?? 0, color: 'info' as const, icon: 'ri-map-pin-line' },
              { title: 'Tổng tài sản', value: (report?.summary?.total_assets ?? 0).toLocaleString(), color: 'info' as const, icon: 'ri-database-2-line' },
              { title: 'Tỷ lệ tắc nghẽn TB', value: `${Math.round(report?.summary?.avg_blocked_rate ?? 0)}%`, color: (report?.summary?.avg_blocked_rate ?? 0) >= 10 ? 'danger' as const : 'success' as const, icon: 'ri-bar-chart-line' },
            ].map((kpi, idx) => (
              <Grid item xs={6} sm={4} key={idx}>
                <ReportKpiCard {...kpi} />
              </Grid>
            ))}
          </Grid>

          <Card sx={{ mb: 2, borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1.5, letterSpacing: '-0.1px' }}>
                Top 10 khu vực có tài sản gặp sự cố/tắc nghẽn
              </Typography>
              {chartData.length === 0 ? (
                <Box sx={{ textAlign: 'center', py: 4, color: 'text.disabled' }}>
                  <Typography variant="body2">Không có dữ liệu</Typography>
                </Box>
              ) : (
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
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={chartData} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={160} tick={{ fontSize: 11 }} />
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
                      <Bar dataKey="Khẩn cấp" fill="#D32F2F" radius={[0, 2, 2, 0]} />
                      <Bar dataKey="Tắc nghẽn" fill="#F57C00" radius={[0, 2, 2, 0]} />
                      <Bar dataKey="Cần nạo vét" fill="#7B1FA2" radius={[0, 2, 2, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              )}
            </CardContent>
          </Card>

          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <RankingTable
                title={`Danh sách khu vực (${report?.by_area.length ?? 0})`}
                rows={report?.by_area ?? []}
                columns={columns}
                maxHeight={560}
              />
            </CardContent>
          </Card>
        </LoadingOverlay>
      </Box>
    )
  }

  const allSubReports = [drainageReport, waterReport, electricReport, telecomReport]
  const exportReport: AssetStatusReportSingle = singleReport ?? {
    by_area: allSubReports.flatMap((r) => r?.by_area ?? []),
    summary: {
      total_areas: allSubReports.reduce((sum, r) => sum + (r?.summary.total_areas ?? 0), 0),
      total_assets: allSubReports.reduce((sum, r) => sum + (r?.summary.total_assets ?? 0), 0),
      highest_risk_area: allSubReports.find((r) => r?.summary.highest_risk_area)?.summary.highest_risk_area ?? null,
      avg_blocked_rate: allSubReports.find((r) => r)?.summary.avg_blocked_rate ?? 0,
    },
  }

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
              Tình trạng Tài sản theo Khu vực
            </Typography>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>
              Phân bổ và mức độ rủi ro tài sản {infraType === 'DRAINAGE' ? 'thoát nước' : infraType === 'WATER_SUPPLY' ? 'cấp nước' : 'hạ tầng ngầm'} theo từng khu vực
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
                variant="contained"
                color="success"
                onExport={() => data && exportAssetStatusReport(exportReport, { area_type: areaType || undefined })}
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
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {isFirstLoad ? (
        <Box sx={{ mb: 4 }}>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {[0, 1, 2].map((idx) => (
              <Grid item xs={6} sm={4} key={idx}>
                <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
                  <CardContent sx={{ p: '20px' }}>
                    <Skeleton variant="text" width="60%" sx={{ mb: 1 }} />
                    <Skeleton variant="rectangular" width="40%" height={36} sx={{ borderRadius: '6px' }} />
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          <Card sx={{ mb: 2, borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Skeleton variant="rectangular" height={280} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
          <Card sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.02)' }}>
            <CardContent sx={{ p: 3 }}>
              <Skeleton variant="rectangular" height={300} sx={{ borderRadius: '8px' }} />
            </CardContent>
          </Card>
        </Box>
      ) : isAll ? (
        <>
          {renderReportSection(drainageReport, 'Thoát nước')}
          {renderReportSection(waterReport, 'Cấp nước')}
          {renderReportSection(electricReport, 'Cáp điện ngầm')}
          {renderReportSection(telecomReport, 'Cáp viễn thông')}
        </>
      ) : (
        renderReportSection(singleReport)
      )}
    </Box>
  )
}
