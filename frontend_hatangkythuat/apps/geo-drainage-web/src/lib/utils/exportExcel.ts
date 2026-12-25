/**
 * exportExcel.ts
 * Utility xuất báo cáo / danh sách ra file Excel (.xlsx) dùng ExcelJS.
 * Mọi sheet đi qua addStyledSheet() để có giao diện đồng nhất theo mẫu biểu
 * hành chính nhà nước: quốc hiệu tiêu ngữ, tên cơ quan, tiêu đề in hoa,
 * bảng có cột STT + viền đầy đủ, khối ký tên cuối trang.
 */
import ExcelJS from 'exceljs'
import type {
  SubtypeReportSingle,
  DrainageInspectionReport,
  DrainagePeriodicReport,
  AssetStatusReportSingle,
  DrainagePlanProgressReport,
  DrainageWorkOrderReport,
  DrainageUnitPerformanceItem,
  DrainageIncidentReport,
} from '@/lib/types/drainage-reports'


// Bảng màu trang trọng kiểu biểu mẫu hành chính nhà nước: xanh navy đậm thay
// vì màu xanh lá tươi (nhìn "sân khấu"), viền đen chuẩn thay vì viền xám nhạt.
const BRAND_COLOR = 'FF1F3864'
const BRAND_COLOR_DARK = 'FF0F2745'
const ZEBRA_FILL = 'FFF2F2F2'
const BORDER_COLOR = 'FF808080'
const FONT_FAMILY = 'Times New Roman'

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: BORDER_COLOR } },
  left: { style: 'thin', color: { argb: BORDER_COLOR } },
  bottom: { style: 'thin', color: { argb: BORDER_COLOR } },
  right: { style: 'thin', color: { argb: BORDER_COLOR } },
}

/** Map màu MUI (dùng trên Chip ở UI) sang màu nền nhạt tương ứng trong Excel. */
const MUI_COLOR_FILL: Record<string, string> = {
  success: 'FFC8E6C9',
  warning: 'FFFFE0B2',
  error: 'FFFFCDD2',
  info: 'FFBBDEFB',
  primary: 'FFBBDEFB',
  secondary: 'FFE1BEE7',
  default: 'FFE0E0E0',
}

export type ExportColumn = {
  key: string
  label: string
  width?: number
  align?: 'left' | 'center' | 'right'
  numFmt?: string
  /** Nếu set, lấy row[colorKey] (tên màu MUI) để tô nền nhạt cho ô này — dùng cho cột trạng thái/mức độ. */
  colorKey?: string
}

function nowLabel() {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function dateLabel(from_date?: string, to_date?: string) {
  if (!from_date && !to_date) return ''
  return `${from_date ?? ''}_${to_date ?? ''}`
}

function createWorkbook(): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'BIM SPACE - Geo Drainage'
  wb.created = new Date()
  return wb
}

/**
 * Tạo 1 sheet theo mẫu biểu hành chính:
 *   Dòng 1: tiêu đề báo cáo (in hoa, giữa trang)
 *   Dòng 2: phụ đề (thời điểm xuất / tổng số dòng)
 *   Dòng 4: header bảng (có cột STT), dữ liệu có viền đầy đủ
 *   2 dòng cuối: khối ngày tháng + chữ ký người lập biểu
 */
