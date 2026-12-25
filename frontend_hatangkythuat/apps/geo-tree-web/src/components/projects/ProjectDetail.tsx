'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import StatusBadge from './StatusBadge';
import type { AppGeoProject } from '@/lib/types/appgeoProject';

interface ProjectDetailProps {
  project: AppGeoProject | null;
  loading?: boolean;
  onEdit?: () => void;
}

const DetailSkeleton = () => (
  <Grid container spacing={4}>
    <Grid item xs={12} md={7}>
      <Card variant="outlined">
        <CardContent>
          <Skeleton variant="text" width="60%" height={40} />
          <Skeleton variant="text" width="40%" height={24} sx={{ mt: 1 }} />
          <Skeleton variant="rectangular" height={100} sx={{ mt: 2, borderRadius: 1 }} />
        </CardContent>
      </Card>
    </Grid>
    <Grid item xs={12} md={5}>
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

const PRIORITY_LABEL: Record<string, string> = {
  Low: 'Thấp',
  Medium: 'Trung bình',
  High: 'Cao',
};

const InfoRow = ({ label, value }: { label: string; value?: string }) => {
  if (!value || value === '—') return null;
  return (
    <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={2}>
      <Typography variant="body2" color="text.secondary" flexShrink={0}>{label}</Typography>
      <Typography variant="body2" fontWeight={600} sx={{ textAlign: 'right' }}>{value}</Typography>
    </Box>
  );
};

const ProjectDetail: React.FC<ProjectDetailProps> = ({ project, loading }) => {
  if (loading || !project) return <DetailSkeleton />;

  return (
    <Grid container spacing={4}>
      <Grid item xs={12}>
        <Card variant="outlined">
          <CardContent>
            <Box display="flex" flexDirection="column" gap={3}>
              <Box>
                <Typography variant="body2" color="text.secondary" mb={0.5}>Tên dự án</Typography>
                <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
                  <Typography variant="h6" fontWeight={700}>{project.project_name}</Typography>
                  <StatusBadge status={project.status} size="small" />
                  <Chip label={project.name} size="small" variant="outlined" sx={{ fontFamily: 'monospace', fontSize: '0.72rem' }} />
                </Box>
              </Box>

              {project.priority && (
                <Box>
                  <Typography variant="body2" color="text.secondary" mb={0.5}>Mức ưu tiên</Typography>
                  <Chip
                    label={PRIORITY_LABEL[project.priority] || project.priority}
                    size="small"
                    color={project.priority === 'High' ? 'error' : project.priority === 'Low' ? 'default' : 'warning'}
                    variant="tonal"
                  />
                </Box>
              )}

              {project.notes && (
                <Box>
                  <Typography variant="body2" color="text.secondary" mb={0.5}>Ghi chú</Typography>
                  <Typography variant="body2" sx={{ lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>
                    {project.notes}
                  </Typography>
                </Box>
              )}
            </Box>
          </CardContent>
        </Card>

        <Box display="flex" flexDirection="column" gap={3} mt={3}>
          <Card variant="outlined">
            <CardHeader
              title={
                <Box display="flex" alignItems="center" gap={1}>
                  <i className="ri-calendar-line" style={{ fontSize: '1.3rem' }} />
                  <span>Lịch trình</span>
                </Box>
              }
              titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
            />
            <Divider />
            <CardContent>
              <Box display="flex" flexDirection="column" gap={2}>
                <InfoRow label="Ngày bắt đầu dự kiến" value={formatDate(project.expected_start_date)} />
                <InfoRow label="Ngày kết thúc dự kiến" value={formatDate(project.expected_end_date)} />
              </Box>
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardHeader
              title={
                <Box display="flex" alignItems="center" gap={1}>
                  <i className="ri-user-line" style={{ fontSize: '1.3rem' }} />
                  <span>Người phụ trách</span>
                </Box>
              }
              titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
            />
            <Divider />
            <CardContent>
              <Box display="flex" flexDirection="column" gap={2}>
                <InfoRow label="Người phụ trách" value={project.assigned_to} />
                <InfoRow label="Ngày tạo" value={formatDateTime(project.creation)} />
                <InfoRow label="Cập nhật lần cuối" value={formatDateTime(project.modified)} />
              </Box>
            </CardContent>
          </Card>
        </Box>
      </Grid>
    </Grid>
  );
};

export default ProjectDetail;
