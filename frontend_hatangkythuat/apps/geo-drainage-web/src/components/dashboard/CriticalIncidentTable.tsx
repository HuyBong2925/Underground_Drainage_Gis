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
import type { CriticalIncident } from '@/lib/services/dashboardApi';
import { DRAIN_INCIDENT_TYPE_OPTIONS, DRAIN_INCIDENT_LEVEL_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import { parseFrappeDatetime } from '@/utils/datetime'

interface Props {
  data: CriticalIncident[];
  loading: boolean;
}

export const CriticalIncidentTable = ({ data, loading }: Props) => {
  const router = useRouter();

  return (
    <Card>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-fire-line text-xl' style={{ color: '#ff9f43' }} />
            <Typography variant='h6' fontWeight={700}>Sự cố khẩn cấp</Typography>
            {!loading && (
              <Chip label={data.length} size='small' color='warning' sx={{ ml: 1 }} />
            )}
          </Box>
        }
        action={
          <Button size='small' variant='outlined' color='warning' onClick={() => router.push('/incidents')}>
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
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Mã sự cố</TableCell>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Loại</TableCell>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Thời gian</TableCell>
                <TableCell align='center' sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Mức độ</TableCell>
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
                        ✅ Không có sự cố khẩn cấp trong bộ lọc
                      </TableCell>
                    </TableRow>
                  )
                  : data.slice(0, 15).map((row, i) => (
                    <TableRow key={i} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/incidents/' + row.incident_code)}>
                      <TableCell>
                        <Typography variant='body2' fontWeight={600} color='primary.main'>
                          {row.incident_code}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{getOptionLabel(DRAIN_INCIDENT_TYPE_OPTIONS, row.incident_type)}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='caption' color='text.secondary'>
                          {row.incident_datetime
                            ? parseFrappeDatetime(row.incident_datetime)!.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' })
                            : '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align='center'>
                        <Chip
                          label={getOptionLabel(DRAIN_INCIDENT_LEVEL_OPTIONS, row.incident_level)}
                          color={(DRAIN_INCIDENT_LEVEL_OPTIONS.find(o => o.value === row.incident_level)?.color || 'default') as any}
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
