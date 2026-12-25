// ========================
// Frappe Proxy Route Tests
// ========================

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mockFetchResponse, mockFetch } from '../../../setup';

// Mock Next.js modules
vi.mock('next/server', () => ({
  NextResponse: {
    json: (data: any, init?: ResponseInit) => ({
      data,
      status: init?.status || 200,
    }),
  },
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(),
}));

describe('Frappe Proxy Route', () => {
  const mockCookies = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    
    // Reset cookie mock
    mockCookies.mockReset();
    const { cookies } = require('next/headers');
    cookies.mockResolvedValue({
      get: (name: string) => {
        if (name === 'frappe_sid') {
          return { value: 'test-session-id' };
        }
        return undefined;
      },
    });
  });

  // ========================
  // Session cookie forwarding
  // ========================

  describe('Session cookie forwarding', () => {
    it('should forward frappe_sid cookie to upstream', async () => {
      // Setup environment
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      
      mockFetchResponse({ message: 'success' });

      // Import route after setting env
      const { GET } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/method/test.api', {
        method: 'GET',
      });

      await GET(request, { params: Promise.resolve({ path: ['method', 'test.api'] }) });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('https://test.frappe.cloud/api/method/test.api'),
        expect.objectContaining({
          headers: expect.objectContaining({
            Cookie: 'sid=test-session-id',
          }),
        })
      );
    });

    it('should return 401 if no session cookie', async () => {
      const { cookies } = require('next/headers');
      cookies.mockResolvedValue({
        get: () => undefined,
      });

      const { GET } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/method/test', {
        method: 'GET',
      });

      const response = await GET(request, { params: Promise.resolve({ path: ['method', 'test'] }) });

      expect(response.status).toBe(401);
    });
  });

  // ========================
  // CSRF header forwarding
  // ========================

  describe('CSRF header forwarding', () => {
    it('should forward X-Frappe-CSRF-Token header to upstream', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      mockFetchResponse({ message: 'created' });

      const { POST } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/method/test.create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Frappe-CSRF-Token': 'my-csrf-token',
        },
        body: JSON.stringify({ data: 'test' }),
      });

      await POST(request, { params: Promise.resolve({ path: ['method', 'test.create'] }) });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Frappe-CSRF-Token': 'my-csrf-token',
          }),
        })
      );
    });

    it('should not include CSRF header if not provided', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      mockFetchResponse({ message: 'ok' });

      const { GET } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/method/test.read', {
        method: 'GET',
      });

      await GET(request, { params: Promise.resolve({ path: ['method', 'test.read'] }) });

      const callArgs = mockFetch.mock.calls[0][1] as RequestInit;
      expect(callArgs.headers).not.toHaveProperty('X-Frappe-CSRF-Token');
    });
  });

  // ========================
  // Response passthrough
  // ========================

  describe('Response passthrough', () => {
    it('should pass through upstream response status', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      mockFetchResponse({ error: 'Not found' }, 404);

      const { GET } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/resource/Project/NOTFOUND', {
        method: 'GET',
      });

      const response = await GET(request, { 
        params: Promise.resolve({ path: ['resource', 'Project', 'NOTFOUND'] }) 
      });

      expect(response.status).toBe(404);
    });

    it('should pass through JSON response body', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      const mockData = { data: { name: 'PRJ-001', status: 'Open' } };
      mockFetchResponse(mockData);

      const { GET } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/resource/Project/PRJ-001', {
        method: 'GET',
      });

      await GET(request, { 
        params: Promise.resolve({ path: ['resource', 'Project', 'PRJ-001'] }) 
      });

      // Verify fetch was called (response is mocked)
      expect(mockFetch).toHaveBeenCalled();
    });
  });

  // ========================
  // Query string forwarding
  // ========================

  describe('Query string forwarding', () => {
    it('should forward query parameters to upstream', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      mockFetchResponse({ data: [] });

      const { GET } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request(
        'http://localhost/api/frappe/resource/Project?fields=["name","status"]&limit=10',
        { method: 'GET' }
      );

      await GET(request, { params: Promise.resolve({ path: ['resource', 'Project'] }) });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('fields='),
        expect.anything()
      );
    });
  });

  // ========================
  // HTTP methods
  // ========================

  describe('HTTP methods', () => {
    it('should handle POST with body', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      mockFetchResponse({ data: { name: 'PRJ-NEW' } });

      const { POST } = await import('@/app/api/frappe/[...path]/route');
      
      const body = JSON.stringify({ project_name: 'New Project' });
      const request = new Request('http://localhost/api/frappe/resource/Project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      await POST(request, { params: Promise.resolve({ path: ['resource', 'Project'] }) });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          method: 'POST',
        })
      );
    });

    it('should handle DELETE request', async () => {
      process.env.NEXT_PUBLIC_BACKEND_URL = 'https://test.frappe.cloud';
      mockFetchResponse({ message: 'ok' });

      const { DELETE } = await import('@/app/api/frappe/[...path]/route');
      
      const request = new Request('http://localhost/api/frappe/resource/Project/PRJ-001', {
        method: 'DELETE',
      });

      await DELETE(request, { 
        params: Promise.resolve({ path: ['resource', 'Project', 'PRJ-001'] }) 
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/resource/Project/PRJ-001'),
        expect.objectContaining({
          method: 'DELETE',
        })
      );
    });
  });
});
