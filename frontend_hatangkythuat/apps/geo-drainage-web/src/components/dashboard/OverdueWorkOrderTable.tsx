'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import { useRouter } from 'next/navigation';
import type { OverdueWorkOrder } from '@/lib/services/dashboardApi';
import { formatDateVN } from '@/utils/datetime'

interface Props {
  data: OverdueWorkOrder[];
  loading: boolean;
}

export const OverdueWorkOrderTable = ({ data, loading }: Props) => {
  const router = useRouter();

  return (
    <Card>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-time-line text-xl' style={{ color: '#5270f6' }} />
            <Typography variant='h6' fontWeight={700}>Phiếu công việc quá hạn</Typography>
            {!loading && (
              <Chip label={data.length} size='small' color='primary' sx={{ ml: 1 }} />
            )}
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
        <TableContainer sx={{ maxHeight: 310, overflowY: 'auto' }}>
          <Table size='small' stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Mã phiếu</TableCell>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Đơn vị nhận việc</TableCell>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Hạn hoàn thành</TableCell>
                <TableCell align='center' sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Số ngày trễ</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 4 }).map((_, j) => (
                        <TableCell key={j}><Skeleton variant='text' /></TableCell>
                      ))}
                    </TableRow>
                  ))
                : data.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={4} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                      ✅ Không có phiếu công việc quá hạn
                    </TableCell>
                  </TableRow>
                )
                : data.slice(0, 15).map((row, i) => (
                    <TableRow key={i} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/work-orders/' + row.work_order_code)}>
                      <TableCell>
                        <Typography variant='body2' fontWeight={600} color='primary.main'>
                          {row.work_order_code}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{row.assigned_unit || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='caption' color='text.secondary'>
                          {row.expected_end_date
                            ? formatDateVN(row.expected_end_date)
                            : '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align='center'>
                        <Chip
                          label={`${row.overdue_days ?? 0} ngày`}
                          color={
                            (row.overdue_days ?? 0) > 7 ? 'error' : (row.overdue_days ?? 0) > 3 ? 'warning' : 'default'
                          }
                          size='small'
                        />
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
};
