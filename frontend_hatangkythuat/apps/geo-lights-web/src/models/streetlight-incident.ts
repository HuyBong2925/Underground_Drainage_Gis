export type StreetlightIncidentSource =
  | 'Field Inspection'
  | 'Citizen Report'
  | 'Management Unit Report'
  | 'Camera Monitoring'
  | 'Other';

export type StreetlightIncidentType =
  | 'Lamp Out'
  | 'Flickering Lamp'
  | 'Damaged Pole'
  | 'Wiring Fault'
  | 'Broken Fixture'
  | 'Traffic Obstruction'
  | 'Other';

export type StreetlightIncidentLevel = 'Normal' | 'High' | 'Emergency';

export type StreetlightIncidentStatus =
  | 'Mới tiếp nhận'
  | 'Đã lên kế hoạch'
  | 'Đã phân công'
  | 'Đang xử lý'
  | 'Đã xử lý'
  | 'Đã đóng'
  | 'Hủy';

export type StreetlightIncidentActionStatus =
  | 'Received'
  | 'Coordinated'
  | 'In Progress'
  | 'Completed'
  | 'Closed';

export interface StreetlightIncidentAction {
  name?: string;
  action_datetime?: string;
  action_by?: string;
  action_note?: string;
  action_status?: StreetlightIncidentActionStatus;
}

export interface StreetlightIncidentAsset {
  name?: string;
  tree_mapping: string;
}

export interface StreetlightIncident {
  name?: string;
  incident_code: string;
  tree_mappings?: StreetlightIncidentAsset[];
  incident_datetime?: string;
  incident_source?: StreetlightIncidentSource;
  reporter_name?: string;
  reporter_phone?: string;
  incident_type?: StreetlightIncidentType;
  incident_level?: StreetlightIncidentLevel;
  description?: string;
  location_description?: string;
  geojson?: string;
  assigned_unit?: string;
  status?: StreetlightIncidentStatus;
  related_work_order?: string;
  resolved_datetime?: string;
  resolution_note?: string;
  incident_actions?: StreetlightIncidentAction[];
}
