export type ProjectStatus = 'DRAFT' | 'SUBMITTED' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'ACTIVE';

export type ChangeRequestType = 'UPDATE' | 'DELETE';
export type ChangeRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ProjectLocation {
  lat: number;
  lng: number;
  address?: string;
}

export interface PlanningArea {
  name: string;
  area_name: string;
  geojson: GeoJSON.Feature | GeoJSON.FeatureCollection | null;
}

export interface ProjectAttachment {
  name: string;
  file_name: string;
  file_url: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  location?: ProjectLocation;
  trees_count: number;
  status: ProjectStatus;
  external_project_id?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  submitted_at?: string;
  approved_at?: string;
  rejected_at?: string;
  rejection_reason?: string;
  // Real API fields
  planning_areas?: PlanningArea[];
  attachments?: ProjectAttachment[];
}

export interface ProjectChangeRequest {
  id: string;
  project_id: string;
  type: ChangeRequestType;
  payload: Record<string, any>;
  status: ChangeRequestStatus;
  created_by: string;
  created_at: string;
  resolved_at?: string;
  resolution_note?: string;
}

/** Bản ghi thực tế của DocType "Project Change Request" trả về từ Frappe REST API
 * (khác với `ProjectChangeRequest` ở trên, vốn chỉ dùng cho tầng mock/service cũ). */
export interface ProjectChangeRequestRecord {
  name: string;
  project_id: string;
  type: ChangeRequestType;
  status: ChangeRequestStatus;
  created_by_user?: string;
  creation?: string;
  modified?: string;
  resolved_at?: string;
  resolution_note?: string;
  payload?: string | Record<string, any>;
}

export interface ActivityLogEntry {
  id: string;
  project_id: string;
  action: string;
  description: string;
  user: string;
  timestamp: string;
}

export interface CreateProjectPayload {
  title: string;
  description: string;
  trees_count: number;
  geometry: GeoJSON.FeatureCollection;
  address: string;
}

export interface CreateChangeRequestPayload {
  project_id: string;
  type: ChangeRequestType;
  payload: Record<string, any>;
}

// API Response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}
