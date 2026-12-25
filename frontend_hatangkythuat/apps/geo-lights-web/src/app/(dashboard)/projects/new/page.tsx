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
import { erpnextProjectApi } from '@/lib/services/erpnextProjectApi';
import type { CreateERPNextProjectPayload } from '@/lib/types/erpnextProject';

export default function NewProjectPage() {
  const router = useRouter();
  const { submitting, setSubmitting, showToast } = useProjectStore();

  const handleCreate = async (data: CreateERPNextProjectPayload) => {
    setSubmitting(true);
    try {
      const project = await erpnextProjectApi.create(data);
      showToast('success', `Đã tạo dự án: ${project.project_name || project.name}`);
      setTimeout(() => router.push(`/projects/${project.name}`), 800);
    } catch (err: any) {
      showToast('error', `Tạo dự án thất bại: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box>
      {/* Breadcrumbs */}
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

      {/* Header */}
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
            Điền thông tin để tạo dự án trồng cây xanh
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

      {/* Form */}
      <ProjectForm
        onSubmit={handleCreate}
        onCancel={() => router.push('/projects')}
        submitting={submitting}
      />

      <ToastNotification />
    </Box>
  );
}
