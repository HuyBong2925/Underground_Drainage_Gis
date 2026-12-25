// ============================================================
// Keycloak Configuration - Centralized SSO for all GeoTree apps
// Authority: https://did.danang.dthub.cloud/realms/huongtra
// ClientId: gismap
// ============================================================

import type Keycloak from 'keycloak-js'

const keycloakConfig = {
  url: process.env.NEXT_PUBLIC_KEYCLOAK_URL || 'https://did.danang.dthub.cloud',
  realm: process.env.NEXT_PUBLIC_KEYCLOAK_REALM || 'huongtra',
  clientId: process.env.NEXT_PUBLIC_KEYCLOAK_CLIENT_ID || 'gismap',
}

let keycloakInstance: Keycloak | null = null
let initialized = false
let authState = false

const getKeycloakInstance = async (): Promise<Keycloak> => {
  if (typeof window === 'undefined') {
    throw new Error('Keycloak can only be initialized on the client side')
  }
  if (!keycloakInstance) {
    const { default: KeycloakClass } = await import('keycloak-js')
    keycloakInstance = new KeycloakClass(keycloakConfig)
  }
  return keycloakInstance
}

export const initKeycloak = async (): Promise<boolean> => {
  if (initialized) return authState
  const keycloak = await getKeycloakInstance()
  authState = await keycloak.init({
    onLoad: 'check-sso',
    silentCheckSsoRedirectUri:
      typeof window !== 'undefined' ? `${window.location.origin}/silent-check-sso.html` : undefined,
    checkLoginIframe: false,
    pkceMethod: 'S256',
  })
  initialized = true
  if (authState) {
    setInterval(async () => {
      try { await keycloak.updateToken(70) } catch { keycloak.logout() }
    }, 60000)
  }
  return authState
}

export const login = async (): Promise<void> => { (await getKeycloakInstance()).login() }

export const logout = async (): Promise<void> => {
  initialized = false
  authState = false
  const keycloak = await getKeycloakInstance()
  keycloak.logout({ redirectUri: `${window.location.origin}/login` })
}

export const isAuthenticated = async (): Promise<boolean> => {
  try { return (await getKeycloakInstance()).authenticated ?? false } catch { return false }
}

export const getToken = async (): Promise<string | undefined> => {
  try { return (await getKeycloakInstance()).token } catch { return undefined }
}

export const getUserInfo = async (): Promise<{ name: string; email: string; username: string } | null> => {
  try {
    const keycloak = await getKeycloakInstance()
    const tokenParsed = keycloak.tokenParsed
    if (!tokenParsed) return null
    return {
      name: (tokenParsed['name'] as string) ?? '',
      email: (tokenParsed['email'] as string) ?? '',
      username: (tokenParsed['preferred_username'] as string) ?? '',
    }
  } catch { return null }
}
