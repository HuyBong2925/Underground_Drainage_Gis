import { create } from 'zustand';
import type { Project, ProjectChangeRequest, ProjectStatus } from '../types/project';
import type { ERPNextTask, ERPNextProjectDetail, ProjectType } from '../types/erpnextProject';

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
}

interface ProjectStore {
  // Data
  projects: Project[];
  currentProject: Project | null;
  changeRequests: ProjectChangeRequest[];
  tasks: ERPNextTask[];
  projectDetail: ERPNextProjectDetail | null;
  projectTypes: ProjectType[];

  // UI State
  loading: boolean;
  submitting: boolean;
  statusFilter: ProjectStatus | 'ALL';
  searchQuery: string;
  pagination: Pagination;
  showDebugPanel: boolean;
  showChangeRequestModal: boolean;
  changeRequestType: 'UPDATE' | 'DELETE';
  toastMessage: { type: 'success' | 'error' | 'info'; text: string } | null;

  // Actions
  setProjects: (projects: Project[]) => void;
  setCurrentProject: (project: Project | null) => void;
  setChangeRequests: (crs: ProjectChangeRequest[]) => void;
  setTasks: (tasks: ERPNextTask[]) => void;
  setProjectDetail: (detail: ERPNextProjectDetail | null) => void;
  setProjectTypes: (types: ProjectType[]) => void;
  setLoading: (loading: boolean) => void;
  setSubmitting: (submitting: boolean) => void;
  setStatusFilter: (filter: ProjectStatus | 'ALL') => void;
  setSearchQuery: (query: string) => void;
  setPagination: (pagination: Partial<Pagination>) => void;
  toggleDebugPanel: () => void;
  setShowChangeRequestModal: (show: boolean) => void;
  setChangeRequestType: (type: 'UPDATE' | 'DELETE') => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
  clearToast: () => void;
}

export const useProjectStore = create<ProjectStore>((set) => ({
  // Data
  projects: [],
  currentProject: null,
  changeRequests: [],
  tasks: [],
  projectDetail: null,
  projectTypes: [],

  // UI State
  loading: false,
  submitting: false,
  statusFilter: 'ALL',
  searchQuery: '',
  pagination: { page: 0, pageSize: 20, total: 0 },
  showDebugPanel: false,
  showChangeRequestModal: false,
  changeRequestType: 'UPDATE',
  toastMessage: null,

  // Actions
  setProjects: (projects) => set({ projects }),
  setCurrentProject: (project) => set({ currentProject: project }),
  setChangeRequests: (crs) => set({ changeRequests: crs }),
  setTasks: (tasks) => set({ tasks }),
  setProjectDetail: (detail) => set({ projectDetail: detail }),
  setProjectTypes: (types) => set({ projectTypes: types }),
  setLoading: (loading) => set({ loading }),
  setSubmitting: (submitting) => set({ submitting }),
  setStatusFilter: (filter) => set({ statusFilter: filter, pagination: { page: 0, pageSize: 20, total: 0 } }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setPagination: (pagination) =>
    set((s) => ({ pagination: { ...s.pagination, ...pagination } })),
  toggleDebugPanel: () => set((s) => ({ showDebugPanel: !s.showDebugPanel })),
  setShowChangeRequestModal: (show) => set({ showChangeRequestModal: show }),
  setChangeRequestType: (type) => set({ changeRequestType: type }),
  showToast: (type, text) => set({ toastMessage: { type, text } }),
  clearToast: () => set({ toastMessage: null }),
}));
