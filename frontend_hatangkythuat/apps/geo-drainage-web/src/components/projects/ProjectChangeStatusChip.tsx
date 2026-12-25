'use client';

import type { JSX } from 'react';
import Chip from '@mui/material/Chip';
import { PROJECT_CHANGE_STATUS_OPTIONS } from '@/lib/constants/projectChange';

export default function ProjectChangeStatusChip({ value }: { value: string }): JSX.Element {
  const opt = PROJECT_CHANGE_STATUS_OPTIONS.find(o => o.value === value);
  return opt ? <Chip size="small" label={opt.label} color={opt.color} /> : <Chip size="small" label={value || '—'} />;
}
