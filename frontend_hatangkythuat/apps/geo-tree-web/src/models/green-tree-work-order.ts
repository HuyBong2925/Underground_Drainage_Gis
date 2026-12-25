import type { PlanPriorityLevel, PlannedAction } from './green-tree-plan';

export type WorkType =
  | 'Prune'
  | 'Maintain'
  | 'Remove'
  | 'Replant'
  | 'Emergency Treatment';

export type WorkOrderStatus =
  | 'New'
  | 'Assigned'
  | 'Accepted'
  | 'In Progress'
  | 'On Hold'
  | 'Completed Pending Acceptance'
  | 'Accepted Completed'
  | 'Failed'
  | 'Closed';

export interface GreenTreeWorkOrderTree {
  name?: string;
  tree_mapping?: string;
  planned_action?: PlannedAction;
  note?: string;
}

export interface GreenTreeWorkOrder {
  name?: string;
  work_order_code: string;
  plan?: string;
  plan_name?: string;
  work_type?: WorkType;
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
  work_order_trees?: GreenTreeWorkOrderTree[];
}
