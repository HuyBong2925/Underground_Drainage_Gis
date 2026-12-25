// ========================
// BIMSpace Dashboard Mock Data
// For testing and mock mode
// ========================

import type {
  IssueStatistics,
  GanttData,
  GanttTask,
  SCurveData,
  ProgressHistory,
  ProgressHistoryEntry,
} from '../types/bimspaceDashboard';

// ========================
// Issue Statistics Mock
// ========================

export const mockIssueStatistics: IssueStatistics = {
  total: 156,
  open: 42,
  closed: 98,
  critical: 8,
  by_status: [
    { status: 'Open', count: 42 },
    { status: 'In Progress', count: 16 },
    { status: 'Closed', count: 98 },
  ],
  by_priority: [
    { priority: 'Critical', count: 8 },
    { priority: 'High', count: 23 },
    { priority: 'Medium', count: 67 },
    { priority: 'Low', count: 58 },
  ],
};

// ========================
// Gantt Data Mock
// ========================

const today = new Date();
const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result.toISOString().split('T')[0];
};

const mockGanttTasks: GanttTask[] = [
  {
    id: 'TASK-001',
    name: 'Khảo sát hiện trạng',
    start: addDays(today, -30),
    end: addDays(today, -20),
    progress: 100,
    color: '#4CAF50',
  },
  {
    id: 'TASK-002',
    name: 'Thiết kế chi tiết',
    start: addDays(today, -20),
    end: addDays(today, -5),
    progress: 100,
    dependencies: ['TASK-001'],
    color: '#4CAF50',
  },
  {
    id: 'TASK-003',
    name: 'Phê duyệt thiết kế',
    start: addDays(today, -5),
    end: addDays(today, -3),
    progress: 100,
    dependencies: ['TASK-002'],
    is_milestone: true,
    color: '#FF9800',
  },
  {
    id: 'TASK-004',
    name: 'Thi công móng',
    start: addDays(today, -3),
    end: addDays(today, 10),
    progress: 65,
    dependencies: ['TASK-003'],
    color: '#2196F3',
  },
  {
    id: 'TASK-005',
    name: 'Thi công thân',
    start: addDays(today, 10),
    end: addDays(today, 40),
    progress: 0,
    dependencies: ['TASK-004'],
    color: '#9E9E9E',
  },
  {
    id: 'TASK-006',
    name: 'Hoàn thiện',
    start: addDays(today, 40),
    end: addDays(today, 55),
    progress: 0,
    dependencies: ['TASK-005'],
    color: '#9E9E9E',
  },
  {
    id: 'TASK-007',
    name: 'Nghiệm thu hoàn thành',
    start: addDays(today, 55),
    end: addDays(today, 57),
    progress: 0,
    dependencies: ['TASK-006'],
    is_milestone: true,
    color: '#9E9E9E',
  },
];

export const mockGanttData: GanttData = {
  tasks: mockGanttTasks,
  project_start: addDays(today, -30),
  project_end: addDays(today, 57),
};

// ========================
// S-Curve Data Mock
// ========================

const generateSCurveDates = (): string[] => {
  const dates: string[] = [];
  for (let i = -30; i <= 60; i += 5) {
    dates.push(addDays(today, i));
  }
  return dates;
};

const generatePlannedProgress = (length: number): number[] => {
  const planned: number[] = [];
  for (let i = 0; i < length; i++) {
    // S-curve shape: slow start, fast middle, slow end
    const x = i / (length - 1);
    const progress = Math.round(100 / (1 + Math.exp(-10 * (x - 0.5))));
    planned.push(progress);
  }
  return planned;
};

const generateActualProgress = (planned: number[], currentIndex: number): number[] => {
  const actual: number[] = [];
  for (let i = 0; i < planned.length; i++) {
    if (i <= currentIndex) {
      // Slight variance from planned (-5% to +5%)
      const variance = (Math.random() - 0.5) * 10;
      actual.push(Math.max(0, Math.min(100, Math.round(planned[i] + variance))));
    } else {
      actual.push(0); // No actual data for future dates
    }
  }
  return actual;
};

const sCurveDates = generateSCurveDates();
const plannedProgress = generatePlannedProgress(sCurveDates.length);
const currentDateIndex = 6; // Approximately today in the mock data

export const mockSCurveData: SCurveData = {
  dates: sCurveDates,
  planned: plannedProgress,
  actual: generateActualProgress(plannedProgress, currentDateIndex),
  baseline: plannedProgress.map((p) => Math.max(0, p - 5)), // Baseline slightly behind
};

// ========================
// Progress History Mock
// ========================

const generateProgressHistory = (): ProgressHistoryEntry[] => {
  const entries: ProgressHistoryEntry[] = [];
  let currentProgress = 0;
  
  for (let i = -30; i <= 0; i += 3) {
    currentProgress = Math.min(100, currentProgress + Math.random() * 8);
    entries.push({
      date: addDays(today, i),
      progress: Math.round(currentProgress),
      notes: i === -30 ? 'Khởi công dự án' : 
             i === -15 ? 'Hoàn thành thiết kế' :
             i === 0 ? 'Tiến độ hôm nay' : undefined,
      recorded_by: 'system',
    });
  }
  
  return entries;
};

export const mockProgressHistory: ProgressHistory = {
  entries: generateProgressHistory(),
  project: 'PRJ-MOCK-001',
  total_progress: 45,
};

// ========================
// Factory functions for custom mock data
// ========================

export function createMockIssueStatistics(
  overrides: Partial<IssueStatistics> = {}
): IssueStatistics {
  return { ...mockIssueStatistics, ...overrides };
}

export function createMockGanttData(
  overrides: Partial<GanttData> = {}
): GanttData {
  return { ...mockGanttData, ...overrides };
}

export function createMockSCurveData(
  overrides: Partial<SCurveData> = {}
): SCurveData {
  return { ...mockSCurveData, ...overrides };
}

export function createMockProgressHistory(
  overrides: Partial<ProgressHistory> = {}
): ProgressHistory {
  return { ...mockProgressHistory, ...overrides };
}
