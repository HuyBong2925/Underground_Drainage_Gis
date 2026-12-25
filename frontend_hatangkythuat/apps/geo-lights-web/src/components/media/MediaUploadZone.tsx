'use client'

import { useCallback, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import LinearProgress from '@mui/material/LinearProgress'
import Alert from '@mui/material/Alert'
import TextField from '@mui/material/TextField'
import Stack from '@mui/material/Stack'
import { toast } from 'react-toastify'
import { mediaApi } from '@/lib/services/mediaApi'
import type { FileTypeGroup, MediaItem } from '@/lib/types/media'
import { FILE_TYPE_LABELS } from '@/lib/types/media'

const GROUP_ACCEPT: Record<FileTypeGroup, string> = {
  image:    'image/*,.svg',
  document: '.pdf,.docx,.doc,.xlsx',
  model_3d: '.glb,.gltf',
  icon:     '.svg,.png',
}

interface MediaUploadZoneProps {
  defaultGroup?: FileTypeGroup
  allowedGroups?: FileTypeGroup[]
  onUploaded: (item: MediaItem) => void
  sourceDoctype?: string
  sourceName?: string
}

export default function MediaUploadZone({
  defaultGroup = 'image',
  allowedGroups = ['image', 'document', 'model_3d', 'icon'],
  onUploaded,
  sourceDoctype,
  sourceName,
}: MediaUploadZoneProps) {
  const [activeGroup, setActiveGroup] = useState<FileTypeGroup>(defaultGroup)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [tags, setTags] = useState('')
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const handleFiles = (files: FileList | null) => {
    if (!files?.length) return
    const file = files[0]
    setPendingFile(file)
    setDisplayName(file.name)
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    handleFiles(e.dataTransfer.files)
  }, [])

  const handleUpload = async () => {
    if (!pendingFile) return
    setUploading(true)
    try {
      const item = await mediaApi.upload(pendingFile, activeGroup, {
        attachmentName: displayName || pendingFile.name,
        tags: tags || undefined,
        sourceDoctype,
        sourceName,
      })
      toast.success('Upload thành công!')
      onUploaded(item)
      setPendingFile(null)
      setDisplayName('')
      setTags('')
    } catch (err) {
      toast.error(`Upload thất bại: ${String(err)}`)
    } finally {
      setUploading(false)
    }
  }

  return (
    <Box>
      {/* Tab chọn nhóm */}
      <Tabs
        value={activeGroup}
        onChange={(_, v) => {
          setActiveGroup(v)
          setPendingFile(null)
        }}
        variant="scrollable"
        scrollButtons="auto"
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        {allowedGroups.map((g) => (
          <Tab key={g} value={g} label={FILE_TYPE_LABELS[g]} />
        ))}
      </Tabs>

      {/* Drop zone */}
      {!pendingFile && (
        <Box
          onDrop={handleDrop}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onClick={() => inputRef.current?.click()}
          sx={{
            border: '2px dashed',
            borderColor: dragOver ? 'primary.main' : 'grey.400',
            borderRadius: 2,
            p: 4,
            textAlign: 'center',
            cursor: 'pointer',
            bgcolor: dragOver ? 'primary.50' : 'grey.50',
            transition: 'all 0.2s',
            '&:hover': { borderColor: 'primary.main', bgcolor: 'primary.50' },
          }}
        >
          <i className="ri-upload-cloud-2-line" style={{ fontSize: 40, opacity: 0.5 }} />
          <Typography variant="body2" color="text.secondary" mt={1}>
            Kéo thả file vào đây hoặc <strong>click để chọn</strong>
          </Typography>
          <Typography variant="caption" color="text.disabled">
            {activeGroup === 'image' && 'JPG, PNG, WEBP, SVG'}
            {activeGroup === 'document' && 'PDF, DOCX, DOC, XLSX'}
            {activeGroup === 'model_3d' && 'GLB, GLTF'}
            {activeGroup === 'icon' && 'SVG, PNG'}
          </Typography>
          <input
            ref={inputRef}
            type="file"
            hidden
            accept={GROUP_ACCEPT[activeGroup]}
            onChange={(e) => handleFiles(e.target.files)}
          />
        </Box>
      )}

      {/* Preview sau khi chọn file */}
      {pendingFile && (
        <Stack spacing={2}>
          <Alert
            severity="info"
            icon={<i className="ri-file-line" />}
            action={
              <Button size="small" color="inherit" onClick={() => setPendingFile(null)}>
                Đổi file
              </Button>
            }
          >
            <strong>{pendingFile.name}</strong> ({(pendingFile.size / 1024).toFixed(1)} KB)
          </Alert>

          <TextField
            label="Tên hiển thị"
            size="small"
            fullWidth
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <TextField
            label="Tags (cách nhau bằng dấu phẩy)"
            size="small"
            fullWidth
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="vd: đèn đường, trước xử lý, 2026"
          />

          {uploading && <LinearProgress />}

          <Stack direction="row" spacing={1} justifyContent="flex-end">
            <Button variant="outlined" onClick={() => setPendingFile(null)} disabled={uploading}>
              Hủy
            </Button>
            <Button variant="contained" onClick={handleUpload} disabled={uploading}>
              {uploading ? 'Đang upload...' : 'Upload'}
            </Button>
          </Stack>
        </Stack>
      )}
    </Box>
  )
}
