import { get } from 'http';
import * as mockApi from './mockApi';
import { de } from 'zod/v4/locales';
import { it } from 'vitest';
import { areaApi, routeApi, projectApi } from '@/lib/services/greenTreeApi';

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

export function resolveAttachmentUrl(url: string | undefined | null): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const backend = (process.env.NEXT_PUBLIC_BACKEND_URL || '').replace(/\/$/, '');
  const path = url.startsWith('/') ? url : `/${url}`;
  return `${backend}${path}`;
}

// Real API fetches would go here or point to Frappe endpoints.
const realApi = {
  getSchema: async (idDirectory: string) => {
    // 1. Define baseFields first
    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false },
      { name: "area_code", type: "string", label: "Khu vực", required: false },
      { name: "idDirectory", type: "string", label: "Lớp cây xanh", required: true }
    ];

    // 2. If no directory is selected, return ONLY the base fields immediately
    if (!idDirectory) {
      return { fields: baseFields };
    }

    // 3. Otherwise, fetch the dynamic fields from the backend
    try {
      const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.get_schema_metadata?idDirectory=${idDirectory}`, {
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
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.get_trees`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(filters)
    });

    const data = await res.json();

    const cleanData = data.message.data.map((item: any) => {
      return {
        id: item.id,
        projectId: item.projectId ?? null,
        roadId: item.roadId ?? null,
        area_code: item.area_code ?? null,
        idDirectory: item.idDirectory ?? null,
        geometry: item.geometry ?? null,
        properties: item.properties ?? null,
        nameObject: item.nameObject ?? null,
        object3D: item.model3d_properties ?? null,
        propertiesGeojson: item.propertiesGeojson ?? null,
        has3DModel: item.model3dId ? true : false,
        model3d_url: item.model3d_url,
        // Species enrichment for 2D/3D rendering
        tree_code: item.tree_code ?? null,
        treeMappingName: item.treeMappingName ?? null,
        species_name: item.species_name ?? null,
        species_default_2d: item.species_default_2d ?? null,
        species_default_model_3d_url: item.species_default_model_3d_url ?? null,
        species_default_3d_properties: item.species_default_3d_properties ?? null,
        route_name: item.route_name ?? null,
      }
    });

    return { data: cleanData, total: data.message.total };
  },
  getTrees_v1: async (filters: any) => {
    // API v1 endpoint - parse string result JSON
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.get_all_objects_by_id_app_v1`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(filters)
    });

    const data = await res.json();
    
    // Parse result string to JSON
    let parsedResult: any = { total: 0, lstResult: [] };
    try {
      if (data.result && typeof data.result === 'string') {
        parsedResult = JSON.parse(data.result);
      } else if (data.message?.result && typeof data.message.result === 'string') {
        parsedResult = JSON.parse(data.message.result);
      } else {
        parsedResult = data.message?.data || { total: 0, lstResult: [] };
      }
    } catch (error) {
      console.error('Failed to parse getTrees_v1 result:', error);
      parsedResult = { total: 0, lstResult: [] };
    }

    const cleanData = (parsedResult || []).map((item: any) => {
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
        tree_code: item.tree_code ?? null,
        treeMappingName: item.treeMappingName ?? null,
        species_name: item.species_name ?? null,
        species_default_2d: item.species_default_2d ?? null,
        species_default_model_3d_url: item.species_default_model_3d_url ?? null,
        species_default_3d_properties: item.species_default_3d_properties ?? null,
        route_name: item.route_name ?? null,
      }
    });

    return { data: cleanData, total: parsedResult.length || 0 };
  },
  createTree: async (payload: any) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.create_tree`, {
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
  // Import hàng loạt tài sản — route đúng module/key theo loại hạ tầng đang mở. TRƯỚC ĐÂY
  // hardcode luôn gọi bulk_create_drainage_assets bất kể isDrainage/config.type, khiến
  // import ở trang Cấp nước tạo NHẦM tài sản thành loại Thoát nước. infraType mặc định
  // 'DRAINAGE' để không phá vỡ lời gọi cũ chưa kịp cập nhật, nhưng nơi gọi (UploadPage.tsx)
  // nên luôn truyền đúng loại hạ tầng đang mở.
  bulkCreateTrees: async (payload: any[], infraType: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE' = 'DRAINAGE') => {
    const INFRA_API_MODULE: Record<string, string> = {
      DRAINAGE: 'proxy',
      WATER_SUPPLY: 'water_supply_proxy',
      ELECTRIC_CABLE: 'electric_cable_proxy',
      TELECOM_CABLE: 'telecom_cable_proxy',
    };
    const INFRA_PERMISSION_PREFIX: Record<string, string> = {
      DRAINAGE: 'drainage',
      WATER_SUPPLY: 'water_supply',
      ELECTRIC_CABLE: 'electric_cable',
      TELECOM_CABLE: 'telecom_cable',
    };
    // Key trong body request — khớp đúng payload.get(...) mà từng endpoint backend đọc
    // (proxy.py/water_supply_proxy.py đọc key riêng, _proxy_factory.py sinh ra cho cáp
    // điện/viễn thông đọc key "assets" chung).
    const BODY_KEY: Record<string, string> = {
      DRAINAGE: 'drainage_assets',
      WATER_SUPPLY: 'water_supply_assets',
      ELECTRIC_CABLE: 'assets',
      TELECOM_CABLE: 'assets',
    };
    const apiModule = INFRA_API_MODULE[infraType];
    const prefix = INFRA_PERMISSION_PREFIX[infraType];
    const methodName = `bulk_create_${prefix}_assets`;

    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiModule}.${methodName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [BODY_KEY[infraType]]: payload }),
    });
    const data = await res.json();
    return data.message.data; // Assuming the API returns an array of created tree IDs
  },
  getProjects: async () => {
    try {
      const data = await projectApi.list({
        fields: ["name", "project_name", "status", "is_active"],
        filters: [["is_active", "=", 1]],
        limit_page_length: 0,
      });
      return (data || []).map((item: any) => ({
        id: item.name,
        name: item.project_name ?? null,
        status: item.status ?? null,
        is_active: item.is_active ?? null,
      }));
    } catch (err) {
      console.error("Failed to fetch projects using projectApi.list", err);
      return [];
    }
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
    return cleanData;
  },
  syncAllModels: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.sync_all_3d_models`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
    });

    return res.json();
  },
  getRegions: async () => {
    try {
      const data = await areaApi.listAll({
        fields: ['name', 'area_code', 'area_name', 'geo_json'],
        filters: [['is_active', '=', 1]],
        limit_page_length: 0,
      });
      return (data || []).map((item: any) => ({
        id: item.name,
        name: item.area_name || item.area_code,
        geo_json: item.geo_json,
      }));
    } catch (err) {
      console.error("Failed to fetch regions using areaApi.listAll", err);
      return [];
    }
  },
  getRoads: async () => {
    try {
      const data = await routeApi.list({
        fields: ["name", "route_code", "route_name"],
        filters: [["is_active", "=", 1]],
        limit_page_length: 0,
      });
      return (data || []).map((item: any) => ({
        id: item.name,
        name: item.route_name || item.route_code
      }));
    } catch (err) {
      console.error("Failed to fetch roads using routeApi.list", err);
      return [];
    }
  },
  getDirectories: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.get_directories`, {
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
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.get_tree?id=${id}`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      }
    });
    const data = await res.json()
    const storeTreeData = data.message.data
    if (storeTreeData) {
      localStorage.setItem(`tree_${id}`, JSON.stringify(storeTreeData));
    }
    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false, value: storeTreeData.projectId ? storeTreeData.projectId : null },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false, value: storeTreeData.roadId ? storeTreeData.roadId : null },
      { name: "area_code", type: "string", label: "Khu vực", required: false, value: storeTreeData.area_code ? storeTreeData.area_code : null },
      { name: "idDirectory", type: "string", label: "Lớp cây xanh", required: true, value: storeTreeData.idDirectory ? storeTreeData.idDirectory : null }
    ]
    const cleanData = (storeTreeData.listProperties || []).map((item: any) => {
      return {
        name: item.codeProperties ? item.codeProperties : null,
        type: item.typeProperties ? item.typeProperties : null,
        required: item.isRequest ? true : false,
        label: item.nameProperties ? item.nameProperties : item.codeProperties,
        value: item.defaultValue ?? item.defalutValue ?? item.value ?? item.val ?? null,
      }
    })
    return { fields: [...baseFields, ...cleanData], geometry: storeTreeData.geometry, object3D: storeTreeData.object3D || null, model3d_properties: data.message.model3d_properties, model3d_url: data.message.model3d_url };
  },
  updateTree: async (payload: any) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.update_tree`, {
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
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.delete_tree?tree_id=${id}&delete_3d=${delete3D}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
      }
    });
    return res.json();
  },
  getSpecies: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Green%20Tree%20Species?fields=["name","species_name","default_model_3d_url","default_3d_properties","default_2d"]&filters=[["is_active","=",1]]&limit_page_length=0`, {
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
        name: item.species_name,
        default_model_3d_url:item.default_model_3d_url, 
        default_3d_properties:item.default_3d_properties,
        default_2d:item.default_2d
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
export const uploadModelToS3 = async (file: File, appName: string = "geo-drainage-web"): Promise<string> => {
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
  bulkCreateTrees: realApi.bulkCreateTrees,
  syncAllModels: realApi.syncAllModels,
  getSpecies: realApi.getSpecies,
  getManagementUnits: realApi.getManagementUnits,
  getExecutionUnits: realApi.getExecutionUnits,
  getSupervisionUnits: realApi.getSupervisionUnits,
};

const drainageRealApi = {
  getSchema: async (idDirectory: string) => {
    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false },
      { name: "area_code", type: "string", label: "Khu vực", required: false },
      { name: "catchment_zone", type: "string", label: "Lưu vực", required: false },
      { name: "drainage_subzone", type: "string", label: "Tiểu vùng", required: false },
      { name: "idDirectory", type: "string", label: "Lớp thoát nước", required: true }
    ];

    if (!idDirectory) {
      return { fields: baseFields };
    }

    try {
      const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_schema_metadata?id_directory=${idDirectory}`, {
        method: "GET",
        headers: {}
      });
      const data = await res.json();
      const storeSchemaTemplate = data?.message?.data?.listProperties;

      if (storeSchemaTemplate) {
        localStorage.setItem(`drainage_schema_${idDirectory}`, JSON.stringify(storeSchemaTemplate));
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
      console.error("Failed to fetch drainage schema metadata:", error);
      return { fields: baseFields };
    }
  },
  getDrainageAssets: async (filters: any) => {
    const body = {
      id_directories: filters.idDirectories ?? [],
      id_project: filters.projectId ?? null,
      id_area: filters.area_code ?? null,
      catchment_zone: filters.catchment_zone ?? null,
      drainage_subzone: filters.drainage_subzone ?? null,
      skip: filters.page ?? 0,
      count: filters.limit ?? 20,
      search: filters.search ?? "",
    };
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_drainage_assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    const cleanData = (data.message?.data || []).map((item: any) => ({
      id: item.id,
      projectId: item.projectId ?? null,
      area_code: item.area_code ?? null,
      idDirectory: item.idDirectory ?? null,
      geometry: item.geometry ?? null,
      properties: item.properties ?? null,
      nameObject: item.nameObject ?? null,
      object3D: item.model3d_properties ?? null,
      propertiesGeojson: item.propertiesGeojson ?? null,
      has3DModel: item.model3dId ? true : false,
      model3d_url: item.model3d_url,
      asset_code: item.asset_code ?? null,
      asset_name: item.asset_name ?? null,
      asset_subtype: item.asset_subtype ?? null,
      spec_id: item.spec_id ?? null,
      spec_properties: item.spec_properties ?? null,
      catchment_zone: item.catchment_zone ?? null,
      drainage_subzone: item.drainage_subzone ?? null,
      roadId: item.roadId ?? null,
      route_name: item.route_name ?? null,
    }));
    return { data: cleanData, total: data.message?.total || 0 };
  },
  getDrainageAssets_v1: async (filters: any) => {
    const body = {
      id_directories: filters.idDirectories ?? [],
      id_project: filters.projectId ?? null,
      id_area: filters.area_code ?? null,
      catchment_zone: filters.catchment_zone ?? null,
      drainage_subzone: filters.drainage_subzone ?? null,
      skip: filters.page ?? 0,
      count: filters.limit ?? 0,
      search: filters.search ?? "",
    };
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_drainage_assets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();

    let parsedResult: any = { total: 0, lstResult: [] };
    try {
      if (data.result && typeof data.result === 'string') {
        parsedResult = JSON.parse(data.result);
      } else if (data.message?.result && typeof data.message.result === 'string') {
        parsedResult = JSON.parse(data.message.result);
      } else {
        parsedResult = data.message?.data || { total: 0, lstResult: [] };
      }
    } catch (error) {
      console.error('Failed to parse getDrainageAssets_v1 result:', error);
      parsedResult = { total: 0, lstResult: [] };
    }

    const cleanData = (parsedResult || []).map((item: any) => ({
      id: item.id,
      projectId: item.projectId ?? null,
      area_code: item.area_code ?? null,
      idDirectory: item.idDirectory ?? null,
      geometry: item.geometry ?? null,
      properties: item.properties ?? null,
      nameObject: item.nameObject ?? null,
      object3D: item.model3d_properties ?? item.object3D ?? null,
      propertiesGeojson: item.propertiesGeojson ?? null,
      has3DModel: item.model3dId ? true : false,
      model3d_url: item.model3d_url,
      asset_code: item.asset_code ?? null,
      asset_name: item.asset_name ?? null,
      asset_subtype: item.asset_subtype ?? null,
      spec_id: item.spec_id ?? null,
      image2D: item.image2D ?? null,
      map_style: item.map_style ?? null,
      catchment_zone: item.catchment_zone ?? null,
      drainage_subzone: item.drainage_subzone ?? null,
      roadId: item.roadId ?? null,
      route_name: item.route_name ?? null,
    }));
    return { data: cleanData, total: parsedResult.length || 0 };
  },
  createDrainageAsset: async (payload: any) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.create_drainage_asset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    return {
      id: data.message?.data,
      projectId: payload.projectId ?? null,
      area_code: payload.area_code ?? null,
      idDirectory: payload.idDirectory ?? null,
      geometry: payload.geometry ?? null,
      properties: payload.properties ?? null,
      nameObject: payload.nameObject ?? null,
      object3D: payload.object3D ?? null,
      propertiesGeojson: payload.propertiesGeojson ?? null,
      has3DModel: payload.object3D ? true : false,
    };
  },
  getDrainageAsset: async (id: string) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_drainage_asset?gis_id=${id}`, {
      method: "GET",
      headers: { "Content-Type": "application/json" }
    });
    const data = await res.json();
    const storeData = data.message?.data;
    if (storeData) {
      localStorage.setItem(`drainage_asset_${id}`, JSON.stringify(storeData));
    }
    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false, value: storeData?.projectId ?? storeData?.project_id ?? storeData?.IDPROJECT ?? storeData?.PROJECTID ?? null },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false, value: storeData?.roadId ?? storeData?.road_id ?? storeData?.IDROAD ?? storeData?.ROADID ?? null },
      { name: "area_code", type: "string", label: "Khu vực", required: false, value: storeData?.area_code ?? storeData?.areaCode ?? storeData?.IDAREA ?? storeData?.AREA_CODE ?? storeData?.IDREGION ?? null },
      { name: "catchment_zone", type: "string", label: "Lưu vực", required: false, value: storeData?.catchment_zone ?? storeData?.catchmentZone ?? storeData?.CATCHMENTZONE ?? storeData?.CATCHMENT_ZONE ?? null },
      { name: "drainage_subzone", type: "string", label: "Tiểu vùng", required: false, value: storeData?.drainage_subzone ?? storeData?.drainageSubzone ?? storeData?.DRAINAGESUBZONE ?? storeData?.DRAINAGE_SUBZONE ?? null },
      { name: "idDirectory", type: "string", label: "Lớp thoát nước", required: true, value: storeData?.idDirectory ?? storeData?.id_directory ?? storeData?.IDDIRECTORY ?? null },
      { name: "spec_id", type: "string", label: "Thông số kỹ thuật", required: false, value: storeData?.spec_id ?? storeData?.specId ?? storeData?.IDSPEC ?? storeData?.SPEC_ID ?? null },
      { name: "management_units_id", type: "string", label: "Đơn vị quản lý", required: false, value: storeData?.management_units_id ?? storeData?.managementUnitsId ?? storeData?.DONVIQUANLY ?? storeData?.MANAGEMENT_UNITS_ID ?? null },
      { name: "execution_units_id", type: "string", label: "Đơn vị vận hành", required: false, value: storeData?.execution_units_id ?? storeData?.executionUnitsId ?? storeData?.DONVIVANHANH ?? storeData?.EXECUTION_UNITS_ID ?? null },
    ];
    const cleanData = (storeData?.listProperties || []).map((item: any) => ({
      name: item.codeProperties ?? null,
      type: item.typeProperties ?? null,
      required: item.isRequest ? true : false,
      label: item.nameProperties ?? item.codeProperties,
      value: item.defaultValue ?? item.defalutValue ?? item.value ?? item.val ?? null,
    }));
    return {
      fields: [...baseFields, ...cleanData],
      geometry: storeData?.geometry,
      object3D: storeData?.object3D ?? null,
      model3d_properties: data.message?.model3d_properties,
      model3d_url: data.message?.model3d_url,
      spec_id: storeData?.spec_id ?? null,
      spec_properties: storeData?.spec_properties ?? null,
      map_style: {
        default_2d: storeData?.spec_properties?.default_2d || null,
        line_color: storeData?.spec_properties?.line_color || null,
        line_width: storeData?.spec_properties?.line_width || null,
        polygon_fill_color: storeData?.spec_properties?.polygon_fill_color || null,
        polygon_stroke_color: storeData?.spec_properties?.polygon_stroke_color || null,
        polygon_fill_opacity: storeData?.spec_properties?.polygon_fill_opacity ?? null,
      }
    };
  },
  updateDrainageAsset: async (payload: any) => {
    await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.update_drainage_asset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return {
      id: payload.id,
      projectId: payload.projectId ?? null,
      area_code: payload.area_code ?? null,
      idDirectory: payload.idDirectory ?? null,
      geometry: payload.geometry ?? null,
      properties: payload.properties ?? null,
      nameObject: payload.nameObject ?? null,
      object3D: payload.object3D ?? null,
      propertiesGeojson: payload.propertiesGeojson ?? null,
    };
  },
  deleteDrainageAsset: async (id: string, delete3D: boolean = false) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.delete_drainage_asset?gis_id=${id}&delete_3d_only=${delete3D ? 1 : 0}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    return res.json();
  },
  getDirectories: async () => {
    // Danh sách mặc định đảm bảo tất cả loại tài sản đều có khi API thiếu
    const LOCAL_DEFAULT_DIRECTORIES = [
      { id: 'drain_pipe',                  name: 'Đường cống thoát nước',      codeTypeDirectory: 'CONGTHOATNUOC' },
      { id: 'catch_basin',                 name: 'Hố ga thu nước',             codeTypeDirectory: 'HOGA' },
      { id: 'drain_inlet',                 name: 'Miệng thu nước',             codeTypeDirectory: 'MIENGTHU' },
      { id: 'drainage_channel',            name: 'Mương/kênh thoát nước',      codeTypeDirectory: 'MUONGKENH' },
      { id: 'drainage_outfall',            name: 'Cửa xả',                     codeTypeDirectory: 'CUAXA' },
      { id: 'retention_pond',              name: 'Hồ điều hòa',                codeTypeDirectory: 'HODIEU' },
      { id: 'pumping_station',             name: 'Trạm bơm',                   codeTypeDirectory: 'TRAMBOM' },
      { id: 'water_treatment_plant',       name: 'Nhà máy xử lý nước thải',    codeTypeDirectory: 'NHAMAYXULY' },
      { id: 'wastewater_treatment_station',name: 'Trạm xử lý nước thải',       codeTypeDirectory: 'TRAMXULY' },
    ];

    // Pattern matching để xác định subtype từ tên/id của directory (tránh circular import)
    const SUBTYPE_PATTERNS: Array<{ subtype: string; patterns: string[] }> = [
      { subtype: 'Drain Pipe',                   patterns: ['DRAIN_PIPE', 'DRAIN PIPE', 'CONGTHOATNUOC', 'DUONGCONG', 'DUONG CONG', 'CONG', 'THOATNUOC', 'THOAT NUOC'] },
      { subtype: 'Catch Basin',                  patterns: ['CATCH_BASIN', 'CATCH BASIN', 'HOGA', 'HO GA'] },
      { subtype: 'Drain Inlet',                  patterns: ['DRAIN_INLET', 'DRAIN INLET', 'MIENGTHU', 'MIENG THU'] },
      { subtype: 'Drainage Channel',             patterns: ['DRAINAGE_CHANNEL', 'DRAINAGE CHANNEL', 'MUONGKENH', 'MUONG', 'KENH'] },
      { subtype: 'Drainage Outfall',             patterns: ['DRAINAGE_OUTFALL', 'DRAINAGE OUTFALL', 'CUAXA', 'CUA XA'] },
      { subtype: 'Retention Pond',               patterns: ['RETENTION_POND', 'RETENTION POND', 'HODIEU', 'HO DIEU'] },
      { subtype: 'Pumping Station',              patterns: ['PUMPING_STATION', 'PUMPING STATION', 'TRAMBOM', 'TRAM BOM'] },
      { subtype: 'Water Treatment Plant',        patterns: ['WATER_TREATMENT_PLANT', 'NHAMAYXULY', 'NHA MAY XU LY'] },
      { subtype: 'Wastewater Treatment Station', patterns: ['WASTEWATER_TREATMENT_STATION', 'TRAMXULY', 'TRAM XU LY'] },
    ];

    const normalize = (s: string) =>
      s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

    const resolveSubtype = (item: { id: string; name: string; codeTypeDirectory?: string }): string => {
      const text = normalize([item.name, item.codeTypeDirectory, item.id].filter(Boolean).join(' '));
      return SUBTYPE_PATTERNS.find(({ patterns }) => patterns.some(p => text.includes(normalize(p))))?.subtype ?? '';
    };

    try {
      const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.proxy.get_directories`, {
        method: "GET",
        headers: { "Content-Type": "application/json", "Accept": "application/json" }
      });
      const data = await res.json();
      const apiItems: { id: string; name: string; codeTypeDirectory?: string }[] = (data.message?.data || []).map((item: any) => ({
        id: item.id,
        name: item.name,
        codeTypeDirectory: item.codeTypeDirectory || item.code || '',
      }));

      if (apiItems.length === 0) {
        // API không có dữ liệu → dùng toàn bộ local defaults
        return LOCAL_DEFAULT_DIRECTORIES;
      }

      // Xác định các subtype đã được cover bởi API (so sánh theo subtype, không phải id)
      const coveredSubtypes = new Set(apiItems.map(resolveSubtype).filter(Boolean));

      // Chỉ bổ sung local default cho subtype THỰC SỰ chưa có trong API
      const missingLocals = LOCAL_DEFAULT_DIRECTORIES.filter(d => !coveredSubtypes.has(resolveSubtype(d)));
      return [...apiItems, ...missingLocals];
    } catch {
      // Nếu API lỗi hoàn toàn, dùng local defaults
      return LOCAL_DEFAULT_DIRECTORIES;
    }
  },
  getCatchmentZones: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Catchment%20Zone?fields=["name","zone_code","zone_name","area_code","boundary_geojson"]&filters=[["is_active","=",1]]&limit_page_length=0`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Accept": "application/json" }
    });
    const data = await res.json();
    return (data.data || []).map((item: any) => ({
      id: item.name,
      name: item.zone_name || item.zone_code,
      area_code: item.area_code,
      boundary_geojson: item.boundary_geojson,
    }));
  },
  getDrainageSubzones: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Drainage%20Subzone?fields=["name","subzone_code","subzone_name","catchment_zone","boundary_geojson"]&filters=[["is_active","=",1]]&limit_page_length=0`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Accept": "application/json" }
    });
    const data = await res.json();
    return (data.data || []).map((item: any) => ({
      id: item.name,
      name: item.subzone_name || item.subzone_code,
      catchment_zone: item.catchment_zone,
      boundary_geojson: item.boundary_geojson,
    }));
  },
  getAssetSpecs: async () => {
    const fields = [
      'name',
      'spec_code',
      'spec_name',
      'asset_subtype',
      'default_2d',
      'default_model_3d_url',
      'default_3d_properties',
      'render_geometry_type',
      'cesium_render_type',
      'line_color',
      'line_width',
      'line_dash',
      'pipe_diameter_m',
      'default_depth_m',
      'pipe_3d_color',
      'pipe_3d_opacity',
      'polygon_fill_color',
      'polygon_stroke_color',
      'polygon_fill_opacity',
      'is_active',
    ];
    const query = new URLSearchParams({
      fields: JSON.stringify(fields),
      filters: JSON.stringify([['is_active', '=', 1], ['infrastructure_type', '=', 'DRAINAGE']]),
      limit_page_length: '0',
    });
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Underground%20Asset%20Spec?${query.toString()}`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Accept": "application/json" }
    });
    const data = await res.json();
    return data.data || [];
  },
  getDashboardOverview: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_overview`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Accept": "application/json" }
    });
    const data = await res.json();
    return data.message;
  },
  getAlerts: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_alerts`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Accept": "application/json" }
    });
    const data = await res.json();
    return data.message;
  },
  getFloodRiskSummary: async () => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.dashboard.get_flood_risk_summary`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "Accept": "application/json" }
    });
    const data = await res.json();
    return data.message;
  },
};

