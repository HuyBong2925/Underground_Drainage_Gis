import type {
  AppGeoProject,
  CreateAppGeoProjectPayload,
  UpdateAppGeoProjectPayload,
} from '../types/appgeoProject';
import type { FrappeListResponse, FrappeDocResponse } from '@/models/frappe-response';

const PROXY_BASE = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';
const DOCTYPE = 'AppGeo Project';

interface ListParams {
  fields?: string[];
  filters?: Record<string, unknown>;
  order_by?: string;
  limit_page_length?: number;
  limit_start?: number;
}

async function list(params?: ListParams): Promise<AppGeoProject[]> {
  const query = new URLSearchParams();
  if (params?.fields) query.set('fields', JSON.stringify(params.fields));
  if (params?.filters) {
    const frappeFilters = Object.entries(params.filters).map(([key, value]) =>
      Array.isArray(value) ? [key, ...value] : [key, '=', value]
    );
    query.set('filters', JSON.stringify(frappeFilters));
  }
  if (params?.order_by) query.set('order_by', params.order_by);
  if (params?.limit_page_length !== undefined)
    query.set('limit_page_length', String(params.limit_page_length));
  if (params?.limit_start !== undefined)
    query.set('limit_start', String(params.limit_start));

  const url = `${PROXY_BASE}/resource/${encodeURIComponent(DOCTYPE)}?${query.toString()}`;
  const res = await fetch(url);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to list ${DOCTYPE}: ${res.status} ${errText}`);
  }
  const json: FrappeListResponse<AppGeoProject> = await res.json();
  return json.data;
}

async function get(name: string): Promise<AppGeoProject> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(DOCTYPE)}/${encodeURIComponent(name)}`;
  const res = await fetch(url);
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to get ${DOCTYPE}/${name}: ${res.status} ${errText}`);
  }
  const json: FrappeDocResponse<AppGeoProject> = await res.json();
  return json.data;
}

async function create(data: CreateAppGeoProjectPayload): Promise<AppGeoProject> {
  const cleaned = Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== '' && v !== null && v !== undefined)
  );
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(DOCTYPE)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cleaned),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create ${DOCTYPE}: ${res.status} ${errText}`);
  }
  const json: FrappeDocResponse<AppGeoProject> = await res.json();
  return json.data;
}

async function update(name: string, data: UpdateAppGeoProjectPayload): Promise<AppGeoProject> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(DOCTYPE)}/${encodeURIComponent(name)}`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to update ${DOCTYPE}/${name}: ${res.status} ${errText}`);
  }
  const json: FrappeDocResponse<AppGeoProject> = await res.json();
  return json.data;
}

async function remove(name: string): Promise<void> {
  const url = `${PROXY_BASE}/resource/${encodeURIComponent(DOCTYPE)}/${encodeURIComponent(name)}`;
  const res = await fetch(url, { method: 'DELETE' });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to delete ${DOCTYPE}/${name}: ${res.status} ${errText}`);
  }
}

async function getUsers(search?: string): Promise<{ name: string; full_name: string; email: string }[]> {
  const query = new URLSearchParams();
  query.set('fields', JSON.stringify(['name', 'full_name', 'email']));
  query.set('filters', JSON.stringify([['enabled', '=', 1]]));
  query.set('order_by', 'full_name asc');
  query.set('limit_page_length', '50');

  const url = `${PROXY_BASE}/resource/User?${query.toString()}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const json: FrappeListResponse<{ name: string; full_name: string; email: string }> = await res.json();
  const users = json.data;

  if (search && search.trim()) {
    const lower = search.toLowerCase();
    return users.filter(
      (u) =>
        (u.full_name || '').toLowerCase().includes(lower) ||
        (u.name || '').toLowerCase().includes(lower)
    );
  }
  return users;
}

export const appgeoProjectApi = {
  list,
  get,
  create,
  update,
  delete: remove,
  getUsers,
};
