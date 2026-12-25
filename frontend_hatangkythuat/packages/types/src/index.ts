// ============== User & Auth ==============

export interface UserProfile {
  id: string;
  keycloakSub: string;
  username: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserIdentity {
  id: string;
  userId: string;
  provider: string;
  providerUserId: string;
  username: string;
  email: string;
  linkedAt: string;
}

export interface UserContext {
  profile: UserProfile;
  roles: string[];
  permissions: string[];
  apps: AppAccess[];
}

// ============== Role & Permission ==============

export interface Role {
  id: string;
  code: string;
  name: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Permission {
  id: string;
  code: string;
  name: string;
  description?: string;
  module: string;
  action: string;
  createdAt: string;
}

export interface RolePermission {
  roleId: string;
  permissionId: string;
}

export interface UserRole {
  userId: string;
  roleId: string;
}

// ============== App & Navigation ==============

export interface AppRegistryItem {
  code: string;
  name: string;
  description?: string;
  path: string;
  iconUrl?: string;
  isActive: boolean;
  order: number;
}

export interface AppAccess {
  code: string;
  name: string;
  path: string;
}

export interface MenuItem {
  id: string;
  appCode: string;
  parentId?: string;
  label: string;
  icon?: string;
  path?: string;
  permissionCode?: string;
  order: number;
  isActive: boolean;
  children?: MenuItem[];
}

export interface NavigationResponse {
  appCode: string;
  menus: MenuItem[];
}

// ============== Feature Flags ==============

export interface FeatureFlag {
  id: string;
  code: string;
  name: string;
  isEnabled: boolean;
  appCode?: string;
  description?: string;
}

// ============== API Response ==============

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: ApiError[];
}

export interface ApiError {
  code: string;
  message: string;
  field?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PaginationQuery {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
}

// ============== Audit Log ==============

export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: string;
}

// ============== GeoJSON (PostGIS) ==============

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

export interface GeoPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface GeoFeature<G = GeoPoint | GeoPolygon, P = Record<string, unknown>> {
  type: 'Feature';
  geometry: G;
  properties: P;
}

export interface GeoFeatureCollection<G = GeoPoint | GeoPolygon, P = Record<string, unknown>> {
  type: 'FeatureCollection';
  features: GeoFeature<G, P>[];
}

// ============== Enums ==============

export enum AppCode {
  ADMIN = 'admin',
  APP_A = 'app-a',
  APP_B = 'app-b',
}

export enum PermissionAction {
  VIEW = 'view',
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  EXPORT = 'export',
  IMPORT = 'import',
}

export enum IdentityProvider {
  KEYCLOAK = 'keycloak',
}
