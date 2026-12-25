'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import type { DrainageUnitPerformance } from '@/lib/services/drainageDashboardApi';

interface Props {
  data: DrainageUnitPerformance[];
  loading: boolean;
}

export const UnitPerformanceChart = ({ data, loading }: Props) => {
  return (
    <Card sx={{ height: '100%' }}>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-team-line text-xl' style={{ color: '#28c76f' }} />
            <Typography variant='h6' fontWeight={700}>Hiệu quả xử lý theo đơn vị</Typography>
          </Box>
        }
        sx={{ pb: 0 }}
      />
      <CardContent sx={{ pt: 1 }}>
        <TableContainer>
          <Table size='small'>
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell><strong>Đơn vị</strong></TableCell>
                <TableCell align='center'><strong>Tổng</strong></TableCell>
                <TableCell align='center'><strong>Đúng hạn</strong></TableCell>
                <TableCell align='center'><strong>Trễ hạn</strong></TableCell>
                <TableCell align='center'><strong>Tỷ lệ</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 5 }).map((_, j) => (
                        <TableCell key={j}><Skeleton variant='text' /></TableCell>
                      ))}
                    </TableRow>
                  ))
                : data.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={5} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                      Chưa có dữ liệu
                    </TableCell>
                  </TableRow>
                )
                : data.slice(0, 8).map((row, i) => {
                    const rate = row.total > 0 ? Math.round((row.on_time / row.total) * 100) : 0;
                    return (
                      <TableRow key={i} hover>
                        <TableCell>
                          <Typography
                            variant='body2'
                            sx={{ maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                            title={row.unit}
                          >
                            {row.unit}
                          </Typography>
                        </TableCell>
                        <TableCell align='center'>
                          <Typography variant='body2' fontWeight={600}>{row.total}</Typography>
                        </TableCell>
                        <TableCell align='center'>
                          <Typography variant='body2' color='success.main' fontWeight={600}>{row.on_time}</Typography>
                        </TableCell>
                        <TableCell align='center'>
                          <Typography variant='body2' color={row.overdue > 0 ? 'error.main' : 'text.secondary'} fontWeight={600}>
                            {row.overdue}
                          </Typography>
                        </TableCell>
                        <TableCell align='center'>
                          <Box sx={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                            <Box sx={{ width: 40, height: 6, bgcolor: 'grey.200', borderRadius: 3, overflow: 'hidden' }}>
                              <Box
                                sx={{
                                  height: '100%',
                                  width: `${rate}%`,
                                  bgcolor: rate >= 80 ? '#28c76f' : rate >= 50 ? '#ff9f43' : '#ea5455',
                                  borderRadius: 3,
                                  transition: 'width 0.5s ease',
                                }}
                              />
                            </Box>
                            <Typography variant='caption' fontWeight={700}>{rate}%</Typography>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
};
