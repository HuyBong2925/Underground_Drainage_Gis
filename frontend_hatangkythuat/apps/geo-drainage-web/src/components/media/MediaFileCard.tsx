'use client'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardMedia from '@mui/material/CardMedia'
import CardContent from '@mui/material/CardContent'
import CardActions from '@mui/material/CardActions'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import Button from '@mui/material/Button'
import Tooltip from '@mui/material/Tooltip'
import { alpha, useTheme } from '@mui/material/styles'
import type { MediaItem } from '@/lib/types/media'
import { getFileIcon, formatFileSize } from '@/lib/types/media'

interface MediaFileCardProps {
  item: MediaItem
  mode: 'gallery' | 'picker'
  selected?: boolean
  onSelect?: (item: MediaItem) => void
  onDelete?: (item: MediaItem) => void
}

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'svg'])

function MediaPreview({ item }: { item: MediaItem }) {
  const ext = item.file_extension?.toLowerCase()
  const isImage = item.file_type_group === 'image' || IMAGE_EXTENSIONS.has(ext)

  if (isImage) {
    return (
      <CardMedia
        component="img"
        image={item.thumbnail_url || item.file_url}
        alt={item.attachment_name}
        sx={{ height: 120, objectFit: 'cover', bgcolor: 'grey.100' }}
        onError={(e) => {
          ;(e.target as HTMLImageElement).style.display = 'none'
        }}
      />
    )
  }

  const icon = getFileIcon(item)
  return (
    <Box
      sx={{
        height: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'grey.100',
      }}
    >
      <i className={icon} style={{ fontSize: 48, opacity: 0.5 }} />
    </Box>
  )
}

export default function MediaFileCard({
  item,
  mode,
  selected = false,
  onSelect,
  onDelete,
}: MediaFileCardProps): React.JSX.Element {
  const theme = useTheme()

  return (
    <Card
      variant="outlined"
      sx={{
        cursor: mode === 'picker' ? 'pointer' : 'default',
        border: selected
          ? `2px solid ${theme.palette.primary.main}`
          : '1px solid',
        borderColor: selected ? 'primary.main' : 'divider',
        bgcolor: selected ? alpha(theme.palette.primary.main, 0.06) : 'background.paper',
        transition: 'border-color 0.15s, box-shadow 0.15s',
        '&:hover': mode === 'picker'
          ? { borderColor: 'primary.main', boxShadow: 2 }
          : { boxShadow: 1 },
      }}
      onClick={() => mode === 'picker' && onSelect?.(item)}
    >
      <MediaPreview item={item} />
      <CardContent sx={{ py: 1, px: 1.5, '&:last-child': { pb: 1 } }}>
        <Tooltip title={item.attachment_name}>
          <Typography
            variant="caption"
            fontWeight={600}
            noWrap
            display="block"
          >
            {item.attachment_name}
          </Typography>
        </Tooltip>
        <Typography variant="caption" color="text.secondary">
          {formatFileSize(item.file_size)} · {item.file_extension}
        </Typography>
      </CardContent>

      {mode === 'gallery' && (
        <CardActions sx={{ pt: 0, px: 1, pb: 1 }}>
          <Tooltip title="Xóa file">
            <IconButton
              size="small"
              color="error"
              onClick={(e) => {
                e.stopPropagation()
                onDelete?.(item)
              }}
            >
              <i className="ri-delete-bin-line" style={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Mở file">
            <IconButton
              size="small"
              component="a"
              href={item.file_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              <i className="ri-external-link-line" style={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        </CardActions>
      )}

      {mode === 'picker' && selected && (
        <Box sx={{ px: 1.5, pb: 1 }}>
          <Button
            fullWidth
            size="small"
            variant="contained"
            onClick={(e) => {
              e.stopPropagation()
              onSelect?.(item)
            }}
          >
            Đã chọn ✓
          </Button>
        </Box>
      )}
    </Card>
  )
}
