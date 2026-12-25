'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Divider from '@mui/material/Divider';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';

export interface FormField {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'textarea' | 'date' | 'datetime-local' | 'switch';
  required?: boolean;
  options?: { value: string; label: string }[];
  gridSize?: number;
  disabled?: boolean;
  multiline?: boolean;
  rows?: number;
}

interface GenericFormProps {
  title: string;
  fields: FormField[];
  values: Record<string, any>;
  onChange: (name: string, value: any) => void;
  onSubmit: () => void;
  onCancel?: () => void;
  submitting?: boolean;
  isEdit?: boolean;
}

const GenericForm: React.FC<GenericFormProps> = ({
  title,
  fields,
  values,
  onChange,
  onSubmit,
  onCancel,
  submitting = false,
  isEdit = false,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardHeader
        title={title}
        titleTypographyProps={{ variant: 'h6', fontWeight: 700 }}
      />
      <Divider />
      <CardContent>
        <form onSubmit={handleSubmit}>
          <Grid container spacing={2}>
            {fields.map(field => (
              <Grid item xs={12} md={field.gridSize || 6} key={field.name}>
                {field.type === 'switch' ? (
                  <FormControlLabel
                    control={
                      <Switch
                        checked={!!values[field.name]}
                        onChange={e => onChange(field.name, e.target.checked)}
                        disabled={field.disabled}
                      />
                    }
                    label={field.label}
                  />
                ) : field.type === 'select' ? (
                  <TextField
                    select
                    fullWidth
                     
                    label={field.label}
                    value={values[field.name] || ''}
                    onChange={e => onChange(field.name, e.target.value)}
                    required={field.required}
                    disabled={field.disabled}
                  >
                    <MenuItem value="">-- Chọn --</MenuItem>
                    {field.options?.map(opt => (
                      <MenuItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </MenuItem>
                    ))}
                  </TextField>
                ) : (
                  <TextField
                    fullWidth
                     
                    label={field.label}
                    type={field.type || 'text'}
                    value={values[field.name] ?? ''}
                    onChange={e =>
                      onChange(
                        field.name,
                        field.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value
                      )
                    }
                    required={field.required}
                    disabled={field.disabled}
                    multiline={field.multiline || field.type === 'textarea'}
                    rows={field.rows || (field.type === 'textarea' ? 3 : undefined)}
                    InputLabelProps={
                      field.type === 'date' || field.type === 'datetime-local'
                        ? { shrink: true }
                        : undefined
                    }
                  />
                )}
              </Grid>
            ))}
          </Grid>

          <Divider sx={{ my: 3 }} />

          <Box display="flex" gap={2} justifyContent="flex-end">
            {onCancel && (
              <Button variant="outlined" color="secondary" onClick={onCancel} disabled={submitting}>
                Hủy
              </Button>
            )}
            <Button type="submit" variant="contained" disabled={submitting}>
              {submitting ? 'Đang lưu...' : isEdit ? 'Cập nhật' : 'Tạo mới'}
            </Button>
          </Box>
        </form>
      </CardContent>
    </Card>
  );
};

export default GenericForm;
