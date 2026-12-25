export interface DrainageAsset {
  name: string;
  gis_id: string;
  id_directory?: string;
  asset_code?: string;
  asset_name?: string;
  asset_subtype?: 'Drain Pipe' | 'Catch Basin' | 'Drain Inlet' | 'Drainage Channel' | 'Drainage Outfall' | 'Retention Pond' | 'Pumping Station' | 'Water Treatment Plant' | 'Wastewater Treatment Station';
  spec_id?: string;
  project_id?: string;
  area_code?: string;
  catchment_zone?: string;
  drainage_subzone?: string;
  road_id?: string;
  management_units_id?: string;
  execution_units_id?: string;
  upstream_asset?: string;
  downstream_asset?: string;
  model3d_id?: string;
  model3d_url?: string;
  model3d_properties?: Record<string, unknown>;
  is_active?: 0 | 1;
  notes?: string;
}

export interface CatchmentZone {
  name: string;
  zone_code: string;
  zone_name: string;
  area_code?: string;
  management_units_id?: string;
  total_area_ha?: number;
  design_rainfall_mm_h?: number;
  design_flow_m3s?: number;
  receiving_body?: string;
  main_outlet?: string;
  boundary_geojson?: string;
  geometry_type?: 'Polygon' | 'MultiPolygon';
  centroid_lat?: number;
  centroid_lng?: number;
  bbox?: string;
  boundary_area_ha?: number;
  boundary_length_m?: number;
  map_color?: string;
  map_opacity?: number;
  risk_level?: 'Low' | 'Medium' | 'High' | 'Critical';
  description?: string;
  change_reason?: string;
  is_active?: 0 | 1;
}

export interface DrainageSubzone {
  name: string;
  subzone_code: string;
  subzone_name: string;
  catchment_zone?: string;
  area_code?: string;
  road_id?: string;
  total_assets?: number;
  design_flow_m3s?: number;
  main_outlet?: string;
  management_units_id?: string;
  boundary_geojson?: string;
  geometry_type?: 'Polygon' | 'MultiPolygon';
  centroid_lat?: number;
  centroid_lng?: number;
  bbox?: string;
  boundary_area_ha?: number;
  boundary_length_m?: number;
  map_color?: string;
  map_opacity?: number;
  risk_level?: 'Low' | 'Medium' | 'High' | 'Critical';
  description?: string;
  is_active?: 0 | 1;
}

export interface DrainageAssetSpec {
  name: string;
  spec_code: string;
  spec_name: string;
  asset_subtype?: 'Drain Pipe' | 'Catch Basin' | 'Drain Inlet' | 'Drainage Channel' | 'Drainage Outfall' | 'Retention Pond' | 'Pumping Station' | 'Water Treatment Plant' | 'Wastewater Treatment Station';
  manufacturer?: string;
  standard_code?: string;
  nominal_size?: string;
  rated_capacity?: number;
  design_lifespan_years?: number;
  unit_cost?: number;

  // Giữ đúng convention Green Tree Species
  default_2d?: string;
  default_model_3d_url?: string;
  default_3d_properties?: string; // JSON string

  // Render chung
  render_geometry_type?: 'Point' | 'LineString' | 'Polygon';
  cesium_render_type?: 'Billboard' | 'Model' | 'Polyline' | 'PolylineVolume' | 'Polygon';

  // Style 2D cho LineString
  line_color?: string;
  line_width?: number;
  line_dash?: 'solid' | 'dashed' | 'dotted';

  // Thông số 3D đơn giản cho Cesium LineString (Drain Pipe / Drainage Channel)
  pipe_diameter_m?: number;
  default_depth_m?: number;
  pipe_3d_color?: string;
  pipe_3d_opacity?: number;

  // Style Polygon
  polygon_fill_color?: string;
  polygon_stroke_color?: string;
  polygon_fill_opacity?: number;

  // Dự phòng style nâng cao
  style_json?: string;

  treatment_capacity_m3d?: number;       // Công suất xử lý (m³/ngày)
  treatment_technology?: string;          // Công nghệ xử lý (VD: AAO, MBR, SBR, MBBR, ...)
  discharge_standard?: string;            // Tiêu chuẩn xả thải (VD: QCVN 14:2008 cột A)
  plant_area_m2?: number;                 // Diện tích mặt bằng (m²)
  receiving_water_body?: string;          // Nguồn tiếp nhận (sông, biển, hồ, ...)
  sludge_treatment_method?: string;       // Phương pháp xử lý bùn thải
  power_consumption_kwh_m3?: number;      // Tiêu thụ điện (kWh/m³)
  chemical_dosing?: string;               // Hóa chất sử dụng (VD: PAC, polymer, Chlorine)
  automation_level?: 'Manual' | 'Semi-Auto' | 'Full-Auto';  // Mức tự động hóa
  scada_integrated?: boolean;             // Tích hợp SCADA

  is_active?: 0 | 1;
  notes?: string;
}

export interface DrainageConditionStyle {
  name: string;
  condition_level?: string;
  display_name?: string;
  color?: string;
  line_color?: string;
  icon_color?: string;
  polygon_fill_color?: string;
  polygon_stroke_color?: string;
  badge_text?: string;
  badge_color?: string;
  z_index?: number;
  blink?: 0 | 1;
  is_active?: 0 | 1;
}

export interface DrainageMapStyle {
  render_geometry_type?: 'Point' | 'LineString' | 'Polygon';
  cesium_render_type?: 'Billboard' | 'Model' | 'Polyline' | 'PolylineVolume' | 'Polygon';

  // Point style (giống Green Tree Species)
  default_2d?: string;
  default_model_3d_url?: string;
  default_3d_properties?: string;

  // LineString 2D
  line_color?: string;
  line_width?: number;
  line_dash?: 'solid' | 'dashed' | 'dotted';

  // LineString 3D Cesium
  pipe_diameter_m?: number;
  default_depth_m?: number;
  pipe_3d_color?: string;
  pipe_3d_opacity?: number;

  // Polygon
  polygon_fill_color?: string;
  polygon_stroke_color?: string;
  polygon_fill_opacity?: number;

  // Override từ Condition Style
  color?: string;
  icon_color?: string;
  badge_text?: string;
  badge_color?: string;
  z_index?: number;
  blink?: boolean;
}

export interface DrainageMapAsset {
  gis_id: string;
  frappe_name?: string;
  asset_code?: string;
  asset_name?: string;
  asset_subtype: 'Drain Pipe' | 'Catch Basin' | 'Drain Inlet' | 'Drainage Channel' | 'Drainage Outfall' | 'Retention Pond' | 'Pumping Station' | 'Water Treatment Plant' | 'Wastewater Treatment Station';
  spec_id?: string;
  geometry: GeoJSON.Geometry;
  latest_condition_level?: string;
  is_pump_active?: boolean;
  map_style: DrainageMapStyle;
  model3d_url?: string;
  model3d_properties?: string;
}
