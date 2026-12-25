import type { JSX } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { formatDateVN, formatTimeVN } from '@/utils/datetime'

/** Hiển thị ngày giờ dạng 2 dòng — ngày trên, giờ dưới (nhỏ, màu phụ) — dùng trong ô bảng
 * thay cho hiển thị 1 dòng "HH:mm dd/mm/yyyy" trước đây. */
export default function DateTimeStack({ value }: { value: string | Date | null | undefined }): JSX.Element {
  if (!value) return <Typography variant="caption" color="text.disabled">—</Typography>
  return (
    <Box>
      <Typography variant="body2">{formatDateVN(value)}</Typography>
      <Typography variant="caption" color="text.secondary">{formatTimeVN(value)}</Typography>
    </Box>
  )
}
