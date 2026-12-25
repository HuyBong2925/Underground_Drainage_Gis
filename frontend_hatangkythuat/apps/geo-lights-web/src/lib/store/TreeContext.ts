import { create } from 'zustand'

export interface FilterState {
  projectId?: string;
  roadId?: string;
  area_code?: string;
  idDirectories?: string[];
}

interface TreeStore {
  filters: FilterState;
  setFilter: (key: keyof FilterState, value: string | string[] | undefined) => void;
  clearFilters: (allDirectoryIds?: string[]) => void;
  schemaMetadata: Record<string, any> | null;
  setSchemaMetadata: (schema: Record<string, any>) => void;
}

export const useTreeStore = create<TreeStore>((set) => ({
  filters: {},
  setFilter: (key, value) => set((state) => ({
    filters: { ...state.filters, [key]: value }
  })),
  clearFilters: (allDirectoryIds = []) => set({
    filters: { idDirectories: allDirectoryIds }
  }),
  schemaMetadata: null,
  setSchemaMetadata: (schema) => set({ schemaMetadata: schema }),
}))
