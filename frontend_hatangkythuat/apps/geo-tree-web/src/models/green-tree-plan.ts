export type PlanType =
  | 'Periodic Pruning'
  | 'Periodic Maintenance'
  | 'Dangerous Tree Treatment'
  | 'Post-Storm Treatment'
  | 'Replacement Planting';

export type PlanPriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';

export type PlanStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

export type PlannedAction =
  | 'Prune'
  | 'Maintain'
  | 'Support'
  | 'Pest Treatment'
  | 'Remove'
  | 'Replant';

export type PlanItemWorkStatus =
  | 'Not Assigned'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Not Performed';

export interface GreenTreePlanItem {
  name?: string;
  tree_mapping?: string;
  planned_action?: PlannedAction;
  priority_level?: PlanPriorityLevel;
  estimated_work_date?: string;
  note?: string;
  work_status?: PlanItemWorkStatus;
}

export interface GreenTreePlanIncident {
  name?: string;
  incident: string;
}

export interface GreenTreePlanInspection {
  name?: string;
  inspection: string;
}

export interface GreenTreePlan {
  name?: string;
  plan_code: string;
  plan_name: string;
  plan_type?: PlanType;
  area?: string;
  management_unit?: string;
  start_date?: string;
  end_date?: string;
  created_by_person?: string;
  approved_by_person?: string;
  priority_level?: PlanPriorityLevel;
  plan_status?: PlanStatus;
  description?: string;
  total_tree_count?: number;
  completed_tree_count?: number;
  plan_items?: GreenTreePlanItem[];
  related_incidents?: GreenTreePlanIncident[];
  related_inspections?: GreenTreePlanInspection[];
}
