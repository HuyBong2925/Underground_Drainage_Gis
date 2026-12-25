'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import { useRouter } from 'next/navigation';
import ProjectForm from '@/components/projects/ProjectForm';
import ToastNotification from '@/components/projects/ToastNotification';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';
import type { CreateAppGeoProjectPayload } from '@/lib/types/appgeoProject';

export default function NewProjectPage() {
  const router = useRouter();
  const { submitting, setSubmitting, showToast } = useProjectStore();

  const handleCreate = async (data: CreateAppGeoProjectPayload) => {
    setSubmitting(true);
    try {
      const project = await appgeoProjectApi.create(data);
      showToast('success', `Đã tạo dự án: ${project.project_name || project.name}`);
      setTimeout(() => router.push(`/projects/${project.name}`), 800);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      showToast('error', `Tạo dự án thất bại: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box>
      <Box display="flex" alignItems="center" justifyContent="space-between" mb={3}>
        <Box display="flex" alignItems="center" gap={1}>
          <IconButton size="small" onClick={() => router.push('/projects')}>
            <i className="ri-arrow-left-line" />
          </IconButton>
          <Typography variant="h5" fontWeight="600">Thêm dự án mới</Typography>
        </Box>
        <Box display="flex" gap={1}>
          <Button variant="outlined" size="small" onClick={() => router.push('/projects')} disabled={submitting}>
            Hủy
          </Button>
          <Button type="submit" form="project-form" variant="contained" size="small" disabled={submitting}>
            {submitting ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </Box>
      </Box>

      <ProjectForm
        onSubmit={handleCreate}
        submitting={submitting}
      />

      <ToastNotification />
    </Box>
  );
}
