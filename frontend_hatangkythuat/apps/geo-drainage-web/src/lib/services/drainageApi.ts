import type {
  DrainageAsset,
  CatchmentZone,
  DrainageSubzone,
  DrainageAssetSpec,
  DrainageConditionStyle,
  DrainageMapAsset,
} from '@/models/drainage-asset';
import type { UndergroundInspection } from '@/models/drainage-inspection';
import type { UndergroundIncident } from '@/models/drainage-incident';
import type { UndergroundWorkOrder } from '@/models/drainage-work-order';
import type { DrainageWorkLog } from '@/models/drainage-work-log';
import type { DrainageAcceptance } from '@/models/drainage-acceptance';
import type { FloodEvent } from '@/models/flood-event';
import type { PumpOperationLog } from '@/models/pump-operation-log';
import type {
  FrappeListResponse,
  FrappeDocResponse,
} from '@/models/frappe-response';

const FRAPPE_PROXY = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

const DRAINAGE_CATEGORY_DOCTYPES = new Set([
  'Drain Condition Level',
  'Drain Incident Type',
  'Drainage Structural Condition',
  'Drain Maintenance Action',
  'Drain Inspection Type',
  'Drain Incident Level',
  'Drain Incident Source',
  'Drain Priority Level',
  'Drain Acceptance Result',
  'Catchment Zone',
  'Drainage Subzone',
  'Area',
  'Unit',
  'Drainage Condition Style',
  'Pipe Material',
]);

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function frappeGet<T>(doctype: string, name: string): Promise<T> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    let detail = res.statusText;
    try { detail = JSON.parse(errBody)?.exc_type || JSON.parse(errBody)?._server_messages || detail; } catch {}
    throw new Error(`Failed to get ${doctype}/${name}: ${res.status} ${detail}`);
  }
  const json: FrappeDocResponse<T> = await res.json();
  return json.data;
}

async function frappeList<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any> | any[][];
    order_by?: string;
    limit?: number;
    limit_page_length?: number;
    limit_start?: number;
  }
): Promise<T[]> {
  if (DRAINAGE_CATEGORY_DOCTYPES.has(doctype)) {
    return drainageCategoryList<T>(doctype, params);
  }

  const query = new URLSearchParams();
  if (params?.fields) query.set('fields', JSON.stringify(params.fields));
  if (params?.filters) {
    let frappeFilters: any[][];
    if (Array.isArray(params.filters)) {
      frappeFilters = params.filters as any[][];
    } else {
      frappeFilters = Object.entries(params.filters).map(([key, value]) =>
        Array.isArray(value) ? [key, ...value] : [key, '=', value]
      );
    }
    query.set('filters', JSON.stringify(frappeFilters));
  }
  if (params?.order_by) query.set('order_by', params.order_by);
  if (params?.limit_page_length !== undefined || params?.limit !== undefined)
    query.set('limit_page_length', String(params.limit_page_length ?? params.limit));
  if (params?.limit_start !== undefined)
    query.set('limit_start', String(params.limit_start));

  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}?${query.toString()}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    let detail = res.statusText;
    try {
      const parsed = JSON.parse(errBody);
      detail = parsed.exc_type || parsed._server_messages || detail;
    } catch {}
    console.error(`[frappeList] ${doctype} ${res.status}: ${detail}`);
    throw new Error(`Failed to list ${doctype}: ${res.status} ${detail}`);
  }
  const json: FrappeListResponse<T> = await res.json();
  return json.data;
}

async function drainageCategoryList<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any> | any[][];
    order_by?: string;
    limit?: number;
    limit_page_length?: number;
  }
): Promise<T[]> {
  const query = new URLSearchParams();
  query.set('doctype', doctype);
  if (params?.fields) query.set('fields', JSON.stringify(params.fields));
  if (params?.filters) {
    let frappeFilters: any[][];
    if (Array.isArray(params.filters)) {
      frappeFilters = params.filters as any[][];
    } else {
      frappeFilters = Object.entries(params.filters).map(([key, value]) =>
        Array.isArray(value) ? [key, ...value] : [key, '=', value]
      );
    }
    query.set('filters', JSON.stringify(frappeFilters));
  }
  if (params?.order_by) query.set('order_by', params.order_by);
  if (params?.limit_page_length !== undefined || params?.limit !== undefined)
    query.set('limit_page_length', String(params.limit_page_length ?? params.limit));

  const res = await fetch(
    `${FRAPPE_PROXY}/method/appgeo.underground_infrastructure.api.categories.get_category_list?${query.toString()}`,
    { method: 'GET', headers: { Accept: 'application/json' } }
  );
  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: { message: T[] } = await res.json();
  return json.message;
}

