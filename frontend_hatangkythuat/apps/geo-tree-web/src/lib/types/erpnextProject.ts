// ========================
// ERPNext Project & Task Types
// Matching ERPNext/BIMSpace doctype fields
// ========================

// --- Project ---

export type ERPNextProjectStatus = 'Open' | 'Completed' | 'Cancelled';

export type ERPNextProjectPriority = 'Medium' | 'Low' | 'High';

export interface ERPNextProject {
  name: string; // doctype ID, e.g. "PRJ-0001"
  project_name: string;
  status: ERPNextProjectStatus;
  project_type?: string;
  priority?: ERPNextProjectPriority;
  company?: string;
  department?: string;
  cost_center?: string;
  expected_start_date?: string;
  expected_end_date?: string;
  percent_complete?: number;
  is_active?: string; // "Yes" | "No"
  notes?: string;
  estimated_costing?: number;
  total_costing_amount?: number;
  total_billable_amount?: number;
  total_billed_amount?: number;
  total_consumed_material_cost?: number;
  total_purchase_cost?: number;
  total_expense_claim?: number;
  owner?: string;
  creation?: string;
  modified?: string;
}

/** Extended detail from BIMSpace get_project_detail (link fields resolved to display values) */
export interface ERPNextProjectDetail extends ERPNextProject {
  project_type_display?: string;
  company_display?: string;
  department_display?: string;
  cost_center_display?: string;
  // TODO: validate additional fields against live API response
}

// --- Task ---

export type ERPNextTaskStatus =
  | 'Open'
  | 'Working'
  | 'Pending Review'
  | 'Overdue'
  | 'Completed'
  | 'Cancelled';

export type ERPNextTaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface ERPNextTask {
  name: string;
  subject: string;
  project?: string;
  status: ERPNextTaskStatus;
  priority?: ERPNextTaskPriority;
  exp_start_date?: string;
  exp_end_date?: string;
  progress?: number;
  description?: string;
  parent_task?: string;
  is_group?: 0 | 1;
  owner?: string;
  creation?: string;
  modified?: string;
}

// --- Project Type Catalog ---

export interface ProjectType {
  name: string;
  label: string;
}

// --- Payloads ---

export interface CreateERPNextProjectPayload {
  project_name: string;
  project_type?: string;
  status?: ERPNextProjectStatus;
  priority?: ERPNextProjectPriority;
  company?: string;
  expected_start_date?: string;
  expected_end_date?: string;
  estimated_costing?: number;
  notes?: string;
  owner?: string;
}

export type UpdateERPNextProjectPayload = Partial<Omit<CreateERPNextProjectPayload, 'owner'>>;

export interface CreateERPNextTaskPayload {
  subject: string;
  project?: string;
  status?: ERPNextTaskStatus;
  priority?: ERPNextTaskPriority;
  exp_start_date?: string;
  exp_end_date?: string;
  description?: string;
  parent_task?: string;
  is_group?: 0 | 1;
}

export type UpdateERPNextTaskPayload = Partial<CreateERPNextTaskPayload>;

// --- List query params ---

export interface ERPNextListParams {
  fields?: string[];
  filters?: Record<string, any>;
  order_by?: string;
  limit_page_length?: number;
  limit_start?: number;
}
