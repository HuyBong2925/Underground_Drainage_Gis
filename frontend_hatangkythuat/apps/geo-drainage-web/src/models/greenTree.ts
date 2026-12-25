// Green Tree Management — Frappe DocType models

export interface FrappeListResponse<T> {
  data: T[];
}

export interface FrappeDocResponse<T> {
  data: T;
}

export interface GreenTreeSpecies {
  name: string;
  species_code?: string;
  species_name?: string;
  scientific_name?: string;
  family?: string;
  origin?: string;
  average_height?: number;
  average_canopy_diameter?: number;
  average_height_m?: number;
  average_canopy_m?: number;
  average_lifespan_years?: number;
  description?: string;
  image_url?: string;
  default_3d_properties?: string;
  default_model_3d_url?: string;
  default_2d?: string;
  growth_characteristics?: string;
  root_characteristics?: string;
  risk_notes?: string;
  tree_group?: string;
  is_active?: boolean | 0 | 1;
}

export interface Area {
  name: string;
  area_code?: string;
  area_name?: string;
  area_type?: string;
  ward_name?: string;
  province_name?: string;
  area_m2?: number;
  description?: string;
  geo_json?: string;
  is_active?: boolean | 0 | 1;
}

export interface Unit {
  name: string;
  unit_code?: string;
  unit_name?: string;
  unit_type?: string;
  contact_person?: string;
  phone_number?: string;
  email?: string;
  address?: string;
  is_active?: boolean | 0 | 1;
}

export interface Route {
  name: string;
  route_code?: string;
  route_name?: string;
  route_type?: string;
  ward_name?: string;
  length_km?: number;
  description?: string;
  is_active?: boolean | 0 | 1;
}

export interface GreenTreeAsset {
  name: string;
  tree_code?: string;
  asset_code?: string;
  species?: string;
  species_name?: string;
  area_code?: string;
  route_code?: string;
  management_unit?: string;
  status?: string;
  is_active?: boolean | 0 | 1;
  [key: string]: unknown;
}

export interface GreenTreeInspection {
  name: string;
  inspection_code?: string;
  inspection_date?: string;
  inspection_type?: string;
  safety_level?: string;
  recommended_action?: string;
  inspector_name?: string;
  notes?: string;
}

export interface GreenTreePlan {
  name: string;
  plan_code?: string;
  plan_name?: string;
  plan_year?: number;
  status?: string;
  [key: string]: unknown;
}

export interface GreenTreeWorkOrder {
  name: string;
  work_order_code?: string;
  work_type?: string;
  status?: string;
  [key: string]: unknown;
}

export interface GreenTreeWorkLog {
  name: string;
  log_code?: string;
  log_date?: string;
  [key: string]: unknown;
}

export interface GreenTreeAcceptance {
  name: string;
  acceptance_code?: string;
  acceptance_date?: string;
  [key: string]: unknown;
}

export interface GreenTreeIncident {
  name: string;
  incident_code?: string;
  incident_datetime?: string;
  incident_type?: string;
  status?: string;
  reporter_name?: string;
  notes?: string;
}

export interface Attachment {
  name: string;
  attachment_code?: string;
  attachment_name?: string;
  attachment_group?: string;
  source_doctype?: string;
  source_name?: string;
  file_name?: string;
  file_url?: string;
  thumbnail_url?: string;
  file_extension?: string;
  file_size?: number;
  is_public?: boolean | 0 | 1;
  uploaded_at?: string;
}
