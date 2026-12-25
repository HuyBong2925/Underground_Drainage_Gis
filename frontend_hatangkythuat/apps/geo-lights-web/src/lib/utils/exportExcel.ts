/**
 * exportExcel.ts
 * Utility xuất báo cáo ra file Excel (.xlsx) dùng SheetJS (xlsx).
 * Mỗi hàm nhận data + dateRange, tạo workbook và trigger download.
 */
import * as XLSX from 'xlsx'
import type {
  IncidentReport,
  PlanProgressReport,
  WorkOrderReport,
  UnitPerformanceItem,
  TreeStatusReport,
  SpeciesReport,
  PeriodicReport,
} from '@/lib/types/reports'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function download(wb: XLSX.WorkBook, filename: string) {
  XLSX.writeFile(wb, filename)
}

function makeSheet<T extends object>(
  rows: T[],
  headers: { key: keyof T; label: string }[],
): XLSX.WorkSheet {
  const aoa: (string | number | null | undefined)[][] = []
  // header row
  aoa.push(headers.map((h) => h.label))
  // data rows
  for (const row of rows) {
    aoa.push(headers.map((h) => row[h.key] as string | number | null | undefined))
  }
  return XLSX.utils.aoa_to_sheet(aoa)
}

function dateLabel(from_date?: string, to_date?: string) {
  if (!from_date && !to_date) return ''
  return `${from_date ?? ''}_${to_date ?? ''}`
}

// ─── R04: Incident Report ─────────────────────────────────────────────────────

export function exportIncidentReport(
  data: IncidentReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = XLSX.utils.book_new()

  // Sheet 1: Tóm tắt
  const summary = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng sự cố', data.summary.total_incidents],
    ['Khẩn cấp (Emergency)', data.summary.emergency_count],
    ['Chưa xử lý', data.summary.open_count],
    ['TG xử lý TB (giờ)', data.summary.avg_resolution_hours],
    ['Tỷ lệ đúng hạn (%)', data.summary.on_time_rate],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Tóm tắt')

  // Sheet 2: Xu hướng
  const trendRows = data.trend.labels.map((lbl, i) => ({
    period: lbl,
    count: data.trend.values[i] ?? 0,
  }))
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(trendRows, [
      { key: 'period', label: 'Kỳ' },
      { key: 'count', label: 'Số sự cố' },
    ]),
    'Xu hướng',
  )

  // Sheet 3: Theo loại sự cố
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.by_type, [
      { key: 'incident_type', label: 'Loại sự cố' },
      { key: 'count', label: 'Số lượng' },
      { key: 'pct', label: 'Tỷ lệ (%)' },
    ]),
    'Theo loại',
  )

  // Sheet 4: Theo nguồn phát hiện
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.by_source, [
      { key: 'incident_source', label: 'Nguồn phát hiện' },
      { key: 'count', label: 'Số lượng' },
      { key: 'pct', label: 'Tỷ lệ (%)' },
    ]),
    'Theo nguồn',
  )

  // Sheet 5: Theo khu vực (top 10)
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.by_area, [
      { key: 'area', label: 'Khu vực' },
      { key: 'count', label: 'Số sự cố' },
      { key: 'emergency_count', label: 'Khẩn cấp' },
    ]),
    'Theo khu vực',
  )

  download(wb, `BaoCao_SuCo_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}

// ─── R06: Plan Progress Report ────────────────────────────────────────────────

export function exportPlanProgressReport(
  data: PlanProgressReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = XLSX.utils.book_new()

  // Sheet 1: Tóm tắt
  const summary = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng kế hoạch', data.summary.total_plans],
    ['Đúng tiến độ', data.summary.on_track],
    ['Chậm tiến độ', data.summary.delayed],
    ['Nguy cơ trễ', data.summary.at_risk],
    ['Đã hoàn thành', data.summary.completed],
    ['Tỷ lệ hoàn thành TB (%)', data.summary.avg_completion_rate],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Tóm tắt')

  // Sheet 2: Chi tiết từng kế hoạch
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.plans, [
      { key: 'plan_code', label: 'Mã kế hoạch' },
      { key: 'plan_name', label: 'Tên kế hoạch' },
      { key: 'plan_type', label: 'Loại' },
      { key: 'plan_status', label: 'Trạng thái' },
      { key: 'start_date', label: 'Ngày bắt đầu' },
      { key: 'end_date', label: 'Ngày kết thúc' },
      { key: 'days_remaining', label: 'Còn lại (ngày)' },
      { key: 'total_tree_count', label: 'Tổng đèn' },
      { key: 'completed_tree_count', label: 'Đã hoàn thành' },
      { key: 'total_wo', label: 'Tổng phiếu CV' },
      { key: 'completed_wo', label: 'Phiếu xong' },
      { key: 'overdue_wo', label: 'Phiếu quá hạn' },
      { key: 'completion_rate', label: 'Tiến độ (%)' },
      { key: 'health', label: 'Tình trạng' },
    ]),
    'Chi tiết',
  )

  download(wb, `BaoCao_TienDoKeHoach_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}

