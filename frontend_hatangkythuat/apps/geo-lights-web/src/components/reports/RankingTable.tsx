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

export default function RankingTable<T = any>({
  title,
  rows,
  columns,
  loading = false,
  maxHeight = 360,
}: RankingTableProps<T>) {
  return (
    <Box>
      {title && (
        <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>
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
        <TableContainer sx={{ maxHeight }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 40, fontWeight: 600 }}>#</TableCell>
                {columns.map(col => (
                  <TableCell
                    key={String(col.field)}
                    align={col.align || 'left'}
                    sx={{ fontWeight: 600, width: col.width }}
                  >
                    {col.header}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row, idx) => (
                <TableRow key={idx} hover>
                  <TableCell sx={{ color: 'text.secondary', fontSize: 12 }}>{idx + 1}</TableCell>
                  {columns.map(col => (
                    <TableCell key={String(col.field)} align={col.align || 'left'}>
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

/** Utility: render a score badge */
export function ScoreBadge({ score }: { score: number }) {
  const color = score >= 75 ? 'success' : score >= 50 ? 'warning' : 'error'
  return <Chip label={score.toFixed(1)} color={color as any} size="small" />
}

/** Utility: render a percentage bar */
export function PctBar({ pct, color = '#1976D2' }: { pct: number; color?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
      <Box
        sx={{
          flex: 1,
          height: 6,
          backgroundColor: '#e0e0e0',
          borderRadius: 3,
          overflow: 'hidden',
          minWidth: 60,
        }}
      >
        <Box sx={{ width: `${Math.min(pct, 100)}%`, height: '100%', backgroundColor: color, borderRadius: 3 }} />
      </Box>
      <Typography variant="caption" sx={{ minWidth: 36, textAlign: 'right' }}>
        {pct.toFixed(1)}%
      </Typography>
    </Box>
  )
}
