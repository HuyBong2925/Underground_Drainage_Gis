'use client';
import React, { useState, useEffect } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import CircularProgress from '@mui/material/CircularProgress';
import { categoryApi } from '@/lib/services/greenTreeApi';

interface CategoryDoc {
  name: string;
  [key: string]: any;
}

export interface CategorySelectProps {
  /** Frappe doctype name, e.g. "Drain Inspection Type" */
  doctype: string;
  /** Field to display as label, e.g. "inspection_type" */
  labelField: string;
  /** MUI TextField label */
  label: string;
  /** Current value — the Frappe document `name` */
  value: string;
  /** Called with the new Frappe document `name` (empty string to clear) */
  onChange: (value: string) => void;
  fullWidth?: boolean;
  required?: boolean;
  disabled?: boolean;
  size?: 'small' | 'medium';
}

export default function CategorySelect({
  doctype,
  labelField,
  label,
  value,
  onChange,
  fullWidth = true,
  required = false,
  disabled = false,
  size,
}: CategorySelectProps) {
  const [options, setOptions] = useState<CategoryDoc[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    categoryApi
      .list(doctype, {
        fields: ['name', labelField, 'display_name_vi'],
        filters: { is_active: 1 },
        limit_page_length: 500,
        order_by: `${labelField} asc`,
      })
      .then(setOptions)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [doctype, labelField]);

  const selectedOption = options.find((o) => o.name === value) || null;

  return (
    <Autocomplete
      fullWidth={fullWidth}
      disabled={disabled}
      size={size}
      options={options}
      getOptionLabel={(option) => option.display_name_vi || option[labelField] || option.name || ''}
      isOptionEqualToValue={(option, val) => option.name === val.name}
      value={selectedOption}
      onChange={(_, newValue) => onChange(newValue ? newValue.name : '')}
      loading={loading}
      renderInput={(params) => (
        <TextField
          {...params}
          size={size}
          label={label}
          required={required}
          InputProps={{
            ...params.InputProps,
            endAdornment: (
              <>
                {loading ? <CircularProgress color="inherit" size={20} /> : null}
                {params.InputProps.endAdornment}
              </>
            ),
          }}
        />
      )}
    />
  );
}
