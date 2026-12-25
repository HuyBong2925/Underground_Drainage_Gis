// src/lib/types/reports.ts
// TypeScript interfaces cho Statistics & Reports (R03–R10)

// ─── Filter chung ─────────────────────────────────────────────────────────────

export interface ReportFilter {
  from_date?: string     // 'YYYY-MM-DD'
  to_date?: string
  area?: string          // area_code
  management_unit?: string
}

export type DatePreset = 'week' | 'month' | 'quarter' | 'year' | 'custom'


// ─── R03: Tree Status ─────────────────────────────────────────────────────────

export interface AreaTreeStatus {
  area_code: string
  area_name?: string
  area_type?: string
  total_trees: number
  dangerous: number
  monitoring: number
  normal_count?: number      // Cây an toàn (safety_level = Normal)
  removed: number
  risk_index: number         // 0–100
  inspection_count?: number  // Số lượt kiểm tra (tất cả thời gian)
  trees_inspected?: number   // Số cây đã được kiểm tra
  incident_count?: number    // Số sự cố liên quan
}

export interface TreeStatusReport {
  by_area: AreaTreeStatus[]
  summary: {
    total_areas: number
    total_trees: number
    highest_risk_area: string | null
    avg_risk_index: number
  }
}


// ─── R04: Incident ────────────────────────────────────────────────────────────

export interface IncidentSummary {
  total_incidents: number
  emergency_count: number
  open_count: number
  avg_resolution_hours: number
  on_time_rate: number
}

export interface IncidentReport {
  summary: IncidentSummary
  trend: { labels: string[]; values: number[]; group_by: string }
  by_level: { labels: string[]; values: number[] }
  by_type: Array<{ incident_type: string; count: number; pct: number }>
  by_source: Array<{ incident_source: string; count: number; pct: number }>
  by_area: Array<{ area: string; count: number; emergency_count: number }>
}


// ─── R05: Inspection ─────────────────────────────────────────────────────────

export interface InspectionReport {
  summary: {
    total_inspections: number
    trees_inspected: number
    total_managed: number
    uninspected_90d: number
    coverage_rate: number
    gen_incident_rate: number
    gen_plan_rate: number
  }
  trend: { labels: string[]; values: number[]; group_by: string }
  by_safety_level: { labels: string[]; values: number[] }
  recommended_actions: Array<{ recommended_action: string; count: number; pct: number }>
  part_conditions: {
    root_issues: number
    trunk_issues: number
    branch_issues: number
    leaf_issues: number
    pest_issues: number
  }
}


// ─── R06: Plan Progress ───────────────────────────────────────────────────────

export type PlanHealth = 'on_track' | 'delayed' | 'at_risk' | 'expiring_soon' | 'completed'

export interface PlanProgressItem {
  plan_code: string
  plan_name: string
  plan_type: string
  plan_status: string
  start_date: string
  end_date: string
  days_remaining: number | null
  total_tree_count: number
  completed_tree_count: number
  total_wo: number
  completed_wo: number
  overdue_wo: number
  completion_rate: number
  health: PlanHealth
}

export interface PlanProgressReport {
  plans: PlanProgressItem[]
  summary: {
    total_plans: number
    on_track: number
    delayed: number
    at_risk: number
    completed: number
    avg_completion_rate: number
  }
}


// ─── R07: Work Order ─────────────────────────────────────────────────────────

export interface WorkOrderReport {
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


// ─── R08: Unit Performance ────────────────────────────────────────────────────

export interface UnitPerformanceItem {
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
  score: number           // 0–100 composite score
}


// ─── R09: Species ─────────────────────────────────────────────────────────────

export interface SpeciesReport {
  by_species: Array<{
    species_id: string
    total_trees: number
    dangerous_count: number
    danger_rate: number
    incident_count: number
    total_inspections: number
    good_inspection_rate: number
    pest_rate: number
  }>
  summary: {
    total_species: number
    most_dangerous_species: string | null
  }
}


// ─── R10: Periodic ────────────────────────────────────────────────────────────

export interface PeriodicReport {
  period: { from: string; to: string; label: string }
  previous_period: { from: string; to: string; label: string }
  tree_status: TreeStatusReport['summary']
  incident_summary: IncidentSummary
  plan_summary: PlanProgressReport['summary']
  work_order_summary: WorkOrderReport['summary']
  unit_performance: UnitPerformanceItem[]
  comparison: {
    incident_change_pct: number
    completion_rate_change_pct: number
    dangerous_trees_total: number
  }
}
