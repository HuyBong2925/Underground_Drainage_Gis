// ========================
// Streetlight Management - Frappe API Service
// ========================
import type {
  StreetlightType,
  Area,
  Unit,
  Route,
  StreetlightMapping,
  StreetlightInspection,
  StreetlightPlan,
  StreetlightWorkOrder,
  StreetlightWorkLog,
  StreetlightAcceptance,
  StreetlightIncident,
  Attachment,
  FrappeListResponse,
  FrappeDocResponse,
} from '@/models/index';

// Dùng proxy nội bộ /api/frappe/* để forward session cookie (frappe_sid)
// thay vì gọi thẳng Frappe với API key/secret cứng
const FRAPPE_PROXY = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';

// DocType chỉ có System Manager permission → phải dùng dedicated API endpoint
const CATEGORY_DOCTYPES = new Set([
  // Light-suffix aliases (các DocType dạng "*Light" — được alias sang Streetlight* trong CATEGORY_DOCTYPE_ALIASES)
  'Inspection Type Light',
  'Incident Type Light',
  'Incident Source Light',
  'Plan Type Light',
  'Work Action Type Light',
  // Streetlight DocTypes (có đủ data)
  'Streetlight Incident Source',
  'Streetlight Incident Type',
  'Streetlight Inspection Type',
  'Streetlight Electrical Status',
  'Streetlight Pole Condition',
  'Streetlight Wiring Condition',
  'Streetlight Plan Type',
  'Streetlight Work Action Type',
  // Level/Result DocTypes — frontend dùng tên "*Light" nhưng alias sang DocType thật
  'Incident Level Light',
  'Priority Level Light',
  'Safety Level Light',
  'Acceptance Result Light',
  // Generic lookup (alias sang Streetlight trong CATEGORY_DOCTYPE_ALIASES)
  'Inspection Type',
  'Work Action Type',
  'Safety Level',
  // DocType thật (backend) — alias từ "*Light"
  'Incident Level',
  'Priority Level',
  'Acceptance Result',
  // Master data
  'Area',
  'Unit',
  'Route',
  'Streetlight Mapping',
]);

const CATEGORY_DOCTYPE_ALIASES: Record<string, string> = {
  // Light → Streetlight aliases (các DocType dạng "*Light" là legacy từ geo-tree-web,
  // trong geo-lights-web dùng "Streetlight *" có đủ data)
  'Inspection Type Light':   'Streetlight Inspection Type',
  'Incident Type Light':     'Streetlight Incident Type',
  'Incident Source Light':   'Streetlight Incident Source',
  'Plan Type Light':         'Streetlight Plan Type',
  'Work Action Type Light':  'Streetlight Work Action Type',
  // Level/Result lookups: "*Light" alias → DocType thật trong Frappe
  'Incident Level Light':    'Incident Level',
  'Priority Level Light':    'Priority Level',
  'Safety Level Light':      'Safety Level',
  'Acceptance Result Light': 'Acceptance Result',
  // Generic aliases (no prefix) — map sang Streetlight versions
  'Inspection Type':         'Streetlight Inspection Type',
  'Work Action Type':        'Streetlight Work Action Type',
  // Streetlight Mapping (DocType cây cũ) → Streetlight Asset (DocType đèn thật)
  'Streetlight Mapping':     'Streetlight Asset',
};

const FIELD_ALIASES: Record<string, Record<string, string>> = {
  'Streetlight Type': {
    species_code: 'type_code',
    species_name: 'type_name',
  },
  'Streetlight Asset': {
    external_streetlight_id: 'external_light_id',
  },
  'Streetlight Incident': {
    incident_datetime: 'incident_date',
    incident_level: 'severity',
  },
  'Streetlight Inspection': {
    tree_mappings: 'inspection_lights',
  },
  'Streetlight Plan': {
    plan_status: 'status',
    budget: 'total_budget',
    total_tree_count: 'plan_lights',
  },
  'Streetlight Work Log': {
    log_datetime: 'log_date',
  },
};

const UNSUPPORTED_FIELDS: Record<string, Set<string>> = {
  'Streetlight Inspection': new Set([
    'tree_mapping',
  ]),
  'Streetlight Incident': new Set(['tree_mapping', 'tree_mappings']),
  'Streetlight Plan': new Set(['priority_level', 'completed_tree_count']),
  'Streetlight Work Log': new Set(['action_type', 'execution_team']),
  'Streetlight Acceptance': new Set(['close_work_order']),
  'Streetlight Asset': new Set(['light_number', 'tree_id', 'name1']),
};

