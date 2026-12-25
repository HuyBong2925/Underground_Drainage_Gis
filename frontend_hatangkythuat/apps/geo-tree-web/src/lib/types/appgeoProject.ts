export type AppGeoProjectStatus = 'Open' | 'In Progress' | 'Completed' | 'Cancelled';

export type AppGeoProjectPriority = 'Low' | 'Medium' | 'High';

export interface AppGeoProject {
  name: string;
  project_name: string;
  priority: AppGeoProjectPriority;
  expected_start_date?: string;
  expected_end_date?: string;
  assigned_to?: string;
  notes?: string;
  status: AppGeoProjectStatus;
  is_active?: number;
  app_name?: string;
  owner?: string;
  creation?: string;
  modified?: string;
}

export interface CreateAppGeoProjectPayload {
  project_name: string;
  priority?: AppGeoProjectPriority;
  expected_start_date?: string;
  expected_end_date?: string;
  assigned_to?: string;
  notes?: string;
  status?: AppGeoProjectStatus;
  app_name?: string;
}

export type UpdateAppGeoProjectPayload = Partial<CreateAppGeoProjectPayload>;
