const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '';

export type InfrastructureTypeCode = 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';

// Khớp với appgeo.underground_infrastructure.infrastructure_types.INFRASTRUCTURE_TYPES
// (permission_prefix) — dùng để suy ra tên module proxy + tên method whitelisted
// mà KHÔNG cần if/else nhị phân mỗi khi thêm loại hạ tầng mới. DRAINAGE/WATER_SUPPLY
// dùng module proxy.py/water_supply_proxy.py viết tay (giữ nguyên endpoint cũ);
// ELECTRIC_CABLE/TELECOM_CABLE dùng module sinh từ _proxy_factory.py.
const INFRA_PERMISSION_PREFIX: Record<InfrastructureTypeCode, string> = {
  DRAINAGE: 'drainage',
  WATER_SUPPLY: 'water_supply',
  ELECTRIC_CABLE: 'electric_cable',
  TELECOM_CABLE: 'telecom_cable',
};

const INFRA_API_MODULE: Record<InfrastructureTypeCode, string> = {
  DRAINAGE: 'proxy',
  WATER_SUPPLY: 'water_supply_proxy',
  ELECTRIC_CABLE: 'electric_cable_proxy',
  TELECOM_CABLE: 'telecom_cable_proxy',
};

const INFRA_LABEL: Record<InfrastructureTypeCode, string> = {
  DRAINAGE: 'Lớp thoát nước',
  WATER_SUPPLY: 'Lớp cấp nước',
  ELECTRIC_CABLE: 'Lớp cáp điện ngầm',
  TELECOM_CABLE: 'Lớp cáp viễn thông',
};

async function fetchGet(url: string) {
  const res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
  return res.json();
}

async function fetchPost(url: string, body: any) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
  return res.json();
}

