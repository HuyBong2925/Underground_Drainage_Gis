'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import type { DangerousTreeByArea } from '@/lib/services/dashboardApi';

interface Props {
  data: DangerousTreeByArea[];
  loading: boolean;
}

export const DangerousTreeByAreaChart = ({ data, loading }: Props) => {
  const maxVal = data.length > 0 ? Math.max(...data.map(d => d.count), 1) : 1;

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-map-pin-2-line text-xl' style={{ color: '#ea5455' }} />
            <Typography variant='h6' fontWeight={700}>Cây nguy hiểm theo khu vực</Typography>
          </Box>
        }
        sx={{ pb: 0 }}
      />
      <CardContent>
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Box key={i} mb={1.5} display='flex' alignItems='center' gap={1}>
              <Skeleton variant='text' width={100} height={14} />
              <Skeleton variant='rectangular' height={8} sx={{ flex: 1, borderRadius: 1 }} />
              <Skeleton variant='text' width={24} height={14} />
            </Box>
          ))
        ) : data.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={200}>
            <Typography color='text.secondary'>Chưa có dữ liệu</Typography>
          </Box>
        ) : (
          <Box mt={1}>
            {data
              .sort((a, b) => b.count - a.count)
              .slice(0, 8)
              .map((row, i) => {
                const percent = maxVal > 0 ? (row.count / maxVal) * 100 : 0;
                const intensity = Math.floor((row.count / maxVal) * 200 + 55);
                const color = `rgb(234, ${255 - intensity}, ${255 - intensity})`;
                return (
                  <Box key={row.area} mb={1.5}>
                    <Box display='flex' justifyContent='space-between' mb={0.4} alignItems='center'>
                      <Box display='flex' alignItems='center' gap={0.8}>
                        <Typography variant='caption' color='text.secondary' sx={{ minWidth: 16, fontWeight: 700 }}>
                          {i + 1}.
                        </Typography>
                        <Typography
                          variant='body2'
                          color='text.secondary'
                          sx={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                          title={row.area}
                        >
                          {row.area}
                        </Typography>
                      </Box>
                      <Typography variant='body2' fontWeight={700} color={row.count >= 10 ? 'error.main' : 'text.primary'}>
                        {row.count}
                      </Typography>
                    </Box>
                    <Box sx={{ height: 8, borderRadius: 4, bgcolor: 'grey.100', overflow: 'hidden' }}>
                      <Box
                        sx={{
                          height: '100%',
                          width: `${percent}%`,
                          bgcolor: row.count >= maxVal * 0.6 ? '#ea5455' : row.count >= maxVal * 0.3 ? '#ff9f43' : '#ffcdd2',
                          borderRadius: 4,
                          transition: 'width 0.6s ease',
                        }}
                      />
                    </Box>
                  </Box>
                );
              })}
          </Box>
        )}
      </CardContent>
    </Card>
  );
};
