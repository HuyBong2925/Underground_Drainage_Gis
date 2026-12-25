'use client';

import React, { useEffect, useCallback } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import ProjectDetail from '@/components/projects/ProjectDetail';
import ToastNotification from '@/components/projects/ToastNotification';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';

export default function ProjectDetailPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.id as string;

  const {
    currentProject,
    setCurrentProject,
    loading,
    setLoading,
    showToast,
  } = useProjectStore();

  const loadProject = useCallback(async () => {
    setLoading(true);
    try {
      const project = await appgeoProjectApi.get(projectId);
      setCurrentProject(project);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      showToast('error', `Không tìm thấy dự án: ${message}`);
    } finally {
      setLoading(false);
    }
  }, [projectId, setCurrentProject, setLoading, showToast]);

  useEffect(() => {
    loadProject();
    return () => { setCurrentProject(null); };
  }, [loadProject, setCurrentProject]);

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
        <Typography variant="body2" color="text.primary" fontWeight={600}>
          {loading ? '...' : (currentProject?.project_name || projectId)}
        </Typography>
      </Breadcrumbs>

      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Button
          variant="text"
          startIcon={<i className="ri-arrow-left-line" />}
          onClick={() => router.push('/projects')}
          sx={{ textTransform: 'none' }}
        >
          Quay lại danh sách
        </Button>
        {currentProject && (currentProject.status === 'Open' || currentProject.status === 'In Progress') && (
          <Button
            variant="outlined"
            startIcon={<i className="ri-edit-line" />}
            onClick={() => router.push(`/projects/${projectId}/edit`)}
            sx={{ textTransform: 'none' }}
          >
            Chỉnh sửa
          </Button>
        )}
      </Box>

      <ProjectDetail
        project={currentProject}
        loading={loading}
        onEdit={() => router.push(`/projects/${projectId}/edit`)}
      />

      <ToastNotification />
    </Box>
  );
}
