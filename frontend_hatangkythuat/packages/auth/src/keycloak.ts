'use client';

import Keycloak from 'keycloak-js';

let keycloakInstance: Keycloak | null = null;

export interface KeycloakConfig {
  url: string;
  realm: string;
  clientId: string;
}

export function getKeycloak(config: KeycloakConfig): Keycloak {
  if (!keycloakInstance) {
    keycloakInstance = new Keycloak({
      url: config.url,
      realm: config.realm,
      clientId: config.clientId,
    });
  }
  return keycloakInstance;
}

export async function initKeycloak(config: KeycloakConfig): Promise<boolean> {
  const kc = getKeycloak(config);
  try {
    const authenticated = await kc.init({
      onLoad: 'check-sso',
      silentCheckSsoRedirectUri:
        typeof window !== 'undefined'
          ? `${window.location.origin}/silent-check-sso.html`
          : undefined,
      pkceMethod: 'S256',
    });
    return authenticated;
  } catch (error) {
    console.error('Keycloak init failed:', error);
    return false;
  }
}

export function login(): void {
  keycloakInstance?.login();
}

export function logout(redirectUri?: string): void {
  keycloakInstance?.logout({ redirectUri });
}

export function getToken(): string | undefined {
  return keycloakInstance?.token;
}

export async function refreshToken(minValidity = 30): Promise<boolean> {
  if (!keycloakInstance) return false;
  try {
    const refreshed = await keycloakInstance.updateToken(minValidity);
    return refreshed;
  } catch {
    return false;
  }
}

export function isAuthenticated(): boolean {
  return keycloakInstance?.authenticated ?? false;
}

export function getKeycloakSub(): string | undefined {
  return keycloakInstance?.subject;
}

export function getParsedToken(): Keycloak.KeycloakTokenParsed | undefined {
  return keycloakInstance?.tokenParsed;
}
