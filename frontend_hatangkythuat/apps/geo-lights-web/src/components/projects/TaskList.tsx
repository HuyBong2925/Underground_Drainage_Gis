'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';
import GenericList from '../green-tree/GenericList';
import type { Column } from '../green-tree/GenericList';
import StatusBadge from './StatusBadge';
import type { ERPNextTask } from '@/lib/types/erpnextProject';

interface TaskListProps {
  tasks: ERPNextTask[];
  loading?: boolean;
  onRowClick?: (task: ERPNextTask) => void;
}

const formatDate = (dateStr?: string) => {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

const columns: Column<ERPNextTask>[] = [
  {
    key: 'name',
    label: 'Mã',
    width: 110,
    render: (row) => (
      <Typography variant="caption" fontFamily="monospace" color="text.secondary">
        {row.name}
      </Typography>
    ),
  },
  {
    key: 'subject',
    label: 'Tiêu đề',
    render: (row) => (
      <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 300 }}>
        {row.subject}
      </Typography>
    ),
  },
  {
    key: 'status',
    label: 'Trạng thái',
    width: 130,
    render: (row) => <StatusBadge status={row.status} />,
  },
  {
    key: 'priority',
    label: 'Ưu tiên',
    width: 100,
    render: (row) => (
      <Typography
        variant="body2"
        color={
          row.priority === 'Urgent' ? 'error.main' :
          row.priority === 'High' ? 'warning.main' :
          'text.secondary'
        }
        fontWeight={row.priority === 'Urgent' || row.priority === 'High' ? 600 : 400}
      >
        {row.priority || '—'}
      </Typography>
    ),
  },
  {
    key: 'exp_start_date',
    label: 'Bắt đầu',
    width: 105,
    render: (row) => (
      <Typography variant="body2" color="text.secondary">
        {formatDate(row.exp_start_date)}
      </Typography>
    ),
  },
  {
    key: 'exp_end_date',
    label: 'Kết thúc',
    width: 105,
    render: (row) => (
      <Typography variant="body2" color="text.secondary">
        {formatDate(row.exp_end_date)}
      </Typography>
    ),
  },
  {
    key: 'progress',
    label: 'Tiến độ',
    width: 120,
    render: (row) => {
      const progress = row.progress ?? 0;
      return (
        <Box display="flex" alignItems="center" gap={1}>
          <LinearProgress
            variant="determinate"
            value={progress}
            sx={{ flex: 1, height: 6, borderRadius: 3 }}
            color={progress >= 100 ? 'success' : progress >= 50 ? 'primary' : 'warning'}
          />
          <Typography variant="caption" color="text.secondary" sx={{ minWidth: 32 }}>
            {progress}%
          </Typography>
        </Box>
      );
    },
  },
];

const TaskList: React.FC<TaskListProps> = ({ tasks, loading, onRowClick }) => {
  return (
    <GenericList<ERPNextTask>
      title="Danh sách công việc"
      columns={columns}
      data={tasks}
      loading={loading}
      onRowClick={onRowClick}
      getRowKey={(row) => row.name}
      emptyIcon="📋"
      emptyMessage="Chưa có công việc nào"
    />
  );
};

export default TaskList;
