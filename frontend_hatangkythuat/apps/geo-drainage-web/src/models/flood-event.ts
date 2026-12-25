export interface FloodEventAsset {
  drainage_asset?: string;
  asset_status_during_flood?: 'Hoạt động bình thường' | 'Quá tải' | 'Ngưng hoạt động' | 'Hư hỏng';
  notes?: string;
}

export interface FloodEvent {
  name: string;
  event_code: string;
  event_name?: string;
  start_datetime: string;
  end_datetime?: string;
  duration_hours?: number;
  triggering_rainfall_mm?: number;
  rainfall_duration_h?: number;
  catchment_zone?: string;
  max_flooding_depth_cm?: number;
  flooding_area_ha?: number;
  flood_description?: string;
  pump_deployed?: 0 | 1;
  pump_stations_activated?: string;
  affected_assets?: FloodEventAsset[];
  status?: 'Active' | 'Receding' | 'Resolved' | 'Closed';
  damage_assessment?: string;
  response_notes?: string;
}