async function frappeCreate<T>(doctype: string, data: Partial<T>): Promise<T> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}`,
    { method: 'POST', headers: getHeaders(), body: JSON.stringify(data) }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create ${doctype}: ${errText}`);
  }
  const json: FrappeDocResponse<T> = await res.json();
  return json.data;
}

async function frappeUpdate<T>(doctype: string, name: string, data: Partial<T>): Promise<T> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`,
    { method: 'PUT', headers: getHeaders(), body: JSON.stringify(data) }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update ${doctype}/${name}: ${errText}`);
  }
  const json: FrappeDocResponse<T> = await res.json();
  return json.data;
}

async function frappeDelete(doctype: string, name: string): Promise<void> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`,
    { method: 'DELETE', headers: getHeaders() }
  );
  if (!res.ok) throw new Error(`Failed to delete ${doctype}/${name}: ${res.statusText}`);
}

async function frappeCount(
  doctype: string,
  filters?: Record<string, any> | any[][]
): Promise<number> {
  const query = new URLSearchParams();
  if (filters) query.set('filters', JSON.stringify(filters));
  query.set('limit_page_length', '0');
  const res = await fetch(
    `${FRAPPE_PROXY}/method/frappe.client.get_count?doctype=${encodeURIComponent(doctype)}&${query.toString()}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) return 0;
  const json = await res.json();
  return json.message || 0;
}

export const drainageAssetApi = {
  list: (params?: Parameters<typeof frappeList>[1]) => {
    const p = params || {};
    p.filters = p.filters || [];
    if (Array.isArray(p.filters)) {
      p.filters.push(['infrastructure_type', '=', 'DRAINAGE']);
    } else {
      p.filters['infrastructure_type'] = 'DRAINAGE';
    }
    return frappeList<any>('Underground Asset', p);
  },
  get: (name: string) => frappeGet<any>('Underground Asset', name),
  create: (data: Partial<any>) => frappeCreate<any>('Underground Asset', { ...data, infrastructure_type: 'DRAINAGE' }),
  update: (name: string, data: Partial<any>) => frappeUpdate<any>('Underground Asset', name, data),
  delete: (name: string) => frappeDelete('Underground Asset', name),
};

