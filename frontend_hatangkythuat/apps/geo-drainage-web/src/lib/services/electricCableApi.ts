import type {
  FrappeListResponse,
  FrappeDocResponse,
} from '@/models/frappe-response';

const FRAPPE_PROXY = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';
const PROXY_MODULE = 'appgeo.underground_infrastructure.api.electric_cable_proxy';
const INFRA_TYPE = 'ELECTRIC_CABLE';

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
  if (!res.ok) throw new Error(`Failed to get ${doctype}/${name}: ${res.statusText}`);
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
  const query = new URLSearchParams();
  if (params?.fields) query.set('fields', JSON.stringify(params.fields));
  if (params?.filters) {
    const frappeFilters = Array.isArray(params.filters)
      ? (params.filters as any[][])
      : Object.entries(params.filters).map(([key, value]) =>
          Array.isArray(value) ? [key, ...value] : [key, '=', value]
        );
    query.set('filters', JSON.stringify(frappeFilters));
  }
  if (params?.order_by) query.set('order_by', params.order_by);
  if (params?.limit_page_length !== undefined || params?.limit !== undefined)
    query.set('limit_page_length', String(params.limit_page_length ?? params.limit));
  if (params?.limit_start !== undefined) query.set('limit_start', String(params.limit_start));

  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}?${query.toString()}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: FrappeListResponse<T> = await res.json();
  return json.data;
}

async function frappeCreate<T>(doctype: string, data: Partial<T>): Promise<T> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}`,
    { method: 'POST', headers: getHeaders(), body: JSON.stringify(data) }
  );
  if (!res.ok) throw new Error(`Failed to create ${doctype}: ${await res.text()}`);
  const json: FrappeDocResponse<T> = await res.json();
  return json.data;
}

async function frappeUpdate<T>(doctype: string, name: string, data: Partial<T>): Promise<T> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`,
    { method: 'PUT', headers: getHeaders(), body: JSON.stringify(data) }
  );
  if (!res.ok) throw new Error(`Failed to update ${doctype}/${name}: ${await res.text()}`);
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

export const electricCableAssetApi = {
  list: (params?: Parameters<typeof frappeList>[1]) => {
    const p = params || {};
    p.filters = p.filters || [];
    if (Array.isArray(p.filters)) {
      p.filters.push(['infrastructure_type', '=', INFRA_TYPE]);
    } else {
      p.filters['infrastructure_type'] = INFRA_TYPE;
    }
    return frappeList<any>('Underground Asset', p);
  },
  get: (name: string) => frappeGet<any>('Underground Asset', name),
  create: (data: Partial<any>) => frappeCreate<any>('Underground Asset', { ...data, infrastructure_type: INFRA_TYPE }),
  update: (name: string, data: Partial<any>) => frappeUpdate<any>('Underground Asset', name, data),
  delete: (name: string) => frappeDelete('Underground Asset', name),
};

export const electricCableAssetSpecApi = {
  list: (params?: Parameters<typeof frappeList>[1]) => {
    const p = params || {};
    p.filters = p.filters || [];
    if (Array.isArray(p.filters)) {
      p.filters.push(['infrastructure_type', '=', INFRA_TYPE]);
    } else {
      p.filters['infrastructure_type'] = INFRA_TYPE;
    }
    return frappeList<any>('Underground Asset Spec', p);
  },
  get: (name: string) => frappeGet<any>('Underground Asset Spec', name),
  create: (data: Partial<any>) => frappeCreate<any>('Underground Asset Spec', { ...data, infrastructure_type: INFRA_TYPE }),
  update: (name: string, data: Partial<any>) => frappeUpdate<any>('Underground Asset Spec', name, data),
  delete: (name: string) => frappeDelete('Underground Asset Spec', name),
};

