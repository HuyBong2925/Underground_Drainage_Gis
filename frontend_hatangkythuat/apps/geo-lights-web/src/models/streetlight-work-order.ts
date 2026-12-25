import type { PlanPriorityLevel, PlannedAction } from './streetlight-plan';

export type StreetlightWorkType =
  | 'Repair'
  | 'Replace'
  | 'Inspect'
  | 'Clean'
  | 'Upgrade'
  | 'Install'
  | 'Decommission';

export type WorkOrderStatus =
  | 'Chưa xử lý'
  | 'Đang thực hiện'
  | 'Chờ nghiệm thu'
  | 'Đã nghiệm thu đạt'
  | 'Nghiệm thu không đạt';

export interface StreetlightWorkOrderAsset {
  name?: string;
  streetlight_mapping?: string;
  tree_mapping?: string;
  planned_action?: PlannedAction;
  note?: string;
}

export interface StreetlightWorkOrder {
  name?: string;
  work_order_code: string;
  plan?: string;
  plan_name?: string;
  work_type?: StreetlightWorkType;
  area?: string;
  assigned_unit?: string;
  assigned_person?: string;
  issued_by?: string;
  issue_date?: string;
  expected_start_date?: string;
  expected_end_date?: string;
  priority_level?: PlanPriorityLevel;
  status?: WorkOrderStatus;
  description?: string;
  work_order_trees?: StreetlightWorkOrderAsset[];
}