// Maps legacy field values (seeded before Select options were standardized) to current Frappe values.
const FIELD_VALUE_NORMALIZERS: Record<string, Record<string, Record<string, string>>> = {
  'Streetlight Work Order': {
    status: {
      'Accepted': 'Assigned',
      'Failed': 'Closed',
    },
    work_type: {
      'Replace Lamp': 'Replace',
      'Replace Pole': 'Replace',
      'Electrical Check': 'Inspect',
      'Emergency Treatment': 'Repair',
      'Remove': 'Decommission',
      'Urgent Replacement': 'Replace',
    },
  },
  'Streetlight Plan': {
    plan_type: {
      'Post-Incident Treatment': 'Repair & Replacement',
    },
  },
  'Streetlight Work Order Light': {
    planned_action: {
      'Replace Lamp': 'Replace',
      'Replace Pole': 'Replace',
      'Electrical Check': 'Inspect',
      'Repair Wiring': 'Repair',
      'Repair Pole': 'Repair',
      'Full Replacement': 'Replace',
      'Install New': 'Repair',
      'Remove': 'Repair',
      'Emergency Treatment': 'Repair',
    },
  },
};

const CHILD_TABLE_ALIASES: Record<string, Record<string, { table: string; rowField: string }>> = {
  'Streetlight Inspection': {
    tree_mappings: { table: 'inspection_lights', rowField: 'streetlight_asset' },
  },
  'Streetlight Incident': {
    tree_mappings: { table: 'incident_lights', rowField: 'streetlight_asset' },
  },
  'Streetlight Plan': {
    tree_mappings: { table: 'plan_lights', rowField: 'streetlight_asset' },
    plan_items: { table: 'plan_lights', rowField: 'streetlight_asset' },
  },
  'Streetlight Work Order': {
    work_order_trees: { table: 'work_order_lights', rowField: 'streetlight_asset' },
    tree_mappings: { table: 'work_order_lights', rowField: 'streetlight_asset' },
  },
};

const STREETLIGHT_PLAN_STATUSES = [
  'Draft',
  'Pending Approval',
  'Approved',
  'In Progress',
  'Completed',
  'Cancelled',
] as const;

const STREETLIGHT_PLAN_STATUS_BY_KEY = STREETLIGHT_PLAN_STATUSES.reduce<Record<string, string>>(
  (acc, status) => {
    acc[status.toLowerCase()] = status;
    return acc;
  },
  {}
);

function normalizeStreetlightPlanStatus(value: any): any {
  if (typeof value !== 'string') return value;
  return STREETLIGHT_PLAN_STATUS_BY_KEY[value.trim().toLowerCase()] || value;
}

function normalizeField(doctype: string, field: string): string | null {
  if (UNSUPPORTED_FIELDS[doctype]?.has(field)) return null;
  return FIELD_ALIASES[doctype]?.[field] || field;
}

function normalizeFields(doctype: string, fields?: string[]): string[] | undefined {
  if (!fields) return fields;
  const normalized = fields
    .map(field => normalizeField(doctype, field))
    .filter((field): field is string => Boolean(field));

  return Array.from(new Set(normalized));
}

function normalizeFilters(
  doctype: string,
  filters?: Record<string, any> | any[][]
): Record<string, any> | any[][] | undefined {
  if (!filters) return filters;

  if (Array.isArray(filters)) {
    return filters
      .map(filter => {
        const [field, ...rest] = filter;
        const normalizedField = typeof field === 'string' ? normalizeField(doctype, field) : field;
        return normalizedField ? [normalizedField, ...rest] : null;
      })
      .filter((filter): filter is any[] => Boolean(filter));
  }

  return Object.entries(filters).reduce<Record<string, any>>((acc, [field, value]) => {
    const normalizedField = normalizeField(doctype, field);
    if (normalizedField) acc[normalizedField] = value;
    return acc;
  }, {});
}

function normalizeOrderBy(doctype: string, orderBy?: string): string | undefined {
  if (!orderBy) return orderBy;
  const [field, ...rest] = orderBy.trim().split(/\s+/);
  const normalizedField = normalizeField(doctype, field);
  if (!normalizedField) return undefined;
  return [normalizedField, ...rest].join(' ');
}

