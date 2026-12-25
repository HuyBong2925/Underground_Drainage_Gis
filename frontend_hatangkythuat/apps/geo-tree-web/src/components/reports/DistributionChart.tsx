'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts'

interface DistributionChartProps {
  title: string
  labels: string[]
  values: number[]
  colors?: string[]
  loading?: boolean
  height?: number
}

const DEFAULT_COLORS = ['#1976D2', '#F57C00', '#D32F2F', '#388E3C', '#7B1FA2', '#0288D1', '#F06292']

export default function DistributionChart({
  title,
  labels,
  values,
  colors,
  loading = false,
  height = 220,
}: DistributionChartProps) {
  const total = values.reduce((a, b) => a + b, 0)

  const data = labels.map((label, idx) => ({
    name: label,
    value: values[idx] ?? 0,
    pct: total ? Math.round(((values[idx] ?? 0) / total) * 100) : 0,
  }))

  const palette = colors || DEFAULT_COLORS

  return (
    <Box>
      <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
        {title}
      </Typography>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height }}>
          <CircularProgress size={32} />
        </Box>
      ) : total === 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height, color: 'text.disabled' }}>
          <Typography variant="body2">Không có dữ liệu</Typography>
        </Box>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={55}
              outerRadius={85}
              paddingAngle={2}
              dataKey="value"
              label={(entry: any) => `${entry.pct}%`}
              labelLine={false}
            >
              {data.map((entry, idx) => (
                <Cell key={`cell-${idx}`} fill={palette[idx % palette.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(val: number) => [`${val} (${total ? Math.round(val / total * 100) : 0}%)`, '']} />
            <Legend iconSize={10} wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      )}
    </Box>
  )
}
