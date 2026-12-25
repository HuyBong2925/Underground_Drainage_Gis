// ========================
// Green Tree Management - Frappe API Service
// ========================
import type {
  GreenTreeSpecies,
  Area,
  Unit,
  Route,
  GreenTreeAsset,
  GreenTreeInspection,
  GreenTreePlan,
  GreenTreeWorkOrder,
  GreenTreeWorkLog,
  GreenTreeAcceptance,
  GreenTreeIncident,
  Attachment,
  FrappeListResponse,
  FrappeDocResponse,
} from '@/models/greenTree';

// Dùng proxy nội bộ /api/frappe/* để forward session cookie (frappe_sid)
// thay vì gọi thẳng Frappe với API key/secret cứng
const FRAPPE_PROXY = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';

// DocType chỉ có System Manager permission → phải dùng dedicated API endpoint
const CATEGORY_DOCTYPES = new Set([
  'Tree Group',
  'Inspection Type',
  'Incident Type',
  'Incident Level',
  'Incident Source',
  'Priority Level',
  'Plan Type',
  'Work Action Type',
  'Tree Part Condition',
  'Acceptance Result',
  'Leaning Status',
  'Area',
  'Unit',
  'Route',
  'Area Type',
  'Planning Area',
  'Green Tree Species',
]);

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

// --- Generic Frappe CRUD ---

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
    limit_page_length?: number;
    limit_start?: number;
  }
): Promise<T[]> {
  // Category DocType chỉ có System Manager permission → dùng dedicated endpoint
  if (CATEGORY_DOCTYPES.has(doctype)) {
    return fraappeCategoryList<T>(doctype, params);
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
  if (params?.limit_page_length !== undefined)
    query.set('limit_page_length', String(params.limit_page_length));
  if (params?.limit_start !== undefined)
    query.set('limit_start', String(params.limit_start));

  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}?${query.toString()}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: FrappeListResponse<T> = await res.json();
  return json.data;
}

/**
 * Gọi endpoint chuyên biệt cho category DocType (ignore_permissions=True trên Frappe).
 * URL: /api/frappe/method/appgeo.tree_management.api.categories.get_category_list
 */
async function fraappeCategoryList1<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any> | any[][];
    order_by?: string;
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
  if (params?.limit_page_length !== undefined)
    query.set('limit_page_length', String(params.limit_page_length));
  const res = await fetch(
    `${FRAPPE_PROXY}/method/appgeo.tree_management.api.categories.get_category_list?${query.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json'
       },
    }
  );
  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: { message: T[] } = await res.json();
  return json.message;
}

async function fraappeCategoryList<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any> | any[][];
    order_by?: string;
    limit_page_length?: number;
  }
): Promise<T[]> {
  const query = new URLSearchParams();

  query.set('doctype', doctype);

  if (params?.fields) {
    query.set('fields', JSON.stringify(params.fields));
  }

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

  if (params?.order_by) {
    query.set('order_by', params.order_by);
  }

  if (params?.limit_page_length !== undefined) {
    query.set('limit_page_length', String(params.limit_page_length));
  }

  const url = `${FRAPPE_PROXY}/method/appgeo.tree_management.api.categories.get_category_list?${query.toString()}`;

  console.log('Frappe category URL:', url);

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      // Không set Content-Type khi GET
      // Authorization: `Bearer ${token}`, // nếu cần
    },
  });

  if (!res.ok) {
    const errorText = await res.text();
    console.error('Frappe category error:', errorText);
    throw new Error(`Failed to list ${doctype}: ${res.status} ${res.statusText}`);
  }

  const json: { message: T[] } = await res.json();

  return json.message;
}

async function frappeCreate<T>(doctype: string, data: Partial<T>): Promise<T> {
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}`,
    {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }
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
    {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    }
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
  filters?: Record<string, any>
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

/**
 * Merge app_name vào filters để chỉ lấy dữ liệu của app hiện tại.
 * Hỗ trợ cả Record<string, any> và any[][] filter format.
 */
function withAppNameFilter(
  params?: Parameters<typeof frappeList>[1]
): Parameters<typeof frappeList>[1] {
  const appName = process.env.NEXT_PUBLIC_APP_NAME;
  if (!appName) return params;
  const filters = params?.filters;
  if (Array.isArray(filters)) {
    // any[][] format: [['field', '=', 'value'], ...]
    return { ...params, filters: [...filters, ['app_name', '=', appName]] };
  }
  // Record<string, any> format hoặc undefined
  return { ...params, filters: { ...filters, app_name: appName } };
}

// --- Species ---
export const speciesApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeSpecies>('Green Tree Species', params),
  get: (name: string) => frappeGet<GreenTreeSpecies>('Green Tree Species', name),
  create: (data: Partial<GreenTreeSpecies>) => frappeCreate<GreenTreeSpecies>('Green Tree Species', data),
  update: (name: string, data: Partial<GreenTreeSpecies>) => frappeUpdate<GreenTreeSpecies>('Green Tree Species', name, data),
  delete: (name: string) => frappeDelete('Green Tree Species', name),
};

