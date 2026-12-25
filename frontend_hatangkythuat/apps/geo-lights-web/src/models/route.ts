export type RouteType = 'Main Road' | 'Branch Road' | 'Alley' | 'Median Strip';

export interface Route {
  name?: string;
  route_code: string;
  route_name: string;
  route_type?: RouteType;
  ward_name?: string;
  length_km?: number;
  description?: string;
  is_active?: boolean;
}
