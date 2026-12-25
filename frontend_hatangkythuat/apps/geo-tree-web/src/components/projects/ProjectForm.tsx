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
import Typography from '@mui/material/Typography';
import Autocomplete from '@mui/material/Autocomplete';
import CircularProgress from '@mui/material/CircularProgress';
import type { AppGeoProject, CreateAppGeoProjectPayload } from '@/lib/types/appgeoProject';
import { appgeoProjectApi } from '@/lib/services/appgeoProjectApi';

interface ProjectFormProps {
  initialData?: Partial<AppGeoProject>;
  onSubmit: (data: CreateAppGeoProjectPayload) => void;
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
  const [formData, setFormData] = useState<CreateAppGeoProjectPayload>({
    project_name: initialData?.project_name || '',
    priority: initialData?.priority || 'Medium',
    expected_start_date: initialData?.expected_start_date || '',
    expected_end_date: initialData?.expected_end_date || '',
    assigned_to: initialData?.assigned_to || '',
    notes: initialData?.notes || '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [userOptions, setUserOptions] = useState<{ name: string; full_name: string; email: string }[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [selectedUser, setSelectedUser] = useState<{ name: string; full_name: string; email: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingUsers(true);
    appgeoProjectApi.getUsers()
      .then((users) => {
        if (!cancelled) {
          setUserOptions(users);
          if (initialData?.assigned_to) {
            const existing = users.find(
              (u) => u.name === initialData.assigned_to || u.email === initialData.assigned_to
            );
            if (existing) setSelectedUser(existing);
          }
        }
      })
      .catch(() => { if (!cancelled) setUserOptions([]); })
      .finally(() => { if (!cancelled) setLoadingUsers(false); });
    return () => { cancelled = true; };
  }, [initialData?.assigned_to]);

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};
    if (!formData.project_name?.trim()) newErrors.project_name = 'Tên dự án là bắt buộc';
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
      onSubmit({
        ...formData,
        assigned_to: selectedUser?.name || formData.assigned_to || '',
      });
    }
  };

  const updateField = (field: string, value: unknown) => {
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
                  placeholder="VD: Dự án trồng cây khu A"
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
                  getOptionLabel={(option) =>
                    option.full_name
                      ? `${option.full_name} (${option.name})`
                      : option.name || ''
                  }
                  filterOptions={(options, { inputValue }) => {
                    if (!inputValue) return options;
                    const lower = inputValue.toLowerCase();
                    return options.filter(
                      (u) =>
                        (u.full_name || '').toLowerCase().includes(lower) ||
                        (u.name || '').toLowerCase().includes(lower)
                    );
                  }}
                  value={selectedUser}
                  onChange={(_, newValue) => setSelectedUser(newValue)}
                  loading={loadingUsers}
                  noOptionsText={loadingUsers ? 'Đang tải...' : 'Không tìm thấy người dùng'}
                  renderOption={(props, option) => (
                    <li {...props} key={option.name}>
                      <Box>
                        <Typography variant="body2" fontWeight={600}>
                          {option.full_name || option.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {option.name}
                        </Typography>
                      </Box>
                    </li>
                  )}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Người phụ trách"
                      placeholder="Tìm theo tên hoặc email..."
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
