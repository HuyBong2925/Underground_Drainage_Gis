// ========================
// Vitest Setup — Global fetch mock & helpers
// ========================

import { vi, beforeEach, afterEach } from 'vitest';

// Store original fetch
const originalFetch = global.fetch;

// Mock fetch responses
let mockResponses: Array<{
  status: number;
  data?: any;
  headers?: Record<string, string>;
}> = [];
let mockResponseIndex = 0;

/**
 * Mock a single fetch response
 */
export function mockFetchResponse(
  data: any,
  status = 200,
  headers: Record<string, string> = {}
) {
  mockResponses = [{ status, data, headers }];
  mockResponseIndex = 0;
}

/**
 * Mock a sequence of fetch responses (for retry scenarios)
 */
export function mockFetchSequence(
  responses: Array<{ status: number; data?: any; headers?: Record<string, string> }>
) {
  mockResponses = responses;
  mockResponseIndex = 0;
}

/**
 * Create a mock Response object
 */
function createMockResponse(
  data: any,
  status: number,
  headers: Record<string, string> = {}
): Response {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : status === 401 ? 'Unauthorized' : status === 403 ? 'Forbidden' : 'Error',
    headers: new Headers({
      'content-type': 'application/json',
      ...headers,
    }),
    json: async () => (typeof data === 'string' ? JSON.parse(data) : data),
    text: async () => body,
    clone: function() { return this; },
    body: null,
    bodyUsed: false,
    arrayBuffer: async () => new ArrayBuffer(0),
    blob: async () => new Blob([body]),
    formData: async () => new FormData(),
    redirected: false,
    type: 'basic' as ResponseType,
    url: '',
  } as Response;
}

// Mock fetch implementation
const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const response = mockResponses[mockResponseIndex];
  
  if (!response) {
    throw new Error('No mock response configured. Use mockFetchResponse() or mockFetchSequence()');
  }
  
  // Move to next response for sequence mocks
  if (mockResponseIndex < mockResponses.length - 1) {
    mockResponseIndex++;
  }
  
  return createMockResponse(response.data, response.status, response.headers);
});

// Reset mocks before each test
beforeEach(() => {
  mockResponses = [];
  mockResponseIndex = 0;
  mockFetch.mockClear();
  global.fetch = mockFetch;
});

// Restore original fetch after each test
afterEach(() => {
  global.fetch = originalFetch;
});

// Export the mock for assertions
export { mockFetch };

// Re-export vitest utilities for convenience
export { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
