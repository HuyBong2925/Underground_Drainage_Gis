'use client'

import { useState } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import Grid from '@mui/material/Grid'
import TextField from '@mui/material/TextField'
import Chip from '@mui/material/Chip'
import { alpha, useTheme } from '@mui/material/styles'
import type { MediaItem, FileTypeGroup } from '@/lib/types/media'
import MediaPickerModal from './MediaPickerModal'

// Row tương ứng với child table Green Tree Inspection Image
export interface InspectionImageRow {
  file_url: string
  attachment_name?: string
  media_name?: string  // Frappe Attachment name
  image_label?: string
}

interface MediaPickerMultiProps {
  label?: string
  value: InspectionImageRow[]
  onChange: (rows: InspectionImageRow[]) => void
  accept?: FileTypeGroup[]
  sourceDoctype?: string
  sourceName?: string
  maxImages?: number
  disabled?: boolean
}

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif'])

function isImageUrl(url: string): boolean {
  const ext = url?.split('.').pop()?.split('?')[0]?.toLowerCase() ?? ''
  return IMAGE_EXTS.has(ext)
}

export default function MediaPickerMulti({
  label = 'Hình ảnh',
  value = [],
  onChange,
  accept = ['image'],
  sourceDoctype,
  sourceName,
  maxImages,
  disabled = false,
}: MediaPickerMultiProps) {
  const theme = useTheme()
  const [open, setOpen] = useState(false)
  const [editingLabel, setEditingLabel] = useState<number | null>(null)

  const handleConfirm = (item: MediaItem) => {
    // Không thêm trùng cùng file
    if (value.some((r) => r.media_name === item.name || r.file_url === item.file_url)) {
      setOpen(false)
      return
    }
    const newRow: InspectionImageRow = {
      file_url: item.file_url,
      attachment_name: item.attachment_name,
      media_name: item.name,
      image_label: '',
    }
    onChange([...value, newRow])
    setOpen(false)
  }

  const handleRemove = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx))
  }

  const handleLabelChange = (idx: number, label: string) => {
    const updated = value.map((r, i) => (i === idx ? { ...r, image_label: label } : r))
    onChange(updated)
  }

  const canAdd = !disabled && (!maxImages || value.length < maxImages)

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 1 }}>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          {label}
          {maxImages ? ` (tối đa ${maxImages})` : ''}
        </Typography>
        <Chip label={`${value.length} ảnh`} size="small" variant="outlined" sx={{ fontSize: 10 }} />
      </Box>

      <Grid container spacing={1.5} alignItems="flex-start">
        {/* Ảnh đã chọn */}
        {value.map((row, idx) => (
          <Grid item key={`${row.file_url}-${idx}`} xs={6} sm={4} md={3}>
            <Box
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                overflow: 'hidden',
                position: 'relative',
                bgcolor: 'grey.50',
              }}
            >
              {/* Preview */}
              {isImageUrl(row.file_url) ? (
                <Box
                  component="img"
                  src={row.file_url}
                  alt={row.attachment_name}
                  sx={{
                    width: '100%',
                    height: 100,
                    objectFit: 'cover',
                    display: 'block',
                  }}
                  onError={(e) => {
                    ;(e.target as HTMLImageElement).style.display = 'none'
                  }}
                />
              ) : (
                <Box
                  sx={{
                    height: 100,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <i className="ri-image-line" style={{ fontSize: 36, opacity: 0.35 }} />
                </Box>
              )}

              {/* Action buttons overlay */}
              {!disabled && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    display: 'flex',
                    gap: 0.5,
                  }}
                >
                  <Tooltip title="Mở ảnh">
                    <IconButton
                      size="small"
                      component="a"
                      href={row.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      sx={{ bgcolor: alpha('#fff', 0.85), '&:hover': { bgcolor: '#fff' } }}
                    >
                      <i className="ri-external-link-line" style={{ fontSize: 12 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Xóa">
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => handleRemove(idx)}
                      sx={{ bgcolor: alpha('#fff', 0.85), '&:hover': { bgcolor: '#fff' } }}
                    >
                      <i className="ri-close-line" style={{ fontSize: 12 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
              )}

              {/* Label input */}
              <Box sx={{ p: 0.5 }}>
                {editingLabel === idx ? (
                  <TextField
                    size="small"
                    fullWidth
                    autoFocus
                    value={row.image_label || ''}
                    onChange={(e) => handleLabelChange(idx, e.target.value)}
                    onBlur={() => setEditingLabel(null)}
                    onKeyDown={(e) => e.key === 'Enter' && setEditingLabel(null)}
                    placeholder="Nhãn (trước/sau...)"
                    inputProps={{ style: { fontSize: 11, padding: '2px 6px' } }}
                  />
                ) : (
                  <Typography
                    variant="caption"
                    noWrap
                    display="block"
                    sx={{
                      cursor: disabled ? 'default' : 'pointer',
                      color: row.image_label ? 'text.primary' : 'text.disabled',
                      px: 0.5,
                      minHeight: 20,
                      '&:hover': disabled ? {} : { color: 'primary.main' },
                    }}
                    onClick={() => !disabled && setEditingLabel(idx)}
                  >
                    {row.image_label || (disabled ? '' : 'Thêm nhãn...')}
                  </Typography>
                )}
              </Box>
            </Box>
          </Grid>
        ))}

        {/* Nút thêm ảnh */}
        {canAdd && (
          <Grid item xs={6} sm={4} md={3}>
            <Box
              onClick={() => setOpen(true)}
              sx={{
                border: '2px dashed',
                borderColor: 'divider',
                borderRadius: 1,
                height: 100 + 28, // preview + label
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                gap: 0.5,
                color: 'text.disabled',
                transition: 'all 0.15s',
                '&:hover': {
                  borderColor: 'primary.main',
                  color: 'primary.main',
                  bgcolor: alpha(theme.palette.primary.main, 0.04),
                },
              }}
            >
              <i className="ri-add-circle-line" style={{ fontSize: 28 }} />
              <Typography variant="caption">Thêm ảnh</Typography>
            </Box>
          </Grid>
        )}

        {/* Empty state */}
        {value.length === 0 && !canAdd && (
          <Grid item xs={12}>
            <Typography variant="caption" color="text.disabled">
              Chưa có ảnh nào
            </Typography>
          </Grid>
        )}
      </Grid>

      <MediaPickerModal
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={handleConfirm}
        accept={accept}
        title="Chọn ảnh"
        sourceDoctype={sourceDoctype}
        sourceName={sourceName}
      />
    </Box>
  )
}