// ─── R07: Work Order Report ───────────────────────────────────────────────────

export function exportWorkOrderReport(
  data: WorkOrderReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = XLSX.utils.book_new()

  // Sheet 1: Tóm tắt
  const summary = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng phiếu hoàn thành', data.summary.total_completed],
    ['Tỷ lệ đúng hạn (%)', data.summary.on_time_rate],
    ['Tỷ lệ làm lại (%)', data.summary.rework_rate],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Tóm tắt')

  // Sheet 2: Phân bổ theo trạng thái
  const statusRows = data.by_status.labels.map((lbl, i) => ({
    status: lbl,
    count: data.by_status.values[i] ?? 0,
  }))
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(statusRows, [
      { key: 'status', label: 'Trạng thái' },
      { key: 'count', label: 'Số lượng' },
    ]),
    'Theo trạng thái',
  )

  // Sheet 3: Thời gian hoàn thành theo loại
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.completion_time_by_type, [
      { key: 'work_type', label: 'Loại công việc' },
      { key: 'avg_days', label: 'Thời gian TB (ngày)' },
      { key: 'total', label: 'Số phiếu' },
    ]),
    'Thời gian theo loại',
  )

  // Sheet 4: Tồn đọng
  if (data.overdue_backlog?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      makeSheet(data.overdue_backlog, [
        { key: 'work_order_code', label: 'Mã phiếu CV' },
        { key: 'area', label: 'Khu vực' },
        { key: 'assigned_unit', label: 'Đơn vị' },
        { key: 'work_type', label: 'Loại công việc' },
        { key: 'status', label: 'Trạng thái' },
        { key: 'issue_date', label: 'Ngày phát hành' },
        { key: 'expected_end_date', label: 'Hạn dự kiến' },
        { key: 'days_open', label: 'Số ngày mở' },
      ]),
      'Tồn đọng',
    )
  }

  download(wb, `BaoCao_PhieuCongViec_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}

// ─── R08: Unit Performance Report ────────────────────────────────────────────

export function exportUnitPerformanceReport(
  data: UnitPerformanceItem[],
  range?: { from_date?: string; to_date?: string },
) {
  const wb = XLSX.utils.book_new()

  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data, [
      { key: 'unit_name', label: 'Đơn vị thực hiện' },
      { key: 'total_assigned', label: 'Tổng giao' },
      { key: 'completed', label: 'Đã hoàn thành' },
      { key: 'completed_on_time', label: 'Đúng hạn' },
      { key: 'overdue', label: 'Quá hạn' },
      { key: 'total_acceptance', label: 'Tổng nghiệm thu' },
      { key: 'rework_required', label: 'Làm lại' },
      { key: 'on_time_rate', label: 'Tỷ lệ đúng hạn (%)' },
      { key: 'pass_rate', label: 'Tỷ lệ NT đạt (%)' },
      { key: 'overdue_rate', label: 'Tỷ lệ quá hạn (%)' },
      { key: 'avg_response_days', label: 'TG phản hồi TB (ngày)' },
      { key: 'score', label: 'Điểm tổng hợp' },
    ]),
    'Hiệu suất đơn vị',
  )

  download(wb, `BaoCao_HieuSuatDonVi_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}

// ─── R03: Light Status (Areas) Report ────────────────────────────────────────

export function exportTreeStatusReport(
  data: TreeStatusReport,
  params?: { area_type?: string },
) {
  const wb = XLSX.utils.book_new()

  // Sheet 1: Tóm tắt
  const summary = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng khu vực', data.summary.total_areas],
    ['Tổng đèn', data.summary.total_lights],
    ['Đèn bị lỗi', data.summary.faulty_lights ?? 0],
    ['Khu vực rủi ro cao nhất', data.summary.highest_risk_area ?? ''],
    ['Chỉ số rủi ro TB (%)', data.summary.avg_risk_index],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Tóm tắt')

  // Sheet 2: Chi tiết theo khu vực
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.by_area, [
      { key: 'area_code', label: 'Mã khu vực' },
      { key: 'area_name', label: 'Tên khu vực' },
      { key: 'area_type', label: 'Loại khu vực' },
      { key: 'total_lights', label: 'Tổng đèn' },
      { key: 'active', label: 'Đang hoạt động' },
      { key: 'faulty', label: 'Đèn bị lỗi' },
      { key: 'incident_count', label: 'Sự cố' },
      { key: 'risk_index', label: 'Chỉ số rủi ro (%)' },
    ]),
    'Chi tiết khu vực',
  )

  const suffix = params?.area_type ? `_${params.area_type}` : ''
  download(wb, `BaoCao_TinhTrangDen_KhuVuc${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`)
}

// ─── R09: Streetlight Type Report ─────────────────────────────────────────────

