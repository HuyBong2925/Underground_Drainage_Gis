'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from 'next/link';
import Skeleton from '@mui/material/Skeleton';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import { useRouter, useParams } from 'next/navigation';
import ProjectForm from '@/components/projects/ProjectForm';
import ToastNotification from '@/components/projects/ToastNotification';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';
import type { AppGeoProject, CreateAppGeoProjectPayload } from '@/lib/types/appgeoProject';

export default function EditProjectPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.id as string;

  const { submitting, setSubmitting, showToast } = useProjectStore();
  const [project, setProject] = useState<AppGeoProject | null>(null);
  const [loading, setLoading] = useState(true);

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

  return (
    <Box>
      <Breadcrumbs sx={{ mb: 2 }}>
        <Link href="/projects" style={{ textDecoration: 'none', color: 'inherit' }}>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ '&:hover': { color: 'primary.main' } }}
          >
            Dự án
          </Typography>
        </Link>
        <Link href={`/projects/${projectId}`} style={{ textDecoration: 'none', color: 'inherit' }}>
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ '&:hover': { color: 'primary.main' } }}
          >
            {loading ? '...' : project?.project_name || projectId}
          </Typography>
        </Link>
        <Typography variant="body2" color="text.primary" fontWeight={600}>
          Chỉnh sửa
        </Typography>
      </Breadcrumbs>

      <Box display="flex" justifyContent="space-between" alignItems="center" mb={4}>
        <Box>
          <Typography variant="h4" fontWeight={800}>
            Chỉnh sửa dự án
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Cập nhật thông tin dự án
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<i className="ri-arrow-left-line" />}
          onClick={() => router.push(`/projects/${projectId}`)}
        >
          Quay lại
        </Button>
      </Box>

      {loading ? (
        <Card variant="outlined">
          <CardContent>
            <Box display="flex" flexDirection="column" gap={3}>
              <Skeleton variant="rectangular" height={56} />
              <Skeleton variant="rectangular" height={56} />
              <Skeleton variant="rectangular" height={56} />
              <Skeleton variant="rectangular" height={120} />
            </Box>
          </CardContent>
        </Card>
      ) : project ? (
        <ProjectForm
          initialData={project}
          onSubmit={handleUpdate}
          onCancel={() => router.push(`/projects/${projectId}`)}
          submitting={submitting}
          isEdit
        />
      ) : null}

      <ToastNotification />
    </Box>
  );
}
