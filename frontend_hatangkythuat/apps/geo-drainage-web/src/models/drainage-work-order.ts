export interface UndergroundWorkOrderAsset {
  asset?: string;
  drainage_asset?: string;
  water_supply_asset?: string;
  planned_action?: string;
  target_component?: string;
  note?: string;
  source_incident?: string;
  source_inspection?: string;
  work_status?: string;
}

export interface UndergroundWorkOrder {
  name: string;
  work_order_code: string;
  source_incident?: string;
  source_inspection?: string;
  work_type?: string;
  area?: string;
  drainage_subzone?: string;
  catchment_zone?: string;
  infrastructure_type?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';
  assigned_unit?: string;
  assigned_person?: string;
  issued_by?: string;
  issue_date?: string;
  expected_start_date?: string;
  expected_end_date?: string;
  priority_level?: string;
  status?: 'New' | 'Assigned' | 'Accepted' | 'In Progress' | 'On Hold' | 'Completed Pending Acceptance' | 'Accepted Completed' | 'Failed' | 'Closed';
  description?: string;
  asset_list?: UndergroundWorkOrderAsset[];
}
