export type AreaType =
  | 'Ward'
  | 'Road Segment'
  | 'Park'
  | 'Median Strip'
  | 'Residential Area'
  | 'Other Public Area';

export interface Area {
  name?: string;
  area_code: string;
  area_name: string;
  area_type?: AreaType;
  ward_name?: string;
  province_name?: string;
  management_unit?: string;
  geometry_type?: string;
  geo_json?: string;
  area_m2?: number;
  description?: string;
  is_active?: boolean;
  app_name?: string;
}
