export type TreeGroup =
  | 'Shade Tree'
  | 'Landscape Tree'
  | 'Flowering Tree'
  | 'Conservation Tree'
  | 'Other';

export interface GreenTreeSpecies {
  name?: string;
  species_code: string;
  species_name: string;
  scientific_name?: string;
  growth_characteristics?: string;
  tree_group?: TreeGroup;
  average_height?: number;
  average_canopy_diameter?: number;
  root_characteristics?: string;
  default_model_3d_url?: string;
  default_3d_properties?: string;
  default_2d?: string;
  risk_notes?: string;
  is_active?: boolean;
}
