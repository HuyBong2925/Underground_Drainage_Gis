import { undergroundApi, InfrastructureTypeCode } from '@/lib/services/undergroundApi';

export interface InfrastructureConfig {
  type: InfrastructureTypeCode;
  title: string;
  basePath: string;
  /** Tiền tố path dùng để nhận diện các route liên quan (vd "water-asset-specs",
   * "water-directories") KHÔNG nằm dưới basePath — mirror hành vi cũ
   * (`pathname.includes('/water-')`) nhưng khai báo tường minh theo loại thay
   * vì if/else nhị phân. */
  pathSegmentPrefix: string;
  api: {
    getProjects: () => Promise<any[]>;
    getRoads: () => Promise<any[]>;
    getRegions: () => Promise<any[]>;
    getDirectories: () => Promise<any[]>;
    getCatchmentZones: () => Promise<any[]>;
    getDrainageSubzones: () => Promise<any[]>;
    getManagementUnits: () => Promise<any[]>;
    getExecutionUnits: () => Promise<any[]>;
    getAssetSpecs: () => Promise<any[]>;
    getSchema: (idDirectory: string) => Promise<any>;
    getAssets: (filters: any) => Promise<any>;
    getAsset: (id: string) => Promise<any>;
    createAsset: (payload: any) => Promise<any>;
    updateAsset: (payload: any) => Promise<any>;
    deleteAsset: (id: string) => Promise<any>;
    deleteAsset3DOnly: (id: string) => Promise<any>;
    syncAllModels: () => Promise<any>;
  };
}

function buildInfrastructureConfig(
  type: InfrastructureTypeCode,
  title: string,
  basePath: string,
  pathSegmentPrefix: string,
): InfrastructureConfig {
  return {
    type,
    title,
    basePath,
    pathSegmentPrefix,
    api: {
      getProjects: undergroundApi.getProjects,
      getRoads: undergroundApi.getRoads,
      getRegions: undergroundApi.getRegions,
      getDirectories: () => undergroundApi.getDirectories(type),
      getCatchmentZones: undergroundApi.getCatchmentZones,
      getDrainageSubzones: undergroundApi.getDrainageSubzones,
      getManagementUnits: undergroundApi.getManagementUnits,
      getExecutionUnits: undergroundApi.getExecutionUnits,
      getAssetSpecs: () => undergroundApi.getAssetSpecs(type),
      getSchema: (idDirectory: string) => undergroundApi.getSchema(idDirectory, type),
      getAssets: (filters: any) => undergroundApi.getAssets(filters, type),
      getAsset: (id: string) => undergroundApi.getAsset(id, type),
      createAsset: (payload: any) => undergroundApi.createAsset(payload, type),
      updateAsset: (payload: any) => undergroundApi.updateAsset(payload, type),
      deleteAsset: (id: string) => undergroundApi.deleteAsset(id, false, type),
      deleteAsset3DOnly: (id: string) => undergroundApi.deleteAsset(id, true, type),
      syncAllModels: () => undergroundApi.syncAllModels(type),
    },
  };
}

// Nguồn khai báo duy nhất cho 4 loại hạ tầng ngầm hiện có — thêm loại mới chỉ
// cần thêm 1 dòng ở đây, không cần sửa buildInfrastructureConfig/getInfrastructureConfig.
export const INFRASTRUCTURE_CONFIGS: Record<InfrastructureTypeCode, InfrastructureConfig> = {
  DRAINAGE: buildInfrastructureConfig('DRAINAGE', 'Quản lý thoát nước', '/drainage-management', 'drainage-'),
  WATER_SUPPLY: buildInfrastructureConfig('WATER_SUPPLY', 'Quản lý tài sản cấp nước', '/water-management', 'water-'),
  ELECTRIC_CABLE: buildInfrastructureConfig('ELECTRIC_CABLE', 'Quản lý cáp điện ngầm', '/cable-management', 'cable-'),
  TELECOM_CABLE: buildInfrastructureConfig('TELECOM_CABLE', 'Quản lý cáp viễn thông', '/telecom-management', 'telecom-'),
};

export function getInfrastructureConfig(pathname: string): InfrastructureConfig {
  // Ưu tiên khớp basePath chính xác trước (vd /water-management/details/xyz),
  // sau đó fallback sang khớp theo pathSegmentPrefix cho các route liên quan
  // KHÔNG nằm dưới basePath (vd /water-asset-specs, /water-directories) — mirror
  // hành vi cũ `pathname.includes('/water-')` nhưng data-driven theo registry.
  const byBasePath = Object.values(INFRASTRUCTURE_CONFIGS).find((config) => pathname.startsWith(config.basePath));
  if (byBasePath) {
    return byBasePath;
  }
  const bySegmentPrefix = Object.values(INFRASTRUCTURE_CONFIGS).find(
    (config) => config.pathSegmentPrefix !== 'drainage-' && pathname.includes(`/${config.pathSegmentPrefix}`),
  );
  if (bySegmentPrefix) {
    return bySegmentPrefix;
  }
  return INFRASTRUCTURE_CONFIGS.DRAINAGE;
}
