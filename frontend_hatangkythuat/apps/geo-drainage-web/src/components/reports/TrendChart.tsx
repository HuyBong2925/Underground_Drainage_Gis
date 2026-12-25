'use client'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import { useTheme } from '@mui/material/styles'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'

interface TrendChartProps {
  title: string
  labels: string[]
  datasets: Array<{
    label: string
    data: number[]
    color?: string
  }>
  type?: 'line' | 'bar'
  loading?: boolean
  height?: number
}

const DEFAULT_COLORS = ['#1976D2', '#388E3C', '#F57C00', '#D32F2F', '#7B1FA2']

export default function TrendChart({
  title,
  labels,
  datasets,
  type = 'line',
  loading = false,
  height = 260,
}: TrendChartProps): React.JSX.Element {
  const theme = useTheme()
  const chartData = labels.map((label, idx) => {
    const point: Record<string, any> = { name: label }
    datasets.forEach(ds => {
      point[ds.label] = ds.data[idx] ?? 0
    })
    return point
  })

  const ChartComp = type === 'bar' ? BarChart : LineChart

  return (
    <Box>
      {title && (
        <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
          {title}
        </Typography>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height }}>
          <CircularProgress size={32} />
        </Box>
      ) : labels.length === 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height, color: 'text.disabled' }}>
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
          <ResponsiveContainer width="100%" height={height}>
            <ChartComp data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke={theme.palette.divider} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: theme.palette.background.paper,
                  borderColor: theme.palette.divider,
                  borderRadius: 8,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                }}
                labelStyle={{ color: theme.palette.text.secondary }}
                itemStyle={{ color: theme.palette.text.primary }}
              />
              {datasets.length > 1 && <Legend wrapperStyle={{ fontSize: 11 }} />}
              {datasets.map((ds, idx) =>
                type === 'bar' ? (
                  <Bar
                    key={ds.label}
                    dataKey={ds.label}
                    fill={ds.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                    radius={[2, 2, 0, 0]}
                  />
                ) : (
                  <Line
                    key={ds.label}
                    type="monotone"
                    dataKey={ds.label}
                    stroke={ds.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                )
              )}
            </ChartComp>
          </ResponsiveContainer>
        </Box>
      )}
    </Box>
  )
}