// --- Area ---
export const areaApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<Area>('Area', withAppNameFilter(params)),
  get: (name: string) => frappeGet<Area>('Area', name),
  create: (data: Partial<Area>) => frappeCreate<Area>('Area', data),
  update: (name: string, data: Partial<Area>) => frappeUpdate<Area>('Area', name, data),
  delete: (name: string) => frappeDelete('Area', name),
};

// --- Unit ---
export const unitApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<Unit>('Unit', withAppNameFilter(params)),
  get: (name: string) => frappeGet<Unit>('Unit', name),
  create: (data: Partial<Unit>) => frappeCreate<Unit>('Unit', data),
  update: (name: string, data: Partial<Unit>) => frappeUpdate<Unit>('Unit', name, data),
  delete: (name: string) => frappeDelete('Unit', name),
};

// --- User ---
export const userApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<{ name: string; full_name: string; enabled?: number }>('User', params),
};

// --- Route ---
export const routeApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<Route>('Route', params),
  get: (name: string) => frappeGet<Route>('Route', name),
  create: (data: Partial<Route>) => frappeCreate<Route>('Route', data),
  update: (name: string, data: Partial<Route>) => frappeUpdate<Route>('Route', name, data),
  delete: (name: string) => frappeDelete('Route', name),
};

// --- Green Tree Asset ---
export const treeAssetApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeAsset>('Green Tree Asset', params),
  get: (name: string) => frappeGet<GreenTreeAsset>('Green Tree Asset', name),
  create: (data: Partial<GreenTreeAsset>) => frappeCreate<GreenTreeAsset>('Green Tree Asset', data),
  update: (name: string, data: Partial<GreenTreeAsset>) => frappeUpdate<GreenTreeAsset>('Green Tree Asset', name, data),
  delete: (name: string) => frappeDelete('Green Tree Asset', name),
};

// --- Green Tree Inspection ---
export const inspectionApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeInspection>('Green Tree Inspection', params),
  get: (name: string) => frappeGet<GreenTreeInspection>('Green Tree Inspection', name),
  create: (data: Partial<GreenTreeInspection>) => frappeCreate<GreenTreeInspection>('Green Tree Inspection', data),
  update: (name: string, data: Partial<GreenTreeInspection>) => frappeUpdate<GreenTreeInspection>('Green Tree Inspection', name, data),
  delete: (name: string) => frappeDelete('Green Tree Inspection', name),
};

