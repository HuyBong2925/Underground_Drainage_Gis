import type { ApiResponse } from '@geo/types';

type TokenGetter = () => string | undefined;

interface HttpClientConfig {
  baseUrl: string;
  getToken?: TokenGetter;
}

class HttpClient {
  private baseUrl: string;
  private getToken?: TokenGetter;

  constructor(config: HttpClientConfig) {
    this.baseUrl = config.baseUrl;
    this.getToken = config.getToken;
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    const token = this.getToken?.();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  private async handleResponse<T>(response: Response): Promise<ApiResponse<T>> {
    if (!response.ok) {
      if (response.status === 401) {
        // Token expired or invalid — let the caller handle re-auth
        return {
          success: false,
          message: 'Unauthorized',
          errors: [{ code: 'UNAUTHORIZED', message: 'Token is invalid or expired' }],
        };
      }
      const body = await response.json().catch(() => null);
      return {
        success: false,
        message: body?.message || `HTTP Error ${response.status}`,
        errors: body?.errors || [{ code: 'HTTP_ERROR', message: `Status ${response.status}` }],
      };
    }
    const data = await response.json();
    return { success: true, data };
  }

  async get<T>(path: string, params?: Record<string, string>): Promise<ApiResponse<T>> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null) url.searchParams.append(k, v);
      });
    }
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: this.getHeaders(),
    });
    return this.handleResponse<T>(response);
  }

  async post<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    return this.handleResponse<T>(response);
  }

  async put<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'PUT',
      headers: this.getHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    return this.handleResponse<T>(response);
  }

  async patch<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: body ? JSON.stringify(body) : undefined,
    });
    return this.handleResponse<T>(response);
  }

  async delete<T>(path: string): Promise<ApiResponse<T>> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: 'DELETE',
      headers: this.getHeaders(),
    });
    return this.handleResponse<T>(response);
  }
}

export function createApiClient(config: HttpClientConfig): HttpClient {
  return new HttpClient(config);
}

export type { HttpClientConfig, TokenGetter };
