'use client';

import React from 'react';
import type { AppAccess, MenuItem } from '@geo/types';
import { useAuth } from '@geo/auth';
import { usePermission } from '@geo/authorization';

// ============== AppShell ==============
interface AppShellProps {
  children: React.ReactNode;
  sidebar?: React.ReactNode;
  topbar?: React.ReactNode;
}

export function AppShell({ children, sidebar, topbar }: AppShellProps) {
  return (
    <div className="app-shell">
      {topbar && <header className="app-topbar">{topbar}</header>}
      <div className="app-body">
        {sidebar && <aside className="app-sidebar">{sidebar}</aside>}
        <main className="app-main">{children}</main>
      </div>
    </div>
  );
}

// ============== Topbar ==============
interface TopbarProps {
  appName: string;
  userName?: string;
  onLogout?: () => void;
}

export function Topbar({ appName, userName, onLogout }: TopbarProps) {
  return (
    <div className="topbar">
      <div className="topbar-brand">{appName}</div>
      <div className="topbar-actions">
        {userName && <span className="topbar-user">{userName}</span>}
        {onLogout && (
          <button className="topbar-logout" onClick={onLogout}>
            Đăng xuất
          </button>
        )}
      </div>
    </div>
  );
}

// ============== Sidebar ==============
interface SidebarProps {
  menus: MenuItem[];
  currentPath?: string;
  onNavigate?: (path: string) => void;
}

export function Sidebar({ menus, currentPath, onNavigate }: SidebarProps) {
  return (
    <nav className="sidebar">
      <ul className="sidebar-menu">
        {menus.map((item) => (
          <li key={item.id} className={currentPath === item.path ? 'active' : ''}>
            <a
              href={item.path || '#'}
              onClick={(e) => {
                if (onNavigate && item.path) {
                  e.preventDefault();
                  onNavigate(item.path);
                }
              }}
            >
              {item.icon && <span className="sidebar-icon">{item.icon}</span>}
              <span>{item.label}</span>
            </a>
            {item.children && item.children.length > 0 && (
              <ul className="sidebar-submenu">
                {item.children.map((child) => (
                  <li key={child.id} className={currentPath === child.path ? 'active' : ''}>
                    <a
                      href={child.path || '#'}
                      onClick={(e) => {
                        if (onNavigate && child.path) {
                          e.preventDefault();
                          onNavigate(child.path);
                        }
                      }}
                    >
                      {child.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

// ============== PageContainer ==============
interface PageContainerProps {
  title?: string;
  children: React.ReactNode;
}

export function PageContainer({ title, children }: PageContainerProps) {
  return (
    <div className="page-container">
      {title && <h1 className="page-title">{title}</h1>}
      <div className="page-content">{children}</div>
    </div>
  );
}

// ============== AppSwitcher ==============
interface AppSwitcherProps {
  apps: AppAccess[];
  currentApp?: string;
}

export function AppSwitcher({ apps, currentApp }: AppSwitcherProps) {
  return (
    <div className="app-switcher">
      {apps.map((app) => (
        <a
          key={app.code}
          href={app.path}
          className={`app-switcher-item ${currentApp === app.code ? 'active' : ''}`}
        >
          {app.name}
        </a>
      ))}
    </div>
  );
}

// ============== AuthGuard ==============
interface AuthGuardProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function AuthGuard({ children, fallback }: AuthGuardProps) {
  const { isReady, isLoggedIn, login } = useAuth();

  if (!isReady) return <div className="auth-loading">Đang kiểm tra đăng nhập...</div>;

  if (!isLoggedIn) {
    if (fallback) return <>{fallback}</>;
    login();
    return <div className="auth-redirecting">Đang chuyển hướng đăng nhập...</div>;
  }

  return <>{children}</>;
}

// ============== RouteGuard ==============
interface RouteGuardProps {
  permission: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function RouteGuard({ permission, children, fallback }: RouteGuardProps) {
  const { can } = usePermission();

  if (!can(permission)) {
    return <>{fallback || <div className="forbidden">Bạn không có quyền truy cập trang này</div>}</>;
  }

  return <>{children}</>;
}
