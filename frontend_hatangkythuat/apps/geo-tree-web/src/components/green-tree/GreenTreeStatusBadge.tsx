'use client';

import React from 'react';
import Chip from '@mui/material/Chip';

interface GreenTreeStatusBadgeProps {
  value: string;
  options: { value: string; label: string; color?: string }[];
  size?: 'small' | 'medium';
}

const GreenTreeStatusBadge: React.FC<GreenTreeStatusBadgeProps> = ({ value, options, size = 'small' }) => {
  const opt = options.find(o => o.value === value);
  const label = opt?.label || value || '—';
  const color = (opt as any)?.color || 'default';

  return (
    <Chip
      label={label}
      color={color}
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

export default GreenTreeStatusBadge;
