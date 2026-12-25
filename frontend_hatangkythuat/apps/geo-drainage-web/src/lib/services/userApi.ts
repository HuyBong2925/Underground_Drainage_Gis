// File: src/lib/services/userApi.ts

import type { User, FrappeListResponse, FrappeDocResponse } from '@/models/user';

// Dùng proxy nội bộ /api/frappe/* để forward session cookie (frappe_sid)
const FRAPPE_PROXY = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function frappeList<T>(
  doctype: string,
  params?: {
    fields?: string[];
    filters?: Record<string, any>;
    order_by?: string;
    limit_page_length?: number;
    limit_start?: number;
  }
): Promise<T[]> {
  const query = new URLSearchParams();
  if (params?.fields) query.set('fields', JSON.stringify(params.fields));
  if (params?.filters) {
    const frappeFilters = Object.entries(params.filters).map(([key, value]) =>
      Array.isArray(value) ? [key, ...value] : [key, '=', value]
    );
    query.set('filters', JSON.stringify(frappeFilters));
  }
  if (params?.order_by) query.set('order_by', params.order_by);
  if (params?.limit_page_length !== undefined) query.set('limit_page_length', String(params.limit_page_length));
  if (params?.limit_start !== undefined) query.set('limit_start', String(params.limit_start));

  const res = await fetch(
    `${FRAPPE_PROXY}/resource/${encodeURIComponent(doctype)}?${query.toString()}`,
    { method: 'GET', headers: getHeaders() }
  );

  if (!res.ok) throw new Error(`Failed to list ${doctype}: ${res.statusText}`);
  const json: FrappeListResponse<T> = await res.json();
  return json.data;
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

export const userApi = {
  list: (params?: Parameters<typeof frappeList>[1]) =>
    frappeList<User>('User', params),
  get: (name: string) => frappeGet<User>('User', name),
};