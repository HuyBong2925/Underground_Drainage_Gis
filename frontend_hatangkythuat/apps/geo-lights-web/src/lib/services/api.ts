import { get } from 'http';
import * as mockApi from './mockApi';
import { de } from 'zod/v4/locales';
import { it } from 'vitest';

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

function firstValue(...values: any[]) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value;
    }
  }
  return null;
}

function getNestedValue(source: any, keys: string[]) {
  const sources = [
    source,
    source?.properties,
    source?.propertiesGeojson,
  ];

  for (const item of sources) {
    if (!item || typeof item !== 'object') continue;
    for (const key of keys) {
      const value = item[key];
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        return value;
      }
    }
  }

  const propertyRows = [
    ...(Array.isArray(source?.listProperties) ? source.listProperties : []),
    ...(Array.isArray(source?.properties?.listProperties) ? source.properties.listProperties : []),
  ];
  const normalizedKeys = keys.map(key => key.toLowerCase());

  for (const row of propertyRows) {
    const rowKeys = [
      String(row?.codeProperties ?? '').toLowerCase(),
      String(row?.nameProperties ?? '').toLowerCase(),
      String(row?.name ?? '').toLowerCase(),
      String(row?.label ?? '').toLowerCase(),
    ];
    if (rowKeys.some(key => normalizedKeys.includes(key))) {
      const value = row?.defalutValue ?? row?.defaultValue ?? row?.value;
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        return value;
      }
    }
  }

  return null;
}

