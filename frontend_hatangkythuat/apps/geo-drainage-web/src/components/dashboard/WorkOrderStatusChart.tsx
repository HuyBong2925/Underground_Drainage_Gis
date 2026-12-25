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
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';
import type { StatusDistribution } from '@/lib/services/drainageDashboardApi';

const STATUS_COLORS: Record<string, string> = {
  'Mới tạo': '#b0b0b0',
  'Đã giao': '#00cfe8',
  'Đã tiếp nhận': '#5270f6',
  'Đang thực hiện': '#ff9f43',
  'Tạm dừng': '#9e9e9e',
  'Chờ nghiệm thu': '#fd7e14',
  'Đã nghiệm thu': '#28c76f',
  'Không đạt': '#ea5455',
  'Đóng phiếu': '#747a80',
  'Hạng mục khác': '#90a4ae',
};

const DEFAULT_COLORS = [
  '#2196f3', '#00cfe8', '#28c76f', '#ff9f43',
  '#7367f0', '#5270f6', '#fd7e14', '#ea5455',
];

interface Props {
  data: StatusDistribution | null;
  loading: boolean;
}

export const WorkOrderStatusChart = ({ data, loading }: Props) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const chartData = React.useMemo(() => {
    if (!data || !data.labels) return [];
    return data.labels.map((label, idx) => ({
      name: label,
      value: data.values[idx] ?? 0,
    })).filter(item => item.value > 0);
  }, [data]);

  const total = React.useMemo(() => {
    return chartData.reduce((acc, curr) => acc + curr.value, 0);
  }, [chartData]);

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
            <i className='ri-bar-chart-box-line text-xl' style={{ color: '#5270f6' }} />
            <Typography variant='subtitle1' fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
              Trạng thái phiếu công việc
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
            position: 'relative',
            '& .recharts-text': {
              fill: `${theme.palette.text.primary} !important`,
            },
            '& .recharts-legend-item-text': {
              color: `${theme.palette.text.primary} !important`,
              fontSize: '11px',
            }
          }}>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart margin={{ top: 0, right: 0, bottom: 5, left: 0 }}>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="40%"
                  innerRadius={48}
                  outerRadius={68}
                  paddingAngle={3}
                  dataKey="value"
                  labelLine={false}
                  label={({ percent }) => percent >= 0.05 ? `${(percent * 100).toFixed(0)}%` : ''}
                >
                  {chartData.map((entry, idx) => {
                    const color = STATUS_COLORS[entry.name] ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
                    return <Cell key={`cell-${idx}`} fill={color} />;
                  })}
                </Pie>
                <Tooltip
                  formatter={(value: number) => [value.toLocaleString() + ' phiếu', 'Số lượng']}
                  contentStyle={{
                    backgroundColor: theme.palette.background.paper,
                    borderColor: theme.palette.divider,
                    borderRadius: 8,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                  }}
                  itemStyle={{ color: theme.palette.text.primary }}
                  labelStyle={{ color: theme.palette.text.secondary }}
                />
                <Legend
                  iconSize={8}
                  iconType="circle"
                  layout="horizontal"
                  verticalAlign="bottom"
                  align="center"
                  wrapperStyle={{ paddingTop: 10 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <Box sx={{
              position: 'absolute',
              top: '32%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              pointerEvents: 'none'
            }}>
              <Typography variant="caption" color="text.secondary" fontWeight={500} sx={{ display: 'block', textTransform: 'uppercase', fontSize: '10px', letterSpacing: '0.5px' }}>
                Tổng phiếu
              </Typography>
              <Typography variant="h6" fontWeight={750} sx={{ color: 'text.primary', lineHeight: 1.1 }}>
                {total.toLocaleString()}
              </Typography>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