function normalizeListParams<T extends Parameters<typeof frappeList>[1]>(
  doctype: string,
  params?: T
): T {
  if (!params) return params as T;
  return {
    ...params,
    fields: normalizeFields(doctype, params.fields),
    filters: normalizeFilters(doctype, params.filters),
    order_by: normalizeOrderBy(doctype, params.order_by),
  } as T;
}

function normalizeFieldValue(doctype: string, field: string, value: any): any {
  if (typeof value !== 'string') return value;
  return FIELD_VALUE_NORMALIZERS[doctype]?.[field]?.[value] ?? value;
}

function normalizeWriteData(doctype: string, data: Record<string, any>): Record<string, any> {
  const aliases = FIELD_ALIASES[doctype] || {};
  const unsupported = UNSUPPORTED_FIELDS[doctype] || new Set<string>();
  const childAliases = CHILD_TABLE_ALIASES[doctype] || {};
  const normalized: Record<string, any> = {};

  Object.entries(data).forEach(([field, value]) => {
    const childAlias = childAliases[field];
    if (childAlias && Array.isArray(value)) {
      normalized[childAlias.table] = value.map(row => {
        // Resolve giá trị thực cho rowField (streetlight_asset)
        const resolvedValue = row[childAlias.rowField] || row.streetlight_mapping || row.tree_mapping || row.name;
        // Bỏ các key alias cũ để Frappe không nhận field không tồn tại
        const { streetlight_mapping: _sm, tree_mapping: _tm, ...rest } = row;
        return {
          ...rest,
          [childAlias.rowField]: resolvedValue,
          ...(row.planned_action != null && {
            planned_action: normalizeFieldValue('Streetlight Work Order Light', 'planned_action', row.planned_action),
          }),
        };
      });
      return;
    }

    if (unsupported.has(field)) return;
    const normalizedField = aliases[field] || field;
    let normalizedValue = normalizeFieldValue(doctype, field, value);
    if (doctype === 'Streetlight Plan' && normalizedField === 'status') {
      normalizedValue = normalizeStreetlightPlanStatus(normalizedValue);
    }
    normalized[normalizedField] = normalizedValue;
  });

  return normalized;
}

function adaptStreetlightDoc<T>(doctype: string, doc: T): T {
  if (!doc || typeof doc !== 'object') return doc;
  const item = doc as Record<string, any>;

  if (doctype === 'Streetlight Type') {
    item.species_code = item.species_code ?? item.type_code;
    item.species_name = item.species_name ?? item.type_name;
    item.lighting_category = item.lighting_category ?? item.lamp_type;
  }

  if (doctype === 'Streetlight Mapping') {
    item.light_code = item.light_code ?? item.light_code;
    item.light_name = item.light_name ?? item.light_name;
    item.light_number = item.light_number ?? item.light_number;
    item.light_status = item.light_status ?? item.light_status;
    item.external_streetlight_id = item.external_streetlight_id ?? item.external_light_id;
  }

  if (doctype === 'Streetlight Incident') {
    item.incident_datetime = item.incident_datetime ?? item.incident_date;
    item.incident_level = item.incident_level ?? item.severity;
    item.tree_mappings = item.tree_mappings ?? item.incident_lights;
  }

  if (doctype === 'Streetlight Inspection') {
    item.tree_mappings = item.tree_mappings ?? item.inspection_lights;
    // Flatten dot-notation user fields (support both '.' and '_' delimiters from Frappe)
    item.first_name = item.first_name ?? item['inspector_name.first_name'] ?? item['inspector_name_first_name'];
    item.middle_name = item.middle_name ?? item['inspector_name.middle_name'] ?? item['inspector_name_middle_name'];
    item.last_name = item.last_name ?? item['inspector_name.last_name'] ?? item['inspector_name_last_name'];
    item.full_name = item.full_name ?? item['inspector_name.full_name'] ?? item['inspector_name_full_name'];
  }

  if (doctype === 'Streetlight Plan') {
    item.status = normalizeStreetlightPlanStatus(item.status);
    item.plan_status = normalizeStreetlightPlanStatus(item.plan_status ?? item.status);
    item.budget = item.budget ?? item.total_budget;
    item.tree_mappings = item.tree_mappings ?? item.plan_lights;
    item.total_tree_count = item.total_tree_count ?? item.plan_lights?.length ?? 0;
    item.completed_tree_count = item.completed_tree_count ?? 0;
  }

  if (doctype === 'Streetlight Work Order') {
    item.work_order_trees = item.work_order_trees ?? item.work_order_lights;
    // Flatten dot-notation user fields (support both '.' and '_' delimiters from Frappe)
    item.first_name = item.first_name ?? item['assigned_person.first_name'] ?? item['assigned_person_first_name'];
    item.middle_name = item.middle_name ?? item['assigned_person.middle_name'] ?? item['assigned_person_middle_name'];
    item.last_name = item.last_name ?? item['assigned_person.last_name'] ?? item['assigned_person_last_name'];
    item.full_name = item.full_name ?? item['assigned_person.full_name'] ?? item['assigned_person_full_name'];
  }

  if (doctype === 'Streetlight Work Log') {
    item.log_datetime = item.log_datetime ?? item.log_date;
    // Flatten dot-notation user fields (support both '.' and '_' delimiters from Frappe)
    item.first_name = item.first_name ?? item['executor_name.first_name'] ?? item['executor_name_first_name'];
    item.middle_name = item.middle_name ?? item['executor_name.middle_name'] ?? item['executor_name_middle_name'];
    item.last_name = item.last_name ?? item['executor_name.last_name'] ?? item['executor_name_last_name'];
    item.full_name = item.full_name ?? item['executor_name.full_name'] ?? item['executor_name_full_name'];
  }

  return item as T;
}