// Real API fetches would go here or point to Frappe endpoints.
const realApi = {
  getSchema: async (idDirectory: string) => {
    // 1. Define baseFields first
    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false },
      { name: "area_code", type: "string", label: "Khu vực", required: false },
      { name: "idDirectory", type: "string", label: "Lớp đèn đường", required: true }
    ];

    // 2. If no directory is selected, return ONLY the base fields immediately
    if (!idDirectory) {
      return { fields: baseFields };
    }

    // 3. Otherwise, fetch the dynamic fields from the backend
    try {
      const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.get_schema_metadata?idDirectory=${idDirectory}`, {
        method: "GET",
        headers: {
        }
    });
      const data = await res.json();

      const storeSchemaTemplate = data?.message?.data?.listProperties

      if (storeSchemaTemplate) {
        localStorage.setItem(`schema_${idDirectory}`, JSON.stringify(storeSchemaTemplate));
      }

      // Add a safety fallback `|| []` in case the backend returns empty/null data
      const cleanData = (storeSchemaTemplate || []).map((item: any) => {
        return {
          name: item.codeProperties ? item.codeProperties : null,
          type: item.typeProperties ? item.typeProperties : null,
          required: item.isRequest ? true : false,
          label: item.nameProperties ? item.nameProperties : item.codeProperties,
          codeProperties: item.codeProperties ? item.codeProperties : null,
        }
      });

      return { fields: [...baseFields, ...cleanData] };
    } catch (error) {
      console.error("Failed to fetch schema metadata:", error);
      // Fallback to base fields if the API crashes
      return { fields: baseFields };
    }
  },
  getTrees: async (filters: any) => {
    // Some backend endpoints expect `limit_page_length` (Frappe convention)
    // when requesting all records. If caller passes `limit: 0` we translate
    // it to `limit_page_length: 0` to request unlimited rows.
    const bodyPayload: any = { ...filters };
    if (bodyPayload.limit === 0) {
      bodyPayload.limit_page_length = 0;
      // keep limit for backward compatibility but also include the Frappe convention
    }

    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.get_streetlights`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload)
    });

    const data = await res.json();

    const rawList: any[] = data?.message?.data ?? [];
    const cleanData = rawList.map((item: any) => {
      const lightCode = firstValue(
        getNestedValue(item, ['light_code', 'tree_code', 'asset_code', 'ma_den', 'MADEN', 'DCS']),
        item.nameObject
      );
      const projectId = getNestedValue(item, ['projectId', 'project_id', 'project', 'project_name', 'projectId']);
      const roadId = getNestedValue(item, ['roadId', 'road_id', 'route', 'route_id', 'street_route', 'street', 'road']);
      const areaCode = getNestedValue(item, ['area_code', 'area', 'lighting_area', 'zone', 'khu_vuc', 'ward']);
      return {
        id: item.id,
        projectId,
        project_name: getNestedValue(item, ['project_name', 'projectName', 'gis_project']),
        roadId,
        route_name: getNestedValue(item, ['route_name', 'road_name', 'street_name', 'streetRouteName']),
        area_code: areaCode,
        area_name: getNestedValue(item, ['area_name', 'zone_name', 'ward_name', 'khu_vuc_name']),
        idDirectory: item.idDirectory ?? null,
        geometry: item.geometry ?? null,
        properties: item.properties ?? null,
        nameObject: firstValue(lightCode, item.light_name, item.nameObject, item.name, item.id),
        object3D: item.model3d_properties ?? null,
        propertiesGeojson: item.propertiesGeojson ?? null,
        has3DModel: item.model3dId ? true : false,
        model3d_url: item.model3d_url,
        // Species enrichment for 2D/3D rendering
        light_code: lightCode,
        light_name: item.light_name ?? null,
        tree_code: lightCode,
        treeMappingName: item.treeMappingName ?? item.streetlightMappingName ?? null,
        species_name: item.light_type_name ?? item.species_name ?? item.light_type ?? null,
        species_default_2d: item.species_default_2d ?? null,
        species_default_model_3d_url: item.species_default_model_3d_url ?? null,
        species_default_3d_properties: item.species_default_3d_properties ?? null,
        image_2d_url: item.image_2d_url ?? null,
        raw: item,
      }
    });

    return { data: cleanData, total: data?.message?.total ?? 0 };
  },
  getTrees_v1: async (filters: any) => {
    // API v1 endpoint - parse streetlight result JSON
    // Support Frappe `limit_page_length` convention when caller uses `limit: 0`
    const bodyPayload1: any = { ...filters };
    if (bodyPayload1.limit === 0) {
      bodyPayload1.limit_page_length = 0;
    }

    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.get_streetlights`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload1)
    });

    const data = await res.json();
    const rawRows = data.message?.data ?? data.message?.result?.lstResult ?? data.message?.result ?? [];

    const SPECIES_CODES = new Set(['LOAICOT','LOAICAY','LOAIDEN','LOAIDENDUONG','SPECIESID']);
    const extractGisTypeName = (item: any): string | null => {
      const sources: any[] = [
        ...(item.listProperties ?? []),
        ...((item.properties as any)?.listProperties ?? []),
      ];
      for (const p of sources) {
        if (SPECIES_CODES.has((p?.codeProperties ?? '').toUpperCase()) && p?.defalutValue) {
          return p.defalutValue as string;
        }
      }
      return null;
    };

    const cleanData = (Array.isArray(rawRows) ? rawRows : []).map((item: any) => {
      return {
        id: item.id,
        projectId: item.projectId ?? null,
        roadId: item.roadId ?? null,
        area_code: item.area_code ?? null,
        idDirectory: item.idDirectory ?? null,
        geometry: item.geometry ?? null,
        properties: item.properties ?? null,
        nameObject: item.nameObject ?? null,
        object3D: item.model3d_properties ?? item.object3D ?? null,
        propertiesGeojson: item.propertiesGeojson ?? null,
        has3DModel: item.model3dId ? true : false,
        model3d_url: item.model3d_url,
        // Species enrichment for 2D/3D rendering
        tree_code: item.light_code ?? item.tree_code ?? null,
        treeMappingName: item.treeMappingName ?? item.streetlightMappingName ?? null,
        species_name: item.light_type_name ?? item.species_name ?? item.light_type ?? null,
        species_default_2d: item.species_default_2d ?? null,
        species_default_model_3d_url: item.species_default_model_3d_url ?? null,
        species_default_3d_properties: item.species_default_3d_properties ?? null,
        image_2d_url: item.image_2d_url ?? null,
        route_name: item.route_name ?? null,
        // Type name extracted from GIS listProperties — used as frontend enrichment fallback
        gis_type_name: item.species_name ?? extractGisTypeName(item),
      }
    });

    return { data: cleanData, total: data.message?.total ?? cleanData.length };
  },
  createTree: async (payload: any) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.create_streetlight`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    const returnTree = {
      id: data.message.data,
      projectId: payload.projectId ? payload.projectId : null,
      roadId: payload.roadId ? payload.roadId : null,
      area_code: payload.area_code ? payload.area_code : null,
      idDirectory: payload.idDirectory ? payload.idDirectory : null,
      geometry: payload.geometry ? payload.geometry : null,
      properties: payload.properties ? payload.properties : null,
      nameObject: payload.nameObject ? payload.nameObject : null,
      object3D: payload.object3D ? payload.object3D : null,
      propertiesGeojson: payload.propertiesGeojson ? payload.propertiesGeojson : null,
      has3DModel: payload.object3D ? true : false,
    }
    return returnTree;
  },
  bulkCreateTrees: async (payload: any[]) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.bulk_create_streetlights`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
      body: JSON.stringify({ trees: payload })
    });
    const data = await res.json();
    if (!res.ok || data?.message?.success === false) {
      const message = data?.message?.message
        || data?.message?._server_messages
        || data?.exception
        || `Import thất bại (${res.status})`;
      throw new Error(typeof message === 'string' ? message : 'Import dữ liệu thất bại');
    }
    return data?.message?.data ?? [];
  },
  getProjects: async () => {
    const appName = process.env.NEXT_PUBLIC_APP_NAME || 'geo-lights';
    const query = new URLSearchParams({
      fields: JSON.stringify(['name', 'project_name', 'status']),
      filters: JSON.stringify([['app_name', '=', appName], ['is_active', '=', 1]]),
      order_by: 'project_name asc',
      limit_page_length: '200',
    });
    const res = await fetch(
      `${BASE_PATH}/api/frappe/resource/AppGeo%20Project?${query.toString()}`,
      { headers: { 'Content-Type': 'application/json', Accept: 'application/json' } }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data || []).map((item: any) => ({
      id: item.name,
      name: item.project_name || item.name,
    }));
  },
  getPlanAreas: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.geo_area_management.api.area_plan_api.get_planning_areas`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        }
    });
    const data = await res.json();
    const cleanData = data.message.data.map((item: any) => {
      return {
        id: item.name,
        name: item.area_name
      }
    })
    console.log("Fetched plan areas:", cleanData);
    return cleanData;
  },
  syncAllModels: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.sync_all_3d_models`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
    });

    return res.json();
  },
  getRegions: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Area?fields=["name","area_code","area_name"]&filters=[["is_active","=",1]]&limit_page_length=0`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      }
    });
    const data = await res.json();
    return (data.data || []).map((item: any) => ({
      id: item.name,
      name: item.area_name || item.area_code
    }));
  },
  getRoads: async () => {
    const params = new URLSearchParams({
      fields: JSON.stringify(["name", "route_code", "route_name"]),
      filters: JSON.stringify([["is_active", "=", 1]]),
      limit_page_length: "0",
    });
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Route?${params.toString()}`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      }
    });
    const data = await res.json();
    return (data.data || []).map((item: any) => ({
      id: item.name,
      name: item.route_name || item.route_code
    }));
  },
  getDirectories: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.get_directories`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      }
    });
    const data = await res.json()
    const cleanData = data.message.data.map((item: any) => {
      return {
        id: item.id,
        name: item.name
      }
    })
    return cleanData;
  },
  getTree: async (id: string) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.get_streetlight?id=${id}`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      }
    });
    const data = await res.json()
    console.log("Raw tree details response:", data);
    const storeTreeData = data.message.data
    if (storeTreeData) {
      localStorage.setItem(`tree_${id}`, JSON.stringify(storeTreeData));
    }
    const rawObject3D = storeTreeData.object3D || null;
    const normalizedObject3D = rawObject3D ? {
      ...rawObject3D,
      modelUrl: rawObject3D.modelUrl || rawObject3D.model_3d_file || storeTreeData.model3d_url || undefined,
      height: rawObject3D.height ?? rawObject3D.elevation ?? 0,
      elevation: rawObject3D.elevation ?? rawObject3D.height ?? 0,
    } : null;
    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false, value: storeTreeData.projectId ? storeTreeData.projectId : null },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false, value: storeTreeData.roadId ? storeTreeData.roadId : null },
      { name: "area_code", type: "string", label: "Khu vực", required: false, value: storeTreeData.area_code ? storeTreeData.area_code : null },
      { name: "idDirectory", type: "string", label: "Lớp đèn đường", required: true, value: storeTreeData.idDirectory ? storeTreeData.idDirectory : null }
    ]
    const cleanData = (storeTreeData.listProperties || []).map((item: any) => {
      return {
        name: item.codeProperties ? item.codeProperties : null,
        type: item.typeProperties ? item.typeProperties : null,
        required: item.isRequest ? true : false,
        label: item.nameProperties ? item.nameProperties : item.codeProperties,
        value: item.defalutValue ? item.defalutValue : null,
      }
    })
    return { fields: [...baseFields, ...cleanData], geometry: storeTreeData.geometry, object3D: normalizedObject3D, model3d_properties: storeTreeData.model3d_properties, model3d_url: storeTreeData.model3d_url };
  },
  updateTree: async (payload: any) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.update_streetlight`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
      body: JSON.stringify(payload)
    });
    const returnTree = {
      id: payload.id,
      projectId: payload.projectId ? payload.projectId : null,
      roadId: payload.roadId ? payload.roadId : null,
      area_code: payload.area_code ? payload.area_code : null,
      idDirectory: payload.idDirectory ? payload.idDirectory : null,
      geometry: payload.geometry ? payload.geometry : null,
      properties: payload.properties ? payload.properties : null,
      nameObject: payload.nameObject ? payload.nameObject : null,
      object3D: payload.object3D ? payload.object3D : null,
      propertiesGeojson: payload.propertiesGeojson ? payload.propertiesGeojson : null,
    }
    return returnTree;
  },
  deleteTree: async (id: string, delete3D: boolean = false) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.streetlight_management.api.proxy.delete_streetlight?streetlight_id=${id}&delete_3d=${delete3D}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      }
    });
    return res.json();
  },
  getSpecies: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Streetlight%20Type?fields=["name","type_code","type_name","lamp_type","wattage","default_model_3d_url","default_3d_properties","default_2d"]&filters=[["is_active","=",1]]&limit_page_length=0`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      }
    });
    const data = await res.json()
    const cleanData = data.data.map((item: any) => {
      return {
        id: item.name,
        name: item.type_name || item.type_code,
        type_code: item.type_code,
        type_name: item.type_name,
        default_model_3d_url: item.default_model_3d_url || null,
        default_3d_properties: item.default_3d_properties || null,
        default_2d: item.default_2d || null
      }
    })
    return cleanData;
  },
  getUnits: async (unitType: string|null) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Unit?fields=["name","unit_name"]&filters=[["unit_type","=","${unitType}"],["is_active","=",1]]&limit_page_length=0`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
      }
    });
    const data = await res.json()
    const cleanData = data.data.map((item: any) => {
      return {
        id: item.name,
        name: item.unit_name
      }
    })
    return cleanData;
  },
  getExecutionUnits: async () => {
    return realApi.getUnits("Execution Unit");
  },
  getManagementUnits: async () => {
    return realApi.getUnits("Management Unit");
  },
  getSupervisionUnits: async () => {
    return realApi.getUnits("Supervision Unit");
  }

};

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "true";

