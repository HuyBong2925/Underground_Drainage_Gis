'use client';

import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import type {
  CreateERPNextProjectPayload,
  ERPNextProject,
} from '@/lib/types/erpnextProject';
import { erpnextProjectApi } from '@/lib/services/erpnextProjectApi';

interface ProjectFormProps {
  initialData?: Partial<ERPNextProject>;
  onSubmit: (data: CreateERPNextProjectPayload) => void;
  onCancel?: () => void;
  submitting?: boolean;
  isEdit?: boolean;
}

const PRIORITY_OPTIONS = [
  { value: 'Low', label: 'Thấp' },
  { value: 'Medium', label: 'Trung bình' },
  { value: 'High', label: 'Cao' },
];

const ProjectForm: React.FC<ProjectFormProps> = ({
  initialData,
  onSubmit,
  onCancel,
  submitting = false,
  isEdit = false,
}) => {
  const [formData, setFormData] = useState<CreateERPNextProjectPayload>({
    project_name: initialData?.project_name || '',
    priority: initialData?.priority || 'Medium',
    expected_start_date: initialData?.expected_start_date || '',
    expected_end_date: initialData?.expected_end_date || '',
    assigned_to: initialData?.assigned_to || '',
    notes: initialData?.notes || '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  // User autocomplete state
  const [userSearch, setUserSearch] = useState('');
  const [userOptions, setUserOptions] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUser, setSelectedUser] = useState<any | null>(null);

  // Debounced user search
  useEffect(() => {
    if (!userSearch || userSearch.length < 2) {
      setUserOptions([]);
      return;
    }
    const timer = setTimeout(() => {
      setLoadingUsers(true);
      erpnextProjectApi.getUsersForProject(userSearch)
        .then((users) => setUserOptions(users || []))
        .catch(() => setUserOptions([]))
        .finally(() => setLoadingUsers(false));
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearch]);

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.project_name.trim()) newErrors.project_name = 'Tên dự án là bắt buộc';
    if (formData.expected_start_date && formData.expected_end_date) {
      if (formData.expected_start_date > formData.expected_end_date) {
        newErrors.expected_end_date = 'Ngày kết thúc phải sau ngày bắt đầu';
      }
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validate()) {
      onSubmit(formData);
    }
  };

  const updateField = (field: string, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} id="project-form">
      <Grid container spacing={4}>
        {/* Project Info */}
        <Grid item xs={12} md={7}>
          <Card variant="outlined" sx={{ height: '100%' }}>
            <CardHeader
              title={
                <Box display="flex" alignItems="center" gap={1}>
                  <i className="ri-file-text-line" style={{ fontSize: '1.3rem' }} />
                  <span>Thông tin dự án</span>
                </Box>
              }
              titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
            />
            <Divider />
            <CardContent>
              <Box display="flex" flexDirection="column" gap={3}>
                <TextField
                  label="Tên dự án *"
                  value={formData.project_name}
                  onChange={(e) => updateField('project_name', e.target.value)}
                  error={!!errors.project_name}
                  helperText={errors.project_name}
                  fullWidth
                  placeholder="VD: Dự án xây dựng khu A"
                />

                <TextField
                  select
                  label="Mức ưu tiên"
                  value={formData.priority || 'Medium'}
                  onChange={(e) => updateField('priority', e.target.value)}
                  fullWidth
                >
                  {PRIORITY_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </MenuItem>
                  ))}
                </TextField>

                <TextField
                  label="Ghi chú"
                  value={formData.notes || ''}
                  onChange={(e) => updateField('notes', e.target.value)}
                  fullWidth
                  multiline
                  rows={4}
                  placeholder="Ghi chú chi tiết về dự án..."
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Schedule & Cost */}
        <Grid item xs={12} md={5}>
          <Box display="flex" flexDirection="column" gap={3}>
            <Card variant="outlined">
              <CardHeader
                title={
                  <Box display="flex" alignItems="center" gap={1}>
                    <i className="ri-calendar-line" style={{ fontSize: '1.3rem' }} />
                    <span>Lịch trình</span>
                  </Box>
                }
                titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
              />
              <Divider />
              <CardContent>
                <Box display="flex" flexDirection="column" gap={3}>
                  <TextField
                    label="Ngày bắt đầu dự kiến"
                    type="date"
                    value={formData.expected_start_date || ''}
                    onChange={(e) => updateField('expected_start_date', e.target.value)}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                  <TextField
                    label="Ngày kết thúc dự kiến"
                    type="date"
                    value={formData.expected_end_date || ''}
                    onChange={(e) => updateField('expected_end_date', e.target.value)}
                    error={!!errors.expected_end_date}
                    helperText={errors.expected_end_date}
                    fullWidth
                    InputLabelProps={{ shrink: true }}
                  />
                </Box>
              </CardContent>
            </Card>

            {/* User Assignment */}
            <Card variant="outlined">
              <CardHeader
                title={
                  <Box display="flex" alignItems="center" gap={1}>
                    <i className="ri-user-add-line" style={{ fontSize: '1.3rem' }} />
                    <span>Gán người phụ trách</span>
                  </Box>
                }
                titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
              />
              <Divider />
              <CardContent>
                <Autocomplete
                  options={userOptions}
                  getOptionLabel={(option: any) =>
                    option.full_name || option.value || option.name || ''
                  }
                  value={selectedUser}
                  onChange={(_, newValue) => {
                    setSelectedUser(newValue);
                    updateField('assigned_to', newValue?.name || newValue?.value || '');
                  }}
                  onInputChange={(_, value) => setUserSearch(value)}
                  loading={loadingUsers}
                  noOptionsText={userSearch.length < 2 ? 'Nhập ít nhất 2 ký tự' : 'Không tìm thấy'}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Tìm người dùng"
                      placeholder="Nhập tên để tìm kiếm..."
                      InputProps={{
                        ...params.InputProps,
                        endAdornment: (
                          <>
                            {loadingUsers && <CircularProgress size={18} />}
                            {params.InputProps.endAdornment}
                          </>
                        ),
                      }}
                    />
                  )}
                />
              </CardContent>
            </Card>
          </Box>
        </Grid>

        {/* Actions */}
        <Grid item xs={12}>
          <Box display="flex" justifyContent="flex-end" gap={2} mt={1}>
            {onCancel && (
              <Button variant="outlined" color="inherit" onClick={onCancel} disabled={submitting}>
                Hủy
              </Button>
            )}
            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              startIcon={
                submitting ? (
                  <i className="ri-loader-4-line" style={{ animation: 'spin 1s linear infinite' }} />
                ) : isEdit ? (
                  <i className="ri-save-line" />
                ) : (
                  <i className="ri-add-line" />
                )
              }
              sx={{
                px: 4,
                background: 'linear-gradient(135deg, #7C4DFF 0%, #536DFE 100%)',
                '&:hover': {
                  background: 'linear-gradient(135deg, #651FFF 0%, #304FFE 100%)',
                },
              }}
            >
              {submitting ? 'Đang xử lý...' : isEdit ? 'Cập nhật dự án' : 'Tạo dự án'}
            </Button>
          </Box>
        </Grid>
      </Grid>
    </form>
  );
};

export default ProjectForm;
