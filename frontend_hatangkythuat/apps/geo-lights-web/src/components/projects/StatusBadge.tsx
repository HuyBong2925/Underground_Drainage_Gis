'use client';

import React from 'react';
import Chip from '@mui/material/Chip';
import type { ProjectStatus, ChangeRequestStatus } from '@/lib/types/project';
import type { ERPNextProjectStatus, ERPNextTaskStatus } from '@/lib/types/erpnextProject';

const STATUS_CONFIG: Record<
  string,
  { label: string; color: 'default' | 'warning' | 'success' | 'error' | 'info' | 'primary' }
> = {
  // Internal statuses (mock mode)
  DRAFT: { label: 'Bản nháp', color: 'default' },
  SUBMITTED: { label: 'Đã gửi', color: 'info' },
  PENDING_APPROVAL: { label: 'Chờ duyệt', color: 'warning' },
  APPROVED: { label: 'Đã duyệt', color: 'success' },
  REJECTED: { label: 'Từ chối', color: 'error' },
  ACTIVE: { label: 'Đang hoạt động', color: 'primary' },
  PENDING: { label: 'Chờ xử lý', color: 'warning' },
  // ERPNext Project statuses
  Open: { label: 'Mở', color: 'info' },
  Completed: { label: 'Hoàn thành', color: 'success' },
  Cancelled: { label: 'Đã hủy', color: 'error' },
  // ERPNext Task statuses
  Working: { label: 'Đang làm', color: 'primary' },
  'Pending Review': { label: 'Chờ review', color: 'warning' },
  Overdue: { label: 'Quá hạn', color: 'error' },
};

interface StatusBadgeProps {
  status: ProjectStatus | ChangeRequestStatus | ERPNextProjectStatus | ERPNextTaskStatus | string;
  size?: 'small' | 'medium';
}

const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'small' }) => {
  const config = STATUS_CONFIG[status] || { label: status, color: 'default' as const };

  return (
    <Chip
      label={config.label}
      color={config.color}
      size={size}
      variant="tonal"
      sx={{
        fontWeight: 600,
        fontSize: size === 'small' ? '0.75rem' : '0.8125rem',
        letterSpacing: '0.02em',
      }}
    />
  );
};

export default StatusBadge;