export const drainageDirectoryApi = {
  list: async (): Promise<Array<{ id: string; name: string }>> => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_directories`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    if (!res.ok) throw new Error(`Failed to list drainage directories: ${res.statusText}`);
    const data = await res.json();
    return (data.message?.data || []).map((item: any) => ({
      id: item.id,
      name: item.name || item.id,
    }));
  },
};

export const catchmentZoneApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<CatchmentZone>('Catchment Zone', params),
  get: (name: string) => frappeGet<CatchmentZone>('Catchment Zone', name),
  create: (data: Partial<CatchmentZone>) => frappeCreate<CatchmentZone>('Catchment Zone', data),
  update: (name: string, data: Partial<CatchmentZone>) =>
    frappeUpdate<CatchmentZone>('Catchment Zone', name, data),
  delete: (name: string) => frappeDelete('Catchment Zone', name),
};

export const drainageSubzoneApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<DrainageSubzone>('Drainage Subzone', params),
  get: (name: string) => frappeGet<DrainageSubzone>('Drainage Subzone', name),
  create: (data: Partial<DrainageSubzone>) =>
    frappeCreate<DrainageSubzone>('Drainage Subzone', data),
  update: (name: string, data: Partial<DrainageSubzone>) =>
    frappeUpdate<DrainageSubzone>('Drainage Subzone', name, data),
  delete: (name: string) => frappeDelete('Drainage Subzone', name),
};

export const drainageAssetSpecApi = {
  list: (params?: Parameters<typeof frappeList>[1]) => {
    const p = params || {};
    p.filters = p.filters || [];
    if (Array.isArray(p.filters)) {
      p.filters.push(['infrastructure_type', '=', 'DRAINAGE']);
    } else {
      p.filters['infrastructure_type'] = 'DRAINAGE';
    }
    return frappeList<any>('Underground Asset Spec', p);
  },
  get: (name: string) => frappeGet<any>('Underground Asset Spec', name),
  create: (data: Partial<any>) => frappeCreate<any>('Underground Asset Spec', { ...data, infrastructure_type: 'DRAINAGE' }),
  update: (name: string, data: Partial<any>) => frappeUpdate<any>('Underground Asset Spec', name, data),
  delete: (name: string) => frappeDelete('Underground Asset Spec', name),
};

export const undergroundInspectionApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<UndergroundInspection>('Underground Inspection', params),
  get: (name: string) => frappeGet<UndergroundInspection>('Underground Inspection', name),
  create: (data: Partial<UndergroundInspection>) => frappeCreate<UndergroundInspection>('Underground Inspection', data),
  update: (name: string, data: Partial<UndergroundInspection>) => frappeUpdate<UndergroundInspection>('Underground Inspection', name, data),
  delete: (name: string) => frappeDelete('Underground Inspection', name),
};

export const undergroundIncidentApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<UndergroundIncident>('Underground Incident', params),
  get: (name: string) => frappeGet<UndergroundIncident>('Underground Incident', name),
  create: (data: Partial<UndergroundIncident>) => frappeCreate<UndergroundIncident>('Underground Incident', data),
  update: (name: string, data: Partial<UndergroundIncident>) => frappeUpdate<UndergroundIncident>('Underground Incident', name, data),
  delete: (name: string) => frappeDelete('Underground Incident', name),
};

/** Work Order được tạo trực tiếp từ Sự cố/Phiếu kiểm tra (source_incident/
 * source_inspection) — thay cho undergroundPlanApi trước đây (đã bỏ Plan). */
export const workOrderSourceApi = {
  /** Toàn bộ Work Order gắn với 1 Sự cố/Phiếu kiểm tra nguồn. */
  getWorkOrdersForSource: async (
    sourceType: 'incident' | 'inspection',
    sourceName: string
  ): Promise<Array<{
    name: string; work_order_code?: string; work_type?: string; status?: string;
    assigned_unit?: string; assigned_person?: string; expected_end_date?: string;
  }>> => {
    const res = await fetch(
      `${FRAPPE_PROXY}/method/appgeo.underground_infrastructure.doctype.underground_work_order.underground_work_order.get_work_orders_for_source?source_type=${encodeURIComponent(sourceType)}&source_name=${encodeURIComponent(sourceName)}`,
      { method: 'GET', headers: getHeaders() }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to get work orders for source: ${errText}`);
    }
    const json = await res.json();
    return json.message || [];
  },
  /** Cho biết mỗi tài sản của Sự cố/Phiếu kiểm tra đang được Work Order nào/ai phụ trách. */
  getAssignmentOverview: async (
    sourceType: 'incident' | 'inspection',
    sourceName: string
  ): Promise<{
    assignments: Record<
      string,
      { work_order: string; work_order_code?: string; assigned_person?: string; assigned_unit?: string; status?: string }
    >;
  }> => {
    const res = await fetch(
      `${FRAPPE_PROXY}/method/appgeo.underground_infrastructure.api.my_tasks.get_source_assignment_overview?source_type=${encodeURIComponent(sourceType)}&source_name=${encodeURIComponent(sourceName)}`,
      { method: 'GET', headers: getHeaders() }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to get source assignment overview: ${errText}`);
    }
    const json = await res.json();
    return json.message;
  },
};

export interface WorkOrderAssignmentGroup {
  assigned_person?: string;
  assigned_unit?: string;
  asset_names: string[];
  planned_action?: string;
  priority_level?: string;
  expected_end_date?: string;
}

export const undergroundWorkOrderApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<UndergroundWorkOrder>('Underground Work Order', params),
  get: (name: string) => frappeGet<UndergroundWorkOrder>('Underground Work Order', name),
  create: (data: Partial<UndergroundWorkOrder>) => frappeCreate<UndergroundWorkOrder>('Underground Work Order', data),
  update: (name: string, data: Partial<UndergroundWorkOrder>) => frappeUpdate<UndergroundWorkOrder>('Underground Work Order', name, data),
  delete: (name: string) => frappeDelete('Underground Work Order', name),
  /** Tạo trực tiếp 1 hoặc nhiều Work Order từ 1 Sự cố/Phiếu kiểm tra — mỗi nhóm
   * phân công (assignments) tạo ra 1 WO riêng, cho phép giao nhiều người cùng lúc. */
  createFromSource: async (
    sourceType: 'incident' | 'inspection',
    sourceName: string,
    assignments: WorkOrderAssignmentGroup[]
  ): Promise<{ ok: boolean; work_orders: string[] }> => {
    const res = await fetch(
      `${FRAPPE_PROXY}/method/appgeo.underground_infrastructure.doctype.underground_work_order.underground_work_order.create_work_orders_from_source`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          source_type: sourceType,
          source_name: sourceName,
          assignments: JSON.stringify(assignments),
        }),
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to create work orders: ${errText}`);
    }
    const json = await res.json();
    return json.message;
  },
};

