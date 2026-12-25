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
