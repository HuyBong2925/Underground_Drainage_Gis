'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { KeycloakConfig } from './keycloak';
import {
  initKeycloak,
  login,
  logout,
  getToken,
  refreshToken,
  isAuthenticated,
  getKeycloakSub,
} from './keycloak';

interface AuthContextValue {
  isReady: boolean;
  isLoggedIn: boolean;
  token: string | undefined;
  keycloakSub: string | undefined;
  login: () => void;
  logout: (redirectUri?: string) => void;
  refreshToken: (minValidity?: number) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  config: KeycloakConfig;
  children: React.ReactNode;
  onAuthenticated?: (token: string) => void;
}

export function AuthProvider({ config, children, onAuthenticated }: AuthProviderProps) {
  const [isReady, setIsReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    initKeycloak(config).then((authenticated) => {
      setIsLoggedIn(authenticated);
      setIsReady(true);
      if (authenticated) {
        const token = getToken();
        if (token && onAuthenticated) {
          onAuthenticated(token);
        }
      }
    });
  }, [config, onAuthenticated]);

  const handleRefreshToken = useCallback(async (minValidity?: number) => {
    const refreshed = await refreshToken(minValidity);
    setIsLoggedIn(isAuthenticated());
    return refreshed;
  }, []);

  const value: AuthContextValue = {
    isReady,
    isLoggedIn,
    token: getToken(),
    keycloakSub: getKeycloakSub(),
    login,
    logout,
    refreshToken: handleRefreshToken,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
