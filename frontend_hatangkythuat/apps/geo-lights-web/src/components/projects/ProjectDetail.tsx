'use client';

import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import LinearProgress from '@mui/material/LinearProgress';
import StatusBadge from './StatusBadge';
import TaskList from './TaskList';
import type { ERPNextProject, ERPNextTask } from '@/lib/types/erpnextProject';

interface ProjectDetailProps {
  project: ERPNextProject | null;
  tasks: ERPNextTask[];
  loading?: boolean;
  tasksLoading?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  onSetStatus?: (status: 'Completed' | 'Cancelled') => void;
  onDuplicate?: () => void;
  submitting?: boolean;
}

const DetailSkeleton = () => (
  <Grid container spacing={4}>
    <Grid item xs={12} md={8}>
      <Card variant="outlined">
        <CardContent>
          <Skeleton variant="text" width="60%" height={40} />
          <Skeleton variant="text" width="40%" height={24} sx={{ mt: 1 }} />
          <Skeleton variant="rectangular" height={120} sx={{ mt: 2, borderRadius: 1 }} />
        </CardContent>
      </Card>
    </Grid>
    <Grid item xs={12} md={4}>
      <Card variant="outlined">
        <CardContent>
          <Skeleton variant="text" width="80%" height={30} />
          <Skeleton variant="text" width="60%" height={24} sx={{ mt: 2 }} />
          <Skeleton variant="text" width="70%" height={24} sx={{ mt: 1 }} />
        </CardContent>
      </Card>
    </Grid>
  </Grid>
);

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