function addStyledSheet(
  wb: ExcelJS.Workbook,
  sheetName: string,
  opts: { title: string; columns: ExportColumn[]; rows: Record<string, any>[]; subtitle?: string; withStt?: boolean },
): ExcelJS.Worksheet {
  const ws = wb.addWorksheet(sheetName.slice(0, 31).replace(/[:\\/?*[\]]/g, ' '))
  const withStt = opts.withStt !== false
  const columns: ExportColumn[] = withStt
    ? [{ key: '__stt', label: 'STT', width: 6, align: 'center' }, ...opts.columns]
    : opts.columns
  const colCount = columns.length
  ws.properties.defaultRowHeight = 18

  columns.forEach((c, idx) => {
    ws.getColumn(idx + 1).width = c.width ?? Math.max(10, c.label.length + 6)
  })

  const setFont = (cell: ExcelJS.Cell, opts2: Partial<ExcelJS.Font>) => {
    cell.font = { name: FONT_FAMILY, ...opts2 }
  }

  // Dòng 1: tiêu đề (in hoa, giữa trang)
  ws.mergeCells(1, 1, 1, colCount)
  const titleCell = ws.getCell(1, 1)
  titleCell.value = opts.title.toUpperCase()
  setFont(titleCell, { bold: true, size: 14, color: { argb: BRAND_COLOR_DARK } })
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' }
  ws.getRow(1).height = 26

  // Dòng 2: phụ đề
  ws.mergeCells(2, 1, 2, colCount)
  const subtitleCell = ws.getCell(2, 1)
  subtitleCell.value = opts.subtitle || `Tổng số: ${opts.rows.length} — Xuất lúc ${nowLabel()}`
  setFont(subtitleCell, { italic: true, size: 10, color: { argb: 'FF595959' } })
  subtitleCell.alignment = { vertical: 'middle', horizontal: 'center' }
  ws.getRow(2).height = 18

  // Dòng 4: header bảng
  const headerRowIdx = 4
  const headerRow = ws.getRow(headerRowIdx)
  columns.forEach((c, idx) => {
    const cell = headerRow.getCell(idx + 1)
    cell.value = c.label
    setFont(cell, { bold: true, size: 11, color: { argb: 'FFFFFFFF' } })
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_COLOR } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.border = THIN_BORDER
  })
  headerRow.height = 24

  // Dữ liệu
  opts.rows.forEach((row, rIdx) => {
    const excelRow = ws.getRow(headerRowIdx + 1 + rIdx)
    const zebra = rIdx % 2 === 1
    columns.forEach((c, cIdx) => {
      const cell = excelRow.getCell(cIdx + 1)
      const val = c.key === '__stt' ? rIdx + 1 : row[c.key]
      cell.value = val === undefined || val === null ? '' : val
      cell.border = THIN_BORDER
      setFont(cell, { size: 11 })
      cell.alignment = { vertical: 'middle', horizontal: c.align || 'left', wrapText: c.key !== '__stt' }
      if (c.numFmt) cell.numFmt = c.numFmt

      const colorName = c.colorKey ? row[c.colorKey] : undefined
      if (colorName && MUI_COLOR_FILL[colorName]) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: MUI_COLOR_FILL[colorName] } }
      } else if (zebra) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_FILL } }
      }
    })
  })

  // Khối ngày tháng + chữ ký, cách bảng 2 dòng
  const signRowIdx = headerRowIdx + opts.rows.length + 3
  ws.mergeCells(signRowIdx, 1, signRowIdx, colCount)
  const dateCell = ws.getCell(signRowIdx, 1)
  const d = new Date()
  dateCell.value = `Đà Nẵng, ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${d.getFullYear()}`
  setFont(dateCell, { italic: true, size: 11 })
  dateCell.alignment = { horizontal: 'right' }

  const signLabelRow = signRowIdx + 1
  const signColStart = Math.max(1, colCount - Math.min(3, colCount) + 1)
  ws.mergeCells(signLabelRow, signColStart, signLabelRow, colCount)
  const signLabelCell = ws.getCell(signLabelRow, signColStart)
  signLabelCell.value = 'NGƯỜI LẬP BIỂU'
  setFont(signLabelCell, { bold: true, size: 11 })
  signLabelCell.alignment = { horizontal: 'center' }

  const signNoteRow = signLabelRow + 1
  ws.mergeCells(signNoteRow, signColStart, signNoteRow, colCount)
  const signNoteCell = ws.getCell(signNoteRow, signColStart)
  signNoteCell.value = '(Ký, ghi rõ họ tên)'
  setFont(signNoteCell, { italic: true, size: 10, color: { argb: 'FF595959' } })
  signNoteCell.alignment = { horizontal: 'center' }

  ws.views = [{ state: 'frozen', xSplit: 0, ySplit: headerRowIdx }]
  if (opts.rows.length) {
    ws.autoFilter = {
      from: { row: headerRowIdx, column: 1 },
      to: { row: headerRowIdx, column: colCount },
    }
  }

  return ws
}

/** Sheet 2 cột "Chỉ số / Giá trị" — dùng cho các bảng tóm tắt KPI. */
function addKVSheet(wb: ExcelJS.Workbook, sheetName: string, title: string, pairs: [string, any][]) {
  return addStyledSheet(wb, sheetName, {
    title,
    subtitle: `Xuất lúc ${nowLabel()}`,
    withStt: false,
    columns: [
      { key: 'label', label: 'Chỉ số', width: 34 },
      { key: 'value', label: 'Giá trị', width: 20, align: 'right' },
    ],
    rows: pairs.map(([label, value]) => ({ label, value })),
  })
}

