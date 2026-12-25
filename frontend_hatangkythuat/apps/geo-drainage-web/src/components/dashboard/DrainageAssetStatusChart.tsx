'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import { useTheme } from '@mui/material/styles';
import type { StatusDistribution } from '@/lib/services/drainageDashboardApi';

const SUBTYPE_COLORS: Record<string, string> = {
  // Drainage
  'Cống thoát nước': '#2196f3',
  'Hố ga': '#00cfe8',
  'Miệng thu nước': '#28c76f',
  'Kênh thoát nước': '#ff9f43',
  'Cửa xả': '#7367f0',
  'Hồ điều tiết': '#5270f6',
  'Trạm bơm': '#fd7e14',
  // Water Supply
  'Đường ống cấp nước': '#1e88e5',
  'Van cấp nước': '#26a69a',
  'Trụ cứu hỏa': '#e53935',
  'Van xả khí': '#ab47bc',
  'Van giảm áp': '#fdd835',
  // Telecom & Cable
  'Cable Duct': '#00b0ff',
  'Distribution Box': '#2979ff',
  'Distribution Cabinet': '#00e676',
  'Electric Cable Line': '#3d5afe',
  'Junction Box': '#651fff',
  'Manhole': '#ff9100',
  'Splice Closure': '#ff1744',
  'Telecom Cable Line': '#ff3d00',
  'Transformer Station': '#ffea00',
};

const DEFAULT_COLORS = [
  '#2196f3', '#00cfe8', '#28c76f', '#ff9f43',
  '#7367f0', '#5270f6', '#fd7e14', '#ea5455',
];

interface Props {
  data: StatusDistribution | null;
  loading: boolean;
}

export const DrainageAssetStatusChart = ({ data, loading }: Props) => {
  const theme = useTheme();
  const isDark = theme.palette.mode === 'dark';

  const chartData = React.useMemo(() => {
    if (!data || !data.labels) return [];
    const rawItems = data.labels.map((label, idx) => ({
      name: label,
      value: data.values[idx] ?? 0,
    })).filter(item => item.value > 0);

    // Sắp xếp các loại tài sản theo số lượng giảm dần
    return rawItems.sort((a, b) => b.value - a.value);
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
            <i className='ri-bar-chart-horizontal-line text-xl' style={{ color: '#7367f0' }} />
            <Typography variant='subtitle1' fontWeight={650} color="text.primary" sx={{ letterSpacing: '-0.1px' }}>
              Phân bố loại tài sản
            </Typography>
          </Box>
        }
        action={
          !loading && total > 0 && (
            <Chip 
              label={`Tổng: ${total.toLocaleString()}`} 
              size="small" 
              sx={{ 
                fontWeight: 600,
                fontSize: '11px',
                height: 22,
                backgroundColor: isDark ? 'rgba(115, 103, 240, 0.16)' : 'rgba(115, 103, 240, 0.08)',
                color: '#7367f0',
                border: 'none'
              }} 
            />
          )
        }
        sx={{ pb: 0, px: 3, pt: 2.5 }}
      />
      <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', px: 3, pt: 2, pb: '20px !important' }}>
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
            height: 240,
            overflowY: 'auto',
            pr: 1.5,
            mr: -1.5,
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            '&::-webkit-scrollbar': {
              width: '6px',
            },
            '&::-webkit-scrollbar-track': {
              background: 'transparent',
            },
            '&::-webkit-scrollbar-thumb': {
              background: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.1)',
              borderRadius: '4px',
            },
            '&::-webkit-scrollbar-thumb:hover': {
              background: isDark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(0, 0, 0, 0.2)',
            },
          }}>
            {chartData.map((entry, idx) => {
              const color = SUBTYPE_COLORS[entry.name] ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
              const percentage = total > 0 ? (entry.value / total) * 100 : 0;
              
              return (
                <Box key={idx} sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  <Box display="flex" justifyContent="space-between" alignItems="center">
                    <Box display="flex" alignItems="center" gap={1.5} sx={{ minWidth: 0 }}>
                      <Box 
                        sx={{ 
                          width: 8, 
                          height: 8, 
                          borderRadius: '50%', 
                          backgroundColor: color, 
                          flexShrink: 0 
                        }} 
                      />
                      <Typography 
                        variant="body2" 
                        fontWeight={550} 
                        color="text.primary"
                        sx={{ 
                          whiteSpace: 'nowrap', 
                          overflow: 'hidden', 
                          textOverflow: 'ellipsis' 
                        }}
                      >
                        {entry.name}
                      </Typography>
                    </Box>
                    <Box display="flex" alignItems="center" gap={1} flexShrink={0}>
                      <Typography variant="body2" fontWeight={650} color="text.primary">
                        {entry.value.toLocaleString()}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ minWidth: 40, textAlign: 'right' }}>
                        {percentage.toFixed(percentage % 1 === 0 ? 0 : 1)}%
                      </Typography>
                    </Box>
                  </Box>
                  <LinearProgress
                    variant="determinate"
                    value={percentage}
                    sx={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
                      '& .MuiLinearProgress-bar': {
                        backgroundColor: color,
                        borderRadius: 3,
                      }
                    }}
                  />
                </Box>
              );
            })}
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
