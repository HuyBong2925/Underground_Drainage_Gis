export const mockProjects = [
  { id: "P1", name: "Project A" },
  { id: "P2", name: "Project B" }
];

export const mockRoads = [
  { id: "R1", name: "Road 1", projectId: "P1" },
  { id: "R2", name: "Road 2", projectId: "P2" }
];

export const mockRegions = [
  {
    id: "RG1",
    name: "Region 1",
    geojson: {
      type: "Polygon",
      coordinates: [[[108.2, 16.05], [108.3, 16.05], [108.3, 16.15], [108.2, 16.15], [108.2, 16.05]]]
    }
  },
  {
    id: "RG2",
    name: "Region 2",
    geojson: {
      type: "Polygon",
      coordinates: [[[108.15, 16.00], [108.25, 16.00], [108.25, 16.10], [108.15, 16.10], [108.15, 16.00]]]
    }
  },
  {
    id: "RG3",
    name: "Region 3",
    geojson: {
      type: "Polygon",
      coordinates: [[[108.28, 16.02], [108.38, 16.02], [108.38, 16.12], [108.28, 16.12], [108.28, 16.02]]]
    }
  }
];

export const mockDirectories = [
  { id: "tree_bang", name: "Cây Bàng" },
  { id: "tree_phuong", name: "Cây Phượng" },
  { id: "tree_sao_den", name: "Cây Sao Đen" }
];

// Default 3D model templates for streetlights
// Placeholder GLBs — replace with actual streetlight models when available
export const DEFAULT_3D_MODELS = [
  { id: 'default_light_1', name: 'Mẫu đèn đường 1', url: '/appConfig_data/geotree/geotree_default_model.glb' },
  { id: 'default_light_2', name: 'Mẫu đèn đường 2', url: '/appConfig_data/geotree/tree.glb' },
];

export const DEFAULT_OBJECT_3D = {
  modelUrl: DEFAULT_3D_MODELS[0].url,
  bearing: 0,
  scale: 1,
  height: 0,
};

export const mockTrees = [
  // --- Cây Bàng (tree_bang) ---
  {
    id: "T0",
    projectId: "P1",
    roadId: "R1",
    area_code: "RG1",
    idDirectory: "tree_bang",
    geometry: { type: "Point", coordinates: [108.2, 16.05] },
    properties: { height: 10, age: 5, species: "Bàng" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 0, scale: 1, height: 0 }
  },
  {
    id: "T1",
    projectId: "P1",
    roadId: "R1",
    area_code: "RG2",
    idDirectory: "tree_bang",
    geometry: { type: "Point", coordinates: [108.2068, 16.0471] },
    properties: { height: 10, age: 5, species: "Bàng Đài Loan" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 45, scale: 1.2, height: 0 }
  },
  {
    id: "T2",
    projectId: "P1",
    roadId: undefined,
    area_code: "RG3",
    idDirectory: "tree_bang",
    geometry: { type: "Point", coordinates: [108.2085, 16.0450] },
    properties: { height: 12, age: 7, species: "Bàng Ta" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[1].url, bearing: 90, scale: 1.5, height: 0 }
  },
  {
    id: "T3",
    projectId: "P2",
    roadId: "R2",
    area_code: "RG1",
    idDirectory: "tree_bang",
    geometry: { type: "Point", coordinates: [108.2050, 16.0490] },
    properties: { height: 8, age: 3, species: "Bàng Đài Loan" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 0, scale: 0.8, height: 0 }
  },

  // --- Cây Phượng (tree_phuong) ---
  {
    id: "T4",
    projectId: "P1",
    roadId: "R1",
    area_code: undefined,
    idDirectory: "tree_phuong",
    geometry: { type: "Point", coordinates: [108.2100, 16.0420] },
    properties: { canopySize: 15, flowerColor: "Đỏ" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 180, scale: 1, height: 0 }
  },
  {
    id: "T5",
    projectId: "P2",
    roadId: "R2",
    area_code: "RG3",
    idDirectory: "tree_phuong",
    geometry: { type: "Point", coordinates: [108.2020, 16.0510] },
    properties: { canopySize: 12, flowerColor: "Vàng" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[1].url, bearing: 270, scale: 1.1, height: 0 }
  },
  {
    id: "T6",
    projectId: undefined,
    roadId: undefined,
    area_code: "RG2",
    idDirectory: "tree_phuong",
    geometry: { type: "Point", coordinates: [108.2120, 16.0465] },
    properties: { canopySize: 18, flowerColor: "Đỏ" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 0, scale: 1.3, height: 0 }
  },

  // --- Cây Sao Đen (tree_sao_den) ---
  {
    id: "T7",
    projectId: "P2",
    roadId: undefined,
    area_code: "RG2",
    idDirectory: "tree_sao_den",
    geometry: { type: "Point", coordinates: [108.2015, 16.0440] },
    properties: { height: 20, age: 15, species: "Sao Đen" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 0, scale: 2, height: 0 }
  },
  {
    id: "T8",
    projectId: "P1",
    roadId: undefined,
    area_code: "RG1",
    idDirectory: "tree_sao_den",
    geometry: { type: "Point", coordinates: [108.2090, 16.0485] },
    properties: { height: 18, age: 12, species: "Sao Đen" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[1].url, bearing: 120, scale: 1.8, height: 0 }
  },
  {
    id: "T9",
    projectId: undefined,
    roadId: "R2",
    area_code: "RG3",
    idDirectory: "tree_sao_den",
    geometry: { type: "Point", coordinates: [108.2040, 16.0430] },
    properties: { height: 22, age: 20, species: "Sao Đen" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 0, scale: 2.2, height: 0 }
  }
];
