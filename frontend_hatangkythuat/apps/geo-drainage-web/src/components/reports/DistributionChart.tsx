'use client';

import React from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import { useTheme } from '@mui/material/styles'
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
  height = 260,
}: DistributionChartProps): React.ReactElement {
  const theme = useTheme()
  const total = values.reduce((a, b) => a + b, 0)

  const data = React.useMemo(() => {
    return labels.map((label, idx) => ({
      name: label,
      value: values[idx] ?? 0,
      pct: total ? Math.round(((values[idx] ?? 0) / total) * 100) : 0,
    })).filter(item => item.value > 0);
  }, [labels, values, total]);

  const palette = colors || DEFAULT_COLORS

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
      ) : total === 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height, color: 'text.disabled' }}>
          <Typography variant="body2">Không có dữ liệu</Typography>
        </Box>
      ) : (
        <Box sx={{
          '& .recharts-text, & .recharts-pie-label-text': {
            fill: `${theme.palette.text.primary} !important`,
          },
          '& .recharts-legend-item-text': {
            color: `${theme.palette.text.primary} !important`,
          }
        }}>
          <ResponsiveContainer width="100%" height={height}>
            <PieChart margin={{ top: 0, right: 0, bottom: 5, left: 0 }}>
              <Pie
                data={data}
                cx="50%"
                cy="42%"
                innerRadius={48}
                outerRadius={68}
                paddingAngle={2}
                dataKey="value"
                label={(entry: any) => entry.pct >= 5 ? `${entry.pct}%` : ''}
                labelLine={false}
              >
                {data.map((entry, idx) => (
                  <Cell key={`cell-${idx}`} fill={palette[idx % palette.length]} />
                ))}
              </Pie>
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
              <Legend iconSize={8} wrapperStyle={{ fontSize: 10, paddingTop: 4 }} />
            </PieChart>
          </ResponsiveContainer>
        </Box>
      )}
    </Box>
  )
}
