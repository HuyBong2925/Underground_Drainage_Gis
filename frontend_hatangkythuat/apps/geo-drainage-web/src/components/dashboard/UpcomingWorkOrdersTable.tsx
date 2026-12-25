'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Button from '@mui/material/Button';
import { useRouter } from 'next/navigation';
import type { DrainageUpcomingWorkOrder } from '@/lib/services/drainageDashboardApi';
import { formatDateVN } from '@/utils/datetime'

interface Props {
  data: DrainageUpcomingWorkOrder[];
  loading: boolean;
}

function daysUntil(dateStr: string): number {
  const now = new Date();
  const end = new Date(dateStr);
  return Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export const UpcomingWorkOrdersTable = ({ data, loading }: Props) => {
  const router = useRouter();

  return (
    <Card>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-calendar-check-line text-xl' style={{ color: '#7367f0' }} />
            <Typography variant='h6' fontWeight={700}>Công việc sắp đến hạn</Typography>
          </Box>
        }
        action={
          <Button size='small' variant='outlined' onClick={() => router.push('/work-orders')}>
            Xem tất cả
          </Button>
        }
        sx={{ pb: 0 }}
      />
      <CardContent sx={{ pt: 1 }}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Box key={i} mb={2}>
              <Skeleton variant='text' width='60%' />
              <Skeleton variant='rectangular' height={6} sx={{ borderRadius: 1 }} />
            </Box>
          ))
        ) : data.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' py={4}>
            <Typography color='text.secondary'>Không có công việc nào sắp đến hạn</Typography>
          </Box>
        ) : (
          data.slice(0, 5).map((wo, i) => {
            const days = daysUntil(wo.end_date);
            const rate = Math.min(Math.max(wo.completion_rate ?? 0, 0), 100);
            const isUrgent = days <= 3;
            const isWarning = days <= 7;
            return (
              <Box
                key={i}
                mb={2}
                sx={{ cursor: 'pointer' }}
                onClick={() => router.push('/work-orders/' + wo.name)}
              >
                <Box display='flex' justifyContent='space-between' alignItems='center' mb={0.5}>
                  <Box>
                    <Typography variant='body2' fontWeight={600} color='primary.main'>
                      {wo.work_order_code}
                    </Typography>
                    <Typography
                      variant='caption'
                      color='text.secondary'
                      sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={wo.work_type}
                    >
                      {wo.work_type} · {wo.assigned_unit || 'Chưa giao đơn vị'}
                    </Typography>
                  </Box>
                  <Box textAlign='right'>
                    <Chip
                      label={days < 0 ? 'Quá hạn' : days === 0 ? 'Hôm nay' : `${days} ngày`}
                      size='small'
                      color={isUrgent ? 'error' : isWarning ? 'warning' : 'default'}
                    />
                    <Typography variant='caption' color='text.disabled' display='block' mt={0.2}>
                      {formatDateVN(wo.end_date)}
                    </Typography>
                  </Box>
                </Box>
                <Box display='flex' alignItems='center' gap={1}>
                  <LinearProgress
                    variant='determinate'
                    value={rate}
                    sx={{
                      flex: 1,
                      height: 6,
                      borderRadius: 3,
                      bgcolor: 'grey.100',
                      '& .MuiLinearProgress-bar': {
                        bgcolor: rate >= 80 ? '#28c76f' : rate >= 50 ? '#ff9f43' : '#ea5455',
                        borderRadius: 3,
                      },
                    }}
                  />
                  <Typography variant='caption' fontWeight={700} sx={{ minWidth: 32 }}>
                    {Math.round(rate)}%
                  </Typography>
                </Box>
              </Box>
            );
          })
        )}
      </CardContent>
    </Card>
  );
};
