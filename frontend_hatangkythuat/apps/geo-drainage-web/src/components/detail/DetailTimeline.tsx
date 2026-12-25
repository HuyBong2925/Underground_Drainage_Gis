'use client'

import React from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableTableRow from '@mui/material/TableRow'
import { useRouter } from 'next/navigation'
import { formatDateTimeVN } from '@/utils/datetime'

export type DetailTimelineColor = 'default' | 'info' | 'primary' | 'success' | 'warning' | 'error'

export interface DetailTimelineEvent {
  datetime?: string
  by?: string
  note?: string
  statusLabel?: string
  statusColor?: DetailTimelineColor
}

export interface DetailTimelineProps {
  events: DetailTimelineEvent[]
  loading?: boolean
  emptyText?: string
}

const renderTextWithLinks = (text: string | undefined, router: any) => {
  if (!text) return '—';
  
  const regex = /((?:WO|DI|IN|WL|AC|NT)-[A-Za-z0-9_-]+)/g;
  const parts = text.split(regex);
  if (parts.length === 1) return text;
  
  return parts.map((part, index) => {
    if (regex.test(part) || /^(?:WO|DI|IN|WL|AC|NT)-[A-Za-z0-9_-]+$/.test(part)) {
      let routePrefix = '';
      if (part.startsWith('WO-')) routePrefix = '/work-orders/';
      else if (part.startsWith('DI-')) routePrefix = '/incidents/';
      else if (part.startsWith('IN-')) routePrefix = '/inspections/';
      else if (part.startsWith('WL-')) routePrefix = '/work-logs/';
      else if (part.startsWith('AC-') || part.startsWith('NT-')) routePrefix = '/acceptances/';
      
      if (routePrefix) {
        return (
          <span
            key={index}
            onClick={(e) => {
              e.stopPropagation();
              router.push(routePrefix + encodeURIComponent(part));
            }}
            style={{
              color: '#1565c0',
              fontWeight: 600,
              cursor: 'pointer',
              textDecoration: 'underline',
            }}
          >
            {part}
          </span>
        );
      }
    }
    return part;
  });
};

const DetailTimeline = ({ events, loading, emptyText = 'Chưa có dữ liệu.' }: DetailTimelineProps): JSX.Element => {
  const router = useRouter()

  if (loading) {
    return (
      <Box py={2} display="flex" justifyContent="center">
        <CircularProgress size={20} />
      </Box>
    )
  }

  if (events.length === 0) {
    return (
      <Box py={2}>
        <Typography variant="body2" color="text.disabled" fontStyle="italic">
          {emptyText}
        </Typography>
      </Box>
    )
  }

  return (
    <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden', bgcolor: 'background.paper' }}>
      <Table size="small">
        <TableHead>
          <TableTableRow sx={{ bgcolor: 'action.hover' }}>
            <TableCell sx={{ fontWeight: 600, py: 1, width: 180 }}>Thời gian</TableCell>
            <TableCell sx={{ fontWeight: 600, py: 1, width: 150 }}>Người xử lý</TableCell>
            <TableCell sx={{ fontWeight: 600, py: 1 }}>Nội dung / Ghi chú</TableCell>
            <TableCell sx={{ fontWeight: 600, py: 1, width: 140, textAlign: 'center' }}>Trạng thái</TableCell>
          </TableTableRow>
        </TableHead>
        <TableBody>
          {events.map((e, i) => (
            <TableTableRow key={i} hover>
              <TableCell sx={{ py: 1 }}>
                {e.datetime ? formatDateTimeVN(e.datetime) : '—'}
              </TableCell>
              <TableCell sx={{ py: 1, fontWeight: 500 }}>
                {e.by || '—'}
              </TableCell>
              <TableCell sx={{ py: 1, whiteSpace: 'pre-line' }}>
                {renderTextWithLinks(e.note, router)}
              </TableCell>
              <TableCell sx={{ py: 1, textAlign: 'center' }}>
                {e.statusLabel ? (
                  <Chip
                    size="small"
                    label={renderTextWithLinks(e.statusLabel, router)}
                    color={e.statusColor || 'default'}
                  />
                ) : '—'}
              </TableCell>
            </TableTableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  )
}

export default DetailTimeline