export const electricCableGisApi = {
  getSchema: async (idDirectory: string) => {
    const baseFields = [
      { name: 'projectId', type: 'string', label: 'Dự án', required: false },
      { name: 'roadId', type: 'string', label: 'Tuyến đường', required: false },
      { name: 'area_code', type: 'string', label: 'Khu vực', required: false },
      { name: 'idDirectory', type: 'string', label: 'Lớp cáp điện ngầm', required: true },
    ];
    if (!idDirectory) return { fields: baseFields };
    try {
      const res = await fetch(
        `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.get_schema_metadata?id_directory=${idDirectory}`,
        { method: 'GET', headers: { Accept: 'application/json' } }
      );
      const data = await res.json();
      const storeSchemaTemplate = data?.message?.data?.listProperties;
      if (storeSchemaTemplate) {
        localStorage.setItem(`electric_cable_schema_${idDirectory}`, JSON.stringify(storeSchemaTemplate));
      }
      const cleanData = (storeSchemaTemplate || []).map((item: any) => ({
        name: item.codeProperties ?? null,
        type: item.typeProperties ?? null,
        required: item.isRequest ? true : false,
        label: item.nameProperties ?? item.codeProperties,
        codeProperties: item.codeProperties ?? null,
      }));
      return { fields: [...baseFields, ...cleanData] };
    } catch (error) {
      console.error('Failed to fetch electric cable schema metadata:', error);
      return { fields: baseFields };
    }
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
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.get_electric_cable_assets`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(filters) }
    );
    const data = await res.json();
    return data?.message;
  },

  getAsset: async (gisId: string) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.get_electric_cable_asset?gis_id=${gisId}`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    const storeData = data.message?.data;
    if (storeData) {
      localStorage.setItem(`electric_cable_asset_${gisId}`, JSON.stringify(storeData));
    }
    const baseFields = [
      { name: 'projectId', type: 'string', label: 'Dự án', required: false, value: storeData?.projectId ?? storeData?.project_id ?? null },
      { name: 'roadId', type: 'string', label: 'Tuyến đường', required: false, value: storeData?.roadId ?? storeData?.road_id ?? null },
      { name: 'area_code', type: 'string', label: 'Khu vực', required: false, value: storeData?.area_code ?? storeData?.areaCode ?? null },
      { name: 'idDirectory', type: 'string', label: 'Lớp cáp điện ngầm', required: true, value: storeData?.idDirectory ?? storeData?.id_directory ?? null },
      { name: 'spec_id', type: 'string', label: 'Thông số kỹ thuật', required: false, value: storeData?.spec_id ?? storeData?.specId ?? null },
      { name: 'management_units_id', type: 'string', label: 'Đơn vị quản lý', required: false, value: storeData?.management_units_id ?? null },
      { name: 'execution_units_id', type: 'string', label: 'Đơn vị vận hành', required: false, value: storeData?.execution_units_id ?? null },
    ];
    const cleanData = (storeData?.listProperties || []).map((item: any) => ({
      name: item.codeProperties ?? null,
      type: item.typeProperties ?? null,
      required: item.isRequest ? true : false,
      label: item.nameProperties ?? item.codeProperties,
      value: item.defaultValue ?? item.defalutValue ?? null,
    }));
    return {
      fields: [...baseFields, ...cleanData],
      geometry: storeData?.geometry,
      object3D: storeData?.object3D ?? null,
      model3d_properties: storeData?.model3d_properties,
      model3d_url: storeData?.model3d_url,
      spec_id: storeData?.spec_id ?? null,
      spec_properties: storeData?.spec_properties ?? null,
      map_style: {
        default_2d: storeData?.spec_properties?.default_2d || null,
        line_color: storeData?.spec_properties?.line_color || null,
        line_width: storeData?.spec_properties?.line_width || null,
        polygon_fill_color: storeData?.spec_properties?.polygon_fill_color || null,
        polygon_stroke_color: storeData?.spec_properties?.polygon_stroke_color || null,
        polygon_fill_opacity: storeData?.spec_properties?.polygon_fill_opacity ?? null,
      },
    };
  },

  createAsset: async (payload: any) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.create_electric_cable_asset`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
    );
    const data = await res.json();
    return data?.message;
  },

  updateAsset: async (payload: any) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.update_electric_cable_asset`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
    );
    const data = await res.json();
    return data?.message;
  },

  deleteAsset: async (gisId: string) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.delete_electric_cable_asset?gis_id=${gisId}`,
      { method: 'DELETE', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  deleteAsset3DOnly: async (gisId: string) => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.delete_electric_cable_asset?gis_id=${gisId}&delete_3d_only=1`,
      { method: 'DELETE', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return data?.message;
  },

  syncAllModels: async () => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.sync_all_3d_models`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' } }
    );
    return res.json();
  },

  getDirectories: async (): Promise<Array<{ id: string; name: string }>> => {
    const res = await fetch(
      `${BASE_PATH}/api/frappe/method/${PROXY_MODULE}.get_directories`,
      { method: 'GET', headers: { Accept: 'application/json' } }
    );
    const data = await res.json();
    return (data.message?.data || []).map((item: any) => ({ id: item.id, name: item.name || item.id }));
  },
};
