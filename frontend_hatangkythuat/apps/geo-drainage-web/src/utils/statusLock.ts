/**
 * Quy tắc khóa chỉnh sửa/xóa chứng từ nghiệp vụ theo TRẠNG THÁI và theo NGƯỜI
 * SỞ HỮU — mirror đúng backend (appgeo/underground_infrastructure/status_lock.py
 * và các controller). Backend là nguồn sự thật (chặn thật ở validate/on_trash);
 * các hàm này chỉ phục vụ UX: ẩn/disable nút, hiện tooltip giải thích.
 */

// ─── Khóa theo trạng thái ────────────────────────────────────────────────────

/** Phiếu công việc: từ "Đã tiếp nhận" trở đi khóa sửa nội dung. */
export const WO_LOCKED_EDIT_STATUSES = [
  'Accepted', 'In Progress', 'On Hold',
  'Completed Pending Acceptance', 'Accepted Completed', 'Failed', 'Closed',
];

/** Phiếu công việc: chỉ được xóa khi chưa tiếp nhận. */
export const WO_DELETABLE_STATUSES = ['New', 'Assigned'];

/** Phiếu công việc: trạng thái kết thúc — khóa nghiệm thu/nhật ký liên quan. */
export const WO_TERMINAL_STATUSES = ['Accepted Completed', 'Closed'];

/** Sự cố: đã xử lý/đã đóng/đã hủy -> khóa sửa + xóa. */
export const INCIDENT_LOCKED_STATUSES = ['Resolved', 'Closed', 'Cancelled'];

/** Phiếu kiểm tra: đã xử lý/đã đóng -> khóa sửa + xóa. */
export const INSPECTION_LOCKED_STATUSES = ['Resolved', 'Closed'];

/** Sự kiện ngập: đã rút/đã đóng -> khóa sửa + xóa. */
export const FLOOD_EVENT_LOCKED_STATUSES = ['Resolved', 'Closed'];

const BYPASS_ROLES = ['System Manager', 'App Super Admin'];

export function canBypassStatusLock(roles?: string[] | null): boolean {
  if (!roles?.length) return false;
  return roles.some(r => BYPASS_ROLES.includes(r));
}

export function lockedMessage(statusLabel: string): string {
  return `Đã khóa — trạng thái "${statusLabel}" không cho phép chỉnh sửa/xóa.`;
}

// ─── Khóa theo sở hữu (chỉ sửa bản ghi do mình tạo) ─────────────────────────

const SUPERVISOR_ROLE_SUFFIXES = [' Manager', ' Admin'];
const OWNER_LIMITED_ROLE_SUFFIXES = [' Operator', ' Acceptance Officer'];

/**
 * true nếu user được sửa bản ghi này xét theo lớp sở hữu:
 * - bypass (System Manager/App Super Admin) hoặc có role Manager/Admin bất kỳ
 *   phân hệ -> luôn được;
 * - user chỉ có role Operator/Acceptance Officer -> chỉ được khi là người tạo
 *   (`recordOwner` — field `owner` Frappe trả sẵn trong resource GET).
 * Lưu ý: đây là gating UX; backend (DocPerm if_owner + check_owner_lock) mới
 * là lớp chặn thật.
 */
export function canEditRecord(roles: string[] | undefined | null, user: string, recordOwner?: string): boolean {
  if (canBypassStatusLock(roles)) return true;
  if (!roles?.length) return true; // chưa load xong roles: không chặn ở UI, backend vẫn chặn
  if (roles.some(r => SUPERVISOR_ROLE_SUFFIXES.some(s => r.endsWith(s)))) return true;
  const ownerLimited = roles.some(r => OWNER_LIMITED_ROLE_SUFFIXES.some(s => r.endsWith(s)));
  if (!ownerLimited) return true;
  if (!recordOwner) return true; // chưa biết owner (list thiếu field) -> để backend quyết
  return recordOwner === user;
}

export const notOwnerMessage = 'Bạn chỉ được chỉnh sửa bản ghi do chính mình tạo.';

/**
 * Operator/Acceptance Officer chỉ được xóa bản ghi do chính mình tạo.
 * Manager/Admin/bypass: được xóa mọi bản ghi.
 */
export function canDeleteRecord(roles: string[] | undefined | null, user: string, recordOwner?: string): boolean {
  if (canBypassStatusLock(roles)) return true;
  if (!roles?.length) return true; // chưa load roles: để backend quyết
  if (roles.some(r => SUPERVISOR_ROLE_SUFFIXES.some(s => r.endsWith(s)))) return true;
  const ownerLimited = roles.some(r => OWNER_LIMITED_ROLE_SUFFIXES.some(s => r.endsWith(s)));
  if (!ownerLimited) return true;
  if (!recordOwner) return true;
  return recordOwner === user;
}

export const noDeleteMessage = 'Bạn chỉ được xóa bản ghi do chính mình tạo.';
