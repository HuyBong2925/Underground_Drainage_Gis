'use client';

import React, { useEffect, useCallback } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import { useRouter } from 'next/navigation';
import ProjectList from '@/components/projects/ProjectList';
import ToastNotification from '@/components/projects/ToastNotification';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';
import type { AppGeoProjectStatus } from '@/lib/types/appgeoProject';

const STATUS_TABS: { value: AppGeoProjectStatus | 'ALL'; label: string; icon: string }[] = [
  { value: 'ALL', label: 'Tất cả', icon: 'ri-list-check' },
  { value: 'Open', label: 'Mở', icon: 'ri-play-circle-line' },
  { value: 'In Progress', label: 'Đang thực hiện', icon: 'ri-time-line' },
  { value: 'Completed', label: 'Hoàn thành', icon: 'ri-checkbox-circle-line' },
  { value: 'Cancelled', label: 'Đã hủy', icon: 'ri-close-circle-line' },
];

export default function ProjectsPage() {
  const router = useRouter();
  const {
    projects,
    setProjects,
    loading,
    setLoading,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    pagination,
    setPagination,
    showToast,
  } = useProjectStore();

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const filters = statusFilter !== 'ALL' ? { status: statusFilter } : undefined;
      const data = await appgeoProjectApi.list({
        fields: ['name', 'project_name', 'priority', 'status', 'expected_start_date', 'expected_end_date', 'assigned_to', 'creation', 'modified'],
        filters,
        order_by: 'creation desc',
        limit_page_length: 100,
      });
      setProjects(data);
      setPagination({ total: data.length });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      showToast('error', `Lỗi tải dữ liệu: ${message}`);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, setLoading, setProjects, setPagination, showToast]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const filteredProjects = searchQuery
    ? projects.filter(
        (p) =>
          p.project_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.assigned_to || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : projects;

  const paginatedProjects = filteredProjects.slice(
    pagination.page * pagination.pageSize,
    (pagination.page + 1) * pagination.pageSize
  );

  const stats = [
    {
      label: 'Tổng dự án',
      value: projects.length,
      icon: 'ri-folder-line',
      color: '#7C4DFF',
      bgColor: '#7C4DFF15',
    },
    {
      label: 'Mở',
      value: projects.filter((p) => p.status === 'Open').length,
      icon: 'ri-play-circle-line',
      color: '#2196F3',
      bgColor: '#2196F315',
    },
    {
      label: 'Đang thực hiện',
      value: projects.filter((p) => p.status === 'In Progress').length,
      icon: 'ri-time-line',
      color: '#FF9800',
      bgColor: '#FF980015',
    },
    {
      label: 'Hoàn thành',
      value: projects.filter((p) => p.status === 'Completed').length,
      icon: 'ri-checkbox-circle-line',
      color: '#4CAF50',
      bgColor: '#4CAF5015',
    },
  ];

  return (
    <Box>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems="center"
        mb={4}
        flexWrap="wrap"
        gap={2}
      >
        <Box>
          <Typography variant="h4" fontWeight={800}>
            Quản lý Dự án Thoát nước
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Quản lý toàn bộ dự án hệ thống thoát nước
          </Typography>
        </Box>
        <Box display="flex" gap={2}>
          <Button
            variant="outlined"
            startIcon={<i className="ri-refresh-line" />}
            onClick={loadProjects}
            disabled={loading}
          >
            Làm mới
          </Button>
          <Button
            variant="contained"
            startIcon={<i className="ri-add-line" />}
            onClick={() => router.push('/projects/new')}
            sx={{
              px: 3,
              background: 'linear-gradient(135deg, #7C4DFF 0%, #536DFE 100%)',
              '&:hover': {
                background: 'linear-gradient(135deg, #651FFF 0%, #304FFE 100%)',
              },
            }}
          >
            Tạo dự án mới
          </Button>
        </Box>
      </Box>

      <Grid container spacing={3} mb={4}>
        {stats.map((stat) => (
          <Grid item xs={6} sm={3} key={stat.label}>
            <Card
              variant="outlined"
              sx={{
                borderRadius: 2,
                transition: 'all 0.2s ease',
                '&:hover': { transform: 'translateY(-2px)', boxShadow: 3 },
              }}
            >
              <CardContent sx={{ py: 2.5 }}>
                <Box display="flex" alignItems="center" gap={2}>
                  <Box
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: stat.bgColor,
                    }}
                  >
                    <i className={stat.icon} style={{ fontSize: '1.5rem', color: stat.color }} />
                  </Box>
                  <Box>
                    {loading ? (
                      <Skeleton variant="text" width={40} height={36} />
                    ) : (
                      <Typography variant="h5" fontWeight={800}>
                        {stat.value}
                      </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary">
                      {stat.label}
                    </Typography>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent sx={{ py: 1.5 }}>
          <ToggleButtonGroup
            value={statusFilter}
            exclusive
            onChange={(_, val) => val && setStatusFilter(val)}
            size="small"
            sx={{
              '& .MuiToggleButton-root': {
                textTransform: 'none',
                fontWeight: 600,
                px: 2,
                borderRadius: '8px !important',
                border: 'none',
                '&.Mui-selected': {
                  backgroundColor: 'primary.main',
                  color: 'primary.contrastText',
                  '&:hover': {
                    backgroundColor: 'primary.dark',
                  },
                },
              },
            }}
          >
            {STATUS_TABS.map((tab) => (
              <ToggleButton key={tab.value} value={tab.value}>
                <i className={tab.icon} style={{ fontSize: '1rem', marginRight: 6 }} />
                {tab.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </CardContent>
      </Card>

      <ProjectList
        projects={paginatedProjects}
        loading={loading}
        total={filteredProjects.length}
        page={pagination.page}
        rowsPerPage={pagination.pageSize}
        onPageChange={(page) => setPagination({ page })}
        onRowsPerPageChange={(pageSize) => setPagination({ pageSize, page: 0 })}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
      />

      <ToastNotification />
    </Box>
  );
}
