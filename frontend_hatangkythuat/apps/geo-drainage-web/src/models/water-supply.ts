export interface WaterSupplyAsset {
  name: string;
  gis_id: string;
  id_directory?: string;
  asset_code?: string;
  asset_name?: string;
  asset_subtype?: 'Water Pipe' | 'Water Valve' | 'Water Hydrant' | 'Air Valve' | 'PRV Valve';
  spec_id?: string;
  project_id?: string;
  area_code?: string;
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

export interface WaterSupplyAssetSpec {
  name: string;
  spec_code: string;
  spec_name: string;
  asset_subtype?: 'Water Pipe' | 'Water Valve' | 'Water Hydrant' | 'Air Valve' | 'PRV Valve';
  manufacturer?: string;
  standard_code?: string;
  nominal_size?: string;
  rated_capacity?: number;
  design_lifespan_years?: number;
  unit_cost?: number;

  default_2d?: string;
  default_model_3d_url?: string;
  default_3d_properties?: string; // JSON string

  render_geometry_type?: 'Point' | 'LineString' | 'Polygon';
  cesium_render_type?: 'Billboard' | 'Model' | 'Polyline' | 'PolylineVolume' | 'Polygon';

  // 2D LineString
  line_color?: string;
  line_width?: number;
  line_dash?: 'solid' | 'dashed' | 'dotted';

  // 3D LineString (Water Pipe)
  pipe_diameter_m?: number;
  default_depth_m?: number;
  pipe_3d_color?: string;
  pipe_3d_opacity?: number;

  // Polygon
  polygon_fill_color?: string;
  polygon_stroke_color?: string;
  polygon_fill_opacity?: number;

  style_json?: string;
  is_active?: 0 | 1;
  notes?: string;
}

export interface WaterSupplyMapStyle {
  render_geometry_type?: 'Point' | 'LineString' | 'Polygon';
  cesium_render_type?: 'Billboard' | 'Model' | 'Polyline' | 'PolylineVolume' | 'Polygon';

  default_2d?: string;
  default_model_3d_url?: string;
  default_3d_properties?: string;

  line_color?: string;
  line_width?: number;
  line_dash?: 'solid' | 'dashed' | 'dotted';

  pipe_diameter_m?: number;
  default_depth_m?: number;
  pipe_3d_color?: string;
  pipe_3d_opacity?: number;

  polygon_fill_color?: string;
  polygon_stroke_color?: string;
  polygon_fill_opacity?: number;

  color?: string;
  icon_color?: string;
  badge_text?: string;
  badge_color?: string;
  z_index?: number;
  blink?: boolean;
}

export interface WaterSupplyMapAsset {
  gis_id: string;
  frappe_name?: string;
  asset_code?: string;
  asset_name?: string;
  asset_subtype: 'Water Pipe' | 'Water Valve' | 'Water Hydrant' | 'Air Valve' | 'PRV Valve';
  spec_id?: string;
  geometry: GeoJSON.Geometry;
  latest_condition_level?: string;
  map_style: WaterSupplyMapStyle;
  model3d_url?: string;
  model3d_properties?: string;
}