export const undergroundApi = {
  // Shared metadata API
  getProjects: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "project_name", "status", "is_active"]));
      query.set('filters', JSON.stringify([["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/AppGeo Project?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.project_name ?? null,
        status: item.status ?? null,
        is_active: item.is_active ?? null,
      }));
    } catch (e) {
      console.error("Failed to fetch projects:", e);
      return [];
    }
  },
  getRoads: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "route_code", "route_name"]));
      query.set('filters', JSON.stringify([["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Route?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.route_name || item.route_code,
      }));
    } catch (e) {
      console.error("Failed to fetch roads:", e);
      return [];
    }
  },
  getRegions: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "area_code", "area_name", "geo_json"]));
      query.set('filters', JSON.stringify([["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Area?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.area_name || item.area_code,
        geo_json: item.geo_json,
      }));
    } catch (e) {
      console.error("Failed to fetch regions:", e);
      return [];
    }
  },
  getCatchmentZones: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "zone_code", "zone_name", "area_code", "boundary_geojson"]));
      query.set('filters', JSON.stringify([["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Catchment Zone?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.zone_name || item.zone_code,
        area_code: item.area_code,
        boundary_geojson: item.boundary_geojson,
      }));
    } catch (e) {
      console.error("Failed to fetch catchment zones:", e);
      return [];
    }
  },
  getDrainageSubzones: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "subzone_code", "subzone_name", "catchment_zone", "boundary_geojson"]));
      query.set('filters', JSON.stringify([["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Drainage Subzone?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.subzone_name || item.subzone_code,
        catchment_zone: item.catchment_zone,
        boundary_geojson: item.boundary_geojson,
      }));
    } catch (e) {
      console.error("Failed to fetch drainage subzones:", e);
      return [];
    }
  },
  getManagementUnits: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "unit_name"]));
      query.set('filters', JSON.stringify([["unit_type", "=", "Management Unit"], ["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Unit?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.unit_name,
      }));
    } catch (e) {
      console.error("Failed to fetch management units:", e);
      return [];
    }
  },
  getExecutionUnits: async () => {
    try {
      const query = new URLSearchParams();
      query.set('fields', JSON.stringify(["name", "unit_name"]));
      query.set('filters', JSON.stringify([["unit_type", "=", "Execution Unit"], ["is_active", "=", 1]]));
      query.set('limit_page_length', '0');
      const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Unit?${query.toString()}`);
      return (res.data || []).map((item: any) => ({
        id: item.name,
        name: item.unit_name,
      }));
    } catch (e) {
      console.error("Failed to fetch execution units:", e);
      return [];
    }
  },
  getAssetSpecs: async (infraType: InfrastructureTypeCode) => {
    const query = new URLSearchParams();
    query.set('fields', JSON.stringify([
      'name', 'spec_code', 'spec_name', 'asset_subtype', 'default_2d',
      'default_model_3d_url', 'default_3d_properties', 'render_geometry_type',
      'cesium_render_type', 'line_color', 'line_width', 'line_dash',
      'pipe_diameter_m', 'default_depth_m', 'pipe_3d_color', 'pipe_3d_opacity',
      'polygon_fill_color', 'polygon_stroke_color', 'polygon_fill_opacity', 'is_active',
    ]));
    query.set('filters', JSON.stringify([['infrastructure_type', '=', infraType]]));
    query.set('limit_page_length', '0');
    const res = await fetchGet(`${BASE_PATH}/api/frappe/resource/Underground Asset Spec?${query.toString()}`);
    return res.data || [];
  },

  // Directory / Schema API
  getDirectories: async (infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.get_directories`);
    return (res.message?.data || []).map((item: any) => ({
      id: item.id,
      name: item.name || item.id,
      asset_subtype: item.asset_subtype,
    }));
  },
  getSchema: async (idDirectory: string, infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const label = INFRA_LABEL[infraType];
    const storageKey = `${INFRA_PERMISSION_PREFIX[infraType]}_schema_${idDirectory}`;

    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false },
      { name: "area_code", type: "string", label: "Khu vực", required: false },
      ...(infraType === 'DRAINAGE' ? [
        { name: "catchment_zone", type: "string", label: "Lưu vực", required: false },
        { name: "drainage_subzone", type: "string", label: "Tiểu vùng", required: false }
      ] : []),
      { name: "idDirectory", type: "string", label: label, required: true }
    ];

    if (!idDirectory) {
      return { fields: baseFields };
    }

    try {
      const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.get_schema_metadata?id_directory=${idDirectory}`);
      const storeSchemaTemplate = res.message?.data?.listProperties;

      if (storeSchemaTemplate) {
        localStorage.setItem(storageKey, JSON.stringify(storeSchemaTemplate));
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
      console.error(`Failed to fetch ${infraType} schema metadata:`, error);
      return { fields: baseFields };
    }
  },

  // Asset CRUD
  getAssets: async (filters: any, infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const method = `get_${INFRA_PERMISSION_PREFIX[infraType]}_assets`;
    const body = {
      id_directories: filters.idDirectories ?? [],
      id_project: filters.projectId ?? null,
      id_area: filters.area_code ?? null,
      ...(infraType === 'DRAINAGE' ? {
        catchment_zone: filters.catchment_zone ?? null,
        drainage_subzone: filters.drainage_subzone ?? null,
      } : {}),
      skip: filters.page ?? 0,
      count: filters.limit ?? 20,
      search: filters.search ?? "",
    };

    const res = await fetchPost(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.${method}`, body);
    const data = res.message;
    const cleanData = (data?.data || []).map((item: any) => ({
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
      roadId: item.roadId ?? null,
      route_name: item.route_name ?? null,
      ...(infraType === 'DRAINAGE' ? {
        catchment_zone: item.catchment_zone ?? null,
        drainage_subzone: item.drainage_subzone ?? null,
      } : {}),
    }));
    return { data: cleanData, total: data?.total || 0 };
  },

  getAsset: async (id: string, infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const method = `get_${INFRA_PERMISSION_PREFIX[infraType]}_asset`;
    const label = INFRA_LABEL[infraType];
    const storageKey = `${INFRA_PERMISSION_PREFIX[infraType]}_asset_${id}`;

    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.${method}?gis_id=${id}`);
    const storeData = res.message?.data;
    if (storeData) {
      localStorage.setItem(storageKey, JSON.stringify(storeData));
    }

    const baseFields = [
      { name: "projectId", type: "string", label: "Dự án", required: false, value: storeData?.projectId ?? storeData?.project_id ?? storeData?.IDPROJECT ?? storeData?.PROJECTID ?? null },
      { name: "roadId", type: "string", label: "Tuyến đường", required: false, value: storeData?.roadId ?? storeData?.road_id ?? storeData?.IDROAD ?? storeData?.ROADID ?? null },
      { name: "area_code", type: "string", label: "Khu vực", required: false, value: storeData?.area_code ?? storeData?.areaCode ?? storeData?.IDAREA ?? storeData?.AREA_CODE ?? storeData?.IDREGION ?? null },
      ...(infraType === 'DRAINAGE' ? [
        { name: "catchment_zone", type: "string", label: "Lưu vực", required: false, value: storeData?.catchment_zone ?? storeData?.catchmentZone ?? storeData?.CATCHMENTZONE ?? storeData?.CATCHMENT_ZONE ?? null },
        { name: "drainage_subzone", type: "string", label: "Tiểu vùng", required: false, value: storeData?.drainage_subzone ?? storeData?.drainageSubzone ?? storeData?.DRAINAGESUBZONE ?? storeData?.DRAINAGE_SUBZONE ?? null }
      ] : []),
      { name: "idDirectory", type: "string", label: label, required: true, value: storeData?.idDirectory ?? storeData?.id_directory ?? storeData?.IDDIRECTORY ?? null },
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
      model3d_properties: storeData?.model3d_properties,
      model3d_url: storeData?.model3d_url,
      spec_id: storeData?.spec_id ?? null,
      spec_properties: storeData?.spec_properties ?? null,
    };
  },

  createAsset: async (payload: any, infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const method = `create_${INFRA_PERMISSION_PREFIX[infraType]}_asset`;
    const res = await fetchPost(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.${method}`, payload);
    return res.message;
  },

  updateAsset: async (payload: any, infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const method = `update_${INFRA_PERMISSION_PREFIX[infraType]}_asset`;
    const res = await fetchPost(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.${method}`, payload);
    return res.message;
  },

  deleteAsset: async (id: string, delete3dOnly: boolean, infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const method = `delete_${INFRA_PERMISSION_PREFIX[infraType]}_asset`;
    const queryParam = delete3dOnly ? `&delete_3d_only=1` : ``;
    const res = await fetch(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.${method}?gis_id=${id}${queryParam}`, {
      method: 'DELETE',
      headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    const result = data?.message;
    if (result && result.success === false) {
      throw new Error(result.error || 'Xoá tài sản thất bại');
    }
    return result;
  },

  syncAllModels: async (infraType: InfrastructureTypeCode) => {
    const apiName = INFRA_API_MODULE[infraType];
    const res = await fetchPost(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.${apiName}.sync_all_3d_models`, {});
    return res;
  },

  // Lịch sử thay đổi (audit trail) — dùng chung cho Underground Asset/Incident/Inspection/
  // Work Order/Drainage Acceptance, xem apps/appgeo/appgeo/underground_infrastructure/api/audit.py
  // Trả về danh sách thay đổi THÔ (label/value tiếng Anh từ schema) — dùng
  // formatChangeHistoryNote() ở @/utils/undergroundOptions để dịch sang tiếng Việt trước khi hiển thị.
  getChangeHistory: async (doctype: string, docname: string) => {
    const query = new URLSearchParams({ doctype, docname });
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.audit.get_change_history?${query.toString()}`);
    return (res.message || []) as { datetime: string; by: string; changes: { fieldname: string; label: string; old: any; new: any }[] }[];
  },

  // Nhật ký hoạt động toàn hệ thống (chỉ admin) — khác getChangeHistory ở chỗ liệt kê
  // nhiều bản ghi/nhiều doctype cùng lúc thay vì 1 bản ghi cụ thể.
  listChangeHistory: async (params: {
    doctype?: string
    date_from?: string
    date_to?: string
    search?: string
    limit?: number
    offset?: number
  }) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
    });
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.audit.list_change_history?${query.toString()}`);
    const message = res.message || { data: [], total: 0 };
    return message as {
      data: { datetime: string; by: string; doctype: string; docname: string; changes: { fieldname: string; label: string; old: any; new: any }[] }[]
      total: number
    };
  },

  // Lịch sử đăng nhập — đọc từ Activity Log Frappe core tự ghi (auth.py), xem
  // apps/appgeo/appgeo/underground_infrastructure/api/audit.py:list_login_history
  listLoginHistory: async (params: {
    status?: string
    search?: string
    date_from?: string
    date_to?: string
    limit?: number
    offset?: number
  }) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
    });
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.audit.list_login_history?${query.toString()}`);
    const message = res.message || { data: [], total: 0 };
    return message as {
      data: { name: string; user: string; full_name: string; operation: string; status: string; ip_address: string; subject: string; creation: string }[]
      total: number
    };
  },

  // Phiên đăng nhập đang hoạt động — chỉ trả sid_hash (không phải sid thật) để định danh
  // khi cần đăng xuất từ xa, xem apps/appgeo/appgeo/underground_infrastructure/api/audit.py
  listOnlineSessions: async (params: { search?: string; limit?: number; offset?: number }) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
    });
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.audit.list_online_sessions?${query.toString()}`);
    const message = res.message || { data: [], total: 0 };
    return message as {
      data: { sid_hash: string; user: string; full_name: string; ip_address: string; user_agent: string; last_active: string; is_current: boolean }[]
      total: number
    };
  },

  revokeSession: async (sid_hash: string) => {
    const res = await fetchPost(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.audit.revoke_session`, { sid_hash });
    return (res.message || {}) as { success: boolean };
  },

  // Thùng rác — liệt kê/khôi phục từ DocType "Deleted Document" của Frappe (tự động ghi
  // khi xóa), xem apps/appgeo/appgeo/underground_infrastructure/api/trash.py
  listTrash: async (params: {
    doctype?: string
    date_from?: string
    date_to?: string
    limit?: number
    offset?: number
  }) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, String(v));
    });
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.trash.list_deleted?${query.toString()}`);
    const message = res.message || { data: [], total: 0 };
    return message as {
      data: { name: string; doctype: string; docname: string; by: string; datetime: string; preview_label: string }[]
      total: number
    };
  },

  restoreTrash: async (name: string) => {
    const res = await fetchPost(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.trash.restore_deleted`, { name });
    return (res.message || {}) as { name: string; restored_children: { doctype: string; name: string; relinked?: boolean }[] };
  },

  getTrashDetail: async (name: string) => {
    const query = new URLSearchParams({ name });
    const res = await fetchGet(`${BASE_PATH}/api/frappe/method/appgeo.underground_infrastructure.api.trash.get_deleted_detail?${query.toString()}`);
    return (res.message || {}) as {
      name: string; doctype: string; docname: string; by: string; datetime: string
      fields: { fieldname: string; label: string; value: any }[]
    };
  },
};
