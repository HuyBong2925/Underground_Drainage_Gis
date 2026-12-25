export type LightingCategory =
  | 'Road Lighting'
  | 'Decorative Lighting'
  | 'Park Lighting'
  | 'Security Lighting'
  | 'Other';

export interface StreetlightType {
  name?: string;
  type_code: string;
  type_name: string;
  lighting_category?: LightingCategory;
  wattage?: number;
  lamp_type?: string;
  pole_height?: number;
  luminous_flux?: number;
  color_temperature?: number;
  average_lifespan?: number;
  default_model_3d_url?: string;
  default_3d_properties?: string;
  default_2d?: string;
  description?: string;
  maintenance_notes?: string;
  risk_notes?: string;
  notes?: string;
  is_active?: boolean;
  // Backward compatibility with tree species model
  species_code?: string;
  species_name?: string;
}
