export interface UndergroundIncidentAction {
  action_datetime?: string;
  action_by?: string;
  action_note?: string;
  action_status?: 'Received' | 'Coordinated' | 'In Progress' | 'Completed' | 'Closed';
}

export interface UndergroundIncidentAsset {
  asset?: string;
  drainage_asset?: string;
  water_supply_asset?: string;
  asset_subtype?: string;
  defect_description?: string;
}

export interface UndergroundIncident {
  name: string;
  incident_code: string;
  incident_datetime: string;
  incident_source?: string;
  reporter_name?: string;
  reporter_phone?: string;
  incident_type?: string;
  incident_level?: string;
  affected_subzone?: string;
  affected_catchment?: string;
  infrastructure_type?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';
  incident_details?: Record<string, any> | string;
  flooding_confirmed?: 0 | 1;
  flooding_depth_cm?: number;
  flooding_area_m2?: number;
  description?: string;
  location_description?: string;
  assigned_unit?: string;
  status?: 'New' | 'Assigned' | 'In Progress' | 'Resolved' | 'Closed' | 'Cancelled';
  related_work_order?: string;
  related_flood_event?: string;
  resolved_datetime?: string;
  resolution_note?: string;
  incident_actions?: UndergroundIncidentAction[];
  asset_list?: UndergroundIncidentAsset[];
}

