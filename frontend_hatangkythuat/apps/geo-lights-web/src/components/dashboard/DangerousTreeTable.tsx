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
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import { useRouter } from 'next/navigation';
import type { DangerousTree } from '@/lib/services/dashboardApi';
import { STREETLIGHT_STATUS_OPTIONS as TREE_STATUS_OPTIONS, getOptionLabel, getOptionColor } from '@/utils/streetlightOptions';

interface Props {
  data: DangerousTree[];
  loading: boolean;
}

export const DangerousTreeTable = ({ data, loading }: Props) => {
  const router = useRouter();

  return (
    <Card>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-alarm-warning-line text-xl' style={{ color: '#ea5455' }} />
            <Typography variant='h6' fontWeight={700}>Đèn hư hỏng</Typography>
            {!loading && (
              <Chip label={data.length} size='small' color='error' sx={{ ml: 1 }} />
            )}
          </Box>
        }
        action={
          <Button size='small' variant='outlined' color='error' onClick={() => router.push('/streetlight_management?status=Faulty')}>
            Xem tất cả
          </Button>
        }
        sx={{ pb: 0 }}
      />
      <CardContent sx={{ pt: 1 }}>
        <TableContainer>
          <Table size='small'>
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.50' }}>
                <TableCell><strong>Mã đèn</strong></TableCell>
                <TableCell><strong>Khu vực</strong></TableCell>
                <TableCell><strong>Tuyến đường</strong></TableCell>
                <TableCell align='center'><strong>Trạng thái</strong></TableCell>
                <TableCell><strong>Kiểm tra gần nhất</strong></TableCell>
                <TableCell align='center'><strong>Thao tác</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 6 }).map((_, j) => (
                        <TableCell key={j}><Skeleton variant='text' /></TableCell>
                      ))}
                    </TableRow>
                  ))
                : data.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={6} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                      ✅ Không có đèn hư hỏng trong bộ lọc hiện tại
                    </TableCell>
                  </TableRow>
                )
                : data.slice(0, 10).map((row, i) => (
                    <TableRow key={i} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/streetlight_management?code=' + (row.light_code || row.tree_code || row.name))}>
                      <TableCell>
                        <Typography variant='body2' fontWeight={600} color='primary.main'>
                          {row.light_code || row.tree_code || row.name || '—'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{row.area || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{row.route || '—'}</Typography>
                      </TableCell>
                      <TableCell align='center'>
                        <Chip
                          label={getOptionLabel(TREE_STATUS_OPTIONS, (row as any).light_status || row.tree_status)}
                          color={getOptionColor(TREE_STATUS_OPTIONS, (row as any).light_status || row.tree_status) as any}
                          size='small'
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant='caption' color='text.secondary'>
                          {row.last_inspection_date
                            ? new Date(row.last_inspection_date).toLocaleDateString('vi-VN')
                            : 'Chưa kiểm tra'}
                        </Typography>
                      </TableCell>
                      <TableCell align='center' onClick={e => e.stopPropagation()}>
                        <Tooltip title='Xem chi tiết'>
                          <IconButton size='small' color='primary' onClick={() => router.push('/streetlight_management?code=' + (row.light_code || row.tree_code || row.name))}>
                            <i className='ri-eye-line text-sm' />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title='Tạo sự cố'>
                          <IconButton size='small' color='error' onClick={() => router.push('/incidents/create?light=' + (row.light_code || row.tree_code || row.name))}>
                            <i className='ri-alarm-warning-line text-sm' />
                          </IconButton>
                        </Tooltip>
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
