import { create } from 'zustand'

export interface UndergroundFilterState {
  projectId?: string;
  area_code?: string;
  idDirectories?: string[];
  catchment_zone?: string;
  drainage_subzone?: string;
  asset_subtype?: string;
  roadId?: string;
}

interface ScopeData {
  filters: UndergroundFilterState;
  schemaMetadata: Record<string, any> | null;
}

interface UndergroundStore {
  // Legacy / Default state (maps to 'DRAINAGE')
  filters: UndergroundFilterState;
  setFilter: (key: keyof UndergroundFilterState, value: string | string[] | undefined) => void;
  clearFilters: (allDirectoryIds?: string[]) => void;
  schemaMetadata: Record<string, any> | null;
  setSchemaMetadata: (schema: Record<string, any>) => void;

  // Scoped state
  scopes: Record<string, ScopeData>;
  setScopedFilter: (scope: string, key: keyof UndergroundFilterState, value: string | string[] | undefined) => void;
  clearScopedFilters: (scope: string, allDirectoryIds?: string[]) => void;
  setScopedSchemaMetadata: (scope: string, schema: Record<string, any>) => void;
}

export const useUndergroundStore = create<UndergroundStore>()((set) => ({
  // Legacy default (fallback)
  filters: {},
  setFilter: (key, value) => set((state) => {
    const nextFilters = { ...state.filters, [key]: value };
    const drainageScope = state.scopes['DRAINAGE'] || { filters: {}, schemaMetadata: null };
    return {
      filters: nextFilters,
      scopes: {
        ...state.scopes,
        DRAINAGE: { ...drainageScope, filters: nextFilters }
      }
    };
  }),
  clearFilters: (allDirectoryIds = []) => set((state) => {
    const nextFilters = { idDirectories: allDirectoryIds };
    const drainageScope = state.scopes['DRAINAGE'] || { filters: {}, schemaMetadata: null };
    return {
      filters: nextFilters,
      scopes: {
        ...state.scopes,
        DRAINAGE: { ...drainageScope, filters: nextFilters }
      }
    };
  }),
  schemaMetadata: null,
  setSchemaMetadata: (schema) => set((state) => {
    const drainageScope = state.scopes['DRAINAGE'] || { filters: {}, schemaMetadata: null };
    return {
      schemaMetadata: schema,
      scopes: {
        ...state.scopes,
        DRAINAGE: { ...drainageScope, schemaMetadata: schema }
      }
    };
  }),

  // Scoped Store Implementation
  scopes: {},
  setScopedFilter: (scope, key, value) => set((state) => {
    const scopeData = state.scopes[scope] || { filters: {}, schemaMetadata: null };
    const nextFilters = { ...scopeData.filters, [key]: value };
    const extra: any = {};
    if (scope === 'DRAINAGE') {
      extra.filters = nextFilters;
    }
    return {
      scopes: {
        ...state.scopes,
        [scope]: { ...scopeData, filters: nextFilters }
      },
      ...extra
    };
  }),
  clearScopedFilters: (scope, allDirectoryIds = []) => set((state) => {
    const nextFilters = { idDirectories: allDirectoryIds };
    const scopeData = state.scopes[scope] || { filters: {}, schemaMetadata: null };
    const extra: any = {};
    if (scope === 'DRAINAGE') {
      extra.filters = nextFilters;
    }
    return {
      scopes: {
        ...state.scopes,
        [scope]: { ...scopeData, filters: nextFilters }
      },
      ...extra
    };
  }),
  setScopedSchemaMetadata: (scope, schema) => set((state) => {
    const scopeData = state.scopes[scope] || { filters: {}, schemaMetadata: null };
    const extra: any = {};
    if (scope === 'DRAINAGE') {
      extra.schemaMetadata = schema;
    }
    return {
      scopes: {
        ...state.scopes,
        [scope]: { ...scopeData, schemaMetadata: schema }
      },
      ...extra
    };
  })
}));

const DEFAULT_FILTERS: UndergroundFilterState = {};

// Helper Hook for scoped access
export function useScopedUndergroundStore(scope: string) {
  const filters = useUndergroundStore(
    (state) => state.scopes[scope]?.filters || DEFAULT_FILTERS
  );
  const schemaMetadata = useUndergroundStore(
    (state) => state.scopes[scope]?.schemaMetadata || null
  );

  const setFilter = useUndergroundStore((state) => state.setScopedFilter);
  const clearFilters = useUndergroundStore((state) => state.clearScopedFilters);
  const setSchemaMetadata = useUndergroundStore((state) => state.setScopedSchemaMetadata);

  return {
    filters,
    schemaMetadata,
    setFilter: (key: keyof UndergroundFilterState, value: string | string[] | undefined) =>
      setFilter(scope, key, value),
    clearFilters: (allDirectoryIds?: string[]) =>
      clearFilters(scope, allDirectoryIds),
    setSchemaMetadata: (schema: Record<string, any>) =>
      setSchemaMetadata(scope, schema),
  };
}
