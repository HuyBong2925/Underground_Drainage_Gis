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
  { id: "drain_pipe", name: "Đường cống thoát nước" },
  { id: "catch_basin", name: "Hố ga thu nước" },
  { id: "drain_inlet", name: "Miệng thu nước" }
];

// Default 3D model templates
export const DEFAULT_3D_MODELS = [
  { id: 'default_drainage_1', name: 'Mẫu cống tròn', url: '/appConfig_data/geotree/coconut_tree.glb' },
  { id: 'default_drainage_2', name: 'Mẫu hố ga', url: '/appConfig_data/geotree/tree.glb' },
];

export const DEFAULT_OBJECT_3D = {
  modelUrl: DEFAULT_3D_MODELS[0].url,
  bearing: 0,
  scale: 1,
  height: 0,
};

export const mockAssets = [
  {
    id: "T0",
    projectId: "P1",
    roadId: "R1",
    area_code: "RG1",
    idDirectory: "drain_pipe",
    geometry: { type: "Point", coordinates: [108.2, 16.05] },
    properties: { height: 10, age: 5, species: "Cống" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 0, scale: 1, height: 0 }
  },
  {
    id: "T1",
    projectId: "P1",
    roadId: "R1",
    area_code: "RG2",
    idDirectory: "drain_pipe",
    geometry: { type: "Point", coordinates: [108.2068, 16.0471] },
    properties: { height: 10, age: 5, species: "Cống tròn" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[0].url, bearing: 45, scale: 1.2, height: 0 }
  },
  {
    id: "T2",
    projectId: "P1",
    roadId: undefined,
    area_code: "RG3",
    idDirectory: "drain_pipe",
    geometry: { type: "Point", coordinates: [108.2085, 16.0450] },
    properties: { height: 12, age: 7, species: "Cống hộp" },
    object3D: { modelUrl: DEFAULT_3D_MODELS[1].url, bearing: 90, scale: 1.5, height: 0 }
  }
];
