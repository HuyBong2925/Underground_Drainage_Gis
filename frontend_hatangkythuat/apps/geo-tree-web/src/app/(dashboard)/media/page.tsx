'use client'

import { useState } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Collapse from '@mui/material/Collapse'
import Divider from '@mui/material/Divider'
import Paper from '@mui/material/Paper'
import type { MediaItem } from '@/lib/types/media'
import { MediaGallery, MediaUploadZone } from '@/components/media'

export default function MediaPage() {
  const [showUpload, setShowUpload] = useState(false)
  const [galleryKey, setGalleryKey] = useState(0)

  const handleUploaded = (_item: MediaItem) => {
    // refresh gallery sau khi upload
    setGalleryKey((k) => k + 1)
    setShowUpload(false)
  }

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3, gap: 2 }}>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h5" fontWeight={700}>
            Media Library
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Quản lý hình ảnh, tài liệu và model 3D cho hệ thống
          </Typography>
        </Box>
        <Button
          variant={showUpload ? 'outlined' : 'contained'}
          startIcon={<i className={showUpload ? 'ri-close-line' : 'ri-upload-cloud-2-line'} />}
          onClick={() => setShowUpload((v) => !v)}
        >
          {showUpload ? 'Đóng upload' : 'Upload file'}
        </Button>
      </Box>

      {/* Upload zone (collapsible) */}
      <Collapse in={showUpload}>
        <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
          <Typography variant="subtitle2" fontWeight={600} mb={2}>
            Upload file mới
          </Typography>
          <MediaUploadZone onUploaded={handleUploaded} />
        </Paper>
        <Divider sx={{ mb: 3 }} />
      </Collapse>

      {/* Gallery */}
      <MediaGallery key={galleryKey} mode="gallery" />
    </Box>
  )
}
