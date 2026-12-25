'use client';

import React, { useEffect, useCallback, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import ProjectDetail from '@/components/projects/ProjectDetail';
import ToastNotification from '@/components/projects/ToastNotification';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { erpnextProjectApi, erpnextTaskApi } from '@/lib/services/erpnextProjectApi';
import type { ERPNextProject, ERPNextTask } from '@/lib/types/erpnextProject';

export default function ProjectDetailPage() {
  const router = useRouter();
  const params = useParams();
  const projectId = params.id as string;

  const {
    projectDetail,
    setProjectDetail,
    tasks,
    setTasks,
    loading,
    setLoading,
    submitting,
    setSubmitting,
    showToast,
  } = useProjectStore();

  const [tasksLoading, setTasksLoading] = useState(false);

  const loadProject = useCallback(async () => {
    setLoading(true);
    try {
      const project = await erpnextProjectApi.get(projectId);
      setProjectDetail(project);
    } catch (err: any) {
      showToast('error', `Không tìm thấy dự án: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [projectId, setProjectDetail, setLoading, showToast]);

  const loadTasks = useCallback(async () => {
    setTasksLoading(true);
    try {
      const taskList = await erpnextTaskApi.list({
        filters: { project: projectId },
        fields: ['name', 'subject', 'status', 'priority', 'exp_start_date', 'exp_end_date', 'progress', 'project'],
        order_by: 'modified desc',
        limit_page_length: 100,
      });
      setTasks(taskList);
    } catch (err: any) {
      console.warn('Failed to load tasks:', err.message);
      setTasks([]);
    } finally {
      setTasksLoading(false);
    }
  }, [projectId, setTasks]);

  useEffect(() => {
    loadProject();
    loadTasks();
    return () => {
      setProjectDetail(null);
      setTasks([]);
    };
  }, [loadProject, loadTasks, setProjectDetail, setTasks]);

  const handleDeleteProject = async () => {
    if (!confirm('Bạn có chắc muốn xóa dự án này?')) return;
    setSubmitting(true);
    try {
      await erpnextProjectApi.delete(projectId);
      showToast('success', 'Đã xóa dự án');
      setTimeout(() => router.push('/projects'), 800);
    } catch (err: any) {
      showToast('error', `Xóa thất bại: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetStatus = async (status: 'Completed' | 'Cancelled') => {
    setSubmitting(true);
    try {
      await erpnextProjectApi.setProjectStatus(projectId, status);
      showToast('success', status === 'Completed' ? 'Dự án đã hoàn thành' : 'Dự án đã bị hủy');
      loadProject();
    } catch (err: any) {
      showToast('error', `Cập nhật trạng thái thất bại: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicate = async () => {
    if (!projectDetail) return;
    setSubmitting(true);
    try {
      const newProjectName = `${projectDetail.project_name} (Bản sao)`;
      const newProject = await erpnextProjectApi.duplicateProject(projectDetail, newProjectName);
      showToast('success', `Đã tạo bản sao: ${newProject.project_name}`);
      router.push(`/projects/${newProject.name}`);
    } catch (err: any) {
      showToast('error', `Nhân bản thất bại: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box>
      {/* Breadcrumbs */}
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
          {loading ? '...' : (projectDetail?.project_name || projectId)}
        </Typography>
      </Breadcrumbs>

      {/* Back button + Edit button */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Button
          variant="text"
          startIcon={<i className="ri-arrow-left-line" />}
          onClick={() => router.push('/projects')}
          sx={{ textTransform: 'none' }}
        >
          Quay lại danh sách
        </Button>
        {projectDetail && projectDetail.status === 'Open' && (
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

      {/* Detail */}
      <ProjectDetail
        project={projectDetail}
        tasks={tasks}
        loading={loading}
        tasksLoading={tasksLoading}
        onEdit={() => router.push(`/projects/${projectId}/edit`)}
        onDelete={handleDeleteProject}
        onSetStatus={handleSetStatus}
        onDuplicate={handleDuplicate}
        submitting={submitting}
      />

      <ToastNotification />
    </Box>
  );
}
