'use client'

import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableContainer from '@mui/material/TableContainer'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import Chip from '@mui/material/Chip'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import { useTheme } from '@mui/material/styles'

export interface RankingColumn<T = any> {
  field: keyof T
  header: string
  render?: (value: any, row: T, index: number) => React.ReactNode
  align?: 'left' | 'right' | 'center'
  width?: number | string
}

interface RankingTableProps<T = any> {
  title?: string
  rows: T[]
  columns: RankingColumn<T>[]
  loading?: boolean
  maxHeight?: number | string
}

const getRankBadge = (idx: number, isDark: boolean) => {
  const rank = idx + 1
  if (rank === 1) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 22,
          height: 22,
          borderRadius: '50%',
          backgroundColor: isDark ? 'rgba(212, 177, 6, 0.15)' : '#FFFBE6',
          color: isDark ? '#FFE58F' : '#D4B106',
          border: isDark ? '1px solid rgba(212, 177, 6, 0.3)' : '1px solid #FFE58F',
          fontSize: '11px',
          fontWeight: 700,
        }}
      >
        1
      </Box>
    )
  }
  if (rank === 2) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 22,
          height: 22,
          borderRadius: '50%',
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#F5F5F5',
          color: isDark ? '#E0E0E0' : '#595959',
          border: isDark ? '1px solid rgba(255, 255, 255, 0.15)' : '1px solid #D9D9D9',
          fontSize: '11px',
          fontWeight: 700,
        }}
      >
        2
      </Box>
    )
  }
  if (rank === 3) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 22,
          height: 22,
          borderRadius: '50%',
          backgroundColor: isDark ? 'rgba(212, 56, 13, 0.15)' : '#FFF0E6',
          color: isDark ? '#FFD8BF' : '#D4380D',
          border: isDark ? '1px solid rgba(212, 56, 13, 0.3)' : '1px solid #FFD8BF',
          fontSize: '11px',
          fontWeight: 700,
        }}
      >
        3
      </Box>
    )
  }
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 22,
        height: 22,
        borderRadius: '50%',
        color: 'text.secondary',
        fontSize: '11px',
        fontWeight: 500,
      }}
    >
      {rank}
    </Box>
  )
}

export default function RankingTable<T = any>({
  title,
  rows,
  columns,
  loading = false,
  maxHeight = 360,
}: RankingTableProps<T>): React.JSX.Element {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  return (
    <Box>
      {title && (
        <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 2, fontSize: '0.9rem' }}>
          {title}
        </Typography>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={28} />
        </Box>
      ) : rows.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 3, color: 'text.disabled' }}>
          <Typography variant="body2">Không có dữ liệu</Typography>
        </Box>
      ) : (
        <TableContainer sx={{ maxHeight, overflowY: 'auto' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 50, fontWeight: 600, py: 1.5 }}>Hạng</TableCell>
                {columns.map(col => (
                  <TableCell
                    key={String(col.field)}
                    align={col.align || 'left'}
                    sx={{ fontWeight: 600, width: col.width, py: 1.5 }}
                  >
                    {col.header}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row, idx) => (
                <TableRow key={idx} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                  <TableCell sx={{ py: 1 }}>{getRankBadge(idx, isDark)}</TableCell>
                  {columns.map(col => (
                    <TableCell key={String(col.field)} align={col.align || 'left'} sx={{ py: 1, fontSize: '0.875rem' }}>
                      {col.render
                        ? col.render((row as any)[col.field], row, idx)
                        : String((row as any)[col.field] ?? '-')}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  )
}

export function ScoreBadge({ score }: { score: number }): React.JSX.Element {
  const color = score >= 75 ? 'success' : score >= 50 ? 'warning' : 'error'
  return <Chip label={Math.round(score)} color={color as any} size="small" />
}

export function PctBar({ pct, color = '#1976D2' }: { pct: number | undefined | null; color?: string }): React.JSX.Element {
  const safePct = pct ?? 0
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Box
        sx={{
          flex: 1,
          height: 6,
          backgroundColor: isDark ? 'rgba(255, 255, 255, 0.12)' : '#e0e0e0',
          borderRadius: 3,
          overflow: 'hidden',
          minWidth: 60,
        }}
      >
        <Box sx={{ width: `${Math.min(safePct, 100)}%`, height: '100%', backgroundColor: color, borderRadius: 3 }} />
      </Box>
      <Typography variant="caption" sx={{ minWidth: 36, textAlign: 'right' }}>
        {Math.round(safePct)}%
      </Typography>
    </Box>
  )
}
