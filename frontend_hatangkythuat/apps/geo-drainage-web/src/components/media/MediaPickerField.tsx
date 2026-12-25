'use client'

import { useState } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import type { MediaPickerFieldProps, MediaItem } from '@/lib/types/media'
import MediaPickerModal from './MediaPickerModal'
import { resolveAttachmentUrl } from '@/lib/services/api'

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'svg'])

function getExtFromUrl(url: string): string {
  return url?.split('.').pop()?.split('?')[0]?.toLowerCase() ?? ''
}

export default function MediaPickerField({
  label,
  value,
  mediaItem,
  accept,
  sourceDoctype,
  sourceName,
  onChange,
  onClear,
  required = false,
  disabled = false,
  placeholder,
}: MediaPickerFieldProps) {
  const [open, setOpen] = useState(false)

  const ext = mediaItem?.file_extension || getExtFromUrl(value ?? '')
  const isImage = mediaItem?.file_type_group === 'image' || IMAGE_EXTENSIONS.has(ext)
  const previewUrlRaw = mediaItem?.thumbnail_url || (isImage ? value : undefined)
  const previewUrl = resolveAttachmentUrl(previewUrlRaw)
  const absoluteValueUrl = resolveAttachmentUrl(value)

  const handleConfirm = (item: MediaItem) => {
    onChange(item.file_url, item)
    setOpen(false)
  }

  return (
    <>
      <Box>
        <Typography variant="caption" color="text.secondary" fontWeight={500} mb={0.5} display="block">
          {label}{required && ' *'}
        </Typography>

        {value ? (
          /* File đã có */
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              p: 1,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 1,
              bgcolor: 'background.paper',
            }}
          >
            {/* Preview nhỏ */}
            {previewUrl ? (
              <Box
                component="img"
                src={previewUrl}
                sx={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 0.5, flexShrink: 0 }}
                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
              />
            ) : (
              <Box sx={{ width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <i className="ri-file-line" style={{ fontSize: 22, opacity: 0.5 }} />
              </Box>
            )}

            <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}>
              {mediaItem?.attachment_name || value.split('/').pop()}
            </Typography>

            <Tooltip title="Mở file">
              <IconButton size="small" component="a" href={absoluteValueUrl} target="_blank" rel="noopener noreferrer">
                <i className="ri-external-link-line" style={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>

            {!disabled && (
              <>
                <Tooltip title="Đổi file">
                  <IconButton size="small" onClick={() => setOpen(true)}>
                    <i className="ri-pencil-line" style={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
                {onClear && (
                  <Tooltip title="Xóa">
                    <IconButton size="small" color="error" onClick={onClear}>
                      <i className="ri-close-line" style={{ fontSize: 14 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </>
            )}
          </Box>
        ) : (
          /* Chưa có file */
          <Button
            variant="outlined"
            fullWidth
            disabled={disabled}
            onClick={() => setOpen(true)}
            startIcon={<i className="ri-add-line" />}
            sx={{ justifyContent: 'flex-start', color: 'text.secondary', borderStyle: 'dashed' }}
          >
            {placeholder || 'Chọn hoặc upload file...'}
          </Button>
        )}
      </Box>

      <MediaPickerModal
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={handleConfirm}
        accept={accept}
        title={`Chọn: ${label}`}
        sourceDoctype={sourceDoctype}
        sourceName={sourceName}
        currentValue={value}
      />
    </>
  )
}
