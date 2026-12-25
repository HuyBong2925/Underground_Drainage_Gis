'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TablePagination from '@mui/material/TablePagination';
import Skeleton from '@mui/material/Skeleton';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';

export interface Column<T> {
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  width?: number | string;
}

interface GenericListProps<T> {
  title: string;
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  total?: number;
  page?: number;
  rowsPerPage?: number;
  onPageChange?: (page: number) => void;
  onRowsPerPageChange?: (rowsPerPage: number) => void;
  onRowClick?: (row: T) => void;
  onView?: (row: T) => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  headerActions?: React.ReactNode;
  emptyIcon?: string;
  emptyMessage?: string;
  getRowKey?: (row: T, index?: number) => string;
}

function GenericList<T>({
  title,
  columns,
  data,
  loading = false,
  total,
  page = 0,
  rowsPerPage = 20,
  onPageChange,
  onRowsPerPageChange,
  onRowClick,
  onView,
  onEdit,
  onDelete,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  headerActions,
  emptyIcon = '📋',
  emptyMessage = 'Chưa có dữ liệu',
  getRowKey,
}: GenericListProps<T>) {
  const header = (
    <Box
      display="flex"
      justifyContent="space-between"
      alignItems="center"
      mb={2}
      gap={2}
      flexWrap="wrap"
    >
      <Typography variant="h5" fontWeight={700}>
        {title}
      </Typography>
      <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
        {onSearchChange && (
          <TextField
             
            placeholder={searchPlaceholder}
            value={searchValue || ''}
            onChange={e => onSearchChange(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <i className="ri-search-line" style={{ opacity: 0.6 }} />
                </InputAdornment>
              ),
            }}
            sx={{ minWidth: 260 }}
          />
        )}
        {headerActions}
      </Box>
    </Box>
  );

  if (loading) {
    return (
      <Box>
        {header}
        <Card variant="outlined" sx={{ borderRadius: 2 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ backgroundColor: 'action.hover' }}>
                  {columns.map((col, i) => (
                    <TableCell key={i} align={col.align || 'left'} sx={{ width: col.width }}>
                      <Typography variant="subtitle2" fontWeight={700}>{col.label}</Typography>
                    </TableCell>
                  ))}
                  {(onView || onEdit || onDelete) && (
                    <TableCell align="center">
                      <Typography variant="subtitle2" fontWeight={700}>Hành động</Typography>
                    </TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    {columns.map((_, j) => (
                      <TableCell key={j}><Skeleton variant="text" width="80%" /></TableCell>
                    ))}
                    {(onView || onEdit || onDelete) && (
                      <TableCell><Skeleton variant="text" width={60} /></TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      </Box>
    );
  }

  if (data.length === 0) {
    return (
      <Box>
        {header}
        <Card variant="outlined" sx={{ borderRadius: 2, textAlign: 'center', py: 8, borderStyle: 'dashed', backgroundColor: 'action.hover' }}>
          <CardContent>
            <Box sx={{ fontSize: '3.5rem', mb: 1.5, opacity: 0.35 }}>{emptyIcon}</Box>
            <Typography variant="h6" color="text.secondary" gutterBottom>{emptyMessage}</Typography>
            <Typography variant="body2" color="text.disabled">Nhấn nút &ldquo;Thêm mới&rdquo; ở trên để bắt đầu.</Typography>
          </CardContent>
        </Card>
      </Box>
    );
  }

  return (
    <Box>
      {header}
      <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: 'action.hover' }}>
                {columns.map((col, i) => (
                  <TableCell key={i} align={col.align || 'left'} sx={{ width: col.width }}>
                    <Typography variant="subtitle2" fontWeight={700} color="text.secondary">{col.label}</Typography>
                  </TableCell>
                ))}
                {(onView || onEdit || onDelete) && (
                  <TableCell align="center" sx={{ width: 120 }}>
                    <Typography variant="subtitle2" fontWeight={700} color="text.secondary">Hành động</Typography>
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {data.map((row, idx) => (
                <TableRow
                  key={getRowKey ? getRowKey(row) : idx}
                  hover
                  sx={{ cursor: onRowClick ? 'pointer' : 'default', transition: 'background-color 0.15s', '&:last-child td': { border: 0 } }}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col, j) => (
                    <TableCell key={j} align={col.align || 'left'}>
                      {col.render ? col.render(row) : (row as any)[col.key] ?? '—'}
                    </TableCell>
                  ))}
                  {(onView || onEdit || onDelete) && (
                    <TableCell align="center" onClick={e => e.stopPropagation()}>
                      <Box display="flex" gap={0.5} justifyContent="center">
                        {onView && (
                          <Tooltip title="Xem">
                            <IconButton size="small" color="info" onClick={() => onView(row)}>
                              <i className="ri-eye-line" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {onEdit && (
                          <Tooltip title="Chỉnh sửa">
                            <IconButton size="small" color="primary" onClick={() => onEdit(row)}>
                              <i className="ri-pencil-line" />
                            </IconButton>
                          </Tooltip>
                        )}
                        {onDelete && (
                          <Tooltip title="Xóa">
                            <IconButton size="small" color="error" onClick={() => onDelete(row)}>
                              <i className="ri-delete-bin-line" />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        {onPageChange && (
          <>
            <Divider />
            <TablePagination
              component="div"
              count={total ?? data.length}
              page={page}
              onPageChange={(_, p) => onPageChange(p)}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={e => onRowsPerPageChange?.(parseInt(e.target.value, 10))}
              rowsPerPageOptions={[10, 20, 50, 100]}
              labelRowsPerPage="Dòng/trang:"
              sx={{ borderTop: 0 }}
            />
          </>
        )}
      </Card>
    </Box>
  );
}

export default GenericList;
