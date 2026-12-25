// ========================
// BIMSpace Dashboard API Tests
// ========================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mockFetchResponse } from '../../setup';
import {
  getIssueStatistics,
  getGanttData,
  getSCurveData,
  getProgressHistory,
} from '@/lib/services/bimspaceDashboardApi';
import {
  mockIssueStatistics,
  mockGanttData,
  mockSCurveData,
  mockProgressHistory,
} from '@/lib/mocks/bimspaceDashboard';

describe('BIMSpace Dashboard API', () => {
  // ========================
  // getIssueStatistics
  // ========================

  describe('getIssueStatistics', () => {
    it('should fetch issue statistics successfully', async () => {
      mockFetchResponse({ message: mockIssueStatistics });

      const result = await getIssueStatistics({ project: 'PRJ-001' });

      expect(result).toEqual(mockIssueStatistics);
      expect(result.total).toBe(156);
      expect(result.open).toBe(42);
      expect(result.by_status).toHaveLength(3);
    });

    it('should include optional date filters', async () => {
      mockFetchResponse({ message: mockIssueStatistics });

      await getIssueStatistics({
        project: 'PRJ-001',
        from_date: '2024-01-01',
        to_date: '2024-12-31',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('from_date=2024-01-01'),
        expect.anything()
      );
    });

    it('should throw on 401 (auth error)', async () => {
      mockFetchResponse(null, 401);

      await expect(getIssueStatistics({ project: 'PRJ-001' })).rejects.toThrow('Authentication');
    });

    it('should throw on server error', async () => {
      mockFetchResponse({ error: 'Internal error' }, 500);

      await expect(getIssueStatistics({ project: 'PRJ-001' })).rejects.toThrow();
    });
  });

  // ========================
  // getGanttData
  // ========================

  describe('getGanttData', () => {
    it('should fetch gantt data successfully', async () => {
      mockFetchResponse({ message: mockGanttData });

      const result = await getGanttData({ project: 'PRJ-001' });

      expect(result.tasks).toBeInstanceOf(Array);
      expect(result.tasks.length).toBeGreaterThan(0);
      expect(result.tasks[0]).toHaveProperty('id');
      expect(result.tasks[0]).toHaveProperty('name');
      expect(result.tasks[0]).toHaveProperty('start');
      expect(result.tasks[0]).toHaveProperty('end');
    });

    it('should include milestone filter', async () => {
      mockFetchResponse({ message: mockGanttData });

      await getGanttData({
        project: 'PRJ-001',
        include_milestones: true,
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('include_milestones=true'),
        expect.anything()
      );
    });

    it('should throw on 401', async () => {
      mockFetchResponse(null, 401);

      await expect(getGanttData({ project: 'PRJ-001' })).rejects.toThrow('Authentication');
    });

    it('should throw on 403 (after CSRF retry)', async () => {
      // Note: This is a GET request, so no CSRF needed
      mockFetchResponse({ error: 'Forbidden' }, 403);

      await expect(getGanttData({ project: 'PRJ-001' })).rejects.toThrow();
    });
  });

  // ========================
  // getSCurveData
  // ========================

  describe('getSCurveData', () => {
    it('should fetch S-curve data successfully', async () => {
      mockFetchResponse({ message: mockSCurveData });

      const result = await getSCurveData({ project: 'PRJ-001' });

      expect(result.dates).toBeInstanceOf(Array);
      expect(result.planned).toBeInstanceOf(Array);
      expect(result.actual).toBeInstanceOf(Array);
      expect(result.dates.length).toBe(result.planned.length);
    });

    it('should include forecast option', async () => {
      mockFetchResponse({ message: mockSCurveData });

      await getSCurveData({
        project: 'PRJ-001',
        include_forecast: true,
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('include_forecast=true'),
        expect.anything()
      );
    });

    it('should throw on 401', async () => {
      mockFetchResponse(null, 401);

      await expect(getSCurveData({ project: 'PRJ-001' })).rejects.toThrow('Authentication');
    });

    it('should handle empty data', async () => {
      mockFetchResponse({
        message: { dates: [], planned: [], actual: [] },
      });

      const result = await getSCurveData({ project: 'PRJ-EMPTY' });

      expect(result.dates).toEqual([]);
      expect(result.planned).toEqual([]);
    });
  });

  // ========================
  // getProgressHistory
  // ========================

  describe('getProgressHistory', () => {
    it('should fetch progress history successfully', async () => {
      mockFetchResponse({ message: mockProgressHistory });

      const result = await getProgressHistory({ project: 'PRJ-001' });

      expect(result.entries).toBeInstanceOf(Array);
      expect(result.project).toBeDefined();
      expect(result.total_progress).toBeGreaterThanOrEqual(0);
    });

    it('should include component filter', async () => {
      mockFetchResponse({ message: mockProgressHistory });

      await getProgressHistory({
        project: 'PRJ-001',
        component: 'foundation',
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('component=foundation'),
        expect.anything()
      );
    });

    it('should include limit param', async () => {
      mockFetchResponse({ message: mockProgressHistory });

      await getProgressHistory({
        project: 'PRJ-001',
        limit: 10,
      });

      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('limit=10'),
        expect.anything()
      );
    });

    it('should throw on 401', async () => {
      mockFetchResponse(null, 401);

      await expect(getProgressHistory({ project: 'PRJ-001' })).rejects.toThrow('Authentication');
    });
  });

  // ========================
  // Common error scenarios
  // ========================

  describe('Common error handling', () => {
    const endpoints = [
      { name: 'getIssueStatistics', fn: () => getIssueStatistics({ project: 'PRJ' }) },
      { name: 'getGanttData', fn: () => getGanttData({ project: 'PRJ' }) },
      { name: 'getSCurveData', fn: () => getSCurveData({ project: 'PRJ' }) },
      { name: 'getProgressHistory', fn: () => getProgressHistory({ project: 'PRJ' }) },
    ];

    endpoints.forEach(({ name, fn }) => {
      it(`${name} should handle network error`, async () => {
        vi.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('Network error'));

        await expect(fn()).rejects.toThrow('Network error');
      });
    });
  });
});
