'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Button from '@mui/material/Button';
import { useRouter } from 'next/navigation';
import GenericList from '../green-tree/GenericList';
import type { Column } from '../green-tree/GenericList';
import StatusBadge from './StatusBadge';
import type { Project } from '@/lib/types/project';

interface ProjectListProps {
  projects: Project[];
  loading?: boolean;
  total?: number;
  page?: number;
  rowsPerPage?: number;
  onPageChange?: (page: number) => void;
  onRowsPerPageChange?: (rowsPerPage: number) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  onDelete?: (id: string) => void;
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

const columns: Column<Project>[] = [
  {
    key: 'id',
    label: 'Mã',
    width: 130,
    render: (row) => (
      <Chip
        label={row.id}
        size="small"
        variant="outlined"
        sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}
      />
    ),
  },
  {
    key: 'title',
    label: 'Tên dự án',
    render: (row) => (
      <Box>
        <Typography variant="body2" fontWeight={600} noWrap sx={{ maxWidth: 280 }}>
          {row.title || '(Chưa đặt tên)'}
        </Typography>
        {row.description && (
          <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 280, display: 'block' }}>
            {row.description.length > 60 ? `${row.description.slice(0, 60)}...` : row.description}
          </Typography>
        )}
      </Box>
    ),
  },
  {
    key: 'status',
    label: 'Trạng thái',
    width: 130,
    render: (row) => <StatusBadge status={row.status} />,
  },
  {
    key: 'created_at',
    label: 'Ngày tạo',
    width: 110,
    render: (row) => (
      <Typography variant="body2" color="text.secondary">
        {formatDate(row.created_at)}
      </Typography>
    ),
  },
  {
    key: 'updated_at',
    label: 'Cập nhật',
    width: 110,
    render: (row) => (
      <Typography variant="body2" color="text.secondary">
        {formatDate(row.updated_at)}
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
  onDelete,
}) => {
  const router = useRouter();

  return (
    <GenericList<Project>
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
      onRowClick={(row) => router.push(`/projects/${row.id}`)}
      onDelete={onDelete ? (row) => onDelete(row.id) : undefined}
      getRowKey={(row) => row.id}
      emptyIcon="📂"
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
