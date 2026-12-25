import { mockProjects, mockRoads, mockRegions, mockDirectories, mockAssets as initialTrees, DEFAULT_OBJECT_3D } from '../mocks/drainageMock';

let currentTrees: any[] = [...initialTrees];

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const mockGetSchema = async (idDirectory: string) => {
  await delay(300);
  const baseFields = [
    { name: "projectId", type: "string", label: "Project ID", required: false },
    { name: "roadId", type: "string", label: "Road ID", required: false },
    { name: "area_code", type: "string", label: "Region ID", required: false },
    { name: "idDirectory", type: "string", label: "Directory ID", required: true }
  ];
  if (idDirectory === "tree_phuong") {
    return {
      fields: [
        ...baseFields,
        { name: "canopySize", type: "number", label: "Canopy Size (m)", required: true },
        { name: "flowerColor", type: "string", label: "Flower Color", required: false }
      ]
    };
  }
  return {
    fields: [
      { name: "projectId", type: "string", label: "Project ID", required: false },
      { name: "roadId", type: "string", label: "Road ID", required: false },
      { name: "area_code", type: "string", label: "Region ID", required: false },
      { name: "idDirectory", type: "string", label: "Directory ID", required: true },
      { name: "height", type: "number", label: "Tree Height (m)", required: true },
      { name: "age", type: "number", label: "Tree Age (years)", required: false },
      { name: "species", type: "string", label: "Tree Species", required: true }
    ]
  };
};

export const mockGetTrees = async (filters: { projectId?: string; roadId?: string; area_code?: string; idDirectory?: string }) => {
  await delay(500);
  let result = currentTrees;
  if (filters.projectId) result = result.filter(t => t.projectId === filters.projectId);
  if (filters.roadId) result = result.filter(t => t.roadId === filters.roadId);
  if (filters.area_code) result = result.filter(t => t.area_code === filters.area_code);
  if (filters.idDirectory) result = result.filter(t => t.idDirectory === filters.idDirectory);
  return result;
};

export const mockCreateTree = async (payload: any) => {
  await delay(500);
  const newTree = {
    id: `T${Date.now()}`,
    projectId: payload.projectId,
    roadId: payload.roadId,
    area_code: payload.area_code,
    idDirectory: payload.idDirectory || "tree_bang",
    geometry: payload.geometry || {
      type: "Point",
      coordinates: [108.2 + (Math.random() - 0.5) * 0.1, 16.05 + (Math.random() - 0.5) * 0.1]
    },
    properties: {
      height: payload.height,
      age: payload.age,
      species: payload.species
    },
    object3D: payload.object3D || { ...DEFAULT_OBJECT_3D },
  };
  currentTrees.push(newTree);
  return newTree;
};

export const mockGetProjects = async () => {
  await delay(200);
  return mockProjects;
};

export const mockGetRoads = async (projectId?: string) => {
  await delay(200);
  if (projectId) return mockRoads.filter(r => r.projectId === projectId);
  return mockRoads;
};

export const mockGetRegions = async () => {
  await delay(200);
  return mockRegions;
};

export const mockGetDirectories = async () => {
  await delay(200);
  return mockDirectories;
};

export const mockGetTree = async (id: string) => {
  await delay(200);
  const tree = currentTrees.find(t => t.id === id);
  return tree;
}

export const mockUpdateTree = async (payload: any) => {
  await delay(500);
  const tree = currentTrees.find(t => t.id === payload.id);
  if (tree) {
    tree.projectId = payload.projectId;
    tree.roadId = payload.roadId;
    tree.area_code = payload.area_code;
    tree.idDirectory = payload.idDirectory;
    tree.geometry = payload.geometry;
    tree.properties = payload.properties;
    tree.nameObject = payload.nameObject;
    tree.object3D = payload.object3D || tree.object3D || { ...DEFAULT_OBJECT_3D };
    return tree;
  }
  return null;
}

export const mockDeleteTree = async (id: string) => {
  await delay(500);
  currentTrees = currentTrees.filter(t => t.id !== id);
  return true;
}

/**
 * Mock upload GLB file - simulates network delay and returns a static path
 * @param file - The .glb file to upload
 * @returns Promise<string> - The URL path where the file would be stored
 */
export const mockUploadGlb = async (file: File): Promise<string> => {
  await delay(1000); // Simulate 1s network delay
  return `/appConfig_data/geotree/uploaded_${file.name}`;
}
