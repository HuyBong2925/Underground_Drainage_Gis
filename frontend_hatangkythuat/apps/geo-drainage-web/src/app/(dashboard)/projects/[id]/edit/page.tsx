'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Skeleton from '@mui/material/Skeleton';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import { useRouter, useParams } from 'next/navigation';
import ProjectForm from '@/components/projects/ProjectForm';
import ToastNotification from '@/components/projects/ToastNotification';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';
import type { AppGeoProject, CreateAppGeoProjectPayload } from '@/lib/types/appgeoProject';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';

export default function EditProjectPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.id as string;

  const { submitting, setSubmitting, showToast } = useProjectStore();
  const [project, setProject] = useState<AppGeoProject | null>(null);
  const [loading, setLoading] = useState(true);

  useBreadcrumb(project?.project_name || projectId);

  const loadProject = useCallback(async () => {
    setLoading(true);
    try {
      const data = await appgeoProjectApi.get(projectId);
      setProject(data);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      showToast('error', `Không tìm thấy dự án: ${message}`);
      router.push('/projects');
    } finally {
      setLoading(false);
    }
  }, [projectId, router, showToast]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  const handleUpdate = async (data: CreateAppGeoProjectPayload) => {
    setSubmitting(true);
    try {
      const updated = await appgeoProjectApi.update(projectId, data);
      showToast('success', `Đã cập nhật dự án: ${updated.project_name || updated.name}`);
      setTimeout(() => router.push(`/projects/${projectId}`), 800);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      showToast('error', `Cập nhật thất bại: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Box>
        <Skeleton variant="text" width={300} height={32} sx={{ mb: 2 }} />
        <Card variant="outlined">
          <CardContent>
            <Skeleton variant="rectangular" height={400} />
          </CardContent>
        </Card>
      </Box>
    );
  }

  return (
    <Box>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.push(`/projects/${projectId}`)}>
            <i className="ri-arrow-left-line" />
          </IconButton>
          <Typography variant="h5" fontWeight="600">Chỉnh sửa dự án</Typography>
        </Box>
        <Box display="flex" gap={1}>
          <Button variant="outlined" size="small" onClick={() => router.push(`/projects/${projectId}`)} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="project-form" variant="contained" size="small" disabled={submitting}>
            {submitting ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </Box>
      </Box>

      <ProjectForm
        initialData={project || undefined}
        onSubmit={handleUpdate}
        submitting={submitting}
        isEdit
      />

      <ToastNotification />
    </Box>
  );
}
