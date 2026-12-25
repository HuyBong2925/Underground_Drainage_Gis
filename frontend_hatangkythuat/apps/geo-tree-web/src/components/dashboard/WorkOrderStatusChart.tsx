'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import type { WorkOrderStatusDistribution } from '@/lib/services/dashboardApi';

const STATUS_COLORS: Record<string, string> = {
  'New': '#b0b0b0',
  'Assigned': '#00cfe8',
  'Accepted': '#5270f6',
  'In Progress': '#ff9f43',
  'On Hold': '#c0c0c0',
  'Completed Pending Acceptance': '#fd7e14',
  'Accepted Completed': '#28c76f',
  'Failed': '#ea5455',
  'Closed': '#6c757d',
};

const STATUS_VI: Record<string, string> = {
  'New': 'Mới tạo',
  'Assigned': 'Đã giao',
  'Accepted': 'Đã tiếp nhận',
  'In Progress': 'Đang thực hiện',
  'On Hold': 'Tạm dừng',
  'Completed Pending Acceptance': 'Chờ nghiệm thu',
  'Accepted Completed': 'Đã nghiệm thu',
  'Failed': 'Không đạt',
  'Closed': 'Đóng phiếu',
};

interface Props {
  data: WorkOrderStatusDistribution | null;
  loading: boolean;
}

export const WorkOrderStatusChart = ({ data, loading }: Props) => {
  const maxVal = data?.values ? Math.max(...data.values, 1) : 1;

  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-bar-chart-box-line text-xl' style={{ color: '#5270f6' }} />
            <Typography variant='h6' fontWeight={700}>Công việc theo trạng thái</Typography>
          </Box>
        }
        sx={{ pb: 0 }}
      />
      <CardContent>
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <Box key={i} mb={1} display='flex' alignItems='center' gap={1}>
              <Skeleton variant='text' width={120} height={14} />
              <Skeleton variant='rectangular' height={8} sx={{ flex: 1, borderRadius: 1 }} />
              <Skeleton variant='text' width={30} height={14} />
            </Box>
          ))
        ) : !data || data.labels.length === 0 ? (
          <Box display='flex' alignItems='center' justifyContent='center' height={200}>
            <Typography color='text.secondary'>Chưa có dữ liệu</Typography>
          </Box>
        ) : (
          <Box mt={1}>
            {data.labels.map((label, i) => {
              const value = data.values[i] ?? 0;
              const percent = maxVal > 0 ? (value / maxVal) * 100 : 0;
              const color = STATUS_COLORS[label] ?? '#7367f0';
              return (
                <Box key={label} mb={1.5}>
                  <Box display='flex' justifyContent='space-between' mb={0.5} alignItems='center'>
                    <Box display='flex' alignItems='center' gap={0.8}>
                      <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
                      <Typography variant='caption' color='text.secondary' sx={{ fontSize: 11 }}>
                        {STATUS_VI[label] ?? label}
                      </Typography>
                    </Box>
                    <Typography variant='body2' fontWeight={700} sx={{ minWidth: 24, textAlign: 'right' }}>
                      {value}
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      height: 6,
                      borderRadius: 3,
                      bgcolor: 'grey.100',
                      overflow: 'hidden',
                    }}
                  >
                    <Box
                      sx={{
                        height: '100%',
                        width: `${percent}%`,
                        bgcolor: color,
                        borderRadius: 3,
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
