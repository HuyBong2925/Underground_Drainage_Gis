'use client'

import type { JSX } from 'react'
import TablePagination from '@mui/material/TablePagination'

interface DataTablePaginationProps {
  count: number
  page: number
  rowsPerPage: number
  onPageChange: (page: number) => void
  onRowsPerPageChange: (rowsPerPage: number) => void
  rowsPerPageOptions?: number[]
}

/** Pagination dùng chung cho các trang danh sách — chuẩn hóa nhãn tiếng Việt
 * ("Hiển thị:", "x–y / z") đang bị copy-paste giống hệt ở nhiều trang. */
export default function DataTablePagination({
  count,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  rowsPerPageOptions = [10, 20, 50, 100],
}: DataTablePaginationProps): JSX.Element {
  return (
    <TablePagination
      component="div"
      count={count}
      page={page}
      onPageChange={(_, p) => onPageChange(p)}
      rowsPerPage={rowsPerPage}
      onRowsPerPageChange={e => onRowsPerPageChange(parseInt(e.target.value, 10))}
      rowsPerPageOptions={rowsPerPageOptions}
      labelRowsPerPage="Hiển thị:"
      labelDisplayedRows={({ from, to, count: total }) => `${from}–${to} / ${total}`}
    />
  )
}
