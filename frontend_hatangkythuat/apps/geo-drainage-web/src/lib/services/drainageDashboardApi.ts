import { frappeClient } from './frappeClient';
import {
  drainageFrappeCount,
  drainageAssetApi,
  undergroundIncidentApi,
  undergroundWorkOrderApi,
  undergroundInspectionApi,
} from './drainageApi';
import { parseFrappeDatetime } from '@/utils/datetime'

export interface DrainageDashboardFilters {
  from_date?: string;
  to_date?: string;
  area?: string;
  execution_unit?: string;
  catchment_zone?: string;
  infrastructure_type?: 'ALL' | 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';
}

export interface DrainageDashboardOverview {
  total_assets: number;
  new_incidents: number;
  active_flood_events: number;
  active_plans: number;
  overdue_work_orders: number;
  pending_acceptance: number;
  plan_completion_rate: number;
  active_incidents: number;
}

export interface DrainageUpcomingWorkOrder {
  name: string;
  work_order_code: string;
  work_type: string;
  end_date: string;
  assigned_unit: string;
  status: string;
  completion_rate: number;
}

export interface StatusDistribution {
  labels: string[];
  values: number[];
}

export interface IncidentTrend {
  labels: string[];
  values: number[];
}

export interface AssetByArea {
  area: string;
  count: number;
}

export interface DrainageUnitPerformance {
  unit: string;
  total: number;
  on_time: number;
  overdue: number;
}

export interface DrainageChartsResponse {
  asset_subtype_distribution: StatusDistribution;
  asset_condition_distribution?: StatusDistribution; // Added for asset condition pie chart
  incident_trend: IncidentTrend;
  work_order_by_status: StatusDistribution;
  assets_by_area: AssetByArea[];
  unit_performance: DrainageUnitPerformance[];
}

// Helpers
function buildIncidentFilters(filters: DrainageDashboardFilters): any[][] {
  const f: any[][] = [];
  if (filters.from_date) f.push(['incident_datetime', '>=', filters.from_date]);
  if (filters.to_date) f.push(['incident_datetime', '<=', filters.to_date + ' 23:59:59']);
  if (filters.area) f.push(['area_code', '=', filters.area]);
  if (filters.infrastructure_type && filters.infrastructure_type !== 'ALL') {
    f.push(['infrastructure_type', '=', filters.infrastructure_type]);
  }
  return f;
}

function buildWorkOrderFilters(filters: DrainageDashboardFilters): any[][] {
  const f: any[][] = [];
  if (filters.area) f.push(['area', '=', filters.area]);
  if (filters.execution_unit) f.push(['assigned_unit', '=', filters.execution_unit]);
  if (filters.infrastructure_type && filters.infrastructure_type !== 'ALL') {
    f.push(['infrastructure_type', '=', filters.infrastructure_type]);
  }
  return f;
}

function buildAssetFilters(filters: DrainageDashboardFilters): any[][] {
  const f: any[][] = [];
  if (filters.area) f.push(['area_code', '=', filters.area]);
  if (filters.catchment_zone) f.push(['catchment_zone', '=', filters.catchment_zone]);
  return f;
}

