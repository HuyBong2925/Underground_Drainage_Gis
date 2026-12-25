'use client';

import React from 'react';
import Chip from '@mui/material/Chip';
import type { AppGeoProjectStatus } from '@/lib/types/appgeoProject';

const STATUS_CONFIG: Record<
  string,
  { label: string; color: 'default' | 'warning' | 'success' | 'error' | 'info' | 'primary' }
> = {
  'Open': { label: 'Mở', color: 'info' },
  'In Progress': { label: 'Đang thực hiện', color: 'warning' },
  'Completed': { label: 'Hoàn thành', color: 'success' },
  'Cancelled': { label: 'Đã hủy', color: 'error' },
};

interface StatusBadgeProps {
  status: AppGeoProjectStatus | string;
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
