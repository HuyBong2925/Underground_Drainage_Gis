'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import type { IncidentTrend } from '@/lib/services/dashboardApi';

interface Props {
  data: IncidentTrend | null;
  loading: boolean;
}

export const IncidentTrendChart = ({ data, loading }: Props) => {
  const maxVal = data?.values ? Math.max(...data.values, 1) : 1;
  const chartHeight = 140;

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-line-chart-line text-xl' style={{ color: '#ff9f43' }} />
            <Typography variant='h6' fontWeight={700}>Xu hướng sự cố</Typography>
          </Box>
        }
        sx={{ pb: 0 }}
      />
      <CardContent>
        {loading ? (
          <Skeleton variant='rectangular' height={180} sx={{ borderRadius: 1 }} />
        ) : !data || data.labels.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={180}>
            <Typography color='text.secondary'>Chưa có dữ liệu</Typography>
          </Box>
        ) : (
          <Box>
            {/* Bar chart */}
            <Box display='flex' alignItems='flex-end' gap={0.5} height={chartHeight} mt={1}>
              {data.labels.map((label, i) => {
                const value = data.values[i] ?? 0;
                const barH = maxVal > 0 ? (value / maxVal) * chartHeight : 0;
                const isMax = value === maxVal && value > 0;
                return (
                  <Box
                    key={`${label}-${i}`}
                    flex={1}
                    display='flex'
                    flexDirection='column'
                    alignItems='center'
                    justifyContent='flex-end'
                    height={chartHeight}
                  >
                    <Typography variant='caption' color={isMax ? 'error.main' : 'text.secondary'} fontWeight={isMax ? 700 : 400} mb={0.3}>
                      {value > 0 ? value : ''}
                    </Typography>
                    <Box
                      sx={{
                        width: '100%',
                        maxWidth: 32,
                        height: barH,
                        bgcolor: isMax ? '#ea5455' : '#ff9f4388',
                        borderRadius: '4px 4px 0 0',
                        transition: 'height 0.5s ease',
                        minHeight: value > 0 ? 4 : 0,
                      }}
                    />
                  </Box>
                );
              })}
            </Box>
            {/* X axis labels */}
            <Box display='flex' gap={0.5} mt={0.5} borderTop='1px solid' borderColor='divider' pt={0.5}>
              {data.labels.map((label, i) => (
                <Box key={i} flex={1} display='flex' justifyContent='center'>
                  <Typography
                    variant='caption'
                    color='text.disabled'
                    sx={{ fontSize: 9, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 36 }}
                  >
                    {label}
                  </Typography>
                </Box>
              ))}
            </Box>
            {/* Summary */}
            <Box mt={1.5} display='flex' justifyContent='space-between'>
              <Typography variant='caption' color='text.secondary'>
                Tổng: <strong>{data.values.reduce((a, b) => a + b, 0)}</strong> sự cố
              </Typography>
              <Typography variant='caption' color='text.secondary'>
                Cao nhất: <strong style={{ color: '#ea5455' }}>{maxVal}</strong>
              </Typography>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