function groupBy<T>(items: T[], key: keyof T): Record<string, T[]> {
  return items.reduce((acc, item) => {
    const k = String(item[key] ?? 'Không xác định');
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {} as Record<string, T[]>);
}

/** Generate weekly labels from from_date to to_date */
function buildWeeklyTrend(
  incidents: Array<{ incident_datetime?: string }>,
  from_date?: string,
  to_date?: string,
): IncidentTrend {
  const end = to_date ? new Date(to_date) : new Date();
  const start = from_date ? new Date(from_date) : new Date(end.getTime() - 29 * 86400000);

  // Build weeks
  const weeks: Array<{ label: string; from: Date; to: Date }> = [];
  const cur = new Date(start);
  while (cur <= end) {
    const wEnd = new Date(cur);
    wEnd.setDate(wEnd.getDate() + 6);
    if (wEnd > end) wEnd.setTime(end.getTime());
    weeks.push({
      label: `${cur.getDate()}/${cur.getMonth() + 1}`,
      from: new Date(cur),
      to: new Date(wEnd),
    });
    cur.setDate(cur.getDate() + 7);
  }

  const counts = weeks.map(w =>
    incidents.filter(inc => {
      if (!inc.incident_datetime) return false;
      const d = new Date(inc.incident_datetime);
      return d >= w.from && d <= w.to;
    }).length,
  );

  return { labels: weeks.map(w => w.label), values: counts };
}

// Backend dashboard.py: get_overview/get_charts/get_alerts không nhận `execution_unit`
// (chỉ from_date/to_date/area/catchment_zone/subzone/infrastructure_type) — gửi field
// này lên sẽ khiến Frappe raise TypeError (unexpected keyword argument). Loại bỏ trước khi gọi.
function stripExecutionUnit(filters: DrainageDashboardFilters): Record<string, unknown> {
  const { execution_unit, ...rest } = filters;
  return rest as Record<string, unknown>;
}

// Main API
export const drainageDashboardApi = {
  async getOverview(filters: DrainageDashboardFilters): Promise<DrainageDashboardOverview> {
    return frappeClient.callMethod<DrainageDashboardOverview>(
      'appgeo.underground_infrastructure.api.dashboard.get_overview',
      stripExecutionUnit(filters)
    );
  },

  async getCharts(filters: DrainageDashboardFilters): Promise<DrainageChartsResponse> {
    const raw = await frappeClient.callMethod<any>(
      'appgeo.underground_infrastructure.api.dashboard.get_charts',
      stripExecutionUnit(filters)
    );

    const SUBTYPE_VI: Record<string, string> = {
      'Drain Pipe': 'Cống thoát nước',
      'Catch Basin': 'Hố ga',
      'Drain Inlet': 'Miệng thu nước',
      'Drainage Channel': 'Kênh thoát nước',
      'Drainage Outfall': 'Cửa xả',
      'Retention Pond': 'Hồ điều tiết',
      'Pumping Station': 'Trạm bơm',
      'Water Pipe': 'Đường ống cấp nước',
      'Water Valve': 'Van cấp nước',
      'Water Hydrant': 'Trụ cứu hỏa',
      'Air Valve': 'Van xả khí',
      'PRV Valve': 'Van giảm áp',
    };

    const STATUS_VI: Record<string, string> = {
      'New': 'Mới tạo',
      'Assigned': 'Đã giao',
      'Accepted': 'Đã tiếp nhận',
      'In Progress': 'Đang thực hiện',
      'On Hold': 'Tạm dừng',
      'Completed Pending Acceptance': 'Chờ nghiệm thu',
      'Accepted Completed': 'Đã nghiệm thu',
      'Failed': 'Không đạt',
      'Closed': 'Đóng phiếu',
    };

    const CONDITION_VI: Record<string, string> = {
      'Good': 'Tốt',
      'Normal': 'Bình thường',
      'Needs Cleaning': 'Cần nạo vét',
      'Partially Blocked': 'Tắc nghẽn một phần',
      'Severely Blocked': 'Tắc nghẽn nghiêm trọng',
      'Structurally Damaged': 'Hư hỏng cấu trúc',
      'Emergency': 'Khẩn cấp',
      'Not Inspected': 'Chưa kiểm tra',
    };

    const assetSubtypeRaw = raw.asset_by_subtype || { labels: [], values: [] };
    const assetSubtypeDistribution: StatusDistribution = {
      labels: assetSubtypeRaw.labels.map((l: string) => SUBTYPE_VI[l] ?? l),
      values: assetSubtypeRaw.values,
    };

    const assetConditionRaw = raw.asset_condition_distribution || { labels: [], values: [] };
    const assetConditionDistribution: StatusDistribution = {
      labels: assetConditionRaw.labels.map((l: string) => CONDITION_VI[l] ?? l),
      values: assetConditionRaw.values,
    };

    const woStatusRaw = raw.work_order_by_status || { labels: [], values: [] };
    const workOrderByStatus: StatusDistribution = {
      labels: woStatusRaw.labels.map((l: string) => STATUS_VI[l] ?? l),
      values: woStatusRaw.values,
    };

    const assetsByAreaRaw = raw.assets_by_area || { labels: [], values: [] };
    const assetsByArea: AssetByArea[] = assetsByAreaRaw.labels.map((label: string, idx: number) => ({
      area: label === 'null' || label === 'undefined' ? 'Chưa phân vùng' : label,
      count: assetsByAreaRaw.values[idx] ?? 0,
    }));

    const unitPerfRaw = raw.unit_performance || { labels: [], total: [], on_time: [], overdue: [] };
    const unitPerformance: DrainageUnitPerformance[] = unitPerfRaw.labels.map((label: string, idx: number) => ({
      unit: label,
      total: unitPerfRaw.total[idx] ?? 0,
      on_time: unitPerfRaw.on_time[idx] ?? 0,
      overdue: unitPerfRaw.overdue[idx] ?? 0,
    }));

    return {
      asset_subtype_distribution: assetSubtypeDistribution,
      asset_condition_distribution: assetConditionDistribution,
      incident_trend: raw.incident_trend || { labels: [], values: [] },
      work_order_by_status: workOrderByStatus,
      assets_by_area: assetsByArea,
      unit_performance: unitPerformance,
    };
  },

  /** Work Order còn New/Assigned/Accepted/In Progress, sắp tới expected_end_date
   * (trong 30 ngày) — cảnh báo sớm trước khi thành quá hạn. */
  async getUpcomingWorkOrders(filters: DrainageDashboardFilters): Promise<DrainageUpcomingWorkOrder[]> {
    const raw = await frappeClient.callMethod<any[]>(
      'appgeo.underground_infrastructure.api.dashboard.get_expiring_plans',
      {
        area: filters.area,
        infrastructure_type: filters.infrastructure_type && filters.infrastructure_type !== 'ALL'
          ? filters.infrastructure_type
          : undefined,
      }
    );
    return (raw || []).map((r: any) => ({
      name: r.name,
      work_order_code: r.plan_code,
      work_type: r.plan_name,
      end_date: r.end_date,
      assigned_unit: r.management_unit,
      status: r.plan_status,
      completion_rate: r.completion_rate ?? 0,
    }));
  },

  async getAlerts(filters: DrainageDashboardFilters): Promise<{
    blocked_assets: any[];
    critical_incidents: any[];
    overdue_work_orders: any[];
  }> {
    return frappeClient.callMethod<any>(
      'appgeo.underground_infrastructure.api.dashboard.get_alerts',
      stripExecutionUnit(filters)
    ).then(async (raw) => {
      const blocked_assets = (raw?.blocked_assets && raw.blocked_assets.length > 0)
        ? raw.blocked_assets.map((b: any) => ({
            name: b.name,
            gis_id: b.gis_id,
            asset_code: b.asset_code,
            asset_name: b.asset_name || b.asset_subtype || 'Tài sản',
            area: b.area || b.catchment_zone || '',
            route: b.asset_subtype || '',
            asset_status: b.condition_level,
            last_inspection_date: b.inspection_date || '',
            geometry: b.geometry || null,
            infrastructure_type: b.infrastructure_type || null,
          }))
        : await undergroundInspectionApi.list({
            fields: ['name', 'inspection_code', 'condition_level', 'inspection_date', 'subzone', 'catchment_zone', 'recommended_action'],
            filters: [
              ['condition_level', 'in', ['Partially Blocked', 'Severely Blocked', 'Structurally Damaged', 'Emergency']],
              ['status', 'not in', ['Resolved', 'Closed']],
            ],
            order_by: 'inspection_date desc',
            limit_page_length: 10,
          }).then((inspections) =>
            inspections.map((ins) => ({
              name: ins.name,
              asset_code: ins.inspection_code,
              asset_name: ins.recommended_action || 'Cần xử lý',
              area: ins.subzone || ins.catchment_zone || '',
              route: ins.recommended_action || '',
              asset_status: ins.condition_level,
              last_inspection_date: ins.inspection_date || '',
              geometry: null,
            }))
          ).catch(() => []);

      const critical_incidents = (raw?.critical_incidents && raw.critical_incidents.length > 0)
        ? raw.critical_incidents.map((inc: any) => ({
            name: inc.name,
            incident_code: inc.incident_code || inc.name,
            incident_type: inc.incident_type,
            incident_level: inc.incident_level,
            tree_asset: inc.tree_asset || '',
            area: inc.area || '',
            incident_datetime: inc.incident_datetime,
            assigned_unit: inc.assigned_unit,
            status: inc.status,
            assets: inc.assets || [],
          }))
        : await undergroundIncidentApi.list({
            fields: ['incident_code', 'incident_type', 'incident_level', 'incident_datetime', 'status', 'assigned_unit'],
            filters: [
              ['status', 'in', ['New', 'Assigned', 'In Progress']],
              ['incident_level', 'in', ['Major', 'Emergency']],
            ],
            order_by: 'incident_datetime desc',
            limit_page_length: 10,
          }).then((list) =>
            list.map((inc) => ({
              incident_code: inc.incident_code,
              incident_type: inc.incident_type,
              incident_level: inc.incident_level,
              tree_asset: '',
              area: inc.affected_subzone || inc.affected_catchment || '',
              incident_datetime: inc.incident_datetime,
              assigned_unit: inc.assigned_unit || '',
              status: inc.status,
            }))
          ).catch(() => []);

      const overdue_work_orders = (raw?.overdue_work_orders && raw.overdue_work_orders.length > 0)
        ? raw.overdue_work_orders.map((wo: any) => ({
            work_order_code: wo.work_order_code,
            assigned_unit: wo.assigned_unit,
            area: wo.area,
            expected_end_date: wo.expected_end_date,
            overdue_days: wo.days_overdue ?? wo.overdue_days ?? 0,
            status: wo.status,
            work_type: wo.work_type,
          }))
        : await undergroundWorkOrderApi.list({
            fields: ['work_order_code', 'assigned_unit', 'area', 'expected_end_date', 'status', 'work_type'],
            filters: [
              ['expected_end_date', '<', new Date().toISOString().split('T')[0]],
              ['status', 'not in', ['Accepted Completed', 'Closed', 'Failed', 'Cancelled']],
            ],
            order_by: 'expected_end_date asc',
            limit_page_length: 10,
          }).then((list) =>
            list.map((wo) => {
              const overdueDays = Math.ceil((Date.now() - (parseFrappeDatetime(wo.expected_end_date)?.getTime() ?? Date.now())) / 86400000);
              return {
                work_order_code: wo.work_order_code,
                assigned_unit: wo.assigned_unit || '',
                area: wo.area || '',
                expected_end_date: wo.expected_end_date || '',
                overdue_days: overdueDays > 0 ? overdueDays : 0,
                status: wo.status,
                work_type: wo.work_type,
              };
            })
          ).catch(() => []);

      return {
        blocked_assets,
        critical_incidents,
        overdue_work_orders,
      };
    }).catch(async () => {
      // Full client-side fallback if the endpoint fails entirely
      const [blocked_assets, critical_incidents, overdue_work_orders] = await Promise.all([
        undergroundInspectionApi.list({
          fields: ['name', 'inspection_code', 'condition_level', 'inspection_date', 'subzone', 'catchment_zone', 'recommended_action'],
          filters: [
            ['condition_level', 'in', ['Partially Blocked', 'Severely Blocked', 'Structurally Damaged', 'Emergency']],
            ['status', 'not in', ['Resolved', 'Closed']],
          ],
          order_by: 'inspection_date desc',
          limit_page_length: 10,
        }).then((list) =>
          list.map((ins) => ({
            name: ins.name,
            asset_code: ins.inspection_code,
            asset_name: ins.recommended_action || 'Cần xử lý',
            area: ins.subzone || ins.catchment_zone || '',
            route: ins.recommended_action || '',
            asset_status: ins.condition_level,
            last_inspection_date: ins.inspection_date || '',
          }))
        ).catch(() => []),
        undergroundIncidentApi.list({
          fields: ['incident_code', 'incident_type', 'incident_level', 'incident_datetime', 'status', 'assigned_unit'],
          filters: [
            ['status', 'in', ['New', 'Assigned', 'In Progress']],
            ['incident_level', 'in', ['Major', 'Emergency']],
          ],
          order_by: 'incident_datetime desc',
          limit_page_length: 10,
        }).then((list) =>
          list.map((inc) => ({
            incident_code: inc.incident_code,
            incident_type: inc.incident_type,
            incident_level: inc.incident_level,
            tree_asset: '',
            area: inc.affected_subzone || inc.affected_catchment || '',
            incident_datetime: inc.incident_datetime,
            assigned_unit: inc.assigned_unit || '',
            status: inc.status,
          }))
        ).catch(() => []),
        undergroundWorkOrderApi.list({
          fields: ['work_order_code', 'assigned_unit', 'area', 'expected_end_date', 'status', 'work_type'],
          filters: [
            ['expected_end_date', '<', new Date().toISOString().split('T')[0]],
            ['status', 'not in', ['Accepted Completed', 'Closed', 'Failed', 'Cancelled']],
          ],
          order_by: 'expected_end_date asc',
          limit_page_length: 10,
        }).then((list) =>
          list.map((wo) => {
            const overdueDays = Math.ceil((Date.now() - (parseFrappeDatetime(wo.expected_end_date)?.getTime() ?? Date.now())) / 86400000);
            return {
              work_order_code: wo.work_order_code,
              assigned_unit: wo.assigned_unit || '',
              area: wo.area || '',
              expected_end_date: wo.expected_end_date || '',
              overdue_days: overdueDays > 0 ? overdueDays : 0,
              status: wo.status,
              work_type: wo.work_type,
            };
          })
        ).catch(() => []),
      ]);
      return { blocked_assets, critical_incidents, overdue_work_orders };
    });
  },
};
