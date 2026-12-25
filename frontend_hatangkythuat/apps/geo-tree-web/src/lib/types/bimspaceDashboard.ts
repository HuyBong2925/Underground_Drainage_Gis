// ========================
// BIMSpace Dashboard API Types
// Types for issue statistics, gantt, S-curve, and progress history endpoints
// ========================

// --- Issue Statistics ---

export interface IssueStatusCount {
  status: string;
  count: number;
}

export interface IssuePriorityCount {
  priority: string;
  count: number;
}

export interface IssueStatistics {
  total: number;
  open: number;
  closed: number;
  critical: number;
  by_status: IssueStatusCount[];
  by_priority: IssuePriorityCount[];
}

export interface IssueStatisticsParams {
  project?: string;
  from_date?: string;
  to_date?: string;
}

// --- Gantt Chart ---

export interface GanttTask {
  id: string;
  name: string;
  start: string; // ISO date
  end: string;   // ISO date
  progress: number; // 0-100
  dependencies?: string[]; // IDs of dependent tasks
  parent?: string; // Parent task ID for hierarchical view
  color?: string;
  is_milestone?: boolean;
}

export interface GanttData {
  tasks: GanttTask[];
  project_start?: string;
  project_end?: string;
}

export interface GanttDataParams {
  project: string;
  from_date?: string;
  to_date?: string;
  include_milestones?: boolean;
}

// --- S-Curve ---

export interface SCurveData {
  dates: string[];      // Array of ISO dates
  planned: number[];    // Planned progress values (cumulative %)
  actual: number[];     // Actual progress values (cumulative %)
  baseline?: number[];  // Baseline progress values (if available)
  forecast?: number[];  // Forecasted progress (if available)
}

export interface SCurveDataParams {
  project: string;
  from_date?: string;
  to_date?: string;
  include_forecast?: boolean;
}

// --- Progress History ---

export interface ProgressHistoryEntry {
  date: string;        // ISO date
  progress: number;    // Progress value (0-100)
  component?: string;  // Component/module name if tracking by component
  notes?: string;      // Optional notes for this entry
  recorded_by?: string;
}

export interface ProgressHistory {
  entries: ProgressHistoryEntry[];
  project: string;
  total_progress: number; // Current overall progress
}

export interface ProgressHistoryParams {
  project: string;
  from_date?: string;
  to_date?: string;
  component?: string;
  limit?: number;
}

// --- Common BIMSpace Project Params ---

export interface BimspaceProjectParams {
  project: string;
}

// --- API Response wrapper (for whitelist methods) ---

export interface BimspaceApiResponse<T> {
  message: T;
}
