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
import { INCIDENT_TYPE_OPTIONS, INCIDENT_SEVERITY_OPTIONS as INCIDENT_LEVEL_OPTIONS, INCIDENT_STATUS_OPTIONS, getOptionLabel, getOptionColor } from '@/utils/streetlightOptions';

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
        <TableContainer>
          <Table size='small'>
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.50' }}>
                <TableCell><strong>Mã sự cố</strong></TableCell>
                <TableCell><strong>Loại</strong></TableCell>
                <TableCell><strong>Đèn</strong></TableCell>
                <TableCell><strong>Khu vực</strong></TableCell>
                <TableCell><strong>Thời gian</strong></TableCell>
                <TableCell align='center'><strong>Mức độ</strong></TableCell>
                <TableCell align='center'><strong>Trạng thái</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading
                ? Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 7 }).map((_, j) => (
                        <TableCell key={j}><Skeleton variant='text' /></TableCell>
                      ))}
                    </TableRow>
                  ))
                : data.length === 0
                ? (
                  <TableRow>
                    <TableCell colSpan={7} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                      ✅ Không có sự cố khẩn trong bộ lọc hiện tại
                    </TableCell>
                  </TableRow>
                )
                : data.slice(0, 10).map((row, i) => (
                    <TableRow key={i} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/incidents/' + row.incident_code)}>
                      <TableCell>
                        <Typography variant='body2' fontWeight={600} color='primary.main'>
                          {row.incident_code}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{getOptionLabel(INCIDENT_TYPE_OPTIONS, row.incident_type)}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{row.tree_asset || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{row.area || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='caption' color='text.secondary'>
                          {row.incident_datetime
                            ? new Date(row.incident_datetime).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
                            : '—'}
                        </Typography>
                      </TableCell>
                      <TableCell align='center'>
                        <Chip
                          label={getOptionLabel(INCIDENT_LEVEL_OPTIONS, row.incident_level)}
                          color={getOptionColor(INCIDENT_LEVEL_OPTIONS, row.incident_level) as any}
                          size='small'
                        />
                      </TableCell>
                      <TableCell align='center'>
                        <Chip
                          label={getOptionLabel(INCIDENT_STATUS_OPTIONS, row.status)}
                          color={getOptionColor(INCIDENT_STATUS_OPTIONS, row.status) as any}
                          size='small'
                          variant='outlined'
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
