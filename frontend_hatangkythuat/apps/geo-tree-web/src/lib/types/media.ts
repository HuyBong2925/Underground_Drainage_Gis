// Nhóm loại file
export type FileTypeGroup = 'image' | 'document' | 'model_3d' | 'icon'

// Metadata 1 file trong media library
export interface MediaItem {
  name: string              // Frappe name (auto hash)
  attachment_name: string   // Tên hiển thị
  file_name: string         // Tên file gốc
  file_extension: string    // 'jpg', 'pdf', 'glb'
  file_type_group: FileTypeGroup
  file_size: number         // bytes
  file_url: string          // URL truy cập đầy đủ
  thumbnail_url?: string    // URL ảnh thu nhỏ (image only)
  source_doctype?: string   // Record đang gắn vào (nếu có)
  source_name?: string
  uploaded_at: string       // ISO datetime
  uploaded_by: string
  tags?: string             // comma-separated
  is_primary?: boolean
}

// Response phân trang từ get_media_list
export interface MediaListResponse {
  items: MediaItem[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

// Filter cho trang quản lý và gallery
export interface MediaFilter {
  file_type_group?: FileTypeGroup | ''
  search?: string
  page?: number
  page_size?: number
}

// Props cho MediaPickerField (field nhỏ trong form)
export interface MediaPickerFieldProps {
  label: string
  value?: string                          // URL file hiện tại
  mediaItem?: MediaItem                   // Item đầy đủ nếu đã có
  accept?: FileTypeGroup[]                // Nhóm file được chọn
  sourceDoctype?: string                  // Để auto-link sau upload
  sourceName?: string
  onChange: (url: string, item: MediaItem) => void
  onClear?: () => void
  required?: boolean
  disabled?: boolean
  placeholder?: string
}

// Label tiếng Việt cho từng nhóm
export const FILE_TYPE_LABELS: Record<FileTypeGroup | '', string> = {
  '':         'Tất cả',
  image:      'Hình ảnh',
  document:   'Tài liệu',
  model_3d:   'Model 3D',
  icon:       'Icon',
}

// Icon Remix cho từng nhóm / extension
export function getFileIcon(item: Pick<MediaItem, 'file_type_group' | 'file_extension'>): string {
  const ext = item.file_extension?.toLowerCase()
  if (item.file_type_group === 'image') return 'ri-image-line'
  if (ext === 'pdf') return 'ri-file-pdf-line'
  if (ext === 'glb' || ext === 'gltf') return 'ri-box-3-line'
  if (ext === 'xlsx' || ext === 'xls') return 'ri-file-excel-line'
  if (ext === 'docx' || ext === 'doc') return 'ri-file-word-line'
  return 'ri-file-line'
}

// Format file size
export function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