export const drainageWorkLogApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<DrainageWorkLog>('Drainage Work Log', params),
  get: (name: string) => frappeGet<DrainageWorkLog>('Drainage Work Log', name),
  create: (data: Partial<DrainageWorkLog>) => frappeCreate<DrainageWorkLog>('Drainage Work Log', data),
  update: (name: string, data: Partial<DrainageWorkLog>) => frappeUpdate<DrainageWorkLog>('Drainage Work Log', name, data),
  delete: (name: string) => frappeDelete('Drainage Work Log', name),
};

export const drainageAcceptanceApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<DrainageAcceptance>('Drainage Acceptance', params),
  get: (name: string) => frappeGet<DrainageAcceptance>('Drainage Acceptance', name),
  create: (data: Partial<DrainageAcceptance>) => frappeCreate<DrainageAcceptance>('Drainage Acceptance', data),
  update: (name: string, data: Partial<DrainageAcceptance>) => frappeUpdate<DrainageAcceptance>('Drainage Acceptance', name, data),
  delete: (name: string) => frappeDelete('Drainage Acceptance', name),
};

export const floodEventApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<FloodEvent>('Flood Event', params),
  get: (name: string) => frappeGet<FloodEvent>('Flood Event', name),
  create: (data: Partial<FloodEvent>) => frappeCreate<FloodEvent>('Flood Event', data),
  update: (name: string, data: Partial<FloodEvent>) => frappeUpdate<FloodEvent>('Flood Event', name, data),
  delete: (name: string) => frappeDelete('Flood Event', name),
};

export const pumpOperationLogApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<PumpOperationLog>('Drainage Pump Operation Log', params),
  get: (name: string) => frappeGet<PumpOperationLog>('Drainage Pump Operation Log', name),
  create: (data: Partial<PumpOperationLog>) =>
    frappeCreate<PumpOperationLog>('Drainage Pump Operation Log', data),
  update: (name: string, data: Partial<PumpOperationLog>) =>
    frappeUpdate<PumpOperationLog>('Drainage Pump Operation Log', name, data),
  delete: (name: string) => frappeDelete('Drainage Pump Operation Log', name),
};

