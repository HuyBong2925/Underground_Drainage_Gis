'use client'

import { useEffect, useState, useCallback } from 'react'
import Box from '@mui/material/Box'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import TextField from '@mui/material/TextField'
import InputAdornment from '@mui/material/InputAdornment'
import Grid from '@mui/material/Grid'
import Pagination from '@mui/material/Pagination'
import Typography from '@mui/material/Typography'
import CircularProgress from '@mui/material/CircularProgress'
import { toast } from 'react-toastify'
import { mediaApi } from '@/lib/services/mediaApi'
import type { MediaItem, MediaFilter, FileTypeGroup } from '@/lib/types/media'
import { FILE_TYPE_LABELS } from '@/lib/types/media'
import MediaFileCard from './MediaFileCard'

const ALL_GROUPS: Array<FileTypeGroup | ''> = ['', 'image', 'document', 'model_3d', 'icon']
const PAGE_SIZE = 24

interface MediaGalleryProps {
  mode: 'gallery' | 'picker'
  accept?: FileTypeGroup[]
  onSelect?: (item: MediaItem) => void
  onDelete?: (item: MediaItem) => void
  selectedName?: string
}

export default function MediaGallery({
  mode,
  accept,
  onSelect,
  onDelete,
  selectedName,
}: MediaGalleryProps) {
  const [filter, setFilter] = useState<MediaFilter>({ page: 1, page_size: PAGE_SIZE })
  const [items, setItems] = useState<MediaItem[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [searchInput, setSearchInput] = useState('')

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilter((f) => ({ ...f, search: searchInput || undefined, page: 1 }))
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await mediaApi.list(filter)
      setItems(res.items)
      setTotal(res.total)
      setTotalPages(res.total_pages)
    } catch (err) {
      toast.error(`Tải media thất bại: ${String(err)}`)
    } finally {
      setLoading(false)
    }
  }, [filter])

  useEffect(() => {
    load()
  }, [load])

  const visibleGroups = accept
    ? ALL_GROUPS.filter((g) => g === '' || accept.includes(g as FileTypeGroup))
    : ALL_GROUPS

  const handleDelete = async (item: MediaItem) => {
    try {
      await mediaApi.delete(item.name)
      toast.success('Đã xóa file')
      onDelete?.(item)
      load()
    } catch {
      toast.error('Xóa thất bại')
    }
  }

  return (
    <Box>
      {/* Filter tabs + search */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Tabs
          value={filter.file_type_group ?? ''}
          onChange={(_, v) =>
            setFilter((f) => ({ ...f, file_type_group: v || undefined, page: 1 }))
          }
          variant="scrollable"
          scrollButtons="auto"
          sx={{ flexShrink: 0 }}
        >
          {visibleGroups.map((g) => (
            <Tab key={g} value={g} label={FILE_TYPE_LABELS[g]} />
          ))}
        </Tabs>

        <TextField
          size="small"
          placeholder="Tìm kiếm..."
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <i className="ri-search-line" />
              </InputAdornment>
            ),
          }}
          sx={{ minWidth: 200, ml: 'auto' }}
        />
      </Box>

      {/* Loading */}
      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={32} />
        </Box>
      )}

      {/* Empty */}
      {!loading && items.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 6, color: 'text.disabled' }}>
          <i className="ri-folder-open-line" style={{ fontSize: 48 }} />
          <Typography variant="body2">Chưa có file nào</Typography>
        </Box>
      )}

      {/* Grid */}
      {!loading && items.length > 0 && (
        <Grid container spacing={1.5}>
          {items.map((item) => (
            <Grid item key={item.name} xs={6} sm={4} md={3} lg={2}>
              <MediaFileCard
                item={item}
                mode={mode}
                selected={item.name === selectedName}
                onSelect={onSelect}
                onDelete={handleDelete}
              />
            </Grid>
          ))}
        </Grid>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          <Pagination
            count={totalPages}
            page={filter.page ?? 1}
            onChange={(_, p) => setFilter((f) => ({ ...f, page: p }))}
            color="primary"
          />
        </Box>
      )}

      {!loading && total > 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block', textAlign: 'center' }}>
          {total} file
        </Typography>
      )}
    </Box>
  )
}