function adaptStreetlightDocs<T>(doctype: string, docs: T[]): T[] {
  return docs.map(doc => adaptStreetlightDoc(doctype, doc));
}

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function getFrappeErrorMessage(res: Response): Promise<string> {
  const text = await res.text();

  if (!text) return res.statusText || `HTTP ${res.status}`;

  try {
    const json = JSON.parse(text);
    const messages = json._server_messages
      ? JSON.parse(json._server_messages)
          .map((message: string) => JSON.parse(message).message)
          .filter(Boolean)
      : [];

    return (
      messages.join('\n') ||
      json.message ||
      json.exception ||
      json.exc_type ||
      text
    );
  } catch {
    return text;
  }
}

// --- Generic Frappe CRUD ---

async function frappeGet<T>(doctype: string, name: string): Promise<T> {
  const targetDoctype = CATEGORY_DOCTYPE_ALIASES[doctype] || doctype;
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(targetDoctype)}/${encodeURIComponent(name)}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) throw new Error(`Failed to get ${doctype}/${name}: ${res.statusText}`);
  const json: FrappeDocResponse<T> = await res.json();
  return adaptStreetlightDoc(doctype, json.data);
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
  params = normalizeListParams(doctype, params);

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

  const targetDoctype = CATEGORY_DOCTYPE_ALIASES[doctype] || doctype;
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(targetDoctype)}?${query.toString()}`,
    { method: 'GET', headers: getHeaders() }
  );
  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: FrappeListResponse<T> = await res.json();
  return adaptStreetlightDocs(doctype, json.data);
}

/**
 * Gọi endpoint chuyên biệt cho category DocType (ignore_permissions=True trên Frappe).
 * URL: /api/frappe/method/appgeo.streetlight_management.api.categories.get_category_list
 */
async function fraappeCategoryList1<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any> | any[][];
    order_by?: string;
    limit_page_length?: number;
    limit_start?: number;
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
  if (params?.limit_start !== undefined)
    query.set('limit_start', String(params.limit_start));
  const res = await fetch(
    `${FRAPPE_PROXY}/method/appgeo.streetlight_management.api.categories.get_category_list?${query.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json'
       },
    }
  );
  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: { message: T[] } = await res.json();
  return adaptStreetlightDocs(doctype, json.message);
}