export function exportSpeciesReport(
  data: SpeciesReport,
  range?: { from_date?: string; to_date?: string },
) {
  const wb = XLSX.utils.book_new()

  // Sheet 1: Tóm tắt
  const summary = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng loại đèn', data.summary.total_types],
    ['Loại lỗi nhiều nhất', data.summary.most_faulty_type ?? ''],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Tóm tắt')

  // Sheet 2: Chi tiết theo loại đèn
  XLSX.utils.book_append_sheet(
    wb,
    makeSheet(data.by_type, [
      { key: 'type_id', label: 'Mã loại đèn' },
      { key: 'type_name', label: 'Tên loại đèn' },
      { key: 'lamp_type', label: 'Loại bóng' },
      { key: 'wattage', label: 'Công suất' },
      { key: 'total_lights', label: 'Số lượng đèn' },
      { key: 'faulty_count', label: 'Đèn bị lỗi' },
      { key: 'inactive_count', label: 'Đèn không hoạt động' },
      { key: 'faulty_rate', label: 'Tỷ lệ lỗi (%)' },
      { key: 'incident_count', label: 'Số sự cố' },
    ]),
    'Chi tiết loại đèn',
  )

  download(wb, `BaoCao_PhanTichLoaiDen_${dateLabel(range?.from_date, range?.to_date)}.xlsx`)
}

// ─── R10: Periodic Report (multi-sheet) ───────────────────────────────────────

export function exportPeriodicReport(data: PeriodicReport) {
  const wb = XLSX.utils.book_new()

  // Sheet 1: Thông tin kỳ báo cáo
  const periodInfo = [
    ['Thông tin', 'Kỳ hiện tại', 'Kỳ trước'],
    ['Nhãn kỳ', data.period.label, data.previous_period.label],
    ['Từ ngày', data.period.from, data.previous_period.from],
    ['Đến ngày', data.period.to, data.previous_period.to],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(periodInfo), 'Kỳ báo cáo')

  // Sheet 2: Tình trạng đèn
  const lightRows = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng đèn', data.light_status?.total_lights ?? data.tree_status?.total_lights ?? 0],
    ['Đèn bị lỗi', data.light_status?.faulty_lights ?? data.tree_status?.faulty_lights ?? 0],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lightRows), 'Tình trạng đèn')

  // Sheet 3: Tổng hợp sự cố
  const incidentRows = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng sự cố', data.incident_summary.total_incidents],
    ['Khẩn cấp', data.incident_summary.emergency_count],
    ['Chưa xử lý', data.incident_summary.open_count],
    ['TG xử lý TB (giờ)', data.incident_summary.avg_resolution_hours],
    ['Tỷ lệ đúng hạn (%)', data.incident_summary.on_time_rate],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(incidentRows), 'Sự cố')

  // Sheet 4: Kế hoạch
  const planRows = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng kế hoạch', data.plan_summary.total_plans],
    ['Đúng tiến độ', data.plan_summary.on_track],
    ['Chậm tiến độ', data.plan_summary.delayed],
    ['Nguy cơ trễ', data.plan_summary.at_risk],
    ['Hoàn thành', data.plan_summary.completed],
    ['Tỷ lệ hoàn thành TB (%)', data.plan_summary.avg_completion_rate],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(planRows), 'Kế hoạch')

  // Sheet 5: Phiếu công việc
  const woRows = [
    ['Chỉ số', 'Giá trị'],
    ['Tổng phiếu hoàn thành', data.work_order_summary.total_completed],
    ['Tỷ lệ đúng hạn (%)', data.work_order_summary.on_time_rate],
    ['Tỷ lệ làm lại (%)', data.work_order_summary.rework_rate],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(woRows), 'Phiếu công việc')

  // Sheet 6: Top 5 đơn vị
  if (data.unit_performance?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      makeSheet(data.unit_performance, [
        { key: 'unit_name', label: 'Đơn vị' },
        { key: 'total_assigned', label: 'Tổng giao' },
        { key: 'on_time_rate', label: 'Đúng hạn (%)' },
        { key: 'pass_rate', label: 'NT đạt (%)' },
        { key: 'overdue_rate', label: 'Quá hạn (%)' },
        { key: 'score', label: 'Điểm' },
      ]),
      'Top đơn vị',
    )
  }

  // Sheet 7: So sánh kỳ
  const compRows = [
    ['Chỉ số', 'Thay đổi'],
    ['Sự cố (% thay đổi)', data.comparison.incident_change_pct],
    ['Tỷ lệ hoàn thành KH (% thay đổi)', data.comparison.completion_rate_change_pct],
    ['Tổng đèn bị lỗi', data.comparison.faulty_lights_total ?? data.comparison.dangerous_trees_total ?? 0],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(compRows), 'So sánh kỳ')

  download(wb, `BaoCao_TongHop_${data.period.label.replace('/', '-')}.xlsx`)
}
