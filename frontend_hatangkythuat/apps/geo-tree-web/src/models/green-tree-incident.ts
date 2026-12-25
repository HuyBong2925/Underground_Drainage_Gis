export type IncidentSource =
  | 'Field Inspection'
  | 'Citizen Report'
  | 'Management Unit Report'
  | 'Camera Monitoring'
  | 'Other';

export type IncidentType =
  | 'Leaning Tree'
  | 'Broken Branch'
  | 'Fallen Tree'
  | 'Trunk Decay'
  | 'Severe Pest Infestation'
  | 'Power Line Conflict'
  | 'Traffic Obstruction'
  | 'Other';

export type IncidentLevel = 'Normal' | 'High' | 'Emergency';

export type IncidentStatus =
  | 'New'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed'
  | 'Cancelled';

export type IncidentActionStatus =
  | 'Received'
  | 'Coordinated'
  | 'In Progress'
  | 'Completed'
  | 'Closed';

export interface GreenTreeIncidentAction {
  name?: string;
  action_datetime?: string;
  action_by?: string;
  action_note?: string;
  action_status?: IncidentActionStatus;
}

export interface GreenTreeIncidentTree {
  name?: string;
  tree_mapping: string;
}

export interface GreenTreeIncident {
  name?: string;
  incident_code: string;
  tree_mappings?: GreenTreeIncidentTree[];
  incident_datetime?: string;
  incident_source?: IncidentSource;
  reporter_name?: string;
  reporter_phone?: string;
  incident_type?: IncidentType;
  incident_level?: IncidentLevel;
  description?: string;
  location_description?: string;
  geojson?: string;
  assigned_unit?: string;
  status?: IncidentStatus;
  related_work_order?: string;
  resolved_datetime?: string;
  resolution_note?: string;
  incident_actions?: GreenTreeIncidentAction[];
}
