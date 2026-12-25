'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import { useRouter } from 'next/navigation';
import GenericList from '../green-tree/GenericList';
import type { Column } from '../green-tree/GenericList';
import StatusBadge from './StatusBadge';
import type { AppGeoProject } from '@/lib/types/appgeoProject';

interface ProjectListProps {
  projects: AppGeoProject[];
  loading?: boolean;
  total?: number;
  page?: number;
  rowsPerPage?: number;
  onPageChange?: (page: number) => void;
  onRowsPerPageChange?: (rowsPerPage: number) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onView?: (id: string) => void;
  onEdit?: (id: string) => void;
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

const PRIORITY_LABEL: Record<string, string> = {
  Low: 'Thấp',
  Medium: 'Trung bình',
  High: 'Cao',
};

const columns: Column<AppGeoProject>[] = [
  {
    key: 'name',
    label: 'Mã',
    width: 130,
    render: (row) => (
      <Chip
        label={row.name}
        size="small"
        variant="outlined"
        sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}
      />
    ),
  },
  {
    key: 'project_name',
    label: 'Tên dự án',
    render: (row) => (
      <Box>
        <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 280 }}>
          {row.project_name || '(Chưa đặt tên)'}
        </Typography>
        {row.assigned_to && (
          <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 280, display: 'block' }}>
            {row.assigned_to}
          </Typography>
        )}
      </Box>
    ),
  },
  {
    key: 'priority',
    label: 'Ưu tiên',
    width: 110,
    render: (row) => (
      <Chip
        label={PRIORITY_LABEL[row.priority] || row.priority}
        size="small"
        color={row.priority === 'High' ? 'error' : row.priority === 'Low' ? 'default' : 'warning'}
        variant="tonal"
      />
    ),
  },
  {
    key: 'status',
    label: 'Trạng thái',
    width: 140,
    render: (row) => <StatusBadge status={row.status} />,
  },
  {
    key: 'expected_start_date',
    label: 'Bắt đầu',
    width: 110,
    render: (row) => (
      <Typography variant="body2" color="text.secondary">
        {formatDate(row.expected_start_date)}
      </Typography>
    ),
  },
  {
    key: 'expected_end_date',
    label: 'Kết thúc',
    width: 110,
    render: (row) => (
      <Typography variant="body2" color="text.secondary">
        {formatDate(row.expected_end_date)}
      </Typography>
    ),
  },
];

const ProjectList: React.FC<ProjectListProps> = ({
  projects,
  loading,
  total,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  searchValue,
  onSearchChange,
  onView,
  onEdit,
}) => {
  const router = useRouter();

  const handleView = (row: AppGeoProject) => {
    if (onView) {
      onView(row.name);
    } else {
      router.push(`/projects/${row.name}`);
    }
  };

  const handleEdit = (row: AppGeoProject) => {
    if (onEdit) {
      onEdit(row.name);
    } else {
      router.push(`/projects/${row.name}/edit`);
    }
  };

  return (
    <GenericList<AppGeoProject>
      title="Danh sách dự án"
      columns={columns}
      data={projects}
      loading={loading}
      total={total}
      page={page}
      rowsPerPage={rowsPerPage}
      onPageChange={onPageChange}
      onRowsPerPageChange={onRowsPerPageChange}
      searchValue={searchValue}
      onSearchChange={onSearchChange}
      searchPlaceholder="Tìm kiếm dự án..."
      onRowClick={(row) => router.push(`/projects/${row.name}`)}
      onView={handleView}
      onEdit={handleEdit}
      getRowKey={(row) => row.name}
      emptyMessage="Chưa có dự án nào"
      headerActions={
        <Button
          variant="contained"
          size="small"
          startIcon={<i className="ri-add-line" />}
          onClick={() => router.push('/projects/new')}
          sx={{
            background: 'linear-gradient(135deg, #7C4DFF 0%, #536DFE 100%)',
            '&:hover': {
              background: 'linear-gradient(135deg, #651FFF 0%, #304FFE 100%)',
            },
          }}
        >
          Tạo dự án
        </Button>
      }
    />
  );
};

export default ProjectList;
