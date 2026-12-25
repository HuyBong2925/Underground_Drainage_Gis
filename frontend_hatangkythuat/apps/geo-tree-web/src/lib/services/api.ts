import { get } from 'http';
import * as mockApi from './mockApi';
import { de } from 'zod/v4/locales';
import { it } from 'vitest';

const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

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
  bulkCreateTrees: async (payload: any[]) => {
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.bulk_create_trees`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
      body: JSON.stringify({ trees: payload })
    });
    const data = await res.json();
    return data.message.data; // Assuming the API returns an array of created tree IDs
  },
  // getProjects: async () => {
  //   const wardKey = process.env.NEXT_PUBLIC_WARD_KEY || '';
  //   const params = new URLSearchParams();
  //   params.set('fields', JSON.stringify(["name", "project_name", "status", "owner", "creation", "modified"]));
  //   if (wardKey) {
  //     params.set('filters', JSON.stringify([["project_type", "=", wardKey]]));
  //   }
  //   params.set('order_by', 'modified desc');
  //   params.set('limit_page_length', '100');

  //   const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.project_api.get_projects?${params.toString()}`, {
  //     method: "GET",
  //     headers: {
  //       "Content-Type": "application/json",
  //       "Accept": "application/json",
  //     },
  //   });
  //   if (!res.ok) {
  //     throw new Error(`Failed to fetch projects: ${res.status}`);
  //   }
  //   const data = await res.json();
  //   return (data.data || []).map((item: any) => ({
  //     id: item.name,
  //     name: item.project_name || null,
  //   }));
  // },
  getProjects: async () => {
    const fields = encodeURIComponent(JSON.stringify(["name", "project_name", "status", "is_active"]));
    const res = await fetch(
      `${BASE_PATH}/api/frappe/resource/AppGeo Project?fields=${fields}&order_by=modified+desc`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
      }
    );
    const data = await res.json();
    const cleanData = (data.data ?? []).map((item: any) => ({
      id: item.name,
      name: item.project_name ?? null,
      status: item.status ?? null,
      is_active: item.is_active ?? null,
    }));
    return cleanData;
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
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.tree_management.api.proxy.sync_all_3d_models`, {
      method: "POST",
      headers: { "Content-Type": "application/json",
 },
    });

    return res.json();
  },
  getRegions: async () => {
    const appName = process.env.NEXT_PUBLIC_APP_NAME || 'geo-tree';
    const res = await fetch(`${BASE_PATH}/api/frappe/resource/Area?fields=["name","area_code","area_name"]&filters=[["is_active","=",1],["app_name","=","${appName}"]]&limit_page_length=0`, {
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
    console.log("Raw tree details response:", data);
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
        value: item.defalutValue ? item.defalutValue : null,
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
