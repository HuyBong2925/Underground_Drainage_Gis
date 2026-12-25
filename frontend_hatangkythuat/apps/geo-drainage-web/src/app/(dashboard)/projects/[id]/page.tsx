'use client';

import React, { useEffect, useCallback, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import Chip from '@mui/material/Chip';
import { useRouter, useParams } from 'next/navigation';
import ProjectDetail from '@/components/projects/ProjectDetail';
import ToastNotification from '@/components/projects/ToastNotification';
import StatusBadge from '@/components/projects/StatusBadge';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';
import { useBreadcrumb } from '@/lib/hooks/useBreadcrumb';
import { DetailPageHeader } from '@/components/detail';
import { useUser } from '@/lib/store/UserContext';

export default function ProjectDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { hasPerm } = useUser();
  const projectId = params.id as string;

  const {
    currentProject,
    setCurrentProject,
    loading,
    setLoading,
    showToast,
  } = useProjectStore();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await appgeoProjectApi.delete(projectId);
      showToast('success', 'Xóa dự án thành công!');
      setDeleteOpen(false);
      router.push('/projects');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      showToast('error', `Xóa dự án thất bại: ${message}`);
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  useBreadcrumb(currentProject?.project_name || projectId);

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
      <DetailPageHeader
        title={currentProject?.project_name || projectId}
        icon="ri-folder-open-line"
        onBack={() => router.push('/projects')}
        statusChips={
          currentProject && (
            <>
              <StatusBadge status={currentProject.status} />
              <Chip
                label={currentProject.name}
                size="small"
                variant="outlined"
                sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}
              />
            </>
          )
        }
        actions={
          currentProject && (currentProject.status === 'Open' || currentProject.status === 'In Progress') && (
            <>
              {hasPerm('projects:manage') && (
                <Button
                  variant="outlined"
                  startIcon={<i className="ri-edit-line" />}
                  onClick={() => router.push(`/projects/${projectId}/edit`)}
                  sx={{ textTransform: 'none' }}
                >
                  Chỉnh sửa
                </Button>
              )}
              {hasPerm('projects:manage') && (
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<i className="ri-delete-bin-line" />}
                  onClick={() => setDeleteOpen(true)}
                  sx={{ textTransform: 'none' }}
                >
                  Xóa
                </Button>
              )}
            </>
          )
        }
      />

      <ProjectDetail
        project={currentProject}
        loading={loading}
        onEdit={() => router.push(`/projects/${projectId}/edit`)}
      />

      <ToastNotification />

      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Xác nhận xóa</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Bạn có chắc muốn xóa dự án này? Thao tác này không thể hoàn tác.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setDeleteOpen(false)}>Hủy</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Đang xóa...' : 'Xóa'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
