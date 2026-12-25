'use client';

import React, { createContext, useContext } from 'react';
import type { UserContext, MenuItem } from '@geo/types';
import { hasPermission, hasAnyPermission } from '@geo/utils';

// ============== Permission Context ==============

interface PermissionContextValue {
  userContext: UserContext | null;
  can: (permission: string) => boolean;
  canAny: (permissions: string[]) => boolean;
  canAll: (permissions: string[]) => boolean;
  hasRole: (role: string) => boolean;
  hasApp: (appCode: string) => boolean;
}

const PermissionContext = createContext<PermissionContextValue | null>(null);

interface PermissionProviderProps {
  userContext: UserContext | null;
  children: React.ReactNode;
}

export function PermissionProvider({ userContext, children }: PermissionProviderProps) {
  const can = (permission: string) =>
    userContext ? hasPermission(userContext.permissions, permission) : false;

  const canAny = (permissions: string[]) =>
    userContext ? hasAnyPermission(userContext.permissions, permissions) : false;

  const canAll = (permissions: string[]) =>
    userContext ? permissions.every((p) => userContext.permissions.includes(p)) : false;

  const hasRole = (role: string) => userContext?.roles.includes(role) ?? false;

  const hasApp = (appCode: string) =>
    userContext?.apps.some((a) => a.code === appCode) ?? false;

  return (
    <PermissionContext.Provider value={{ userContext, can, canAny, canAll, hasRole, hasApp }}>
      {children}
    </PermissionContext.Provider>
  );
}

export function usePermission(): PermissionContextValue {
  const context = useContext(PermissionContext);
  if (!context) {
    throw new Error('usePermission must be used within a PermissionProvider');
  }
  return context;
}

// ============== Guards ==============

interface PermissionGuardProps {
  permission?: string;
  permissions?: string[];
  requireAll?: boolean;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function PermissionGuard({
  permission,
  permissions,
  requireAll = false,
  fallback = null,
  children,
}: PermissionGuardProps) {
  const { can, canAny, canAll } = usePermission();

  if (permission && !can(permission)) return <>{fallback}</>;
  if (permissions) {
    const hasAccess = requireAll ? canAll(permissions) : canAny(permissions);
    if (!hasAccess) return <>{fallback}</>;
  }

  return <>{children}</>;
}

interface AppGuardProps {
  appCode: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function AppGuard({ appCode, fallback = null, children }: AppGuardProps) {
  const { hasApp } = usePermission();
  if (!hasApp(appCode)) return <>{fallback}</>;
  return <>{children}</>;
}

// ============== Menu Filter ==============

export function filterMenuByPermissions(
  menus: MenuItem[],
  userPermissions: string[],
): MenuItem[] {
  return menus
    .filter((menu) => {
      if (!menu.isActive) return false;
      if (menu.permissionCode && !userPermissions.includes(menu.permissionCode)) return false;
      return true;
    })
    .map((menu) => ({
      ...menu,
      children: menu.children
        ? filterMenuByPermissions(menu.children, userPermissions)
        : undefined,
    }))
    .filter((menu) => {
      // Remove parent menus that have no visible children
      if (menu.children && menu.children.length === 0 && !menu.path) return false;
      return true;
    });
}
