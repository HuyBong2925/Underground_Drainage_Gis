export type LocationType =
  | 'Sidewalk'
  | 'Median Strip'
  | 'Park'
  | 'Institution Campus'
  | 'Residential Area'
  | 'Other';

export type TreeStatus =
  | 'Under Management'
  | 'Under Observation'
  | 'Needs Treatment'
  | 'Dangerous'
  | 'Removed'
  | 'Replaced'
  | 'Monitoring Stopped';

export type AssetPriorityLevel = 'Low' | 'Medium' | 'High' | 'Very High';

export type SafetyLevel = 'Normal' | 'Needs Monitoring' | 'Dangerous' | 'Emergency';

export interface GreenTreeAsset {
  name?: string;
  tree_code: string;
  tree_number?: string;
  tree_name?: string;
  species?: string;
  area?: string;
  route?: string;
  location_type?: LocationType;
  location_description?: string;
  management_unit?: string;
  tree_status?: TreeStatus;
  priority_level?: AssetPriorityLevel;
  // Tree Mapping fields
  tree_mapping?: string;
  external_tree_id?: string;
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
