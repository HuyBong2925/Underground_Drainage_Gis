export type StreetlightLocationType =
  | 'Sidewalk'
  | 'Median Strip'
  | 'Park'
  | 'Institution Campus'
  | 'Residential Area'
  | 'Other';

export type StreetlightStatus =
  | 'Under Management'
  | 'Under Observation'
  | 'Needs Repair'
  | 'Faulty'
  | 'Removed'
  | 'Replaced'
  | 'Monitoring Stopped';

export type AssetPriorityLevel = 'Low' | 'Medium' | 'High' | 'Very High';

export type SafetyLevel = 'Normal' | 'Needs Monitoring' | 'Dangerous' | 'Emergency';

export interface StreetlightMapping {
  name?: string;
  light_code: string;
  light_number?: string;
  light_name?: string;
  light_type?: string;
  area?: string;
  route?: string;
  location_type?: StreetlightLocationType;
  location_description?: string;
  management_unit?: string;
  light_status?: StreetlightStatus;
  priority_level?: AssetPriorityLevel;
  // Mapping fields
  tree_mapping?: string;
  external_streetlight_id?: string;
  project_id?: string;
  region_id?: string;
  road_id?: string;
  mapped_name?: string;
  model3d_id?: string;
  model3d_url?: string;
  model3d_properties?: string;
  // Dashboard fields
  last_inspection_date?: string;
  latest_safety_level?: SafetyLevel;
}
