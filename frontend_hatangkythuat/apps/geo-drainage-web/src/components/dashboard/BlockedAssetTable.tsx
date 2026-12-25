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
import { DRAIN_CONDITION_LEVEL_OPTIONS, getOptionLabel } from '@/utils/undergroundOptions';
import { formatDateVN } from '@/utils/datetime'

export interface BlockedAsset {
  name: string;
  asset_code: string;
  asset_name: string;
  area: string;
  route: string;
  asset_status: string;
  last_inspection_date: string;
}

interface Props {
  data: BlockedAsset[];
  loading: boolean;
}

export const BlockedAssetTable = ({ data, loading }: Props) => {
  const router = useRouter();

  return (
    <Card>
      <CardHeader
        title={
          <Box display='flex' alignItems='center' gap={1}>
            <i className='ri-alarm-warning-line text-xl' style={{ color: '#ea5455' }} />
            <Typography variant='h6' fontWeight={700}>Tài sản tắc nghẽn / hư hỏng</Typography>
            {!loading && (
              <Chip label={data.length} size='small' color='error' sx={{ ml: 1 }} />
            )}
          </Box>
        }
        action={
          <Button size='small' variant='outlined' color='error' onClick={() => router.push('/drainage-management')}>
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
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Mã tài sản</TableCell>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Loại tài sản</TableCell>
                <TableCell sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Kiểm tra gần nhất</TableCell>
                <TableCell align='center' sx={{ backgroundColor: 'background.paper', fontWeight: 'bold' }}>Tình trạng</TableCell>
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
                      ✅ Không có tài sản tắc nghẽn / hư hỏng nào cần xử lý
                    </TableCell>
                  </TableRow>
                )
                : data.slice(0, 15).map((row, i) => (
                    <TableRow key={i} hover sx={{ cursor: 'pointer' }} onClick={() => router.push('/drainage-management?code=' + (row.asset_code || row.asset_name))}>
                      <TableCell>
                        <Typography variant='body2' fontWeight={600} color='primary.main'>
                          {row.asset_code || row.asset_name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='body2'>{row.route || '—'}</Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='caption' color='text.secondary'>
                          {row.last_inspection_date
                            ? formatDateVN(row.last_inspection_date)
                            : 'Chưa kiểm tra'}
                        </Typography>
                      </TableCell>
                      <TableCell align='center'>
                        <Chip
                          label={getOptionLabel(DRAIN_CONDITION_LEVEL_OPTIONS, row.asset_status)}
                          color={(DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === row.asset_status)?.color || 'default') as any}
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
