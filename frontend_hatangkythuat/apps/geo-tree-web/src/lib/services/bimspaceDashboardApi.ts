// ========================
// BIMSpace Dashboard API Service
// Endpoints for issue statistics, gantt, S-curve, and progress history
// All calls go through frappeClient (which uses /api/frappe proxy)
// ========================

import { frappeClient } from './frappeClient';
import type {
  IssueStatistics,
  IssueStatisticsParams,
  GanttData,
  GanttDataParams,
  SCurveData,
  SCurveDataParams,
  ProgressHistory,
  ProgressHistoryParams,
} from '../types/bimspaceDashboard';

// ========================
// API Methods
// ========================

/**
 * Get issue statistics for a project
 * Endpoint: bimspace.issues.api.issues.get_issue_statistics
 */
export async function getIssueStatistics(
  params: IssueStatisticsParams
): Promise<IssueStatistics> {
  return frappeClient.callMethod<IssueStatistics>(
    'bimspace.issues.api.issues.get_issue_statistics',
    params
  );
}

/**
 * Get Gantt chart data for a project
 * Endpoint: bimspace.progress.api.progress.get_gantt_data
 */
export async function getGanttData(
  params: GanttDataParams
): Promise<GanttData> {
  return frappeClient.callMethod<GanttData>(
    'bimspace.progress.api.progress.get_gantt_data',
    params
  );
}

/**
 * Get S-Curve data for a project
 * Endpoint: bimspace.progress.api.progress.get_s_curve_data
 */
export async function getSCurveData(
  params: SCurveDataParams
): Promise<SCurveData> {
  return frappeClient.callMethod<SCurveData>(
    'bimspace.progress.api.progress.get_s_curve_data',
    params
  );
}

/**
 * Get progress history for a project
 * Endpoint: bimspace.progress.api.progress.get_progress_history
 */
export async function getProgressHistory(
  params: ProgressHistoryParams
): Promise<ProgressHistory> {
  return frappeClient.callMethod<ProgressHistory>(
    'bimspace.progress.api.progress.get_progress_history',
    params
  );
}

// ========================
// Exported API object
// ========================

export const bimspaceDashboardApi = {
  getIssueStatistics,
  getGanttData,
  getSCurveData,
  getProgressHistory,
};
