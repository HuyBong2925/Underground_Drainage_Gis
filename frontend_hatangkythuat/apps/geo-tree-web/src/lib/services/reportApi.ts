// src/lib/services/reportApi.ts
// API service cho Statistics & Reports (R03–R10)
// Gọi Frappe whitelist methods qua /api/frappe proxy

import { frappeClient } from './frappeClient'
import type {
  ReportFilter,
  TreeStatusReport,
  IncidentReport,
  InspectionReport,
  PlanProgressReport,
  WorkOrderReport,
  UnitPerformanceItem,
  SpeciesReport,
  PeriodicReport,
} from '@/lib/types/reports'

const BASE = 'appgeo.tree_management.api'

function _cleanParams(params: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = String(v)
    }
  }
  return out
}

export const reportApi = {
  /** R03 — Tình trạng cây theo khu vực */
  getTreeStatusReport: (params: {
    area_type?: string
    management_unit?: string
    province_name?: string
  } = {}) =>
    frappeClient.callMethod<TreeStatusReport>(
      `${BASE}.reports.get_tree_status_report`,
      _cleanParams(params),
    ),

  /** R04 — Phân tích sự cố */
  getIncidentReport: (filter: ReportFilter & { incident_level?: string } = {}) =>
    frappeClient.callMethod<IncidentReport>(
      `${BASE}.reports.get_incident_report`,
      _cleanParams(filter),
    ),

  /** R05 — Kết quả kiểm tra cây */
  getInspectionReport: (filter: ReportFilter = {}) =>
    frappeClient.callMethod<InspectionReport>(
      `${BASE}.reports.get_inspection_report`,
      _cleanParams(filter),
    ),

  /** R06 — Tiến độ kế hoạch */
  getPlanProgressReport: (filter: ReportFilter = {}) =>
    frappeClient.callMethod<PlanProgressReport>(
      `${BASE}.reports.get_plan_progress_report`,
      _cleanParams(filter),
    ),

  /** R07 — Hiệu suất phiếu công việc */
  getWorkOrderReport: (filter: ReportFilter = {}) =>
    frappeClient.callMethod<WorkOrderReport>(
      `${BASE}.reports.get_work_order_report`,
      _cleanParams(filter),
    ),

  /** R08 — Hiệu suất đơn vị thực hiện */
  getUnitPerformanceReport: (filter: ReportFilter = {}) =>
    frappeClient.callMethod<UnitPerformanceItem[]>(
      `${BASE}.reports.get_unit_performance_report`,
      _cleanParams(filter),
    ),

  /** R09 — Phân tích theo loại cây */
  getSpeciesReport: (filter: ReportFilter = {}) =>
    frappeClient.callMethod<SpeciesReport>(
      `${BASE}.reports.get_species_report`,
      _cleanParams(filter),
    ),

  /** R10 — Báo cáo tổng hợp định kỳ */
  getPeriodicReport: (filter: ReportFilter = {}) =>
    frappeClient.callMethod<PeriodicReport>(
      `${BASE}.reports.get_periodic_report`,
      _cleanParams(filter),
    ),
}
