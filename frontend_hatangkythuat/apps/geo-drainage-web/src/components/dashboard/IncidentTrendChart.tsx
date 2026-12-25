'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useTheme } from '@mui/material/styles';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { IncidentTrend } from '@/lib/services/drainageDashboardApi';

interface Props {
  data: IncidentTrend | null;
  loading: boolean;
}

export const IncidentTrendChart = ({ data, loading }: Props) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const chartData = React.useMemo(() => {
    if (!data || !data.labels) return [];
    return data.labels.map((label, idx) => ({
      name: label,
      'Số sự cố': data.values[idx] ?? 0,
    }));
  }, [data]);

  const total = React.useMemo(() => {
    if (!data || !data.values) return 0;
    return data.values.reduce((a, b) => a + b, 0);
  }, [data]);

  return (
    <Card sx={{ 
      height: '100%', 
      borderRadius: '12px',
      border: '1px solid',
      borderColor: 'divider',
      boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 18px rgba(0,0,0,0.02)',
      display: 'flex',
      flexDirection: 'column'
    }}>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1.25}>
            <i className='ri-line-chart-line text-xl' style={{ color: '#ff9f43' }} />
            <Typography variant='subtitle1' fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
              Xu hướng sự cố phát sinh
            </Typography>
          </Box>
        }
        sx={{ pb: 0, px: 3, pt: 2.5 }}
      />
      <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', px: 3, pb: '20px !important' }}>
        {loading ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={240}>
            <CircularProgress size={32} />
          </Box>
        ) : chartData.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={240}>
            <Typography color='text.secondary' variant="body2">Chưa có dữ liệu</Typography>
          </Box>
        ) : (
          <Box sx={{ 
            width: '100%',
            '& .recharts-cartesian-grid-horizontal line, & .recharts-cartesian-grid-vertical line': {
              stroke: `${theme.palette.divider} !important`,
            },
            '& .recharts-text': {
              fill: `${theme.palette.text.secondary} !important`,
              fontSize: '10px',
            }
          }}>
            <ResponsiveContainer width="100%" height={210}>
              <BarChart data={chartData} margin={{ top: 10, right: 5, bottom: 5, left: -25 }}>
                <defs>
                  <linearGradient id="incidentGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff9f43" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#ff9f43" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" tickLine={false} />
                <YAxis allowDecimals={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme.palette.background.paper,
                    borderColor: theme.palette.divider,
                    borderRadius: 8,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  }}
                  itemStyle={{ color: theme.palette.text.primary }}
                  labelStyle={{ color: theme.palette.text.secondary }}
                />
                <Bar 
                  dataKey="Số sự cố" 
                  fill="url(#incidentGrad)" 
                  radius={[4, 4, 0, 0]} 
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
            <Box mt={1.5} pt={1.5} borderTop='1px solid' borderColor='divider' display='flex' justifyContent='space-between'>
              <Typography variant='caption' color='text.secondary'>Tổng số sự cố phát sinh</Typography>
              <Typography variant='body2' fontWeight={700}>{total.toLocaleString()}</Typography>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