const formatDateTime = (dateStr?: string) => {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const formatCurrency = (value?: number) => {
  if (!value) return '—';
  return value.toLocaleString('vi-VN') + ' VND';
};

const ProjectDetail: React.FC<ProjectDetailProps> = ({
  project,
  tasks,
  loading,
  tasksLoading,
  onEdit,
  onDelete,
  onSetStatus,
  onDuplicate,
  submitting,
}) => {
  if (loading || !project) return <DetailSkeleton />;

  const isOpen = project.status === 'Open';
  const isCompleted = project.status === 'Completed';
  const isCancelled = project.status === 'Cancelled';
  const progress = project.percent_complete ?? 0;

  return (
    <Grid container spacing={4}>
      {/* Main Content */}
      <Grid item xs={12} md={8}>
        <Box display="flex" flexDirection="column" gap={3}>
          {/* Project Header Card */}
          <Card variant="outlined">
            <CardHeader
              title={
                <Box display="flex" alignItems="center" gap={2} flexWrap="wrap">
                  <Typography variant="h5" fontWeight={700}>
                    {project.project_name}
                  </Typography>
                  <StatusBadge status={project.status} size="medium" />
                </Box>
              }
              subheader={
                <Box display="flex" alignItems="center" gap={1} mt={0.5}>
                  <Chip label={project.name} size="small" variant="outlined" sx={{ fontFamily: 'monospace' }} />
                  {project.project_type && (
                    <Chip label={project.project_type} size="small" color="info" variant="tonal" />
                  )}
                  {project.priority && (
                    <Chip
                      label={project.priority}
                      size="small"
                      color={project.priority === 'High' ? 'error' : project.priority === 'Low' ? 'default' : 'warning'}
                      variant="tonal"
                    />
                  )}
                </Box>
              }
            />
            <Divider />
            <CardContent>
              {/* Progress bar */}
              <Box mb={3}>
                <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                  <Typography variant="subtitle2" fontWeight={600}>Tiến độ</Typography>
                  <Typography variant="body2" fontWeight={700} color={progress >= 100 ? 'success.main' : 'primary.main'}>
                    {progress}%
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={progress}
                  sx={{ height: 8, borderRadius: 4 }}
                  color={progress >= 100 ? 'success' : progress >= 50 ? 'primary' : 'warning'}
                />
              </Box>

              {/* Notes */}
              {project.notes && (
                <Box mb={3}>
                  <Typography variant="subtitle2" fontWeight={600} mb={1}>Ghi chú</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.8 }}>
                    {project.notes}
                  </Typography>
                </Box>
              )}

              {/* Stats grid */}
              <Grid container spacing={2}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'info.lighter', textAlign: 'center' }}>
                    <Typography variant="body2" fontWeight={700} color="info.main">
                      {formatDate(project.expected_start_date)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Bắt đầu</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'warning.lighter', textAlign: 'center' }}>
                    <Typography variant="body2" fontWeight={700} color="warning.main">
                      {formatDate(project.expected_end_date)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Kết thúc</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'success.lighter', textAlign: 'center' }}>
                    <Typography variant="body2" fontWeight={700} color="success.main">
                      {formatCurrency(project.estimated_costing)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Ước tính</Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ p: 2, borderRadius: 2, backgroundColor: 'primary.lighter', textAlign: 'center' }}>
                    <Typography variant="body2" fontWeight={700} color="primary.main">
                      {tasks.length}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Công việc</Typography>
                  </Box>
                </Grid>
              </Grid>
            </CardContent>
          </Card>

          {/* Task List */}
          <TaskList tasks={tasks} loading={tasksLoading} />
        </Box>
      </Grid>

      {/* Sidebar */}
      <Grid item xs={12} md={4}>
        <Box display="flex" flexDirection="column" gap={3}>
          {/* Actions Card */}
          <Card variant="outlined">
            <CardHeader
              title="Hành động"
              titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
            />
            <Divider />
            <CardContent>
              <Box display="flex" flexDirection="column" gap={2}>
                {isOpen && (
                  <>
                    {onEdit && (
                      <Button
                        variant="outlined"
                        fullWidth
                        startIcon={<i className="ri-edit-line" />}
                        onClick={onEdit}
                        disabled={submitting}
                      >
                        Chỉnh sửa
                      </Button>
                    )}
                    {onSetStatus && (
                      <Button
                        variant="contained"
                        color="success"
                        fullWidth
                        startIcon={<i className="ri-checkbox-circle-line" />}
                        onClick={() => onSetStatus('Completed')}
                        disabled={submitting}
                      >
                        {submitting ? 'Đang xử lý...' : 'Đánh dấu hoàn thành'}
                      </Button>
                    )}
                    {onSetStatus && (
                      <Button
                        variant="outlined"
                        color="error"
                        fullWidth
                        startIcon={<i className="ri-close-circle-line" />}
                        onClick={() => onSetStatus('Cancelled')}
                        disabled={submitting}
                      >
                        Hủy dự án
                      </Button>
                    )}
                  </>
                )}

                {isCompleted && (
                  <Alert severity="success" sx={{ borderRadius: 2 }}>
                    Dự án đã hoàn thành.
                  </Alert>
                )}

                {isCancelled && (
                  <Alert severity="error" sx={{ borderRadius: 2 }}>
                    Dự án đã bị hủy.
                  </Alert>
                )}

                {onDuplicate && (
                  <Button
                    variant="outlined"
                    fullWidth
                    startIcon={<i className="ri-file-copy-line" />}
                    onClick={onDuplicate}
                    disabled={submitting}
                  >
                    Nhân bản dự án
                  </Button>
                )}

                {onDelete && isOpen && (
                  <Button
                    variant="outlined"
                    color="error"
                    fullWidth
                    startIcon={<i className="ri-delete-bin-line" />}
                    onClick={onDelete}
                    disabled={submitting}
                  >
                    Xóa dự án
                  </Button>
                )}
              </Box>
            </CardContent>
          </Card>

          {/* Meta Info */}
          <Card variant="outlined">
            <CardHeader
              title="Thông tin chi tiết"
              titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
            />
            <Divider />
            <CardContent>
              <Box display="flex" flexDirection="column" gap={2}>
                {[
                  { label: 'Công ty', value: project.company },
                  { label: 'Bộ phận', value: project.department },
                  { label: 'Chi phí thực tế', value: formatCurrency(project.total_costing_amount) },
                  { label: 'Thanh toán', value: formatCurrency(project.total_billed_amount) },
                  { label: 'Người tạo', value: project.owner },
                  { label: 'Ngày tạo', value: formatDateTime(project.creation) },
                  { label: 'Cập nhật lần cuối', value: formatDateTime(project.modified) },
                ].map(({ label, value }) =>
                  value && value !== '—' ? (
                    <Box key={label} display="flex" justifyContent="space-between" alignItems="center">
                      <Typography variant="body2" color="text.secondary">{label}</Typography>
                      <Typography variant="body2" fontWeight={600} sx={{ maxWidth: '60%', textAlign: 'right' }}>
                        {value}
                      </Typography>
                    </Box>
                  ) : null
                )}
              </Box>
            </CardContent>
          </Card>
        </Box>
      </Grid>
    </Grid>
  );
};

export default ProjectDetail;
