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
