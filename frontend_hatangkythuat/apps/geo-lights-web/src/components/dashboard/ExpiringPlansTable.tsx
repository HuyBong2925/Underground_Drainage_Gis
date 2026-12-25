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
import type { ExpiringPlan } from '@/lib/services/dashboardApi';

interface Props {
  data: ExpiringPlan[];
  loading: boolean;
}

function daysUntil(dateStr: string): number {
  const now = new Date();
  const end = new Date(dateStr);
  const diff = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
}

export const ExpiringPlansTable = ({ data, loading }: Props) => {
  const router = useRouter();

  return (
    <Card>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-calendar-check-line text-xl' style={{ color: '#7367f0' }} />
            <Typography variant='h6' fontWeight={700}>Kế hoạch gần đến hạn</Typography>
          </Box>
        }
        action={
          <Button size='small' variant='outlined' onClick={() => router.push('/plans')}>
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
            <Typography color='text.secondary'>Không có kế hoạch nào sắp hết hạn</Typography>
          </Box>
        ) : (
          data.slice(0, 5).map((plan, i) => {
            const days = daysUntil(plan.end_date);
            const rate = Math.min(Math.max(plan.completion_rate ?? 0, 0), 100);
            const isUrgent = days <= 3;
            const isWarning = days <= 7;
            return (
              <Box
                key={i}
                mb={2}
                sx={{ cursor: 'pointer' }}
                onClick={() => router.push('/plans/' + plan.plan_code)}
              >
                <Box display='flex' justifyContent='space-between' alignItems='center' mb={0.5}>
                  <Box>
                    <Typography variant='body2' fontWeight={600} color='primary.main'>
                      {plan.plan_code}
                    </Typography>
                    <Typography
                      variant='caption'
                      color='text.secondary'
                      sx={{ maxWidth: 200, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      title={plan.plan_name}
                    >
                      {plan.plan_name}
                    </Typography>
                  </Box>
                  <Box textAlign='right'>
                    <Chip
                      label={days < 0 ? 'Quá hạn' : days === 0 ? 'Hôm nay' : `${days} ngày`}
                      size='small'
                      color={isUrgent ? 'error' : isWarning ? 'warning' : 'default'}
                    />
                    <Typography variant='caption' color='text.disabled' display='block' mt={0.2}>
                      {new Date(plan.end_date).toLocaleDateString('vi-VN')}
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
                    {rate.toFixed(0)}%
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
