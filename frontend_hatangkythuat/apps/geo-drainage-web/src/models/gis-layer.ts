export interface GISLayerProperty {
  name_properties: string;
  code_properties: string;
  type_properties: 'string' | 'text' | 'float' | 'int' | 'bool' | 'date';
  default_value?: string;
  order_properties?: number;
  is_show?: 0 | 1 | boolean;
}

export interface GISLayer {
  name: string;
  infrastructure_type: 'DRAINAGE' | 'WATER_SUPPLY';
  asset_subtype: string;
  gis_directory_id: string;
  display_name_vi: string;
  is_active: 0 | 1;
  layer_properties: GISLayerProperty[];
}
