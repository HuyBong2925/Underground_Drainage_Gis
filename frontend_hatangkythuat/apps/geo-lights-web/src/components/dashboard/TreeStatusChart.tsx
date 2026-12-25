'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import type { TreeStatusDistribution } from '@/lib/services/dashboardApi';

const STATUS_COLORS: Record<string, string> = {
  'Active': '#28c76f',
  'Inactive': '#ff9f43',
  'Faulty': '#ea5455',
  'Under Maintenance': '#00cfe8',
  'Decommissioned': '#b0b0b0',
  'Replaced': '#7367f0',
  // Backward compat (legacy keys)
  'Under Management': '#28c76f',
  'Needs Treatment': '#ff9f43',
  'Dangerous': '#ea5455',
  'Removed': '#b0b0b0',
};

const DEFAULT_COLORS = [
  '#28c76f', '#00cfe8', '#ff9f43', '#ea5455',
  '#7367f0', '#b0b0b0', '#5270f6', '#fd7e14',
];

interface Props {
  data: TreeStatusDistribution | null;
  loading: boolean;
}

export const TreeStatusChart = ({ data, loading }: Props) => {
  const total = data?.values?.reduce((a, b) => a + b, 0) ?? 0;

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-pie-chart-line text-xl' style={{ color: '#7367f0' }} />
            <Typography variant='h6' fontWeight={700}>Phân bố trạng thái đèn</Typography>
          </Box>
        }
        sx={{ pb: 0 }}
      />
      <CardContent>
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <Box key={i} mb={1.5}>
              <Skeleton variant='text' width='60%' height={16} />
              <Skeleton variant='rectangular' height={10} sx={{ borderRadius: 1 }} />
            </Box>
          ))
        ) : !data || data.labels.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={200}>
            <Typography color='text.secondary'>Chưa có dữ liệu</Typography>
          </Box>
        ) : (
          <Box>
            {data.labels.map((label, i) => {
              const value = data.values[i] ?? 0;
              const percent = total > 0 ? (value / total) * 100 : 0;
              const color = STATUS_COLORS[label] ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length];
              return (
                <Box key={label} mb={2}>
                  <Box display='flex' justifyContent='space-between' mb={0.5}>
                    <Box display='flex' alignItems='center' gap={1}>
                      <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
                      <Typography variant='body2' color='text.secondary'>{label}</Typography>
                    </Box>
                    <Box display='flex' alignItems='center' gap={1}>
                      <Typography variant='body2' fontWeight={700}>{value.toLocaleString()}</Typography>
                      <Typography variant='caption' color='text.disabled'>({percent.toFixed(1)}%)</Typography>
                    </Box>
                  </Box>
                  <Box
                    sx={{
                      height: 8,
                      borderRadius: 4,
                      bgcolor: 'grey.100',
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        height: '100%',
                        width: `${percent}%`,
                        bgcolor: color,
                        borderRadius: 4,
                        transition: 'width 0.6s ease',
                      }}
                    />
                  </Box>
                </Box>
              );
            })}
            <Box mt={2} pt={1.5} borderTop='1px solid' borderColor='divider' display='flex' justifyContent='space-between'>
              <Typography variant='caption' color='text.secondary'>Tổng số đèn</Typography>
              <Typography variant='body2' fontWeight={700}>{total.toLocaleString()}</Typography>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
