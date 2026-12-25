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
  Cell,
} from 'recharts';
import type { AssetByArea } from '@/lib/services/drainageDashboardApi';

interface Props {
  data: AssetByArea[];
  loading: boolean;
}

export const AssetByAreaChart = ({ data, loading }: Props) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const chartData = React.useMemo(() => {
    if (!data) return [];
    return [...data]
      .sort((a, b) => b.count - a.count)
      .slice(0, 8)
      .map(item => ({
        name: item.area,
        'Số tài sản': item.count,
      }));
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
            <i className='ri-map-pin-2-line text-xl' style={{ color: '#ea5455' }} />
            <Typography variant='subtitle1' fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
              Tài sản hạ tầng theo khu vực
            </Typography>
          </Box>
        }
        sx={{ pb: 0, px: 3, pt: 2.5 }}
      />
      <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', px: 3, pb: '20px !important' }}>
        {loading ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={280}>
            <CircularProgress size={32} />
          </Box>
        ) : chartData.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={280}>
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
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 10, right: 15, bottom: 5, left: 35 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tickLine={false} />
                <YAxis 
                  dataKey="name" 
                  type="category" 
                  tickLine={false}
                  width={80}
                  tick={{ fontSize: 9 }}
                />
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
                <Bar dataKey="Số tài sản" radius={[0, 4, 4, 0]} maxBarSize={16}>
                  {chartData.map((entry, index) => {
                    // Create simple gradient color logic
                    const colors = ['#ea5455', '#ff4d4f', '#ff7875', '#ffa39e', '#ffccc7', '#ffe5e5', '#fff0f0', '#fff5f5'];
                    return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
