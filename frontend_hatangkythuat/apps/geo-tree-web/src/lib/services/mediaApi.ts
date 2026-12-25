import type { MediaItem, MediaListResponse, MediaFilter, FileTypeGroup } from '@/lib/types/media'

const PROXY = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe'
const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || ''

// GET helper — Frappe whitelist method response nằm trong `message`
async function callGet<T>(method: string, params?: Record<string, any>): Promise<T> {
  const query = new URLSearchParams()
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v))
    })
  }
  const res = await fetch(`${PROXY}/method/${method}?${query}`)
  if (!res.ok) throw new Error(`Media API error ${res.status}: ${res.statusText}`)
  const json = await res.json()
  return json.message as T
}

// POST helper — gửi JSON body
async function callPost<T>(method: string, body: Record<string, any>): Promise<T> {
  const res = await fetch(`${PROXY}/method/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`Media API error ${res.status}: ${res.statusText}`)
  const json = await res.json()
  return json.message as T
}

export const mediaApi = {
  /**
   * Lấy danh sách file (phân trang, filter, search)
   */
  list: (filter: MediaFilter = {}): Promise<MediaListResponse> =>
    callGet<MediaListResponse>(
      'appgeo.common_management.api.media.get_media_list',
      { app_name: APP_NAME, ...filter }
    ),

  /**
   * Upload file mới lên S3 rồi tạo Attachment record
   */
  upload: async (
    file: File,
    fileTypeGroup: FileTypeGroup,
    opts?: {
      attachmentName?: string
      tags?: string
      sourceDoctype?: string
      sourceName?: string
    }
  ): Promise<MediaItem> => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('file_type_group', fileTypeGroup)
    if (APP_NAME)             formData.append('app_name', APP_NAME)
    if (opts?.attachmentName) formData.append('attachment_name', opts.attachmentName)
    if (opts?.tags)           formData.append('tags', opts.tags)
    if (opts?.sourceDoctype)  formData.append('source_doctype', opts.sourceDoctype)
    if (opts?.sourceName)     formData.append('source_name', opts.sourceName)

    const res = await fetch(
      `${PROXY}/method/appgeo.common_management.api.media.upload_media`,
      { method: 'POST', body: formData }
    )
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`)
    const json = await res.json()
    return json.message as MediaItem
  },

  /**
   * Gắn file đã có vào 1 bản ghi
   */
  link: (attachmentName: string, sourceDoctype: string, sourceName: string) =>
    callPost<{ success: boolean; file_url: string }>(
      'appgeo.common_management.api.media.link_media',
      { attachment_name: attachmentName, source_doctype: sourceDoctype, source_name: sourceName }
    ),

  /**
   * Gỡ file khỏi bản ghi (giữ trong media library)
   */
  unlink: (attachmentName: string) =>
    callPost<{ success: boolean }>(
      'appgeo.common_management.api.media.unlink_media',
      { attachment_name: attachmentName }
    ),

  /**
   * Soft delete file (is_active=0)
   */
  delete: (attachmentName: string) =>
    callPost<{ success: boolean }>(
      'appgeo.common_management.api.media.delete_media',
      { attachment_name: attachmentName }
    ),

  /**
   * Lấy file của 1 bản ghi cụ thể
   */
  getBySource: (
    sourceDoctype: string,
    sourceName: string,
    fileTypeGroup?: FileTypeGroup
  ): Promise<MediaItem[]> =>
    callGet<MediaItem[]>(
      'appgeo.common_management.api.media.get_media_by_source',
      { source_doctype: sourceDoctype, source_name: sourceName, file_type_group: fileTypeGroup, app_name: APP_NAME }
    ),
}