export const drainageGisApi = {
  getSchema: async (idDirectory: string) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_schema_metadata?id_directory=${idDirectory}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    // Backend trả {"success": bool, "data": {"listProperties": [...]}} là `message`.
    return data?.message?.data ?? { listProperties: [] };
  },

  getAssets: async (filters: {
    id_directories?: string[];
    id_project?: string;
    id_area?: string;
    skip?: number;
    count?: number;
    search?: string;
  }) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_drainage_assets`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filters),
      }
    );
    const data = await res.json();
    return data?.message;
  },

  getAsset: async (gisId: string) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_drainage_asset?gis_id=${gisId}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  createAsset: async (payload: any) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.create_drainage_asset`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    return data?.message;
  },

  updateAsset: async (payload: any) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.update_drainage_asset`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );
    const data = await res.json();
    return data?.message;
  },

  deleteAsset: async (gisId: string) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.delete_drainage_asset`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ gis_id: gisId }),
      }
    );
    const data = await res.json();
    return data?.message;
  },
};

export const drainageDashboardApi = {
  getOverview: async () => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_overview`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  getAlerts: async () => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_alerts`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  getCharts: async () => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_charts`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  getFloodRiskSummary: async () => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_flood_risk_summary`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  getQuickTables: async () => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_quick_tables`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },
};

export const drainageCategoryApi = {
  list: (doctype: string, params?: Parameters<typeof frappeList>[1]) =>
    frappeList<{ name: string; [key: string]: any }>(doctype, params),
  get: (doctype: string, name: string) =>
    frappeGet<{ name: string; [key: string]: any }>(doctype, name),
  create: (doctype: string, data: Record<string, any>) =>
    frappeCreate<{ name: string; [key: string]: any }>(doctype, data),
  update: (doctype: string, name: string, data: Record<string, any>) =>
    frappeUpdate<{ name: string; [key: string]: any }>(doctype, name, data),
  delete: (doctype: string, name: string) => frappeDelete(doctype, name),
};

export interface DrainageWebSettings {
  system_name?: string;
  site_subtitle?: string;
  site_title?: string;
  logo?: string;
  ward_name?: string;
  main_tagline?: string;
  system_description?: string;
  default_map_lat?: number;
  default_map_lng?: number;
  default_map_zoom?: number;
}

export const drainageWebSettingsApi = {
  get: () => frappeGet<DrainageWebSettings & { name: string }>('Drainage Web Settings', 'Drainage Web Settings'),
  update: (data: Partial<DrainageWebSettings>) =>
    frappeUpdate<DrainageWebSettings & { name: string }>('Drainage Web Settings', 'Drainage Web Settings', data),
  /** Cấu hình công khai (logo, tên hệ thống, vị trí bản đồ mặc định) — gọi được khi chưa đăng nhập. */
  getPublic: async (): Promise<DrainageWebSettings> => {
    const res = await fetch(
      `${BASE_PATH}/api/auth/public-settings`,
      { method: 'GET', headers: { Accept: 'application/json' }, cache: 'no-store' }
    );
    const data = await res.json();
    return data?.message || {};
  },
};

export { frappeCount as drainageFrappeCount };

export const drainageConditionStyleApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<DrainageConditionStyle>('Drainage Condition Style', params),
  get: (name: string) => frappeGet<DrainageConditionStyle>('Drainage Condition Style', name),
  create: (data: Partial<DrainageConditionStyle>) =>
    frappeCreate<DrainageConditionStyle>('Drainage Condition Style', data),
  update: (name: string, data: Partial<DrainageConditionStyle>) =>
    frappeUpdate<DrainageConditionStyle>('Drainage Condition Style', name, data),
  delete: (name: string) => frappeDelete('Drainage Condition Style', name),
};

export const drainageMapStyleApi = {
  getConfig: async (): Promise<{
    condition_styles: DrainageConditionStyle[];
    default_styles: Record<string, any>;
  }> => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.map_style.get_map_style_config`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  getAssets: async (params: {
    id_directories?: string[];
    area?: string;
    catchment_zone?: string;
    subzone?: string;
  }): Promise<DrainageMapAsset[]> => {
    const query = new URLSearchParams();
    if (params.id_directories?.length)
      query.set('id_directories', JSON.stringify(params.id_directories));
    if (params.area) query.set('area', params.area);
    if (params.catchment_zone) query.set('catchment_zone', params.catchment_zone);
    if (params.subzone) query.set('subzone', params.subzone);
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.map_style.get_drainage_map_assets?${query.toString()}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message ?? [];
  },
};