async function fraappeCategoryList<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any> | any[][];
    or_filters?: any[][];
    order_by?: string;
    limit_page_length?: number;
    limit_start?: number;
  }
): Promise<T[]> {
  const query = new URLSearchParams();
  const targetDoctype = CATEGORY_DOCTYPE_ALIASES[doctype] || doctype;

  // Normalize fields/filters/order_by dùng targetDoctype (DocType thật trong Frappe)
  const normalizedFields = normalizeFields(targetDoctype, params?.fields);
  const normalizedOrderBy = normalizeOrderBy(targetDoctype, params?.order_by);

  query.set('doctype', targetDoctype);

  if (normalizedFields) {
    query.set('fields', JSON.stringify(normalizedFields));
  }

  // Tự động tách ['or', <subfilter>] khỏi `filters` thành `or_filters` —
  // Frappe yêu cầu OR clause phải qua kwarg riêng, không nhúng vào filters.
  const extractedOr: any[][] = [];
  const rawFilters = normalizeFilters(targetDoctype, params?.filters);
  if (rawFilters) {
    let frappeFilters: any[][];

    if (Array.isArray(rawFilters)) {
      frappeFilters = rawFilters.filter(f => {
        if (Array.isArray(f) && f.length >= 2 && typeof f[0] === 'string' && f[0].toLowerCase() === 'or') {
          if (Array.isArray(f[1])) extractedOr.push(f[1]);
          return false;
        }
        return true;
      });
    } else {
      frappeFilters = Object.entries(rawFilters).map(([key, value]) =>
        Array.isArray(value) ? [key, ...value] : [key, '=', value]
      );
    }

    if (frappeFilters.length) {
      query.set('filters', JSON.stringify(frappeFilters));
    }
  }

  const allOrFilters = [...extractedOr, ...(params?.or_filters || [])];
  if (allOrFilters.length) {
    query.set('or_filters', JSON.stringify(allOrFilters));
  }

  if (normalizedOrderBy) {
    query.set('order_by', normalizedOrderBy);
  }

  if (params?.limit_page_length !== undefined) {
    query.set('limit_page_length', String(params.limit_page_length));
  }

  if (params?.limit_start !== undefined) {
    query.set('limit_start', String(params.limit_start));
  }

  const url = `${FRAPPE_PROXY}/method/appgeo.streetlight_management.api.categories.get_category_list?${query.toString()}`;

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

  return adaptStreetlightDocs(doctype, json.message);
}

async function frappeCreate<T>(doctype: string, data: Partial<T>): Promise<T> {
  const targetDoctype = CATEGORY_DOCTYPE_ALIASES[doctype] || doctype;
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(targetDoctype)}`,
    {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(normalizeWriteData(doctype, data as Record<string, any>)),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create ${doctype}: ${errText}`);
  }
  const json: FrappeDocResponse<T> = await res.json();
  return adaptStreetlightDoc(doctype, json.data);
}

async function frappeUpdate<T>(doctype: string, name: string, data: Partial<T>): Promise<T> {
  const targetDoctype = CATEGORY_DOCTYPE_ALIASES[doctype] || doctype;
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(targetDoctype)}/${encodeURIComponent(name)}`,
    {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(normalizeWriteData(doctype, data as Record<string, any>)),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update ${doctype}/${name}: ${errText}`);
  }
  const json: FrappeDocResponse<T> = await res.json();
  return adaptStreetlightDoc(doctype, json.data);
}

