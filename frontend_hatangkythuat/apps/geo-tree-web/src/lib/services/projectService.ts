import type {
  Project,
  ProjectChangeRequest,
  ActivityLogEntry,
  CreateProjectPayload,
  CreateChangeRequestPayload,
  ApiResponse,
  ProjectStatus,
} from '../types/project';
import type {
  ERPNextProject,
  ERPNextProjectDetail,
  ERPNextProjectStatus,
} from '../types/erpnextProject';
import {
  mockProjectsList,
  mockChangeRequests,
  mockActivityLogs,
} from '../mocks/projects';
import { erpnextProjectApi } from './erpnextProjectApi';

// ========================
// Configuration
// ========================

const USE_MOCK_PROJECT_API = process.env.NEXT_PUBLIC_USE_MOCK === 'true';

// In-memory mock state (cloned from mock data)
let projectsState: Project[] = [...mockProjectsList];
let changeRequestsState: ProjectChangeRequest[] = [...mockChangeRequests];
let activityLogsState: ActivityLogEntry[] = [...mockActivityLogs];

// ========================
// Utilities
// ========================

const delay = (min = 300, max = 1000) =>
  new Promise<void>((resolve) =>
    setTimeout(resolve, min + Math.random() * (max - min))
  );

const shouldFail = () => Math.random() < 0.12;