/**
 * Upload a .glb file to S3 via Frappe proxy → Server B.
 * Returns the public file_url from S3.
 */
export const uploadModelToS3 = async (file: File, appName: string = "urban-admin-web"): Promise<string> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("app_name", appName);

  const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tileset_3d_management.api.tileset_api.upload_model_to_s3`, {
      method: "POST",
      headers: {
        Accept: "application/json",
      },
      body: formData,
    });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Upload failed: ${text}`);
  }

  const data = await res.json();
  const fileUrl = data?.message?.file_url;
  if (!fileUrl) throw new Error("No file_url returned from server");
  return fileUrl;
};

/**
 * Upload a .glb file and return the URL path
 * Legacy mock-based helper – kept for fallback/testing
 */
export const uploadGlbFile = async (file: File): Promise<string> => {
  return mockApi.mockUploadGlb(file);
};

export const api = {
  getSchema: false ? mockApi.mockGetSchema : realApi.getSchema,
  getTrees: false ? mockApi.mockGetTrees : realApi.getTrees,
  getTrees_v1: realApi.getTrees_v1,
  createTree: false ? mockApi.mockCreateTree : realApi.createTree,
  getProjects: false ? mockApi.mockGetProjects : realApi.getProjects,
  getPlanAreas: false ? mockApi.mockGetProjects : realApi.getPlanAreas,
  getRegions: false ? mockApi.mockGetRegions : realApi.getRegions,
  getRoads: false ? mockApi.mockGetRoads : realApi.getRoads,
  getDirectories: false ? mockApi.mockGetDirectories : realApi.getDirectories,
  getTree: false ? mockApi.mockGetTree : realApi.getTree,
  updateTree: false ? mockApi.mockUpdateTree : realApi.updateTree,
  deleteTree: false ? mockApi.mockDeleteTree : realApi.deleteTree,
  uploadGlbFile,
  uploadModelToS3,
  bulkCreateTrees: realApi.bulkCreateTrees, // No mock for bulk create yet
  syncAllModels: realApi.syncAllModels,
  getSpecies: realApi.getSpecies,
  getManagementUnits: realApi.getManagementUnits,
  getExecutionUnits: realApi.getExecutionUnits,
  getSupervisionUnits: realApi.getSupervisionUnits,
};
