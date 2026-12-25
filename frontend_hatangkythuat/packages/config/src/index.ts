export const APP_CODES = {
  ADMIN: 'admin',
  APP_A: 'app-a',
  APP_B: 'app-b',
} as const;

export const API_ROUTES = {
  // Gateway common endpoints
  ME: '/api/me',
  ME_PERMISSIONS: '/api/me/permissions',
  ME_APPS: '/api/me/apps',
  NAVIGATION: '/api/navigation',
  FEATURE_FLAGS: '/api/feature-flags',
  HEALTH: '/api/health',

  // Proxy prefixes
  ADMIN_PREFIX: '/api/admin',
  APP_A_PREFIX: '/api/app-a',
  APP_B_PREFIX: '/api/app-b',
} as const;

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface AppConfig {
  keycloak: {
    url: string;
    realm: string;
    clientId: string;
    clientSecret?: string;
  };
  database: {
    url: string;
  };
  api: {
    gatewayUrl: string;
    adminUrl: string;
    appAUrl: string;
    appBUrl: string;
  };
}

export function getEnvOrThrow(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export function getEnvOrDefault(key: string, defaultValue: string): string {
  return process.env[key] || defaultValue;
}
