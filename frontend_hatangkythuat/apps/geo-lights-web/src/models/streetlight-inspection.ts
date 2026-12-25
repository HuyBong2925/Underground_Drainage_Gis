import type { SafetyLevel } from './streetlight-mapping';

export type StreetlightInspectionType =
  | 'Periodic Inspection'
  | 'Ad-hoc Inspection'
  | 'Post Complaint'
  | 'Post Construction';

export type RecommendedAction =
  | 'Monitor'
  | 'Repair'
  | 'Replace Lamp'
  | 'Replace Pole'
  | 'Electrical Check'
  | 'Remove'
  | 'Detailed Survey';

export interface StreetlightInspectionAsset {
  name?: string;
  tree_mapping: string;
}

export interface StreetlightInspectionImage {
  name?: string;
  file_url: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface StreetlightInspection {
  name?: string;
  inspection_code: string;
  tree_mappings?: StreetlightInspectionAsset[];
  inspection_date?: string;
  inspection_type?: StreetlightInspectionType;
  inspection_unit?: string;
  inspector_name?: string;
  electrical_status?: string;
  pole_condition?: string;
  wiring_condition?: string;
  safety_level?: SafetyLevel;
  recommended_action?: RecommendedAction;
  description?: string;
  inspection_images?: StreetlightInspectionImage[];
  generate_incident?: boolean;
  generate_plan_recommendation?: boolean;
  next_inspection_date?: string;
  // Tree/Pole condition fields for backward compatibility
  root_status?: string;
  trunk_status?: string;
  branch_status?: string;
  leaf_status?: string;
  leaning_status?: string;
  pest_status?: string;
}
