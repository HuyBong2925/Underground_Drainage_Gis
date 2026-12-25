'use client'

import React, { useCallback, useRef, useState } from 'react'
import { toast } from 'react-toastify'
import * as XLSX from 'xlsx'
import { getToken } from '@lib/keycloak'
import { transformApiToGeoJson } from '../utils/apiTransformer'

// Tên cột chấp nhận cho tọa độ khi import Excel — chấp nhận cả tiếng Việt lẫn tiếng Anh,
// so khớp không phân biệt hoa/thường sau khi trim (khớp đúng tên cột file mẫu đã tạo ở
// UploadPage.tsx: "Vĩ độ (lat)"/"Kinh độ (lng)").
const LAT_COLUMN_HINTS = ['lat', 'vĩ độ', 'vi do']
const LNG_COLUMN_HINTS = ['lng', 'lon', 'kinh độ', 'kinh do']

function findColumnKey(row: Record<string, any>, hints: string[]): string | null {
  for (const key of Object.keys(row)) {
    const normalized = key.trim().toLowerCase()
    if (hints.some(h => normalized.startsWith(h))) return key
  }
  return null
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000'

interface Props {
  onFileLoaded: (content: string, fileName: string) => void
  currentFileName: string
  disabled?: boolean
}

type Tab = 'file' | 'api'

const GeoJsonUploader: React.FC<Props> = ({
  onFileLoaded,
  currentFileName,
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [activeTab, setActiveTab] = useState<Tab>('file')
  const [apiUrl, setApiUrl] = useState('')
  const [isFetching, setIsFetching] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [fetchSuccess, setFetchSuccess] = useState(false)

  // Import Excel — mỗi dòng thành 1 Feature; cột tọa độ (nếu có, xem LAT/LNG_COLUMN_HINTS)
  // dựng thành geometry Point, phần còn lại thành properties (giống hệt cấu trúc GeoJSON,
  // nên toàn bộ bước ánh xạ/submit ở UploadPage.tsx dùng lại nguyên vẹn không cần đổi gì).
  // Chỉ hỗ trợ tài sản dạng điểm — dạng đường/vùng vẫn phải vẽ tay trên bản đồ.
  const handleExcelFile = useCallback(
    (file: File) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        try {
          const data = e.target?.result as ArrayBuffer
          const workbook = XLSX.read(data, { type: 'array' })
          const sheet = workbook.Sheets[workbook.SheetNames[0]]
          const rows: Record<string, any>[] = XLSX.utils.sheet_to_json(sheet, { defval: '' })

          const features = rows.map(row => {
            const latKey = findColumnKey(row, LAT_COLUMN_HINTS)
            const lngKey = findColumnKey(row, LNG_COLUMN_HINTS)
            const properties: Record<string, any> = { ...row }
            let geometry: any = null

            if (latKey && lngKey) {
              const lat = parseFloat(String(row[latKey]))
              const lng = parseFloat(String(row[lngKey]))
              if (!isNaN(lat) && !isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
                geometry = { type: 'Point', coordinates: [lng, lat] }
              }
              delete properties[latKey]
              delete properties[lngKey]
            }

            return { type: 'Feature', properties, geometry }
          })

          const featureCollection = { type: 'FeatureCollection', features }
          onFileLoaded(JSON.stringify(featureCollection), file.name)
        } catch (err) {
          console.error('Lỗi đọc file Excel:', err)
          toast.error('File Excel không hợp lệ. Vui lòng kiểm tra lại định dạng (tải file mẫu để đúng cấu trúc).')
        }
      }
      reader.readAsArrayBuffer(file)
    },
    [onFileLoaded]
  )

  const handleFile = useCallback(
    (file: File) => {
      if (file.name.toLowerCase().endsWith('.xlsx')) {
        handleExcelFile(file)
        return
      }
      if (!file.name.endsWith('.geojson') && !file.name.endsWith('.json')) {
        toast.error('Vui lòng tải lên file .geojson, .json hoặc .xlsx.')
        return
      }
      const reader = new FileReader()
      reader.onload = (e) => {
        const text = e.target?.result as string
        
        try {
          // Bước 1: Thử parse JSON chuẩn trước
          JSON.parse(text)
          onFileLoaded(text, file.name)
        } catch (err) {
          // Bước 2: Nếu lỗi, khả năng do JSON bị thiếu dấu ngoặc kép ở Key (như file cây_test_1.json)
          try {
            // Dùng Regex để tự động bọc dấu ngoặc kép ("") vào các từ khóa đứng trước dấu hai chấm
            const fixedText = text.replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
            
            // Parse thử lại với chuỗi đã được fix
            JSON.parse(fixedText)
            
            // Nếu thành công, truyền file đã sửa đi
            onFileLoaded(fixedText, file.name)
          } catch (fixErr) {
            console.error("Lỗi parse JSON:", fixErr)
            toast.error('File JSON không hợp lệ. Vui lòng kiểm tra lại cấu trúc file.')
          }
        }
      }
      reader.readAsText(file)
    },
    [onFileLoaded, handleExcelFile]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      if (disabled) return
      const file = e.dataTransfer.files[0]
      if (file) handleFile(file)
    },
    [handleFile, disabled]
  )

  const handleDragOver = (e: React.DragEvent) => e.preventDefault()

  const handleFetchFromApi = useCallback(async () => {
    const trimmed = apiUrl.trim()
    if (!trimmed) { setFetchError('Please enter a URL.'); return }

    setIsFetching(true)
    setFetchError(null)
    setFetchSuccess(false)

    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated – please log in first.')

      // Giữ nguyên logic fetch của bạn
      let directoryId = trimmed
      const idMatch = trimmed.match(/[?&]id=([^&]+)/)
      if (idMatch) directoryId = idMatch[1]

      const bffUrl = `${API_BASE_URL}/gismap/object-osm/${encodeURIComponent(directoryId)}`
      const res = await fetch(bffUrl, { headers: { 'Content-Type': 'application/json' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`)

      const apiData = await res.json()
      const featureCollection = transformApiToGeoJson(apiData)
      const geoJsonStr = JSON.stringify(featureCollection, null, 2)
      onFileLoaded(geoJsonStr, 'Fetched-from-API.geojson')
      setFetchSuccess(true)
    } catch (err) {
      setFetchError((err as Error).message || 'Unknown error')
    } finally {
      setIsFetching(false)
    }
  }, [apiUrl, onFileLoaded])

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Tab bar */}
      <div className="flex border-b border-slate-200">
        <button onClick={() => setActiveTab('file')} disabled={disabled}
          className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${activeTab === 'file' ? 'text-emerald-700 border-b-2 border-emerald-500 bg-emerald-50/40' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
          📁 Tải lên
        </button>
        <button onClick={() => setActiveTab('api')} disabled={disabled}
          className={`flex-1 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${activeTab === 'api' ? 'text-blue-700 border-b-2 border-blue-500 bg-blue-50/40' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
          🌐 Từ API
        </button>
      </div>

      {/* Tab 1: File Upload */}
      {activeTab === 'file' && (
        <div onDrop={handleDrop} onDragOver={handleDragOver}
          onClick={() => !disabled && fileInputRef.current?.click()}
          className={`p-6 text-center transition-all cursor-pointer ${disabled ? 'bg-slate-50 cursor-not-allowed opacity-60' : currentFileName ? 'bg-emerald-50 hover:bg-emerald-100/60' : 'bg-white hover:bg-emerald-50/30'}`}>
          <input ref={fileInputRef} type="file" accept=".geojson,.json,.xlsx" className="hidden" disabled={disabled}
            onChange={(e) => { const file = e.target.files?.[0]; if (file) handleFile(file) }} />
          {currentFileName ? (
            <div className="flex items-center justify-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-600">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-emerald-700">{currentFileName}</p>
                <p className="text-xs text-emerald-500">Click or drop to replace</p>
              </div>
            </div>
          ) : (
            <>
              <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
              </div>
              <p className="text-sm font-medium text-slate-600 mb-1">
                Kéo thả <span className="font-semibold text-emerald-600">.geojson / .json / .xlsx</span> file vào đây
              </p>
              <p className="text-xs text-slate-400">hoặc bấm vào để chọn file</p>
              <p className="text-xs text-slate-400 mt-1">File Excel: tải file mẫu bên trên để có đúng cột dữ liệu</p>
            </>
          )}
        </div>
      )}

      {/* Tab 2: Fetch from API */}
      {activeTab === 'api' && (
        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            <input type="text" value={apiUrl} onChange={(e) => { setApiUrl(e.target.value); setFetchError(null); setFetchSuccess(false) }}
              placeholder="https://example.com/api/geojson-data" disabled={disabled || isFetching}
              className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent disabled:opacity-50 disabled:bg-slate-50" />
            <button onClick={handleFetchFromApi} disabled={disabled || isFetching || !apiUrl.trim()}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
              {isFetching ? 'Đang lấy…' : '🔍 Lấy dữ liệu'}
            </button>
          </div>
          {fetchError && <p className="text-xs text-red-600 mt-1">{fetchError}</p>}
          {fetchSuccess && <p className="text-sm text-emerald-700 font-medium">Dữ liệu lấy về thành công!</p>}
        </div>
      )}
    </div>
  )
}

export default GeoJsonUploader