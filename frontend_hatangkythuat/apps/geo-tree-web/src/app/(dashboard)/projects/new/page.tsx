'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from 'next/link';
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
      <Breadcrumbs sx={{ mb: 2 }}>
        <Link href="/projects" style={{ textDecoration: 'none', color: 'inherit' }}>
          <Typography variant="body2" color="text.secondary" sx={{ '&:hover': { color: 'primary.main' } }}>
            Dự án
          </Typography>
        </Link>
        <Typography variant="body2" color="text.primary" fontWeight={600}>
          Tạo mới
        </Typography>
      </Breadcrumbs>

      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={4}
      >
        <Box>
          <Typography variant="h4" fontWeight={800}>
            Tạo dự án mới
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Điền thông tin để tạo dự án mới
          </Typography>
        </Box>
        <Button
          variant="outlined"
          startIcon={<i className="ri-arrow-left-line" />}
          onClick={() => router.push('/projects')}
        >
          Quay lại
        </Button>
      </Box>

      <ProjectForm
        onSubmit={handleCreate}
        onCancel={() => router.push('/projects')}
        submitting={submitting}
      />

      <ToastNotification />
    </Box>
  );
}
