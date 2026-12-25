'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Skeleton from '@mui/material/Skeleton';
import StatusBadge from './StatusBadge';
import { DetailSection, DetailField } from '@/components/detail';
import type { AppGeoProject } from '@/lib/types/appgeoProject';
import { formatDateVNPadded as formatDate, formatDateTimeVNPadded as formatDateTime } from '@/utils/datetime'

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


const PRIORITY_LABEL: Record<string, string> = {
  Low: 'Thấp',
  Medium: 'Trung bình',
  High: 'Cao',
};

const ProjectDetail: React.FC<ProjectDetailProps> = ({ project, loading }) => {
  if (loading || !project) return <DetailSkeleton />;

  return (
    <DetailSection title="Thông tin dự án" icon="ri-folder-line">
      <Grid container spacing={3}>
        <DetailField
          label="Tên dự án"
          value={
            <Box display="flex" alignItems="center" gap={1}>
              <span>{project.project_name}</span>
              <StatusBadge status={project.status} size="small" />
              <Chip label={project.name} size="small" variant="outlined" sx={{ fontFamily: 'monospace', fontSize: '0.72rem', height: 20 }} />
            </Box>
          }
        />
        {project.priority && (
          <DetailField
            label="Mức ưu tiên"
            value={
              <Chip
                label={PRIORITY_LABEL[project.priority] || project.priority}
                size="small"
                color={project.priority === 'High' ? 'error' : project.priority === 'Low' ? 'default' : 'warning'}
                variant="tonal"
                sx={{ height: 22 }}
              />
            }
          />
        )}
        <DetailField label="Người phụ trách" value={project.assigned_to} />
        <DetailField label="Ngày bắt đầu dự kiến" value={formatDate(project.expected_start_date)} />
        <DetailField label="Ngày kết thúc dự kiến" value={formatDate(project.expected_end_date)} />
        <DetailField label="Ngày tạo" value={formatDateTime(project.creation)} />
        <DetailField label="Cập nhật lần cuối" value={formatDateTime(project.modified)} />
        {project.notes && <DetailField fullWidth label="Ghi chú" value={project.notes} />}
      </Grid>
    </DetailSection>
  );
};

export default ProjectDetail;