const generateId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}`;

const addActivityLog = (
  projectId: string,
  action: string,
  description: string,
  user = 'admin@geotree.vn'
) => {
  const log: ActivityLogEntry = {
    id: generateId('LOG'),
    project_id: projectId,
    action,
    description,
    user,
    timestamp: new Date().toISOString(),
  };
  activityLogsState = [log, ...activityLogsState];
  return log;
};

async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 2,
  delayMs = 500
): Promise<T> {
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === retries) throw err;
      await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
    }
  }
  throw new Error('Retry exhausted');
}

// ========================
// ERPNext ↔ UI type mapping
// ========================

/** Map ERPNext status to internal ProjectStatus */
function mapERPNextStatusToUI(status: ERPNextProjectStatus): ProjectStatus {
  switch (status) {
    case 'Open': return 'ACTIVE';
    case 'Completed': return 'APPROVED';
    case 'Cancelled': return 'REJECTED';
    default: return 'DRAFT';
  }
}

/** Map internal ProjectStatus filter to ERPNext status */
function mapUIStatusToERPNext(status: ProjectStatus): ERPNextProjectStatus | undefined {
  switch (status) {
    case 'ACTIVE':
    case 'DRAFT':
      return 'Open';
    case 'APPROVED':
      return 'Completed';
    case 'REJECTED':
      return 'Cancelled';
    default:
      return undefined;
  }
}

/** Map ERPNextProject to internal Project type */
function mapERPNextToProject(ep: ERPNextProject): Project {
  return {
    id: ep.name,
    title: ep.project_name,
    description: ep.notes || '',
    trees_count: 0,
    status: mapERPNextStatusToUI(ep.status),
    created_by: ep.owner || '',
    created_at: ep.creation || '',
    updated_at: ep.modified || '',
    external_project_id: ep.name,
  };
}

// ========================
// Mock API Implementation
// ========================

const mockProjectApi = {
  getProjects: async (statusFilter?: ProjectStatus): Promise<ApiResponse<Project[]>> => {
    await delay();
    if (shouldFail()) throw new Error('Network error: Failed to fetch projects');
    let data = [...projectsState];
    if (statusFilter) {
      data = data.filter((p) => p.status === statusFilter);
    }
    return { success: true, data };
  },

  getProjectById: async (id: string): Promise<ApiResponse<Project>> => {
    await delay(200, 600);
    if (shouldFail()) throw new Error('Network error: Failed to fetch project');
    const project = projectsState.find((p) => p.id === id);
    if (!project) throw new Error(`Project ${id} not found`);
    return { success: true, data: { ...project } };
  },

  createProject: async (payload: CreateProjectPayload): Promise<ApiResponse<Project>> => {
    await delay(400, 800);
    if (shouldFail()) throw new Error('Network error: Failed to create project');
    const newProject: Project = {
      id: generateId('PRJ'),
      title: payload.title,
      description: payload.description,
      trees_count: payload.trees_count,
      status: 'DRAFT',
      created_by: 'admin@geotree.vn',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    projectsState = [newProject, ...projectsState];
    addActivityLog(newProject.id, 'CREATED', `Tạo dự án mới: ${newProject.title}`);
    return { success: true, data: newProject, message: 'Project created successfully' };
  },

  updateProject: async (
    id: string,
    payload: Partial<CreateProjectPayload>
  ): Promise<ApiResponse<Project>> => {
    await delay(300, 700);
    if (shouldFail()) throw new Error('Network error: Failed to update project');
    const idx = projectsState.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error(`Project ${id} not found`);
    const project = projectsState[idx];
    if (project.status !== 'DRAFT') {
      throw new Error('Only DRAFT projects can be edited directly');
    }
    projectsState[idx] = {
      ...project,
      ...payload,
      updated_at: new Date().toISOString(),
    };
    addActivityLog(id, 'UPDATED', 'Cập nhật thông tin dự án');
    return { success: true, data: { ...projectsState[idx] } };
  },

  deleteProject: async (id: string): Promise<ApiResponse<null>> => {
    await delay(300, 600);
    if (shouldFail()) throw new Error('Network error: Failed to delete project');
    const project = projectsState.find((p) => p.id === id);
    if (!project) throw new Error(`Project ${id} not found`);
    if (project.status !== 'DRAFT') {
      throw new Error('Only DRAFT projects can be deleted');
    }
    projectsState = projectsState.filter((p) => p.id !== id);
    addActivityLog(id, 'DELETED', 'Xóa dự án bản nháp');
    return { success: true, data: null, message: 'Project deleted' };
  },

  submitProject: async (id: string): Promise<ApiResponse<Project>> => {
    await delay(500, 1000);
    if (shouldFail()) throw new Error('Network error: Failed to submit project');
    const idx = projectsState.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error(`Project ${id} not found`);
    const project = projectsState[idx];
    if (project.status !== 'DRAFT') {
      throw new Error('Only DRAFT projects can be submitted');
    }
    projectsState[idx] = {
      ...project,
      status: 'PENDING_APPROVAL',
      submitted_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    addActivityLog(id, 'SUBMITTED', 'Gửi dự án để phê duyệt');
    return { success: true, data: { ...projectsState[idx] }, message: 'Project submitted for approval' };
  },

  mockApproveProject: async (id: string): Promise<ApiResponse<Project>> => {
    await delay(800, 1500);
    const idx = projectsState.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error(`Project ${id} not found`);
    const approved = Math.random() > 0.3;
    if (approved) {
      projectsState[idx] = {
        ...projectsState[idx],
        status: 'APPROVED',
        external_project_id: `EXT-${Date.now().toString(36).toUpperCase()}`,
        approved_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      addActivityLog(id, 'APPROVED', 'Dự án đã được phê duyệt');
    } else {
      projectsState[idx] = {
        ...projectsState[idx],
        status: 'REJECTED',
        rejected_at: new Date().toISOString(),
        rejection_reason: 'Dự án không đáp ứng yêu cầu kỹ thuật hiện tại.',
        updated_at: new Date().toISOString(),
      };
      addActivityLog(id, 'REJECTED', 'Dự án bị từ chối');
    }
    return { success: true, data: { ...projectsState[idx] } };
  },

  getChangeRequests: async (projectId?: string): Promise<ApiResponse<ProjectChangeRequest[]>> => {
    await delay(200, 500);
    let data = [...changeRequestsState];
    if (projectId) {
      data = data.filter((cr) => cr.project_id === projectId);
    }
    return { success: true, data };
  },

  createChangeRequest: async (
    payload: CreateChangeRequestPayload
  ): Promise<ApiResponse<ProjectChangeRequest>> => {
    await delay(400, 900);
    if (shouldFail()) throw new Error('Network error: Failed to create change request');
    const project = projectsState.find((p) => p.id === payload.project_id);
    if (!project) throw new Error(`Project ${payload.project_id} not found`);
    if (!['APPROVED', 'ACTIVE'].includes(project.status)) {
      throw new Error('Change requests can only be created for APPROVED or ACTIVE projects');
    }
    const cr: ProjectChangeRequest = {
      id: generateId('CR'),
      ...payload,
      status: 'PENDING',
      created_by: 'admin@geotree.vn',
      created_at: new Date().toISOString(),
    };
    changeRequestsState = [cr, ...changeRequestsState];
    addActivityLog(payload.project_id, 'CHANGE_REQUEST', `Tạo yêu cầu thay đổi: ${payload.type}`);
    return { success: true, data: cr, message: 'Change request created' };
  },

  mockApplyChangeRequest: async (crId: string): Promise<ApiResponse<ProjectChangeRequest>> => {
    await delay(600, 1200);
    const crIdx = changeRequestsState.findIndex((cr) => cr.id === crId);
    if (crIdx === -1) throw new Error(`Change request ${crId} not found`);
    const approved = Math.random() > 0.2;
    if (approved) {
      changeRequestsState[crIdx] = {
        ...changeRequestsState[crIdx],
        status: 'APPROVED',
        resolved_at: new Date().toISOString(),
        resolution_note: 'Yêu cầu thay đổi đã được chấp thuận.',
      };
      const cr = changeRequestsState[crIdx];
      if (cr.type === 'UPDATE') {
        const pIdx = projectsState.findIndex((p) => p.id === cr.project_id);
        if (pIdx !== -1) {
          projectsState[pIdx] = {
            ...projectsState[pIdx],
            ...cr.payload,
            updated_at: new Date().toISOString(),
          };
        }
      }
      addActivityLog(cr.project_id, 'CR_APPROVED', 'Yêu cầu thay đổi đã được duyệt');
    } else {
      changeRequestsState[crIdx] = {
        ...changeRequestsState[crIdx],
        status: 'REJECTED',
        resolved_at: new Date().toISOString(),
        resolution_note: 'Yêu cầu thay đổi không được chấp thuận.',
      };
      addActivityLog(
        changeRequestsState[crIdx].project_id,
        'CR_REJECTED',
        'Yêu cầu thay đổi bị từ chối'
      );
    }
    return { success: true, data: { ...changeRequestsState[crIdx] } };
  },

  getActivityLogs: async (projectId?: string): Promise<ApiResponse<ActivityLogEntry[]>> => {
    await delay(150, 400);
    let data = [...activityLogsState].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
    if (projectId) {
      data = data.filter((log) => log.project_id === projectId);
    }
    return { success: true, data };
  },
};

// ========================
// Ward key from env — filter projects by this key
// ========================

const WARD_KEY = process.env.NEXT_PUBLIC_WARD_KEY || '';

// ========================
// Real API Implementation (ERPNext via proxy)
// ========================

const realProjectApi = {
  getProjects: async (statusFilter?: ProjectStatus): Promise<ApiResponse<Project[]>> => {
    const filters: Record<string, any> = {};
    if (statusFilter) {
      const erpStatus = mapUIStatusToERPNext(statusFilter);
      if (erpStatus) filters.status = erpStatus;
    }
    if (WARD_KEY) {
      filters.project_type = WARD_KEY;
    }

    const projects = await erpnextProjectApi.list({
      fields: [
        'name', 'project_name', 'status', 'project_type', 'priority',
        'expected_start_date', 'expected_end_date', 'percent_complete',
        'estimated_costing', 'owner', 'creation', 'modified', 'notes',
      ],
      filters: Object.keys(filters).length > 0 ? filters : undefined,
      order_by: 'modified desc',
      limit_page_length: 100,
    });

    return {
      success: true,
      data: projects.map(mapERPNextToProject),
    };
  },

  getProjectById: async (id: string): Promise<ApiResponse<Project>> => {
    const ep = await erpnextProjectApi.get(id);
    return { success: true, data: mapERPNextToProject(ep) };
  },

  createProject: async (payload: CreateProjectPayload): Promise<ApiResponse<Project>> => {
    const ep = await erpnextProjectApi.create({
      project_name: payload.title,
      notes: payload.description,
      status: 'Open',
      ...(WARD_KEY ? { project_type: WARD_KEY } : {}),
    });
    return {
      success: true,
      data: mapERPNextToProject(ep),
      message: 'Project created successfully',
    };
  },

  updateProject: async (
    id: string,
    payload: Partial<CreateProjectPayload>
  ): Promise<ApiResponse<Project>> => {
    const updateData: Record<string, any> = {};
    if (payload.title) updateData.project_name = payload.title;
    if (payload.description) updateData.notes = payload.description;

    const ep = await erpnextProjectApi.update(id, updateData);
    return { success: true, data: mapERPNextToProject(ep) };
  },

  deleteProject: async (id: string): Promise<ApiResponse<null>> => {
    await erpnextProjectApi.delete(id);
    return { success: true, data: null, message: 'Project deleted' };
  },

  submitProject: async (id: string): Promise<ApiResponse<Project>> => {
    // ERPNext doesn't have a "submit" concept for projects the same way
    // Just return current state since it's already "Open"
    const ep = await erpnextProjectApi.get(id);
    return {
      success: true,
      data: mapERPNextToProject(ep),
      message: 'Project is active',
    };
  },

  mockApproveProject: async (id: string): Promise<ApiResponse<Project>> => {
    // Use setProjectStatus for completion
    await erpnextProjectApi.setProjectStatus(id, 'Completed');
    const ep = await erpnextProjectApi.get(id);
    return { success: true, data: mapERPNextToProject(ep) };
  },

  getChangeRequests: async (projectId?: string): Promise<ApiResponse<ProjectChangeRequest[]>> => {
    // Change requests are not supported in ERPNext — return empty
    return { success: true, data: [] };
  },

  createChangeRequest: async (
    payload: CreateChangeRequestPayload
  ): Promise<ApiResponse<ProjectChangeRequest>> => {
    throw new Error('Change requests are not supported in ERPNext mode');
  },

  mockApplyChangeRequest: async (crId: string): Promise<ApiResponse<ProjectChangeRequest>> => {
    throw new Error('Change requests are not supported in ERPNext mode');
  },

  getActivityLogs: async (projectId?: string): Promise<ApiResponse<ActivityLogEntry[]>> => {
    // Activity logs are not available from ERPNext REST — return empty
    return { success: true, data: [] };
  },
};

// ========================
// Exported Service (Feature Flag Toggle)
// ========================

const api = USE_MOCK_PROJECT_API ? mockProjectApi : realProjectApi;

export const projectService = {
  getProjects: (statusFilter?: ProjectStatus) =>
    withRetry(() => api.getProjects(statusFilter)),

  getProjectById: (id: string) =>
    withRetry(() => api.getProjectById(id)),

  createProject: (payload: CreateProjectPayload) =>
    withRetry(() => api.createProject(payload)),

  updateProject: (id: string, payload: Partial<CreateProjectPayload>) =>
    withRetry(() => api.updateProject(id, payload)),

  deleteProject: (id: string) =>
    withRetry(() => api.deleteProject(id)),

  submitProject: (id: string) =>
    withRetry(() => api.submitProject(id)),

  simulateApproval: (id: string) =>
    withRetry(() => api.mockApproveProject(id)),

  getChangeRequests: (projectId?: string) =>
    withRetry(() => api.getChangeRequests(projectId)),

  createChangeRequest: (payload: CreateChangeRequestPayload) =>
    withRetry(() => api.createChangeRequest(payload)),

  simulateChangeRequestApproval: (crId: string) =>
    withRetry(() => api.mockApplyChangeRequest(crId)),

  getActivityLogs: (projectId?: string) =>
    withRetry(() => api.getActivityLogs(projectId)),

  isMockMode: () => USE_MOCK_PROJECT_API,
};

// ========================
// Direct ERPNext API access (for components that need raw ERPNext data)
// ========================

export { erpnextProjectApi, erpnextTaskApi } from './erpnextProjectApi';
