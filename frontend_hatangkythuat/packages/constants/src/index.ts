// HTTP Status Messages
export const HTTP_MESSAGES = {
  UNAUTHORIZED: 'Bạn chưa đăng nhập',
  FORBIDDEN: 'Bạn không có quyền truy cập',
  NOT_FOUND: 'Không tìm thấy tài nguyên',
  INTERNAL_ERROR: 'Đã có lỗi xảy ra, vui lòng thử lại',
  VALIDATION_ERROR: 'Dữ liệu không hợp lệ',
} as const;

// Permission Module Prefixes
export const PERMISSION_MODULES = {
  ADMIN_USERS: 'admin.users',
  ADMIN_ROLES: 'admin.roles',
  ADMIN_PERMISSIONS: 'admin.permissions',
  ADMIN_APPS: 'admin.apps',
  ADMIN_MENUS: 'admin.menus',
  ADMIN_FEATURES: 'admin.features',
  ADMIN_AUDIT: 'admin.audit',
  APP_A_DASHBOARD: 'app_a.dashboard',
  APP_A_ORDERS: 'app_a.orders',
  APP_A_REPORTS: 'app_a.reports',
  APP_B_DASHBOARD: 'app_b.dashboard',
  APP_B_REPORTS: 'app_b.reports',
} as const;

// Auth
export const TOKEN_HEADER = 'Authorization';
export const TOKEN_PREFIX = 'Bearer';

// Pagination
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

// Cache TTL (seconds)
export const CACHE_TTL = {
  USER_CONTEXT: 300,       // 5 minutes
  PERMISSIONS: 300,        // 5 minutes
  NAVIGATION: 600,         // 10 minutes
  FEATURE_FLAGS: 600,      // 10 minutes
} as const;