// --- Green Tree Plan ---
export const planApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreePlan>('Green Tree Plan', params),
  get: (name: string) => frappeGet<GreenTreePlan>('Green Tree Plan', name),
  create: (data: Partial<GreenTreePlan>) => frappeCreate<GreenTreePlan>('Green Tree Plan', data),
  update: (name: string, data: Partial<GreenTreePlan>) => frappeUpdate<GreenTreePlan>('Green Tree Plan', name, data),
  delete: (name: string) => frappeDelete('Green Tree Plan', name),
  approve: async (name: string): Promise<{ success: boolean; plan_status: string }> => {
    const res = await fetch(
      `${FRAPPE_PROXY}/method/appgeo.tree_management.doctype.green_tree_plan.green_tree_plan.approve_plan`,
      {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ plan_name: name }),
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Failed to approve plan: ${errText}`);
    }
    const json = await res.json();
    return json.message;
  },
};

// --- Green Tree Work Order ---
export const workOrderApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeWorkOrder>('Green Tree Work Order', params),
  get: (name: string) => frappeGet<GreenTreeWorkOrder>('Green Tree Work Order', name),
  create: (data: Partial<GreenTreeWorkOrder>) => frappeCreate<GreenTreeWorkOrder>('Green Tree Work Order', data),
  update: (name: string, data: Partial<GreenTreeWorkOrder>) => frappeUpdate<GreenTreeWorkOrder>('Green Tree Work Order', name, data),
  delete: (name: string) => frappeDelete('Green Tree Work Order', name),
};

// --- Green Tree Work Log ---
export const workLogApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeWorkLog>('Green Tree Work Log', params),
  get: (name: string) => frappeGet<GreenTreeWorkLog>('Green Tree Work Log', name),
  create: (data: Partial<GreenTreeWorkLog>) => frappeCreate<GreenTreeWorkLog>('Green Tree Work Log', data),
  update: (name: string, data: Partial<GreenTreeWorkLog>) => frappeUpdate<GreenTreeWorkLog>('Green Tree Work Log', name, data),
  delete: (name: string) => frappeDelete('Green Tree Work Log', name),
};

// --- Green Tree Acceptance ---
export const acceptanceApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeAcceptance>('Green Tree Acceptance', params),
  get: (name: string) => frappeGet<GreenTreeAcceptance>('Green Tree Acceptance', name),
  create: (data: Partial<GreenTreeAcceptance>) => frappeCreate<GreenTreeAcceptance>('Green Tree Acceptance', data),
  update: (name: string, data: Partial<GreenTreeAcceptance>) => frappeUpdate<GreenTreeAcceptance>('Green Tree Acceptance', name, data),
  delete: (name: string) => frappeDelete('Green Tree Acceptance', name),
};

// --- Green Tree Incident ---
export const incidentApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<GreenTreeIncident>('Green Tree Incident', params),
  get: (name: string) => frappeGet<GreenTreeIncident>('Green Tree Incident', name),
  create: (data: Partial<GreenTreeIncident>) => frappeCreate<GreenTreeIncident>('Green Tree Incident', data),
  update: (name: string, data: Partial<GreenTreeIncident>) => frappeUpdate<GreenTreeIncident>('Green Tree Incident', name, data),
  delete: (name: string) => frappeDelete('Green Tree Incident', name),
};

// --- Attachment ---
export const attachmentApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<Attachment>('Attachment', params),
  get: (name: string) => frappeGet<Attachment>('Attachment', name),
  create: (data: Partial<Attachment>) => frappeCreate<Attachment>('Attachment', data),
  delete: (name: string) => frappeDelete('Attachment', name),
  listBySource: (sourceDoctype: string, sourceName: string) =>
    frappeList<Attachment>('Attachment', {
      filters: { source_doctype: sourceDoctype, source_name: sourceName },
      order_by: 'sort_order asc',
    }),
};

// --- Tree Mapping ---
export const treeMappingApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<any>('Tree Mapping', params),
  get: (name: string) => frappeGet<any>('Tree Mapping', name),
  getByTreeId: async (treeId: string) => {
    const list = await frappeList<any>('Tree Mapping', {
      filters: { tree_id: treeId },
    });
    return list.length > 0 ? list[0] : null;
  }
};

// --- Category Doctypes (generic CRUD for all simple lookup tables) ---
export const categoryApi = {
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

// --- Project Change Request ---
export const projectChangeApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<any>('Project Change Request', params),
  get: (name: string) => frappeGet<any>('Project Change Request', name),
  update: (name: string, data: any) =>
    frappeUpdate<any>('Project Change Request', name, data),
  delete: (name: string) => frappeDelete('Project Change Request', name),
};

// --- Project Draft ---
export const projectDraftApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<any>('Project Draft', params),
  get: (name: string) => frappeGet<any>('Project Draft', name),
  create: (data: any) => frappeCreate<any>('Project Draft', data),
  update: (name: string, data: any) =>
    frappeUpdate<any>('Project Draft', name, data),
  delete: (name: string) => frappeDelete('Project Draft', name),
};

// Export generic helper
export { frappeCount };
