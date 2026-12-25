'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';
import Table from '@mui/material/Table';
import TableHead from '@mui/material/TableHead';
import TableBody from '@mui/material/TableBody';
import TableRow from '@mui/material/TableRow';
import TableCell from '@mui/material/TableCell';
import DataTablePagination from '@/components/common/DataTablePagination';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';

export interface Column<T> {
  key: string;
  label: string;
  width?: number | string;
  render?: (row: T) => React.ReactNode;
}

interface GenericListProps<T> {
  title?: string;
  columns: Column<T>[];
  data: T[];
  loading?: boolean;
  total?: number;
  page?: number;
  rowsPerPage?: number;
  onPageChange?: (page: number) => void;
  onRowsPerPageChange?: (rowsPerPage: number) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  onRowClick?: (row: T) => void;
  onView?: (row: T) => void;
  onEdit?: (row: T) => void;
  getRowKey: (row: T) => string | number;
  emptyIcon?: string;
  emptyMessage?: string;
  headerActions?: React.ReactNode;
}

export default function GenericList<T>({
  title,
  columns,
  data,
  loading = false,
  total,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  onRowClick,
  onView,
  onEdit,
  getRowKey,
  emptyIcon = '🔍',
  emptyMessage = 'Không tìm thấy dữ liệu',
  headerActions,
}: GenericListProps<T>) {
  const showSearch = typeof onSearchChange !== 'undefined';
  const showPagination = typeof page !== 'undefined' && typeof rowsPerPage !== 'undefined' && typeof total !== 'undefined';

  return (
    <Box>
      {(title || headerActions || showSearch) && (
        <Box display="flex" alignItems="center" justifyContent="space-between" gap={2} mb={2.5} flexWrap="wrap">
          {title && (
            <Typography variant="h5" fontWeight="600" sx={{ color: 'text.primary' }}>
              {title}
            </Typography>
          )}
          <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
            {showSearch && (
              <TextField
                placeholder={searchPlaceholder}
                value={searchValue || ''}
                onChange={(e) => onSearchChange!(e.target.value)}
                size="small"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <i className="ri-search-line" style={{ color: '#888' }} />
                    </InputAdornment>
                  ),
                  endAdornment: searchValue ? (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => onSearchChange!('')}>
                        <i className="ri-close-line" />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
                sx={{ width: 240 }}
              />
            )}
            {headerActions}
          </Box>
        </Box>
      )}

      <Card>
        <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  {columns.map((col) => (
                    <TableCell
                      key={col.key}
                      sx={{ py: 1.5, width: col.width }}
                    >
                      <strong>{col.label}</strong>
                    </TableCell>
                  ))}
                  {(onView || onEdit) && (
                    <TableCell align="center" sx={{ py: 1.5, width: 100 }}>
                      <strong>Thao tác</strong>
                    </TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: rowsPerPage || 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {columns.map((col) => (
                        <TableCell key={col.key}>
                          <Skeleton variant="text" />
                        </TableCell>
                      ))}
                      {(onView || onEdit) && (
                        <TableCell>
                          <Skeleton variant="text" />
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                ) : data.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length + (onView || onEdit ? 1 : 0)}
                      align="center"
                      sx={{ py: 6 }}
                    >
                      <Box display="flex" flexDirection="column" alignItems="center" gap={1}>
                        <Typography variant="h4" component="span" sx={{ opacity: 0.6 }}>
                          {emptyIcon}
                        </Typography>
                        <Typography color="text.secondary" variant="body2">
                          {emptyMessage}
                        </Typography>
                      </Box>
                    </TableCell>
                  </TableRow>
                ) : (
                  data.map((row) => {
                    const key = getRowKey(row);
                    return (
                      <TableRow
                        key={key}
                        hover
                        onClick={() => onRowClick && onRowClick(row)}
                        sx={{ cursor: onRowClick ? 'pointer' : 'default' }}
                      >
                        {columns.map((col) => (
                          <TableCell key={col.key} sx={{ py: 1 }}>
                            {col.render ? col.render(row) : (row as any)[col.key] || '—'}
                          </TableCell>
                        ))}
                        {(onView || onEdit) && (
                          <TableCell align="center" sx={{ py: 0.5 }}>
                            {onView && (
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onView(row);
                                }}
                              >
                                <i className="ri-eye-line" />
                              </IconButton>
                            )}
                            {onEdit && (
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEdit(row);
                                }}
                              >
                                <i className="ri-edit-line" />
                              </IconButton>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {showPagination && (
            <DataTablePagination
              count={total!}
              page={page!}
              onPageChange={onPageChange!}
              rowsPerPage={rowsPerPage!}
              onRowsPerPageChange={n => {
                onRowsPerPageChange!(n);
                onPageChange!(0);
              }}
            />
          )}
        </CardContent>
      </Card>
    </Box>
  );
}