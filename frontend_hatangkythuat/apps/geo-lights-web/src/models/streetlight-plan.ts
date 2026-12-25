export type StreetlightPlanType =
  | 'Periodic Maintenance'
  | 'Repair & Replacement'
  | 'Emergency Treatment'
  | 'Upgrade'
  | 'New Installation';

export type PlanPriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';

export type PlanStatus =
  | 'Nháp'
  | 'Chờ duyệt'
  | 'Đã duyệt'
  | 'Đang xử lý'
  | 'Hoàn thành'
  | 'Hủy';

export type PlannedAction =
  | 'Inspect'
  | 'Repair'
  | 'Replace'
  | 'Clean'
  | 'Upgrade';

export type PlanItemWorkStatus =
  | 'Not Assigned'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Not Performed';

export interface StreetlightPlanItem {
  name?: string;
  tree_mapping?: string;
  planned_action?: PlannedAction;
  priority_level?: PlanPriorityLevel;
  estimated_work_date?: string;
  note?: string;
  work_status?: PlanItemWorkStatus;
}

export interface StreetlightPlan {
  name?: string;
  plan_code: string;
  plan_name: string;
  plan_type?: StreetlightPlanType;
  area?: string;
  management_unit?: string;
  start_date?: string;
  end_date?: string;
  created_by_person?: string;
  approved_by_person?: string;
  priority_level?: PlanPriorityLevel;
  plan_status?: PlanStatus;
  status?: PlanStatus;
  description?: string;
  related_incidents?: { incident: string }[];
  related_inspections?: { inspection: string }[];
  total_streetlight_count?: number;
  completed_streetlight_count?: number;
  plan_items?: StreetlightPlanItem[];
  // Backward compatibility with tree model
  total_tree_count?: number;
  completed_tree_count?: number;
}
