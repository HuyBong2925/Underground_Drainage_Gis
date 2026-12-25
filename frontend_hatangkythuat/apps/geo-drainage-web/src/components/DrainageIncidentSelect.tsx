'use client';

import React, { useEffect, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { undergroundIncidentApi } from '@/lib/services/drainageApi';
import type { UndergroundIncident } from '@/models/drainage-incident';
import { DRAIN_INCIDENT_STATUS_OPTIONS } from '@/utils/undergroundOptions';
import { formatDateVN } from '@/utils/datetime'

interface Props {
  value: UndergroundIncident[];
  onChange: (incidents: UndergroundIncident[]) => void;
  disabled?: boolean;
  infrastructureType?: 'DRAINAGE' | 'WATER_SUPPLY' | 'ELECTRIC_CABLE' | 'TELECOM_CABLE';
}

const statusLabel = (status?: string) =>
  DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === status)?.label || status || '';

const statusColor = (status?: string) =>
  DRAIN_INCIDENT_STATUS_OPTIONS.find(o => o.value === status)?.color || 'default';

export default function DrainageIncidentSelect({ value, onChange, disabled, infrastructureType }: Props) {
  const [options, setOptions] = useState<UndergroundIncident[]>([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  const fetchIncidents = async (search: string, start: number) => {
    setLoading(true);
    try {
      const filters: any[][] = [['status', '=', 'New']];
      if (infrastructureType) {
        filters.push(['infrastructure_type', '=', infrastructureType]);
      }
      if (search) {
        filters.push(['incident_code', 'like', `%${search}%`]);
      }
      const items = await undergroundIncidentApi.list({
        fields: ['name', 'incident_code', 'incident_datetime', 'incident_type', 'incident_level', 'status', 'description', 'affected_subzone'],
        filters,
        order_by: 'incident_datetime desc',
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
    const timer = setTimeout(() => fetchIncidents(searchText, 0), 400);
    return () => clearTimeout(timer);
  }, [searchText, infrastructureType]);

  const handleScroll = (event: React.SyntheticEvent) => {
    const node = event.currentTarget;
    if (node.scrollTop + node.clientHeight >= node.scrollHeight - 10 && !loading && hasMore) {
      const next = page + 1;
      setPage(next);
      fetchIncidents(searchText, next * 20);
    }
  };

  return (
    <Autocomplete
      multiple
      fullWidth
      disabled={disabled}
      options={options}
      value={value}
      getOptionLabel={(o) => o.incident_code || o.name || ''}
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
            label={option.incident_code || option.name}
            color={statusColor(option.status)}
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
              {option.incident_code}
              {option.status && (
                <Chip size="small" label={statusLabel(option.status)} color={statusColor(option.status)} sx={{ ml: 1 }} />
              )}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {[
                option.incident_datetime ? formatDateVN(option.incident_datetime) : null,
                option.incident_type,
                option.affected_subzone,
              ].filter(Boolean).join(' • ')}
            </Typography>
          </Box>
        </Box>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Sự cố liên quan"
          placeholder="Tìm theo mã sự cố"
          helperText={value.length ? `Đã chọn ${value.length} sự cố` : ''}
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