export const drainageApi = {
  getSchema: drainageRealApi.getSchema,
  getDrainageAssets: drainageRealApi.getDrainageAssets,
  getDrainageAssets_v1: drainageRealApi.getDrainageAssets_v1,
  createDrainageAsset: drainageRealApi.createDrainageAsset,
  getDrainageAsset: drainageRealApi.getDrainageAsset,
  updateDrainageAsset: drainageRealApi.updateDrainageAsset,
  deleteDrainageAsset: drainageRealApi.deleteDrainageAsset,
  getDirectories: drainageRealApi.getDirectories,
  getCatchmentZones: drainageRealApi.getCatchmentZones,
  getDrainageSubzones: drainageRealApi.getDrainageSubzones,
  getAssetSpecs: drainageRealApi.getAssetSpecs,
  getDashboardOverview: drainageRealApi.getDashboardOverview,
  getAlerts: drainageRealApi.getAlerts,
  getFloodRiskSummary: drainageRealApi.getFloodRiskSummary,
  getProjects: realApi.getProjects,
  getRegions: realApi.getRegions,
  getRoads: realApi.getRoads,
  getManagementUnits: realApi.getManagementUnits,
  getExecutionUnits: realApi.getExecutionUnits,
  getSupervisionUnits: realApi.getSupervisionUnits,
  uploadModelToS3,
  syncAllModels: realApi.syncAllModels,
  bulkCreateTrees: realApi.bulkCreateTrees,
};
