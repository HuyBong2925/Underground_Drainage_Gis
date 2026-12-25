// ========================
// Green Tree Dashboard API Service
// Gọi Frappe whitelist API method cho dashboard
// Compatibility: appgeo.streetlight_management.api.dashboard
// 4 endpoints: get_overview, get_alerts, get_charts, get_quick_tables
// Tất cả calls đi qua /api/frappe proxy (forward frappe_sid cookie)
// ========================

import { frappeClient } from './frappeClient';

export interface DashboardFilters {
  from_date?: string;
  to_date?: string;
  area?: string;
  execution_unit?: string;
  route?: string;
}

function normalizeDashboardFilters(filters: DashboardFilters): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...filters };

  if (filters.execution_unit) {
    normalized.management_unit = filters.execution_unit;
  }

  return normalized;
}

// --- Component-facing types (used by dashboard components) ---

export interface DashboardOverview {
  total_lights: number;
  active_lights?: number;
  unclassified_lights?: number;
  faulty_lights: number;
  inactive_lights: number;
  new_incidents: number;
  active_plans: number;
  overdue_work_orders: number;
  pending_acceptance: number;
  plan_completion_rate: number;
}

export interface DangerousTree {
  name: string;
  // Streetlight Mapping fields (primary)
  light_code?: string;
  light_name?: string;
  light_status?: string;
  // Legacy / backward-compat tree fields
  tree_code?: string;
  tree_name?: string;
  tree_status?: string;
  area: string;
  route: string;
  priority_level: string;
  latest_safety_level: string;
  last_inspection_date: string;
  management_unit: string;
  execution_unit?: string;
}

export interface CriticalIncident {
  incident_code: string;
  incident_type: string;
  incident_level: string;
  /** tree_mapping field from Frappe (exposed as tree_asset for component compatibility) */
  tree_asset: string;
  area: string;
  incident_datetime: string;
  assigned_unit: string;
  status: string;
}

export interface OverdueWorkOrder {
  work_order_code: string;
  assigned_unit: string;
  area: string;
  expected_end_date: string;
  /** days_overdue from Frappe API */
  overdue_days: number;
  status: string;
  work_type?: string;
}

export interface IncidentTrend {
  labels: string[];
  values: number[];
  group_by?: string;
}

export interface TreeStatusDistribution {
  labels: string[];
  values: number[];
}

export interface WorkOrderStatusDistribution {
  labels: string[];
  values: number[];
}

export interface DangerousTreeByArea {
  area: string;
  count: number;
}

export interface UnitPerformance {
  unit: string;
  total: number;
  on_time: number;
  overdue: number;
}

export interface ExpiringPlan {
  plan_code: string;
  plan_name: string;
  end_date: string;
  completion_rate: number;
  management_unit: string;
  plan_status?: string;
}

export interface TopRiskyArea {
  area: string;
  incident_count: number;
  dangerous_count: number;
}

export interface TopOverdueUnit {
  assigned_unit: string;
  total: number;
  overdue_count: number;
  overdue_rate: number;
}

// --- Composite response types (matched to Frappe API responses) ---

export interface AlertsResponse {
  dangerous_trees: DangerousTree[];
  critical_incidents: CriticalIncident[];
  overdue_work_orders: OverdueWorkOrder[];
}

export interface ChartsResponse {
  tree_status_distribution: TreeStatusDistribution;
  incident_trend: IncidentTrend;
  work_order_by_status: WorkOrderStatusDistribution;
  dangerous_trees_by_area: DangerousTreeByArea[];
  unit_performance: UnitPerformance[];
}

export interface QuickTablesResponse {
  top_risky_areas: TopRiskyArea[];
  top_overdue_units: TopOverdueUnit[];
  expiring_plans: ExpiringPlan[];
}

// --- Raw Frappe response shapes (before transformation) ---

interface _AlertsRaw {
  dangerous_trees?: DangerousTree[];
  faulty_lights?: DangerousTree[];
  critical_incidents: Array<Omit<CriticalIncident, 'tree_asset'> & { tree_mapping?: string; light_asset?: string }>;
  overdue_work_orders: Array<Omit<OverdueWorkOrder, 'overdue_days'> & { days_overdue: number }>;
}

