export const PROJECT_CHANGE_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Chờ xử lý', color: 'warning' as const },
  { value: 'APPROVED', label: 'Đã duyệt', color: 'success' as const },
  { value: 'REJECTED', label: 'Từ chối', color: 'error' as const },
];

export const PROJECT_CHANGE_TYPE_OPTIONS = [
  { value: 'UPDATE', label: 'Cập nhật' },
  { value: 'DELETE', label: 'Xóa' },
];