async function downloadWorkbook(wb: ExcelJS.Workbook, filename: string) {
  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

const SUBTYPE_VN: Record<string, string> = {
  'Drain Pipe': 'Đường cống',
  'Catch Basin': 'Hố ga thu nước',
  'Drain Inlet': 'Miệng thu nước',
  'Drainage Channel': 'Mương/kênh',
  'Drainage Outfall': 'Cửa xả',
  'Retention Pond': 'Hồ điều hòa',
  'Pumping Station': 'Trạm bơm',
}


export async function exportIncidentReport(
  data: DrainageIncidentReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = createWorkbook()

  addKVSheet(wb, 'Tóm tắt', 'Báo cáo Sự cố — Tóm tắt', [
    ['Tổng sự cố', data.summary.total_incidents],
    ['Khẩn cấp (Emergency)', data.summary.emergency_count],
    ['Chưa xử lý', data.summary.open_count],
    ['TG xử lý TB (giờ)', data.summary.avg_resolution_hours],
    ['Tỷ lệ đúng hạn (%)', data.summary.on_time_rate],
  ])

  const trendRows = data.trend.labels.map((lbl, i) => ({ period: lbl, count: data.trend.values[i] ?? 0 }))
  addStyledSheet(wb, 'Xu hướng', {
    title: 'Báo cáo Sự cố — Xu hướng theo kỳ',
    columns: [
      { key: 'period', label: 'Kỳ', width: 16 },
      { key: 'count', label: 'Số sự cố', width: 14, align: 'right' },
    ],
    rows: trendRows,
  })

  addStyledSheet(wb, 'Theo loại', {
    title: 'Báo cáo Sự cố — Theo loại',
    columns: [
      { key: 'incident_type', label: 'Loại sự cố', width: 26 },
      { key: 'count', label: 'Số lượng', width: 12, align: 'right' },
      { key: 'pct', label: 'Tỷ lệ (%)', width: 12, align: 'right' },
    ],
    rows: data.by_type,
  })

  addStyledSheet(wb, 'Theo nguồn', {
    title: 'Báo cáo Sự cố — Theo nguồn phát hiện',
    columns: [
      { key: 'incident_source', label: 'Nguồn phát hiện', width: 26 },
      { key: 'count', label: 'Số lượng', width: 12, align: 'right' },
      { key: 'pct', label: 'Tỷ lệ (%)', width: 12, align: 'right' },
    ],
    rows: data.by_source,
  })

  addStyledSheet(wb, 'Theo khu vực', {
    title: 'Báo cáo Sự cố — Theo khu vực (top 10)',
    columns: [
      { key: 'area', label: 'Khu vực', width: 26 },
      { key: 'count', label: 'Số sự cố', width: 12, align: 'right' },
      { key: 'emergency_count', label: 'Khẩn cấp', width: 12, align: 'right' },
    ],
    rows: data.by_area,
  })

  await downloadWorkbook(wb, `BaoCao_SuCo_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}


export async function exportPlanProgressReport(
  data: DrainagePlanProgressReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = createWorkbook()

  addKVSheet(wb, 'Tóm tắt', 'Báo cáo Tiến độ Kế hoạch — Tóm tắt', [
    ['Tổng kế hoạch', data.summary.total_plans],
    ['Đúng tiến độ', data.summary.on_track],
    ['Chậm tiến độ', data.summary.delayed],
    ['Nguy cơ trễ', data.summary.at_risk],
    ['Đã hoàn thành', data.summary.completed],
    ['Tỷ lệ hoàn thành TB (%)', data.summary.avg_completion_rate],
  ])

  addStyledSheet(wb, 'Chi tiết', {
    title: 'Báo cáo Tiến độ Kế hoạch — Chi tiết',
    columns: [
      { key: 'plan_code', label: 'Mã kế hoạch', width: 14 },
      { key: 'plan_name', label: 'Tên kế hoạch', width: 28 },
      { key: 'plan_type', label: 'Loại', width: 16 },
      { key: 'plan_status', label: 'Trạng thái', width: 16, align: 'center' },
      { key: 'start_date', label: 'Ngày bắt đầu', width: 14, align: 'center' },
      { key: 'end_date', label: 'Ngày kết thúc', width: 14, align: 'center' },
      { key: 'days_remaining', label: 'Còn lại (ngày)', width: 14, align: 'right' },
      { key: 'total_wo', label: 'Tổng phiếu CV', width: 14, align: 'right' },
      { key: 'completed_wo', label: 'Phiếu xong', width: 12, align: 'right' },
      { key: 'overdue_wo', label: 'Phiếu quá hạn', width: 14, align: 'right' },
      { key: 'completion_rate', label: 'Tiến độ (%)', width: 12, align: 'right' },
      { key: 'health', label: 'Tình trạng', width: 16, align: 'center' },
    ],
    rows: data.plans as any[],
  })

  await downloadWorkbook(wb, `BaoCao_TienDoKeHoach_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}


export async function exportWorkOrderReport(
  data: DrainageWorkOrderReport,
  range?: { from_date?: string; to_date?: string },
  workTypeMap?: Record<string, string>,
) {
  const wb = createWorkbook()

  const statusMap: Record<string, string> = {
    New: 'Chưa xử lý',
    Assigned: 'Đã phân công',
    Accepted: 'Đã tiếp nhận',
    'In Progress': 'Đang thi công',
    'On Hold': 'Tạm dừng',
    'Completed Pending Acceptance': 'Chờ nghiệm thu',
    'Accepted Completed': 'Đã nghiệm thu',
    Failed: 'Không đạt',
    Closed: 'Đã đóng',
    Cancelled: 'Đã hủy',
  }

  addKVSheet(wb, 'Tóm tắt', 'Báo cáo Phiếu công việc — Tóm tắt', [
    ['Tổng phiếu hoàn thành', data.summary.total_completed],
    ['Tỷ lệ đúng hạn (%)', data.summary.on_time_rate],
    ['Tỷ lệ làm lại (%)', data.summary.rework_rate],
  ])

  const statusRows = data.by_status.labels.map((lbl, i) => ({
    status: statusMap[lbl] || lbl,
    count: data.by_status.values[i] ?? 0,
  }))
  addStyledSheet(wb, 'Theo trạng thái', {
    title: 'Báo cáo Phiếu công việc — Theo trạng thái',
    columns: [
      { key: 'status', label: 'Trạng thái', width: 22 },
      { key: 'count', label: 'Số lượng', width: 12, align: 'right' },
    ],
    rows: statusRows,
  })

  const completionTimeRows = data.completion_time_by_type.map(item => ({
    ...item,
    work_type: workTypeMap?.[item.work_type] || item.work_type,
  }))
  addStyledSheet(wb, 'Thời gian theo loại', {
    title: 'Báo cáo Phiếu công việc — Thời gian hoàn thành theo loại',
    columns: [
      { key: 'work_type', label: 'Loại công việc', width: 22 },
      { key: 'avg_days', label: 'Thời gian TB (ngày)', width: 16, align: 'right' },
      { key: 'total', label: 'Số phiếu', width: 12, align: 'right' },
    ],
    rows: completionTimeRows,
  })

  if (data.overdue_backlog?.length) {
    const backlogRows = data.overdue_backlog.map(item => ({
      ...item,
      work_type: workTypeMap?.[item.work_type] || item.work_type,
      status: statusMap[item.status] || item.status,
    }))
    addStyledSheet(wb, 'Tồn đọng', {
      title: 'Báo cáo Phiếu công việc — Tồn đọng quá hạn',
      columns: [
        { key: 'work_order_code', label: 'Mã phiếu CV', width: 16 },
        { key: 'area', label: 'Khu vực', width: 18 },
        { key: 'assigned_unit', label: 'Đơn vị', width: 18 },
        { key: 'work_type', label: 'Loại công việc', width: 18 },
        { key: 'status', label: 'Trạng thái', width: 16, align: 'center' },
        { key: 'issue_date', label: 'Ngày phát hành', width: 14, align: 'center' },
        { key: 'expected_end_date', label: 'Hạn dự kiến', width: 14, align: 'center' },
        { key: 'days_open', label: 'Số ngày mở', width: 12, align: 'right' },
      ],
      rows: backlogRows,
    })
  }

  await downloadWorkbook(wb, `BaoCao_PhieuCongViec_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}


export async function exportUnitPerformanceReport(
  data: DrainageUnitPerformanceItem[],
  range?: { from_date?: string; to_date?: string },
) {
  const wb = createWorkbook()

  addStyledSheet(wb, 'Hiệu suất đơn vị', {
    title: 'Báo cáo Hiệu suất đơn vị',
    columns: [
      { key: 'unit_name', label: 'Đơn vị thực hiện', width: 22 },
      { key: 'total_assigned', label: 'Tổng giao', width: 12, align: 'right' },
      { key: 'completed', label: 'Đã hoàn thành', width: 14, align: 'right' },
      { key: 'completed_on_time', label: 'Đúng hạn', width: 12, align: 'right' },
      { key: 'overdue', label: 'Quá hạn', width: 12, align: 'right' },
      { key: 'total_acceptance', label: 'Tổng nghiệm thu', width: 14, align: 'right' },
      { key: 'rework_required', label: 'Làm lại', width: 12, align: 'right' },
      { key: 'on_time_rate', label: 'Tỷ lệ đúng hạn (%)', width: 16, align: 'right' },
      { key: 'pass_rate', label: 'Tỷ lệ NT đạt (%)', width: 16, align: 'right' },
      { key: 'overdue_rate', label: 'Tỷ lệ quá hạn (%)', width: 16, align: 'right' },
      { key: 'avg_response_days', label: 'TG phản hồi TB (ngày)', width: 18, align: 'right' },
      { key: 'score', label: 'Điểm tổng hợp', width: 14, align: 'right' },
    ],
    rows: data,
  })

  await downloadWorkbook(wb, `BaoCao_HieuSuatDonVi_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}


export async function exportAssetStatusReport(
  data: AssetStatusReportSingle,
  params?: { area_type?: string },
) {
  const wb = createWorkbook()

  addKVSheet(wb, 'Tóm tắt', 'Báo cáo Tình trạng tài sản — Tóm tắt', [
    ['Tổng khu vực', data.summary.total_areas],
    ['Tổng tài sản', data.summary.total_assets],
    ['Khu vực rủi ro cao nhất', data.summary.highest_risk_area ?? ''],
    ['Tỷ lệ tắc nghẽn TB (%)', data.summary.avg_blocked_rate],
  ])

  addStyledSheet(wb, 'Chi tiết khu vực', {
    title: 'Báo cáo Tình trạng tài sản — Chi tiết theo khu vực',
    columns: [
      { key: 'area_code', label: 'Mã khu vực', width: 14 },
      { key: 'area_name', label: 'Tên khu vực', width: 22 },
      { key: 'total_assets', label: 'Tổng tài sản', width: 14, align: 'right' },
      { key: 'normal_count', label: 'Bình thường', width: 14, align: 'right' },
      { key: 'needs_cleaning', label: 'Cần nạo vét', width: 14, align: 'right' },
      { key: 'blocked_count', label: 'Tắc nghẽn', width: 12, align: 'right' },
      { key: 'emergency_count', label: 'Khẩn cấp', width: 12, align: 'right' },
      { key: 'blocked_rate', label: 'Tỷ lệ tắc (%)', width: 14, align: 'right' },
      { key: 'availability_rate', label: 'Khả dụng (%)', width: 14, align: 'right' },
    ],
    rows: data.by_area as any[],
  })

  const suffix = params?.area_type ? `_${params.area_type}` : ''
  await downloadWorkbook(wb, `BaoCao_TinhTrangTaiSan_KhuVuc${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`)
}


export async function exportSubtypeReport(
  data: SubtypeReportSingle,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = createWorkbook()

  addKVSheet(wb, 'Tóm tắt', 'Báo cáo Loại tài sản — Tóm tắt', [
    ['Tổng loại tài sản', data.summary.total_subtypes],
    ['Tổng tài sản', data.summary.total_assets],
    ['Loại tắc nghẽn nhiều nhất', SUBTYPE_VN[data.summary.most_blocked_subtype ?? ''] || data.summary.most_blocked_subtype || ''],
    ['Tổng tắc nghẽn', data.summary.total_blocked],
  ])

  const rows = data.by_subtype.map(r => ({ ...r, asset_subtype_vn: SUBTYPE_VN[r.asset_subtype] || r.asset_subtype }))
  addStyledSheet(wb, 'Chi tiết loại tài sản', {
    title: 'Báo cáo Loại tài sản — Chi tiết',
    columns: [
      { key: 'asset_subtype_vn', label: 'Loại tài sản', width: 20 },
      { key: 'total_assets', label: 'Số lượng', width: 12, align: 'right' },
      { key: 'blocked_count', label: 'Tắc nghẽn', width: 12, align: 'right' },
      { key: 'blocked_rate', label: 'Tỷ lệ tắc (%)', width: 14, align: 'right' },
      { key: 'emergency_count', label: 'Khẩn cấp', width: 12, align: 'right' },
      { key: 'needs_cleaning', label: 'Cần nạo vét', width: 14, align: 'right' },
      { key: 'avg_blockage_percent', label: 'Tắc TB (%)', width: 12, align: 'right' },
      { key: 'incident_count', label: 'Sự cố', width: 12, align: 'right' },
      { key: 'inspection_count', label: 'Lần kiểm tra', width: 14, align: 'right' },
      { key: 'assets_inspected', label: 'TS đã kiểm tra', width: 14, align: 'right' },
      { key: 'inspection_coverage', label: 'Độ phủ KT (%)', width: 14, align: 'right' },
    ],
    rows,
  })

  await downloadWorkbook(wb, `BaoCao_LoaiTaiSan_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}


export async function exportPeriodicReport(data: DrainagePeriodicReport) {
  const wb = createWorkbook()

  addStyledSheet(wb, 'Kỳ báo cáo', {
    title: 'Báo cáo Tổng hợp định kỳ — Kỳ báo cáo',
    columns: [
      { key: 'label', label: 'Thông tin', width: 20 },
      { key: 'current', label: 'Kỳ hiện tại', width: 18, align: 'right' },
      { key: 'previous', label: 'Kỳ trước', width: 18, align: 'right' },
    ],
    rows: [
      { label: 'Nhãn kỳ', current: data.period.label, previous: data.previous_period.label },
      { label: 'Từ ngày', current: data.period.from, previous: data.previous_period.from },
      { label: 'Đến ngày', current: data.period.to, previous: data.previous_period.to },
    ],
  })

  const assetStatusRaw = data.asset_status
  const assetStatus = 'drainage' in assetStatusRaw
    ? {
        total_areas: assetStatusRaw.drainage.total_areas + assetStatusRaw.water_supply.total_areas,
        total_assets: assetStatusRaw.drainage.total_assets + assetStatusRaw.water_supply.total_assets,
        highest_risk_area: assetStatusRaw.drainage.highest_risk_area ?? assetStatusRaw.water_supply.highest_risk_area,
        avg_blocked_rate: assetStatusRaw.drainage.avg_blocked_rate,
      }
    : assetStatusRaw

  addKVSheet(wb, 'Tình trạng tài sản', 'Báo cáo Tổng hợp định kỳ — Tình trạng tài sản', [
    ['Tổng khu vực', assetStatus.total_areas],
    ['Tổng tài sản', assetStatus.total_assets],
    ['Khu vực rủi ro cao nhất', assetStatus.highest_risk_area ?? ''],
    ['Tỷ lệ tắc nghẽn TB (%)', assetStatus.avg_blocked_rate],
  ])

  addKVSheet(wb, 'Sự cố', 'Báo cáo Tổng hợp định kỳ — Sự cố', [
    ['Tổng sự cố', data.incident_summary.total_incidents],
    ['Khẩn cấp', data.incident_summary.emergency_count],
    ['Chưa xử lý', data.incident_summary.open_count],
    ['TG xử lý TB (giờ)', data.incident_summary.avg_resolution_hours],
    ['Tỷ lệ đúng hạn (%)', data.incident_summary.on_time_rate],
  ])

  addKVSheet(wb, 'Kế hoạch', 'Báo cáo Tổng hợp định kỳ — Kế hoạch', [
    ['Tổng kế hoạch', data.plan_summary.total_plans],
    ['Đúng tiến độ', data.plan_summary.on_track],
    ['Chậm tiến độ', data.plan_summary.delayed],
    ['Nguy cơ trễ', data.plan_summary.at_risk],
    ['Hoàn thành', data.plan_summary.completed],
    ['Tỷ lệ hoàn thành TB (%)', data.plan_summary.avg_completion_rate],
  ])

  addKVSheet(wb, 'Phiếu công việc', 'Báo cáo Tổng hợp định kỳ — Phiếu công việc', [
    ['Tổng phiếu hoàn thành', data.work_order_summary.total_completed],
    ['Tỷ lệ đúng hạn (%)', data.work_order_summary.on_time_rate],
    ['Tỷ lệ làm lại (%)', data.work_order_summary.rework_rate],
  ])

  if (data.unit_performance?.length) {
    addStyledSheet(wb, 'Top đơn vị', {
      title: 'Báo cáo Tổng hợp định kỳ — Top đơn vị',
      columns: [
        { key: 'unit_name', label: 'Đơn vị', width: 20 },
        { key: 'total_assigned', label: 'Tổng giao', width: 12, align: 'right' },
        { key: 'on_time_rate', label: 'Đúng hạn (%)', width: 14, align: 'right' },
        { key: 'pass_rate', label: 'NT đạt (%)', width: 14, align: 'right' },
        { key: 'overdue_rate', label: 'Quá hạn (%)', width: 14, align: 'right' },
        { key: 'score', label: 'Điểm', width: 10, align: 'right' },
      ],
      rows: data.unit_performance,
    })
  }

  addStyledSheet(wb, 'So sánh kỳ', {
    title: 'Báo cáo Tổng hợp định kỳ — So sánh kỳ',
    columns: [
      { key: 'label', label: 'Chỉ số', width: 30 },
      { key: 'value', label: 'Thay đổi', width: 18, align: 'right' },
    ],
    rows: [
      { label: 'Sự cố (% thay đổi)', value: data.comparison.incident_change_pct },
      { label: 'Tỷ lệ hoàn thành KH (% thay đổi)', value: data.comparison.completion_rate_change_pct },
      { label: 'Tổng tài sản tắc nghẽn', value: data.comparison.total_blocked },
    ],
  })

  await downloadWorkbook(wb, `BaoCao_TongHop_${data.period.label.replace('/', '-')}.xlsx`)
}


export async function exportInspectionReport(
  data: DrainageInspectionReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = createWorkbook()

  addKVSheet(wb, 'Tóm tắt', 'Báo cáo Kiểm tra — Tóm tắt', [
    ['Tổng lượt kiểm tra', data.summary.total_inspections],
    ['Số tài sản đã kiểm tra', data.summary.assets_inspected],
    ['Tổng số tài sản quản lý', data.summary.total_managed],
    ['Tài sản chưa kiểm tra (>90 ngày)', data.summary.uninspected_90d],
    ['Tỷ lệ bao phủ kiểm tra (%)', data.summary.coverage_rate],
  ])

  const trendRows = data.trend.labels.map((lbl, i) => ({ period: lbl, count: data.trend.values[i] ?? 0 }))
  addStyledSheet(wb, 'Xu hướng', {
    title: 'Báo cáo Kiểm tra — Xu hướng theo kỳ',
    columns: [
      { key: 'period', label: 'Kỳ', width: 16 },
      { key: 'count', label: 'Số lượt kiểm tra', width: 16, align: 'right' },
    ],
    rows: trendRows,
  })

  const conditionRows = data.by_condition_level.labels.map((lbl, i) => ({ level: lbl, count: data.by_condition_level.values[i] ?? 0 }))
  addStyledSheet(wb, 'Theo tình trạng', {
    title: 'Báo cáo Kiểm tra — Theo cấp độ tình trạng',
    columns: [
      { key: 'level', label: 'Cấp độ tình trạng', width: 22 },
      { key: 'count', label: 'Số lượng', width: 12, align: 'right' },
    ],
    rows: conditionRows,
  })

  addStyledSheet(wb, 'Đề xuất xử lý', {
    title: 'Báo cáo Kiểm tra — Theo hành động đề xuất',
    columns: [
      { key: 'recommended_action', label: 'Hành động đề xuất', width: 26 },
      { key: 'count', label: 'Số lượng', width: 12, align: 'right' },
      { key: 'pct', label: 'Tỷ lệ (%)', width: 12, align: 'right' },
    ],
    rows: data.recommended_actions,
  })

  const subtypeRows = data.by_subtype.map(r => ({ ...r, asset_subtype_vn: SUBTYPE_VN[r.asset_subtype] || r.asset_subtype }))
  addStyledSheet(wb, 'Theo loại tài sản', {
    title: 'Báo cáo Kiểm tra — Theo loại tài sản',
    columns: [
      { key: 'asset_subtype_vn', label: 'Loại tài sản', width: 20 },
      { key: 'inspection_count', label: 'Số lượt kiểm tra', width: 16, align: 'right' },
      { key: 'assets_inspected', label: 'Tài sản đã kiểm tra', width: 18, align: 'right' },
    ],
    rows: subtypeRows,
  })

  await downloadWorkbook(wb, `BaoCao_KetQuaKiemTra_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}

// Mỗi hàm nhận rows đã được trang tự map (mã/label tiếng Việt + *_color cho cột
// trạng thái/mức độ) từ đúng dữ liệu đang lọc trên màn hình (filteredData).

export type IncidentListRow = {
  incident_code?: string
  incident_datetime?: Date | string
  infrastructure_type?: string
  incident_type?: string
  incident_level?: string
  incident_level_color?: string
  status?: string
  status_color?: string
  reporter_name?: string
  detail?: string
}

export async function exportIncidentList(rows: IncidentListRow[]) {
  const wb = createWorkbook()
  addStyledSheet(wb, 'Sự cố', {
    title: 'Danh sách Sự cố / Phản ánh',
    columns: [
      { key: 'incident_code', label: 'Mã SC', width: 14 },
      { key: 'incident_datetime', label: 'Thời gian', width: 18, align: 'center', numFmt: 'dd/mm/yyyy hh:mm' },
      { key: 'infrastructure_type', label: 'Hạ tầng', width: 14, align: 'center' },
      { key: 'incident_type', label: 'Loại sự cố', width: 20 },
      { key: 'incident_level', label: 'Mức độ', width: 14, align: 'center', colorKey: 'incident_level_color' },
      { key: 'status', label: 'Trạng thái', width: 16, align: 'center', colorKey: 'status_color' },
      { key: 'detail', label: 'Chi tiết', width: 32 },
    ],
    rows,
  })
  await downloadWorkbook(wb, `DanhSach_SuCo_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export type InspectionListRow = {
  inspection_code?: string
  inspection_date?: Date | string
  infrastructure_type?: string
  inspection_type?: string
  status?: string
  status_color?: string
  condition_level?: string
  condition_level_color?: string
  urgency_level?: string
  urgency_level_color?: string
  inspector_name?: string
}

export async function exportInspectionList(rows: InspectionListRow[]) {
  const wb = createWorkbook()
  addStyledSheet(wb, 'Kiểm tra', {
    title: 'Danh sách Kiểm tra kỹ thuật',
    columns: [
      { key: 'inspection_code', label: 'Mã KT', width: 14 },
      { key: 'inspection_date', label: 'Ngày KT', width: 14, align: 'center', numFmt: 'dd/mm/yyyy' },
      { key: 'infrastructure_type', label: 'Hạ tầng', width: 14, align: 'center' },
      { key: 'inspection_type', label: 'Loại KT', width: 20 },
      { key: 'status', label: 'Trạng thái', width: 16, align: 'center', colorKey: 'status_color' },
      { key: 'condition_level', label: 'Tình trạng', width: 20, align: 'center', colorKey: 'condition_level_color' },
      { key: 'urgency_level', label: 'Mức khẩn cấp', width: 16, align: 'center', colorKey: 'urgency_level_color' },
      { key: 'inspector_name', label: 'Kiểm tra viên', width: 18 },
    ],
    rows,
  })
  await downloadWorkbook(wb, `DanhSach_KiemTra_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export type PlanListRow = {
  plan_code?: string
  plan_name?: string
  plan_type?: string
  plan_status?: string
  plan_status_color?: string
  start_date?: Date | string
  end_date?: Date | string
  progress?: number
}

export async function exportPlanList(rows: PlanListRow[]) {
  const wb = createWorkbook()
  addStyledSheet(wb, 'Kế hoạch', {
    title: 'Danh sách Kế hoạch bảo trì',
    columns: [
      { key: 'plan_code', label: 'Mã KH', width: 14 },
      { key: 'plan_name', label: 'Tên kế hoạch', width: 30 },
      { key: 'plan_type', label: 'Loại', width: 18 },
      { key: 'plan_status', label: 'Trạng thái', width: 16, align: 'center', colorKey: 'plan_status_color' },
      { key: 'start_date', label: 'Bắt đầu', width: 14, align: 'center', numFmt: 'dd/mm/yyyy' },
      { key: 'end_date', label: 'Kết thúc', width: 14, align: 'center', numFmt: 'dd/mm/yyyy' },
      { key: 'progress', label: 'Tiến độ (%)', width: 14, align: 'right', numFmt: '0.0' },
    ],
    rows,
  })
  await downloadWorkbook(wb, `DanhSach_KeHoach_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

export type WorkOrderListRow = {
  work_order_code?: string
  infrastructure_type?: string
  work_type?: string
  status?: string
  status_color?: string
  priority_level?: string
  assigned_unit?: string
  expected_start_date?: Date | string
  expected_end_date?: Date | string
  progress?: number
}

export type AssetListRow = {
  name?: string
  project?: string
  road?: string
  area?: string
  catchment_zone?: string
  drainage_subzone?: string
}

export async function exportAssetList(rows: AssetListRow[], title: string, isDrainage: boolean, filename: string) {
  const wb = createWorkbook()
  addStyledSheet(wb, 'Tài sản', {
    title,
    columns: [
      { key: 'name', label: 'Tên', width: 26 },
      { key: 'project', label: 'Dự án', width: 20 },
      { key: 'road', label: 'Tuyến đường', width: 20 },
      { key: 'area', label: 'Khu vực', width: 18 },
      ...(isDrainage ? [
        { key: 'catchment_zone', label: 'Lưu vực', width: 18 },
        { key: 'drainage_subzone', label: 'Tiểu vùng', width: 18 },
      ] as ExportColumn[] : []),
    ],
    rows,
  })
  await downloadWorkbook(wb, filename)
}

export async function exportWorkOrderList(rows: WorkOrderListRow[]) {
  const wb = createWorkbook()
  addStyledSheet(wb, 'Phiếu công việc', {
    title: 'Danh sách Phiếu công việc',
    columns: [
      { key: 'work_order_code', label: 'Mã lệnh', width: 14 },
      { key: 'infrastructure_type', label: 'Hạ tầng', width: 14, align: 'center' },
      { key: 'work_type', label: 'Loại', width: 18 },
      { key: 'status', label: 'Trạng thái', width: 18, align: 'center', colorKey: 'status_color' },
      { key: 'priority_level', label: 'Ưu tiên', width: 14, align: 'center' },
      { key: 'assigned_unit', label: 'Đơn vị thực hiện', width: 20 },
      { key: 'expected_start_date', label: 'Ngày bắt đầu', width: 14, align: 'center', numFmt: 'dd/mm/yyyy' },
      { key: 'expected_end_date', label: 'Ngày kết thúc', width: 14, align: 'center', numFmt: 'dd/mm/yyyy' },
      { key: 'progress', label: 'Tiến độ (%)', width: 14, align: 'right', numFmt: '0.0' },
    ],
    rows,
  })
  await downloadWorkbook(wb, `DanhSach_PhieuCongViec_${new Date().toISOString().slice(0, 10)}.xlsx`)
}
