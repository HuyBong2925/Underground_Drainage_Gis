// ========================
// Frappe HTTP Client with CSRF Handling
// For BIMSpace Dashboard API calls via /api/frappe proxy
// ========================

const PROXY_BASE = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/api/frappe';
const CSRF_TTL_MS = 5 * 60 * 1000; // 5 minutes

// ========================
// Custom Error Types
// ========================

export class FrappeAuthError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'FrappeAuthError';
  }
}

export class FrappeCsrfError extends Error {
  constructor(message = 'CSRF validation failed after retry') {
    super(message);
    this.name = 'FrappeCsrfError';
  }
}

export class FrappeApiError extends Error {
  public readonly status: number;
  public readonly responseBody?: string;

  constructor(message: string, status: number, responseBody?: string) {
    super(message);
    this.name = 'FrappeApiError';
    this.status = status;
    this.responseBody = responseBody;
  }
}

// ========================
// FrappeClient Class
// ========================

class FrappeClient {
  private csrfToken: string | null = null;
  private csrfExpiry: number = 0;
  private csrfPromise: Promise<string> | null = null; // Dedup concurrent fetches

  /**
   * Call a Frappe whitelisted method via GET
   * Response is in `message` key
   */
  async callMethod<T>(method: string, params?: Record<string, any>): Promise<T> {
    const query = new URLSearchParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
          query.set(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
        }
      }
    }

    const url = `${PROXY_BASE}/method/${method}${query.toString() ? `?${query.toString()}` : ''}`;
    const res = await fetch(url);

    if (res.status === 401) {
      throw new FrappeAuthError();
    }

    if (!res.ok) {
      const body = await res.text();
      throw new FrappeApiError(`GET ${method} failed: ${res.status}`, res.status, body);
    }

    const json = await res.json();
    return json.message as T;
  }

  /**
   * Call a Frappe whitelisted method via POST with CSRF token
   * Auto-retries once on 403 (CSRF expiry)
   */
  async callMethodPost<T>(
    method: string,
    body?: Record<string, any>,
    retried = false
  ): Promise<T> {
    const csrfToken = await this.getCsrfToken();

    const res = await fetch(`${PROXY_BASE}/method/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Frappe-CSRF-Token': csrfToken,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401) {
      throw new FrappeAuthError();
    }

    // 403 might be CSRF expiry — retry once with fresh token
    if (res.status === 403 && !retried) {
      this.invalidateCsrf();
      return this.callMethodPost<T>(method, body, true);
    }

    if (res.status === 403) {
      throw new FrappeCsrfError();
    }

    if (!res.ok) {
      const errBody = await res.text();
      throw new FrappeApiError(`POST ${method} failed: ${res.status}`, res.status, errBody);
    }

    const json = await res.json();
    return json.message as T;
  }

  /**
   * Get CSRF token (cached with TTL, deduped concurrent requests)
   */
  private async getCsrfToken(): Promise<string> {
    // Return cached token if still valid
    if (this.csrfToken && Date.now() < this.csrfExpiry) {
      return this.csrfToken;
    }

    // Dedup concurrent fetch requests
    if (this.csrfPromise) {
      return this.csrfPromise;
    }

    this.csrfPromise = this.fetchCsrfToken();

    try {
      const token = await this.csrfPromise;
      this.csrfToken = token;
      this.csrfExpiry = Date.now() + CSRF_TTL_MS;
      return token;
    } finally {
      this.csrfPromise = null;
    }
  }

  /**
   * Fetch fresh CSRF token from BIMSpace auth endpoint
   */
  private async fetchCsrfToken(): Promise<string> {
    const res = await fetch(`${PROXY_BASE}/method/bimspace.api.auth.get_csrf_token`);

    if (res.status === 401) {
      throw new FrappeAuthError('Session expired, please login again');
    }

    if (!res.ok) {
      const body = await res.text();
      throw new FrappeApiError('Failed to fetch CSRF token', res.status, body);
    }

    const json = await res.json();
    
    // Response shape: { message: { csrf_token: "..." } } or { message: "token" }
    const message = json.message;
    if (typeof message === 'string') {
      return message;
    }
    if (message?.csrf_token) {
      return message.csrf_token;
    }

    throw new FrappeApiError('Invalid CSRF token response format', 500, JSON.stringify(json));
  }

  /**
   * Invalidate cached CSRF token (called after 403)
   */
  private invalidateCsrf(): void {
    this.csrfToken = null;
    this.csrfExpiry = 0;
  }

  /**
   * Clear all cached state (useful for logout)
   */
  clearCache(): void {
    this.invalidateCsrf();
    this.csrfPromise = null;
  }
}

// Export singleton instance
export const frappeClient = new FrappeClient();

// Export class for testing
export { FrappeClient };
