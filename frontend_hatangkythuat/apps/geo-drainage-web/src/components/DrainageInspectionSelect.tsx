'use client';

import React, { useEffect, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { undergroundInspectionApi } from '@/lib/services/drainageApi';
import type { UndergroundInspection } from '@/models/drainage-inspection';
import { DRAIN_CONDITION_LEVEL_OPTIONS } from '@/utils/undergroundOptions';
import { formatDateVN } from '@/utils/datetime'

interface Props {
  value: UndergroundInspection[];
  onChange: (inspections: UndergroundInspection[]) => void;
  disabled?: boolean;
  infrastructureType?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';
}

const conditionLabel = (level?: string) =>
  DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === level)?.label || level || '';

const conditionColor = (level?: string) =>
  DRAIN_CONDITION_LEVEL_OPTIONS.find(o => o.value === level)?.color || 'default';

export default function DrainageInspectionSelect({ value, onChange, disabled, infrastructureType }: Props) {
  const [options, setOptions] = useState<UndergroundInspection[]>([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const fetchInspections = async (search: string, start: number) => {
    setLoading(true);
    try {
      const filters: any[][] = [['status', '=', 'New']];
      if (infrastructureType) {
        filters.push(['infrastructure_type', '=', infrastructureType]);
      }
      if (search) {
        filters.push(['inspection_code', 'like', `%${search}%`]);
      }
      const items = await undergroundInspectionApi.list({
        fields: ['name', 'inspection_code', 'inspection_date', 'inspection_type', 'condition_level', 'urgency_level', 'subzone', 'inspector_name'],
        filters,
        order_by: 'inspection_date desc',
        limit_start: start,
        limit_page_length: 20,
      });
      setHasMore(items.length === 20);
      setOptions(prev => {
        const base = start === 0 ? value : prev;
        const existing = new Set(base.map(a => a.name));
        return [...base, ...items.filter(a => !existing.has(a.name))];
      });
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
    const timer = setTimeout(() => fetchInspections(searchText, 0), 400);
    return () => clearTimeout(timer);
  }, [searchText, infrastructureType]);

  const handleScroll = (event: React.SyntheticEvent) => {
    const node = event.currentTarget;
    if (node.scrollTop + node.clientHeight >= node.scrollHeight - 10 && !loading && hasMore) {
      const next = page + 1;
      setPage(next);
      fetchInspections(searchText, next * 20);
    }
  };

  return (
    <Autocomplete
      multiple
      fullWidth
      disabled={disabled}
      options={options}
      value={value}
      getOptionLabel={(o) => o.inspection_code || o.name || ''}
      isOptionEqualToValue={(option, selected) => option.name === selected.name}
      onInputChange={(_, v, reason) => {
        if (reason === 'input' || reason === 'clear') setSearchText(v);
      }}
      onChange={(_, newValue) => onChange(newValue)}
      ListboxProps={{ onScroll: handleScroll, style: { maxHeight: 280 } }}
      loading={loading}
      renderTags={(selected, getTagProps) =>
        selected.map((option, index) => (
          <Chip
            size="small"
            label={option.inspection_code || option.name}
            color={conditionColor(option.condition_level)}
            variant="outlined"
            {...getTagProps({ index })}
            key={option.name}
          />
        ))
      }
      renderOption={(props, option) => (
        <Box component="li" {...props} key={option.name}>
          <Box>
            <Typography variant="body2">
              {option.inspection_code}
              {option.condition_level && (
                <Chip size="small" label={conditionLabel(option.condition_level)} color={conditionColor(option.condition_level)} sx={{ ml: 1 }} />
              )}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {[
                option.inspection_date ? formatDateVN(option.inspection_date) : null,
                option.inspection_type,
                option.subzone,
                option.inspector_name,
              ].filter(Boolean).join(' • ')}
            </Typography>
          </Box>
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Phiếu kiểm tra liên quan"
          placeholder="Tìm theo mã phiếu kiểm tra"
          helperText={value.length ? `Đã chọn ${value.length} phiếu kiểm tra` : ''}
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
