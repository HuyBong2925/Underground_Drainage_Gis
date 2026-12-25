// src/lib/services/drainageReportApi.ts
// API service cho Drainage Statistics & Reports (R03–R10)

import { frappeClient } from './frappeClient'
import type {
  DrainageReportFilter,
  InfrastructureType,
  AssetStatusReport,
  DrainageIncidentReport,
  DrainageInspectionReport,
  DrainagePlanProgressReport,
  DrainageWorkOrderReport,
  DrainageUnitPerformanceItem,
  ZoneAnalysisReport,
  DrainagePeriodicReport,
  SubtypeReport,
} from '@/lib/types/drainage-reports'

const BASE = 'appgeo.underground_infrastructure.api'

function _cleanParams(params: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      out[k] = String(v)
    }
  }
  return out
}

export const drainageReportApi = {
  /** R03 — Tình trạng tài sản theo khu vực (thoát nước / cấp nước) */
  getAssetStatusReport: (params: {
    area?: string
    area_type?: string
    management_unit?: string
    infrastructure_type?: InfrastructureType
  } = {}) =>
    frappeClient.callMethod<AssetStatusReport>(
      `${BASE}.report.get_asset_status_report`,
      _cleanParams(params),
    ),

  /** R04 — Phân tích sự cố thoát nước */
  getIncidentReport: (filter: DrainageReportFilter & { incident_level?: string } = {}) =>
    frappeClient.callMethod<DrainageIncidentReport>(
      `${BASE}.report.get_incident_report`,
      _cleanParams(filter),
    ),

  /** R05 — Kết quả kiểm tra thoát nước */
  getInspectionReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<DrainageInspectionReport>(
      `${BASE}.report.get_inspection_report`,
      _cleanParams(filter),
    ),

  /** R06 — Tiến độ kế hoạch thoát nước */
  getPlanProgressReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<DrainagePlanProgressReport>(
      `${BASE}.report.get_plan_progress_report`,
      _cleanParams(filter),
    ),

  /** R07 — Hiệu suất phiếu công việc thoát nước */
  getWorkOrderReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<DrainageWorkOrderReport>(
      `${BASE}.report.get_work_order_report`,
      _cleanParams(filter),
    ),

  /** R08 — Hiệu suất đơn vị thực hiện */
  getUnitPerformanceReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<DrainageUnitPerformanceItem[]>(
      `${BASE}.report.get_unit_performance_report`,
      _cleanParams(filter),
    ),

  /** R09 — Phân tích theo khu vực hành chính */
  getZoneAnalysisReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<ZoneAnalysisReport>(
      `${BASE}.report.get_zone_analysis_report`,
      _cleanParams(filter),
    ),

  /** R10 — Báo cáo tổng hợp định kỳ */
  getPeriodicReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<DrainagePeriodicReport>(
      `${BASE}.report.get_periodic_report`,
      _cleanParams(filter),
    ),

  /** R11 — Phân tích theo loại tài sản */
  getSubtypeReport: (filter: DrainageReportFilter = {}) =>
    frappeClient.callMethod<SubtypeReport>(
      `${BASE}.report.get_subtype_report`,
      _cleanParams(filter),
    ),
}