interface _ChartsRaw {
  light_status_distribution: TreeStatusDistribution;  // actual field from backend
  tree_status_distribution?: TreeStatusDistribution;  // backward compat alias
  incident_trend: IncidentTrend;
  work_order_by_status: WorkOrderStatusDistribution;
  dangerous_trees_by_area: { labels: string[]; values: number[] };
  unit_performance: { labels: string[]; total: number[]; on_time: number[]; overdue: number[] };
}

// --- Dashboard API (4 endpoints matching Frappe backend) ---

export const dashboardApi = {
  /** KPI tổng quan — GET get_overview */
  getOverview: (filters: DashboardFilters): Promise<DashboardOverview> =>
    frappeClient.callMethod<DashboardOverview>(
      'appgeo.streetlight_management.api.streetlight_dashboard.get_overview',
      normalizeDashboardFilters(filters)
    ),

  /** Cảnh báo ưu tiên — GET get_alerts
   *  Transforms: tree_mapping → tree_asset, days_overdue → overdue_days */
  getAlerts: (filters: DashboardFilters & { limit?: number }): Promise<AlertsResponse> =>
    frappeClient.callMethod<_AlertsRaw>(
      'appgeo.streetlight_management.api.streetlight_dashboard.get_alerts',
      normalizeDashboardFilters(filters)
    ).then((raw) => ({
      dangerous_trees: raw.faulty_lights ?? raw.dangerous_trees ?? [],
      critical_incidents: (raw.critical_incidents ?? []).map((inc) => ({
        incident_code: inc.incident_code,
        incident_type: inc.incident_type,
        incident_level: inc.incident_level,
        tree_asset: inc.light_asset ?? inc.tree_mapping ?? '',   // remap field name for component
        area: inc.area,
        incident_datetime: inc.incident_datetime,
        assigned_unit: inc.assigned_unit,
        status: inc.status,
      })),
      overdue_work_orders: (raw.overdue_work_orders ?? []).map((wo) => ({
        work_order_code: wo.work_order_code,
        assigned_unit: wo.assigned_unit,
        area: wo.area,
        expected_end_date: wo.expected_end_date,
        overdue_days: wo.days_overdue,  // remap field name for component
        status: wo.status,
        work_type: wo.work_type,
      })),
    })),

  /** Biểu đồ phân tích — GET get_charts
   *  Transforms: dangerous_trees_by_area {labels,values} → [{area,count}]
   *              unit_performance {labels,total[],on_time[],overdue[]} → [{unit,...}] */
  getCharts: (filters: DashboardFilters): Promise<ChartsResponse> =>
    frappeClient.callMethod<_ChartsRaw>(
      'appgeo.streetlight_management.api.streetlight_dashboard.get_charts',
      normalizeDashboardFilters(filters)
    ).then((raw) => ({
      tree_status_distribution: raw.light_status_distribution ?? raw.tree_status_distribution ?? { labels: [], values: [] },
      incident_trend: raw.incident_trend ?? { labels: [], values: [] },
      work_order_by_status: raw.work_order_by_status ?? { labels: [], values: [] },
      dangerous_trees_by_area: (raw.dangerous_trees_by_area?.labels ?? []).map((area, i) => ({
        area,
        count: raw.dangerous_trees_by_area.values[i] ?? 0,
      })),
      unit_performance: (raw.unit_performance?.labels ?? []).map((label, i) => ({
        unit: label,
        total: raw.unit_performance.total[i] ?? 0,
        on_time: raw.unit_performance.on_time[i] ?? 0,
        overdue: raw.unit_performance.overdue[i] ?? 0,
      })),
    })),

  /** Bảng báo cáo nhanh — GET get_quick_tables */
  getQuickTables: (filters: DashboardFilters): Promise<QuickTablesResponse> =>
    frappeClient.callMethod<QuickTablesResponse>(
      'appgeo.streetlight_management.api.streetlight_dashboard.get_quick_tables',
      normalizeDashboardFilters(filters)
    ).then((raw) => ({
      top_risky_areas: raw.top_risky_areas ?? [],
      top_overdue_units: raw.top_overdue_units ?? [],
      expiring_plans: raw.expiring_plans ?? [],
    })),
};
