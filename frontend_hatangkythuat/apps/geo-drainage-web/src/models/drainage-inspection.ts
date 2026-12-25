export interface UndergroundInspectionAsset {
  asset?: string;
  drainage_asset?: string;
  water_supply_asset?: string;
  asset_subtype?: string;
  defect_description?: string;
  inspection_note?: string;
}

export interface UndergroundInspectionImage {
  file_url?: string;
  attachment_name?: string;
  media_name?: string;
  image_label?: string;
}

export interface UndergroundInspection {
  name: string;
  inspection_code: string;
  inspection_date?: string;
  inspection_type?: string;
  inspection_unit?: string;
  inspector_name?: string;
  subzone?: string;
  catchment_zone?: string;
  infrastructure_type?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';
  inspection_details?: Record<string, any> | string;
  flow_velocity_ms?: number;
  measured_flow_m3s?: number;
  water_level_m?: number;
  rainfall_prior_24h_mm?: number;
  sediment_depth_cm?: number;
  sediment_fill_percent?: number;
  blockage_percent?: number;
  blockage_type?: '' | 'Bùn cặn' | 'Rác thải' | 'Thực vật' | 'Vật cứng' | 'Hỗn hợp' | 'Không tắc';
  pipe_condition?: string;
  joint_condition?: string;
  cover_condition?: string;
  inlet_condition?: string;
  erosion_condition?: string;
  condition_level: string;
  recommended_action?: string;
  urgency_level?: '' | 'Không cấp bách' | 'Trong 3 tháng' | 'Trong 1 tháng' | 'Khẩn cấp';
  description?: string;
  generate_incident?: 0 | 1;
  generate_plan_recommendation?: 0 | 1;
  next_inspection_date?: string;
  status?: 'New' | 'Planned' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed';
  asset_list?: UndergroundInspectionAsset[];
  inspection_images?: UndergroundInspectionImage[];
}
