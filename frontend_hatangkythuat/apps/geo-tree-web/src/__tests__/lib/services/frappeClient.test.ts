// ========================
// FrappeClient Tests
// ========================

import { describe, it, expect, beforeEach } from 'vitest';
import { mockFetchResponse, mockFetchSequence, mockFetch } from '../../setup';
import {
  FrappeClient,
  FrappeAuthError,
  FrappeCsrfError,
  FrappeApiError,
} from '@/lib/services/frappeClient';

describe('FrappeClient', () => {
  let client: FrappeClient;

  beforeEach(() => {
    // Create fresh client for each test to reset CSRF cache
    client = new FrappeClient();
  });

  // ========================
  // callMethod (GET) tests
  // ========================

  describe('callMethod (GET)', () => {
    it('should successfully call a whitelisted method', async () => {
      const mockData = { items: [1, 2, 3], total: 3 };
      mockFetchResponse({ message: mockData });

      const result = await client.callMethod('test.api.get_items', { limit: 10 });

      expect(result).toEqual(mockData);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/frappe/method/test.api.get_items'),
        expect.anything()
      );
    });

    it('should include query params in URL', async () => {
      mockFetchResponse({ message: {} });

      await client.callMethod('test.api.search', { query: 'hello', page: 1 });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('query=hello'),
        expect.anything()
      );
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('page=1'),
        expect.anything()
      );
    });

    it('should throw FrappeAuthError on 401', async () => {
      mockFetchResponse(null, 401);

      await expect(client.callMethod('test.api.protected')).rejects.toThrow(FrappeAuthError);
    });

    it('should throw FrappeApiError on other errors', async () => {
      mockFetchResponse({ error: 'Server error' }, 500);

      await expect(client.callMethod('test.api.broken')).rejects.toThrow(FrappeApiError);
    });

    it('should handle empty params', async () => {
      mockFetchResponse({ message: 'ok' });

      const result = await client.callMethod('test.api.no_params');

      expect(result).toBe('ok');
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/frappe/method/test.api.no_params',
        expect.anything()
      );
    });
  });

  // ========================
  // callMethodPost (POST + CSRF) tests
  // ========================

  describe('callMethodPost (POST + CSRF)', () => {
    it('should fetch CSRF token and include in POST request', async () => {
      // First call: CSRF token fetch
      // Second call: actual POST
      mockFetchSequence([
        { status: 200, data: { message: { csrf_token: 'test-csrf-token' } } },
        { status: 200, data: { message: { success: true } } },
      ]);

      const result = await client.callMethodPost('test.api.create', { name: 'Test' });

      expect(result).toEqual({ success: true });
      expect(mockFetch).toHaveBeenCalledTimes(2);
      
      // Second call should include CSRF header
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('test.api.create'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'X-Frappe-CSRF-Token': 'test-csrf-token',
          }),
        })
      );
    });

    it('should retry once on 403 with fresh CSRF token', async () => {
      mockFetchSequence([
        // First CSRF fetch
        { status: 200, data: { message: 'old-csrf' } },
        // First POST - 403
        { status: 403, data: { error: 'CSRF mismatch' } },
        // Second CSRF fetch
        { status: 200, data: { message: 'new-csrf' } },
        // Second POST - success
        { status: 200, data: { message: { created: true } } },
      ]);

      const result = await client.callMethodPost('test.api.create', { data: 'test' });

      expect(result).toEqual({ created: true });
      expect(mockFetch).toHaveBeenCalledTimes(4);
    });

    it('should throw FrappeCsrfError after retry fails', async () => {
      mockFetchSequence([
        // First CSRF
        { status: 200, data: { message: 'csrf1' } },
        // First POST - 403
        { status: 403, data: {} },
        // Second CSRF
        { status: 200, data: { message: 'csrf2' } },
        // Second POST - still 403
        { status: 403, data: {} },
      ]);

      await expect(client.callMethodPost('test.api.fail')).rejects.toThrow(FrappeCsrfError);
    });

    it('should throw FrappeAuthError on 401 during POST', async () => {
      mockFetchSequence([
        { status: 200, data: { message: 'csrf' } },
        { status: 401, data: {} },
      ]);

      await expect(client.callMethodPost('test.api.auth')).rejects.toThrow(FrappeAuthError);
    });

    it('should throw FrappeAuthError on 401 during CSRF fetch', async () => {
      mockFetchResponse(null, 401);

      await expect(client.callMethodPost('test.api.any')).rejects.toThrow(FrappeAuthError);
    });
  });

  // ========================
  // CSRF caching & dedup tests
  // ========================

  describe('CSRF token caching', () => {
    it('should cache CSRF token and reuse it', async () => {
      mockFetchSequence([
        // CSRF fetch
        { status: 200, data: { message: 'cached-csrf' } },
        // First POST
        { status: 200, data: { message: 'result1' } },
        // Second POST (no CSRF fetch needed)
        { status: 200, data: { message: 'result2' } },
      ]);

      await client.callMethodPost('test.api.first');
      await client.callMethodPost('test.api.second');

      // Only 3 calls: 1 CSRF + 2 POSTs
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('should handle string CSRF response format', async () => {
      mockFetchSequence([
        { status: 200, data: { message: 'string-csrf-token' } },
        { status: 200, data: { message: 'ok' } },
      ]);

      await client.callMethodPost('test.api.action');

      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.anything(),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Frappe-CSRF-Token': 'string-csrf-token',
          }),
        })
      );
    });
  });

  // ========================
  // Response parsing tests
  // ========================

  describe('Response parsing', () => {
    it('should extract message from response', async () => {
      const nestedData = { users: [{ id: 1, name: 'Test' }] };
      mockFetchResponse({ message: nestedData });

      const result = await client.callMethod('test.api.users');

      expect(result).toEqual(nestedData);
    });

    it('should handle null message', async () => {
      mockFetchResponse({ message: null });

      const result = await client.callMethod('test.api.empty');

      expect(result).toBeNull();
    });
  });
});
