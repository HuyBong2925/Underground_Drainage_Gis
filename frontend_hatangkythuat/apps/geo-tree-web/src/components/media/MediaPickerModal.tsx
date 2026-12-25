'use client'

import { useState } from 'react'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import Box from '@mui/material/Box'
import { toast } from 'react-toastify'
import type { FileTypeGroup, MediaItem } from '@/lib/types/media'
import { mediaApi } from '@/lib/services/mediaApi'
import MediaGallery from './MediaGallery'
import MediaUploadZone from './MediaUploadZone'

interface MediaPickerModalProps {
  open: boolean
  onClose: () => void
  onConfirm: (item: MediaItem) => void
  accept?: FileTypeGroup[]
  title?: string
  sourceDoctype?: string
  sourceName?: string
  currentValue?: string
}

export default function MediaPickerModal({
  open,
  onClose,
  onConfirm,
  accept,
  title = 'Chọn / Upload File',
  sourceDoctype,
  sourceName,
  currentValue,
}: MediaPickerModalProps) {
  const [tab, setTab] = useState<'library' | 'upload'>('library')
  const [selected, setSelected] = useState<MediaItem | null>(null)
  const [confirming, setConfirming] = useState(false)

  const handleConfirm = async () => {
    if (!selected) return
    setConfirming(true)
    try {
      // Auto-link nếu có sourceDoctype + sourceName
      if (sourceDoctype && sourceName) {
        await mediaApi.link(selected.name, sourceDoctype, sourceName)
      }
      onConfirm(selected)
      handleClose()
    } catch {
      toast.error('Xác nhận thất bại, thử lại')
    } finally {
      setConfirming(false)
    }
  }

  const handleClose = () => {
    setSelected(null)
    setTab('library')
    onClose()
  }

  const handleUploaded = (item: MediaItem) => {
    // Sau khi upload xong → chuyển sang tab library và highlight file vừa upload
    setSelected(item)
    setTab('library')
    toast.success('Upload thành công! Nhấn "Xác nhận chọn" để dùng file này.')
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', pr: 6 }}>
        {title}
        <IconButton
          onClick={handleClose}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <i className="ri-close-line" />
        </IconButton>
      </DialogTitle>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 3 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab value="library" label="Chọn từ thư viện" />
          <Tab value="upload" label="Upload mới" />
        </Tabs>
      </Box>

      <DialogContent sx={{ minHeight: 400, pt: 2 }}>
        {tab === 'library' && (
          <MediaGallery
            mode="picker"
            accept={accept}
            selectedName={selected?.name}
            onSelect={setSelected}
          />
        )}
        {tab === 'upload' && (
          <MediaUploadZone
            defaultGroup={accept?.[0]}
            allowedGroups={accept ?? ['image', 'document', 'model_3d', 'icon']}
            onUploaded={handleUploaded}
            sourceDoctype={sourceDoctype}
            sourceName={sourceName}
          />
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose} color="inherit">
          Huỷ
        </Button>
        <Button
          variant="contained"
          disabled={!selected || confirming}
          onClick={handleConfirm}
        >
          {confirming ? 'Đang xử lý...' : 'Xác nhận chọn'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