async function frappeDelete(doctype: string, name: string): Promise<void> {
  const targetDoctype = CATEGORY_DOCTYPE_ALIASES[doctype] || doctype;
  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(targetDoctype)}/${encodeURIComponent(name)}`,
    { method: 'DELETE', headers: getHeaders() }
  );
  if (!res.ok) {
    const message = await getFrappeErrorMessage(res);
    throw new Error(`Failed to delete ${doctype}/${name}: ${message}`);
  }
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
    frappeList<StreetlightType>('Streetlight Type', params),
  get: (name: string) => frappeGet<StreetlightType>('Streetlight Type', name),
  create: (data: Partial<StreetlightType>) => frappeCreate<StreetlightType>('Streetlight Type', data),
  update: (name: string, data: Partial<StreetlightType>) => frappeUpdate<StreetlightType>('Streetlight Type', name, data),
  delete: (name: string) => frappeDelete('Streetlight Type', name),
};

// Alias
export const typeApi = speciesApi;

// --- Area ---
export const areaApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<Area>('Area', withAppNameFilter(params)),
  get: (name: string) => frappeGet<Area>('Area', name),
  create: (data: Partial<Area>) => frappeCreate<Area>('Area', data),
  update: (name: string, data: Partial<Area>) => frappeUpdate<Area>('Area', name, data),
  delete: (name: string) => frappeUpdate<Area>('Area', name, { is_active: false } as Partial<Area>),
};

// --- Unit ---
export const unitApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<Unit>('Unit', withAppNameFilter(params)),
  // listOpen: bỏ qua DocPerm bằng endpoint get_category_list — dùng cho dropdown
  // trong các form mà mọi user authenticated đều phải nhìn thấy danh sách đơn vị.
  listOpen: (params?: Parameters<typeof fraappeCategoryList>[1]) =>
    fraappeCategoryList<Unit>('Unit', params),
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

// --- Streetlight Mapping ---
export const treeAssetApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightMapping>('Streetlight Mapping', params),
  listOpen: (params?: Parameters<typeof fraappeCategoryList>[1]) =>
    fraappeCategoryList<StreetlightMapping>('Streetlight Mapping', params),
  get: (name: string) => frappeGet<StreetlightMapping>('Streetlight Mapping', name),
  resolveByCodeOrName: async (value: string) => {
    const id = String(value || '').trim();
    if (!id) return null;

    const matches = await fraappeCategoryList<StreetlightMapping>('Streetlight Mapping', {
      limit_page_length: 1,
      filters: [
        ['or', ['name', '=', id]],
        ['or', ['light_code', '=', id]],
        ['or', ['light_name', '=', id]],
      ],
      fields: ['name', 'light_code', 'light_name'],
    });

    return matches[0] || null;
  },
  create: (data: Partial<StreetlightMapping>) => frappeCreate<StreetlightMapping>('Streetlight Mapping', data),
  update: (name: string, data: Partial<StreetlightMapping>) => frappeUpdate<StreetlightMapping>('Streetlight Mapping', name, data),
  delete: (name: string) => frappeDelete('Streetlight Mapping', name),
};

// --- Streetlight Inspection ---
export const inspectionApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightInspection>('Streetlight Inspection', params),
  get: (name: string) => frappeGet<StreetlightInspection>('Streetlight Inspection', name),
  create: (data: Partial<StreetlightInspection>) => frappeCreate<StreetlightInspection>('Streetlight Inspection', data),
  update: (name: string, data: Partial<StreetlightInspection>) => frappeUpdate<StreetlightInspection>('Streetlight Inspection', name, data),
  delete: (name: string) => frappeDelete('Streetlight Inspection', name),
};

// --- Streetlight Plan ---
export const planApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightPlan>('Streetlight Plan', params),
  get: (name: string) => frappeGet<StreetlightPlan>('Streetlight Plan', name),
  create: (data: Partial<StreetlightPlan>) => frappeCreate<StreetlightPlan>('Streetlight Plan', data),
  update: (name: string, data: Partial<StreetlightPlan>) => frappeUpdate<StreetlightPlan>('Streetlight Plan', name, data),
  delete: (name: string) => frappeDelete('Streetlight Plan', name),
  approve: async (name: string): Promise<{ success: boolean; status: string }> => {
    const res = await fetch(
      `${FRAPPE_PROXY}/method/appgeo.streetlight_management.doctype.streetlight_plan.streetlight_plan.approve_plan`,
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

// --- Streetlight Work Order ---
async function updateWorkOrderViaMethod(name: string, data: Partial<StreetlightWorkOrder>): Promise<StreetlightWorkOrder> {
  const res = await fetch(
    `${FRAPPE_PROXY}/method/appgeo.streetlight_management.api.my_tasks.update_work_order`,
    {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({
        name,
        payload: normalizeWriteData('Streetlight Work Order', data as Record<string, any>),
      }),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update Streetlight Work Order/${name}: ${errText}`);
  }
  const json: { message?: StreetlightWorkOrder } = await res.json();
  return adaptStreetlightDoc('Streetlight Work Order', json.message as any) as StreetlightWorkOrder;
}

export const workOrderApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightWorkOrder>('Streetlight Work Order', params),
  get: (name: string) => frappeGet<StreetlightWorkOrder>('Streetlight Work Order', name),
  create: (data: Partial<StreetlightWorkOrder>) => frappeCreate<StreetlightWorkOrder>('Streetlight Work Order', data),
  // Dùng whitelist method để cho phép assigned user / issuer update WO của họ
  // mà không cần DocPerm write trên Streetlight Work Order.
  update: (name: string, data: Partial<StreetlightWorkOrder>) => updateWorkOrderViaMethod(name, data),
  delete: (name: string) => frappeDelete('Streetlight Work Order', name),
};

// --- Streetlight Work Log ---
export const workLogApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightWorkLog>('Streetlight Work Log', params),
  get: (name: string) => frappeGet<StreetlightWorkLog>('Streetlight Work Log', name),
  create: (data: Partial<StreetlightWorkLog>) => frappeCreate<StreetlightWorkLog>('Streetlight Work Log', data),
  update: (name: string, data: Partial<StreetlightWorkLog>) => frappeUpdate<StreetlightWorkLog>('Streetlight Work Log', name, data),
  delete: (name: string) => frappeDelete('Streetlight Work Log', name),
};

