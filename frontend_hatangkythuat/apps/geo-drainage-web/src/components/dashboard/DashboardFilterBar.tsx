'use client';
import React, { useEffect, useState } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import type { DrainageDashboardFilters } from '@/lib/services/drainageDashboardApi';
import { areaApi, unitApi } from '@/lib/services/greenTreeApi';
import type { Area } from '@/models/area';
import type { Unit } from '@/models/unit';

interface Props {
  filters: DrainageDashboardFilters;
  onChange: (filters: DrainageDashboardFilters) => void;
  onRefresh: () => void;
  loading?: boolean;
}

const DATE_PRESETS = [
  { label: 'Hôm nay', days: 0 },
  { label: '7 ngày', days: 7 },
  { label: '30 ngày', days: 30 },
  { label: 'Tháng này', days: -1 },
];

function getPresetDates(days: number): { from_date: string; to_date: string } {
  const now = new Date();
  const to = now.toISOString().split('T')[0];
  if (days === 0) return { from_date: to, to_date: to };
  if (days === -1) {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from_date: first.toISOString().split('T')[0], to_date: to };
  }
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  return { from_date: from.toISOString().split('T')[0], to_date: to };
}

export const DashboardFilterBar = ({ filters, onChange, onRefresh, loading }: Props) => {
  const [areas, setAreas] = useState<Area[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);

  useEffect(() => {
    areaApi
      .list({ fields: ['name', 'area_code', 'area_name'], filters: { is_active: true }, limit_page_length: 200 })
      .then(data => setAreas(data))
      .catch(() => setAreas([]));
    unitApi
      .list({ fields: ['name', 'unit_code', 'unit_name'], filters: { is_active: true }, limit_page_length: 200 })
      .then(data => setUnits(data))
      .catch(() => setUnits([]));
  }, []);

  const handlePreset = (days: number) => {
    const { from_date, to_date } = getPresetDates(days);
    onChange({ ...filters, from_date, to_date });
  };

  const handleReset = () => {
    const { from_date, to_date } = getPresetDates(30);
    onChange({ from_date, to_date });
  };

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Box display='flex' alignItems='center' justifyContent='space-between' mb={2}>
          <Typography variant='subtitle1' fontWeight={700} color='text.secondary'>
            <i className='ri-filter-3-line' style={{ marginRight: 6 }} />
            Bộ lọc dashboard
          </Typography>
          <Box display='flex' gap={1} flexWrap='wrap'>
            {DATE_PRESETS.map(p => (
              <Button
                key={p.label}
                size='small'
                variant='outlined'
                sx={{ minWidth: 'auto', py: 0.3, px: 1.2, fontSize: 12 }}
                onClick={() => handlePreset(p.days)}
              >
                {p.label}
              </Button>
            ))}
          </Box>
        </Box>
        <Grid container spacing={2} alignItems='center'>
          <Grid item xs={12} sm={6} md={2.4}>
            <TextField
              fullWidth size='small' type='date' label='Từ ngày'
              InputLabelProps={{ shrink: true }}
              value={filters.from_date ?? ''}
              onChange={e => onChange({ ...filters, from_date: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <TextField
              fullWidth  size='small' type='date' label='Đến ngày'
              InputLabelProps={{ shrink: true }}
              value={filters.to_date ?? ''}
              onChange={e => onChange({ ...filters, to_date: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <TextField
              fullWidth select size='small' label='Khu vực'
              value={filters.area ?? ''}
              onChange={e => onChange({ ...filters, area: e.target.value })}
              InputProps={{
                startAdornment: (
                  <InputAdornment position='start'>
                    <i className='ri-map-pin-line text-sm' />
                  </InputAdornment>
                ),
              }}
            >
              <MenuItem value=''>-- Tất cả khu vực --</MenuItem>
              {areas.map(a => (
                <MenuItem key={a.name} value={a.name ?? a.area_code}>
                  {a.area_name} ({a.area_code})
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <TextField
              fullWidth select size='small' label='Đơn vị thi công'
              value={filters.execution_unit ?? ''}
              onChange={e => onChange({ ...filters, execution_unit: e.target.value })}
              InputProps={{
                startAdornment: (
                  <InputAdornment position='start'>
                    <i className='ri-team-line text-sm' />
                  </InputAdornment>
                ),
              }}
            >
              <MenuItem value=''>-- Tất cả đơn vị --</MenuItem>
              {units.map(u => (
                <MenuItem key={u.name} value={u.name ?? u.unit_code}>
                  {u.unit_name} ({u.unit_code})
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid item xs={12} sm={6} md={2.4}>
            <Box display='flex' gap={1}>
              <Button
                fullWidth variant='contained' size='small'
                startIcon={<i className='ri-search-line' />}
                onClick={onRefresh}
                disabled={loading}
              >
                Áp dụng
              </Button>
              <Button
                variant='outlined' size='small'
                onClick={handleReset}
                sx={{ flexShrink: 0 }}
                title='Đặt lại'
              >
                <i className='ri-refresh-line' />
              </Button>
            </Box>
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  );
};
