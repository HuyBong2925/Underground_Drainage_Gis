import { create } from 'zustand';
import type { AppGeoProject, AppGeoProjectStatus } from '../types/appgeoProject';
import type { ProjectChangeRequest } from '../types/project';

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
}

interface ProjectStore {
  projects: AppGeoProject[];
  currentProject: AppGeoProject | null;
  changeRequests: ProjectChangeRequest[];

  loading: boolean;
  submitting: boolean;
  statusFilter: AppGeoProjectStatus | 'ALL';
  searchQuery: string;
  pagination: Pagination;
  toastMessage: { type: 'success' | 'error' | 'info'; text: string } | null;
  showDebugPanel: boolean;

  setProjects: (projects: AppGeoProject[]) => void;
  setChangeRequests: (changeRequests: ProjectChangeRequest[]) => void;
  toggleDebugPanel: () => void;
  setCurrentProject: (project: AppGeoProject | null) => void;
  setLoading: (loading: boolean) => void;
  setSubmitting: (submitting: boolean) => void;
  setStatusFilter: (filter: AppGeoProjectStatus | 'ALL') => void;
  setSearchQuery: (query: string) => void;
  setPagination: (pagination: Partial<Pagination>) => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
  clearToast: () => void;
}

export const useProjectStore = create<ProjectStore>((set) => ({
  projects: [],
  currentProject: null,
  changeRequests: [],

  loading: false,
  submitting: false,
  statusFilter: 'ALL',
  searchQuery: '',
  pagination: { page: 0, pageSize: 20, total: 0 },
  toastMessage: null,
  showDebugPanel: false,

  setProjects: (projects) => set({ projects }),
  setChangeRequests: (changeRequests) => set({ changeRequests }),
  toggleDebugPanel: () => set((s) => ({ showDebugPanel: !s.showDebugPanel })),
  setCurrentProject: (project) => set({ currentProject: project }),
  setLoading: (loading) => set({ loading }),
  setSubmitting: (submitting) => set({ submitting }),
  setStatusFilter: (filter) => set({ statusFilter: filter, pagination: { page: 0, pageSize: 20, total: 0 } }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setPagination: (pagination) =>
    set((s) => ({ pagination: { ...s.pagination, ...pagination } })),
  showToast: (type, text) => set({ toastMessage: { type, text } }),
  clearToast: () => set({ toastMessage: null }),
}));
