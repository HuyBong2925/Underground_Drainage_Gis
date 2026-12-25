// src/lib/types/drainage-reports.ts
// TypeScript interfaces cho Drainage Statistics & Reports (R03–R10)

export type InfrastructureType = 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE'

export interface DrainageReportFilter {
  from_date?: string
  to_date?: string
  area?: string
  management_unit?: string
  /** 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE' | undefined (undefined = Tất cả) */
  infrastructure_type?: InfrastructureType
}


export interface AreaAssetStatus {
  area_code: string
  area_name?: string
  total_assets: number
  // Thoát nước
  drain_pipe?: number
  catch_basin?: number
  drain_inlet?: number
  drainage_channel?: number
  drainage_outfall?: number
  retention_pond?: number
  pumping_station?: number
  // Cấp nước
  water_pipe?: number
  water_valve?: number
  water_hydrant?: number
  air_valve?: number
  prv_valve?: number
  blocked_count: number
  emergency_count: number
  needs_cleaning: number
  normal_count: number
  blocked_rate: number
  availability_rate: number
}

export interface AssetStatusReportSingle {
  by_area: AreaAssetStatus[]
  summary: {
    total_areas: number
    total_assets: number
    highest_risk_area: string | null
    avg_blocked_rate: number
  }
}

/** Khi infrastructure_type=None (Tất cả), BE trả 4 khối riêng biệt (1 mỗi loại hạ tầng), không cộng dồn số liệu */
export interface AssetStatusReportAll {
  drainage: AssetStatusReportSingle
  water_supply: AssetStatusReportSingle
  electric_cable: AssetStatusReportSingle
  telecom_cable: AssetStatusReportSingle
}

export type AssetStatusReport = AssetStatusReportSingle | AssetStatusReportAll


export interface DrainageIncidentSummary {
  total_incidents: number
  emergency_count: number
  open_count: number
  flood_count: number
  avg_resolution_hours: number
  on_time_rate: number
}

export interface DrainageIncidentReport {
  summary: DrainageIncidentSummary
  trend: { labels: string[]; values: number[]; group_by: string }
  by_level: { labels: string[]; values: number[] }
  by_type: Array<{ incident_type: string; count: number; pct: number }>
  by_source: Array<{ incident_source: string; count: number; pct: number }>
  by_area: Array<{ area: string; count: number; emergency_count: number }>
}


export interface DrainageInspectionReport {
  summary: {
    total_inspections: number
    assets_inspected: number
    total_managed: number
    uninspected_90d: number
    coverage_rate: number
  }
  trend: { labels: string[]; values: number[]; group_by: string }
  by_condition_level: { labels: string[]; values: number[] }
  recommended_actions: Array<{ recommended_action: string; count: number; pct: number }>
  by_subtype: Array<{
    asset_subtype: string
    inspection_count: number
    assets_inspected: number
  }>
}


export type DrainagePlanHealth = 'on_track' | 'delayed' | 'at_risk' | 'expiring_soon' | 'completed'

export interface DrainagePlanProgressItem {
  plan_code: string
  plan_name: string
  plan_type: string
  plan_status: string
  start_date: string
  end_date: string
  days_remaining: number | null
  total_wo: number
  completed_wo: number
  overdue_wo: number
  completion_rate: number
  health: DrainagePlanHealth
}

export interface DrainagePlanProgressReport {
  plans: DrainagePlanProgressItem[]
  summary: {
    total_plans: number
    on_track: number
    delayed: number
    at_risk: number
    completed: number
    avg_completion_rate: number
  }
}


export interface DrainageWorkOrderReport {
  summary: {
    total_completed: number
    on_time_rate: number
    rework_rate: number
  }
  by_status: { labels: string[]; values: number[] }
  by_type: { labels: string[]; values: number[] }
  completion_time_by_type: Array<{ work_type: string; avg_days: number; total: number }>
  overdue_backlog: Array<{
    work_order_code: string
    area: string
    assigned_unit: string
    work_type: string
    status: string
    issue_date: string
    expected_end_date: string
    days_open: number
  }>
}


export interface DrainageUnitPerformanceItem {
  unit_name: string
  total_assigned: number
  completed: number
  completed_on_time: number
  overdue: number
  total_acceptance: number
  rework_required: number
  on_time_rate: number
  pass_rate: number
  overdue_rate: number
  avg_response_days: number
  score: number
}


export interface ZoneAnalysisReport {
  by_area: Array<{
    area_code: string
    total_assets: number
    blocked_count: number
    emergency_count: number
    blocked_rate: number
    pipe_count: number
    basin_count: number
    pump_count: number
    incident_count: number
    inspection_count: number
    assets_inspected: number
    inspection_coverage: number
  }>
  summary: {
    total_areas: number
    highest_risk_area: string | null
    total_assets: number
    total_blocked: number
  }
}


export interface SubtypeReportItem {
  asset_subtype: string
  total_assets: number
  blocked_count: number
  blocked_rate: number
  emergency_count: number
  needs_cleaning: number
  normal_count: number
  avg_blockage_percent: number
  incident_count: number
  inspection_count: number
  assets_inspected: number
  inspection_coverage: number
}

export interface SubtypeReportSingle {
  by_subtype: SubtypeReportItem[]
  summary: {
    total_subtypes: number
    most_blocked_subtype: string | null
    total_assets: number
    total_blocked: number
  }
}

/** Khi infrastructure_type=None (Tất cả), BE trả 4 khối riêng biệt (1 mỗi loại hạ tầng) */
export interface SubtypeReportAll {
  drainage: SubtypeReportSingle
  water_supply: SubtypeReportSingle
  electric_cable: SubtypeReportSingle
  telecom_cable: SubtypeReportSingle
}

export type SubtypeReport = SubtypeReportSingle | SubtypeReportAll


export interface DrainagePeriodicReport {
  period: { from: string; to: string; label: string }
  previous_period: { from: string; to: string; label: string }
  asset_status:
    | AssetStatusReportSingle['summary']
    | {
        drainage: AssetStatusReportSingle['summary']
        water_supply: AssetStatusReportSingle['summary']
        electric_cable: AssetStatusReportSingle['summary']
        telecom_cable: AssetStatusReportSingle['summary']
      }
  incident_summary: DrainageIncidentSummary
  plan_summary: DrainagePlanProgressReport['summary']
  work_order_summary: DrainageWorkOrderReport['summary']
  unit_performance: DrainageUnitPerformanceItem[]
  comparison: {
    incident_change_pct: number
    completion_rate_change_pct: number
    total_blocked: number
  }
}
