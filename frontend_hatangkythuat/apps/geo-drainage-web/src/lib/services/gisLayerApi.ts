import type { GISLayer, GISLayerProperty } from '@/models/gis-layer';
import type { InfrastructureTypeCode } from '@/lib/services/undergroundApi';

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';
const METHOD_BASE = `${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.gis_layer`;

function getHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

async function callMethod<T>(method: string, body: Record<string, any>): Promise<T> {
  const res = await fetch(`${METHOD_BASE}.${method}`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`${method} failed: ${res.status} ${errText}`);
  }
  const json = await res.json();
  return json.message as T;
}

export const gisLayerApi = {
  list: (infrastructureType: InfrastructureTypeCode) =>
    callMethod<{ success: boolean; data: GISLayer[] }>('list_layers_admin', {
      infrastructure_type: infrastructureType,
    }),

  get: (name: string) =>
    callMethod<{ success: boolean; data: GISLayer }>('get_layer_admin', { name }),

  create: (payload: {
    infrastructure_type: InfrastructureTypeCode;
    asset_subtype: string;
    display_name_vi?: string;
    gis_directory_id?: string;
    layer_properties?: GISLayerProperty[];
  }) =>
    callMethod<{ success: boolean; data: GISLayer }>('create_layer_admin', {
      ...payload,
      layer_properties: JSON.stringify(payload.layer_properties || []),
    }),

  update: (payload: {
    name: string;
    display_name_vi?: string;
    is_active?: 0 | 1;
    layer_properties?: GISLayerProperty[];
  }) =>
    callMethod<{ success: boolean; data: GISLayer }>('update_layer_admin', {
      ...payload,
      layer_properties:
        payload.layer_properties !== undefined ? JSON.stringify(payload.layer_properties) : undefined,
    }),

  delete: (name: string) =>
    callMethod<{ success: boolean }>('delete_layer_admin', { name }),
};
