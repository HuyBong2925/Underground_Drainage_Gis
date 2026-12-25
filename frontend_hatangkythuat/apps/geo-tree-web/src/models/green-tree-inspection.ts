import type { SafetyLevel } from './green-tree-asset';

export type InspectionType =
  | 'Periodic Inspection'
  | 'Ad-hoc Inspection'
  | 'Post Complaint'
  | 'Post Construction';

export type LeaningStatus = 'None' | 'Slight Lean' | 'Clear Lean' | 'Fall Risk';

export type PestStatus = 'None' | 'Signs Detected' | 'Severe';

export type RecommendedAction =
  | 'Monitor'
  | 'Prune'
  | 'Pest Treatment'
  | 'Support'
  | 'Remove'
  | 'Replant'
  | 'Detailed Survey';

export interface GreenTreeInspectionTree {
  name?: string;
  tree_mapping: string;
}

export interface GreenTreeInspectionImage {
  name?: string;
  file_url: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface GreenTreeInspection {
  name?: string;
  inspection_code: string;
  tree_mappings?: GreenTreeInspectionTree[];
  inspection_date?: string;
  inspection_type?: InspectionType;
  inspection_unit?: string;
  inspector_name?: string;
  root_status?: string;
  trunk_status?: string;
  branch_status?: string;
  leaf_status?: string;
  leaning_status?: LeaningStatus;
  pest_status?: PestStatus;
  safety_level?: SafetyLevel;
  recommended_action?: RecommendedAction;
  description?: string;
  inspection_images?: GreenTreeInspectionImage[];
  generate_incident?: boolean;
  generate_plan_recommendation?: boolean;
  next_inspection_date?: string;
}