// --- Streetlight Acceptance ---
export const acceptanceApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightAcceptance>('Streetlight Acceptance', params),
  get: (name: string) => frappeGet<StreetlightAcceptance>('Streetlight Acceptance', name),
  create: (data: Partial<StreetlightAcceptance>) => frappeCreate<StreetlightAcceptance>('Streetlight Acceptance', data),
  update: (name: string, data: Partial<StreetlightAcceptance>) => frappeUpdate<StreetlightAcceptance>('Streetlight Acceptance', name, data),
  delete: (name: string) => frappeDelete('Streetlight Acceptance', name),
};

// --- Streetlight Incident ---
export const incidentApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<StreetlightIncident>('Streetlight Incident', params),
  get: (name: string) => frappeGet<StreetlightIncident>('Streetlight Incident', name),
  create: (data: Partial<StreetlightIncident>) => frappeCreate<StreetlightIncident>('Streetlight Incident', data),
  update: (name: string, data: Partial<StreetlightIncident>) => frappeUpdate<StreetlightIncident>('Streetlight Incident', name, data),
  delete: (name: string) => frappeDelete('Streetlight Incident', name),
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

// --- Streetlight Mapping ---
export const treeMappingApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<any>('Streetlight Mapping', params),
  // listOpen: dùng cho form báo cáo sự cố — mọi user (kể cả không có DocPerm
  // read trên Streetlight Mapping) đều phải search và chọn được đèn.
  listOpen: (params?: Parameters<typeof fraappeCategoryList>[1]) =>
    fraappeCategoryList<any>('Streetlight Mapping', params),
  get: (name: string) => frappeGet<any>('Streetlight Mapping', name),
  getByTreeId: async (treeId: string) => {
    const list = await frappeList<any>('Streetlight Mapping', {
      filters: { light_code: treeId },
      fields: ['name', 'light_code', 'light_name'],
    });
    return list.length > 0 ? list[0] : null;
  }
};

// --- Category Doctypes (generic CRUD for all simple lookup tables) ---
export const categoryApi = {
  // List dùng endpoint get_category_list (ignore_permissions=True) — tất cả
  // user authenticated đều thấy toàn bộ item dropdown, không bị chặn bởi DocPerm.
  list: (doctype: string, params?: Parameters<typeof fraappeCategoryList>[1]) =>
    fraappeCategoryList<{ name: string; [key: string]: any }>(doctype, params),
  get: (doctype: string, name: string) =>
    frappeGet<{ name: string; [key: string]: any }>(doctype, name),
  create: (doctype: string, data: Record<string, any>) =>
    frappeCreate<{ name: string; [key: string]: any }>(doctype, data),
  update: (doctype: string, name: string, data: Record<string, any>) =>
    frappeUpdate<{ name: string; [key: string]: any }>(doctype, name, data),
  rename: async (doctype: string, oldName: string, newName: string) => {
    const response = await fetch(
      `${FRAPPE_PROXY}/method/appgeo.streetlight_management.api.categories.rename_category`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doctype, old_name: oldName, new_name: newName }),
      }
    );
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Không thể đổi tên danh mục: ${response.status} ${errorText}`);
    }
    const payload = await response.json();
    return payload.message ?? payload.data ?? payload;
  },
  delete: (doctype: string, name: string) => frappeDelete(doctype, name),
};

// --- Project Change Request ---
export const projectChangeApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<any>('Project Change Request Light', params),
  get: (name: string) => frappeGet<any>('Project Change Request Light', name),
  update: (name: string, data: any) =>
    frappeUpdate<any>('Project Change Request Light', name, data),
  delete: (name: string) => frappeDelete('Project Change Request Light', name),
};

// --- Project Draft ---
export const projectDraftApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<any>('Project Draft Light', params),
  get: (name: string) => frappeGet<any>('Project Draft Light', name),
  create: (data: any) => frappeCreate<any>('Project Draft Light', data),
  update: (name: string, data: any) =>
    frappeUpdate<any>('Project Draft Light', name, data),
  delete: (name: string) => frappeDelete('Project Draft Light', name),
};

// Export generic helper
export { frappeCount };
