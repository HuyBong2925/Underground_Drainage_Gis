'use client';

import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import type { DashboardFilters } from '@/lib/services/dashboardApi';
import { areaApi, routeApi, unitApi } from '@/lib/services/greenTreeApi';
import type { Area } from '@/models/area';
import type { Route } from '@/models/route';
import type { Unit } from '@/models/unit';

interface Props {
  filters: DashboardFilters;
  onChange: (filters: DashboardFilters) => void;
  onRefresh: (filters?: DashboardFilters) => void;
  loading?: boolean;
}

const DATE_PRESETS = [
  { label: 'Hôm nay', range: 'today' },
  { label: '7 ngày', range: '7d' },
  { label: '30 ngày', range: '30d' },
  { label: 'Tháng này', range: 'month' },
];

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return year + '-' + month + '-' + day;
}

function getPresetDates(range: string): { from_date: string; to_date: string } {
  const now = new Date();
  const to = formatDateInput(now);
  if (range === 'today') return { from_date: to, to_date: to };
  if (range === 'month') {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from_date: formatDateInput(first), to_date: to };
  }
  const days = range === '7d' ? 6 : 29;
  const from = new Date(now);
  from.setDate(from.getDate() - days);
  return { from_date: formatDateInput(from), to_date: to };
}

export const DashboardFilterBar = ({ filters, onChange, onRefresh, loading }: Props) => {
  const [areas, setAreas] = useState<Area[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    areaApi
      .list({ fields: ['name', 'area_code', 'area_name'], filters: { is_active: true }, limit_page_length: 200 })
      .then(data => setAreas(data))
      .catch(() => setAreas([]));

    routeApi
      .list({ fields: ['name', 'route_code', 'route_name'], filters: { is_active: true }, limit_page_length: 200 })
      .then(data => setRoutes(data))
      .catch(() => setRoutes([]));

    unitApi
      .list({ fields: ['name', 'unit_code', 'unit_name'], filters: { is_active: true }, limit_page_length: 200 })
      .then(data => setUnits(data))
      .catch(() => setUnits([]));
  }, []);

  const handlePreset = (range: string) => {
    const { from_date, to_date } = getPresetDates(range);
    const nextFilters = { ...filters, from_date, to_date };
    console.log('dashboard quick range clicked', range);
    onChange(nextFilters);
    onRefresh(nextFilters);
  };

  const handleReset = () => {
    const { from_date, to_date } = getPresetDates('30d');
    const nextFilters = { from_date, to_date };
    console.log('dashboard reset filters clicked', nextFilters);
    onChange(nextFilters);
    onRefresh(nextFilters);
  };

  const handleApply = () => {
    console.log('dashboard apply filters clicked', filters);
    onRefresh(filters);
  };

  const isRangeActive = (range: string) => {
    const { from_date, to_date } = getPresetDates(range);
    return filters.from_date === from_date && filters.to_date === to_date;
  };

  return (
    <Card sx={{ mb: 3, borderRadius: '12px', border: '1px solid', borderColor: 'divider', boxShadow: '0 4px 18px rgba(0,0,0,0.03)' }}>
      <CardContent sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', md: 'row' }} alignItems={{ xs: 'stretch', md: 'center' }} justifyContent='space-between' gap={1.5} mb={1.5}>
          <Typography variant='subtitle2' fontWeight={800} color='text.secondary' display='flex' alignItems='center' gap={1}>
            <i className='ri-filter-3-line' />
            Bộ lọc dashboard
          </Typography>
          <Stack direction='row' gap={0.75} flexWrap='wrap'>
            {DATE_PRESETS.map(p => (
              <Button
                key={p.label}
                type='button'
                size='small'
                variant={isRangeActive(p.range) ? 'contained' : 'outlined'}
                color={isRangeActive(p.range) ? 'primary' : 'inherit'}
                sx={{ minWidth: 'auto', py: 0.25, px: 1.1, fontSize: 12, textTransform: 'none' }}
                onClick={() => handlePreset(p.range)}
                disabled={loading}
              >
                {p.label}
              </Button>
            ))}
          </Stack>
        </Stack>

        {loading && (
          <Box mb={1.5}>
            <Box display='flex' alignItems='center' gap={1} mb={0.5}>
              <i className='ri-loader-4-line' />
              <Typography variant='caption' color='primary.main'>Đang tải lại dữ liệu dashboard...</Typography>
            </Box>
            <LinearProgress />
          </Box>
        )}

        <Grid container spacing={1.5} alignItems='center'>
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              fullWidth
              size='small'
              type='date'
              label='Từ ngày'
              InputLabelProps={{ shrink: true }}
              value={filters.from_date ?? ''}
              onChange={e => onChange({ ...filters, from_date: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              fullWidth
              size='small'
              type='date'
              label='Đến ngày'
              InputLabelProps={{ shrink: true }}
              value={filters.to_date ?? ''}
              onChange={e => onChange({ ...filters, to_date: e.target.value })}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Stack direction='row' gap={1} justifyContent={{ xs: 'stretch', md: 'flex-end' }}>
              <Button
                type='button'
                variant='contained'
                size='small'
                startIcon={<i className='ri-search-line' />}
                onClick={handleApply}
                disabled={loading}
                sx={{ minWidth: 120, textTransform: 'none', fontWeight: 700 }}
              >
                {loading ? 'Đang tải...' : 'Áp dụng'}
              </Button>
              <Button
                type='button'
                variant='outlined'
                size='small'
                onClick={handleReset}
                disabled={loading}
                title='Đặt lại'
                sx={{ minWidth: 44 }}
              >
                <i className='ri-refresh-line' />
              </Button>
              <Button
                type='button'
                variant='text'
                size='small'
                onClick={() => setAdvancedOpen(open => !open)}
                endIcon={<i className={advancedOpen ? 'ri-arrow-up-s-line' : 'ri-arrow-down-s-line'} />}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Bộ lọc nâng cao
              </Button>
            </Stack>
          </Grid>
        </Grid>

        <Collapse in={advancedOpen} timeout='auto' unmountOnExit>
          <Divider sx={{ my: 2 }} />
          <Grid container spacing={1.5} alignItems='center'>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                select
                size='small'
                label='Khu vực'
                value={filters.area ?? ''}
                onChange={e => onChange({ ...filters, area: e.target.value })}
                InputProps={{ startAdornment: <InputAdornment position='start'><i className='ri-map-pin-line text-sm' /></InputAdornment> }}
              >
                <MenuItem value=''>-- Tất cả khu vực --</MenuItem>
                {areas.length === 0 && <MenuItem disabled>Chưa có dữ liệu</MenuItem>}
                {areas.map(area => (
                  <MenuItem key={area.name} value={area.name ?? area.area_code}>{area.area_name || area.area_code || area.name}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                select
                size='small'
                label='Tuyến đường'
                value={filters.route ?? ''}
                onChange={e => onChange({ ...filters, route: e.target.value })}
                helperText='Cần backend hỗ trợ để lọc số liệu theo tuyến'
                InputProps={{ startAdornment: <InputAdornment position='start'><i className='ri-route-line text-sm' /></InputAdornment> }}
              >
                <MenuItem value=''>-- Tất cả tuyến --</MenuItem>
                {routes.length === 0 && <MenuItem disabled>Chưa có dữ liệu</MenuItem>}
                {routes.map(route => (
                  <MenuItem key={route.name} value={route.name ?? route.route_code}>{route.route_name || route.route_code || route.name}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                select
                size='small'
                label='Đơn vị thi công'
                value={filters.execution_unit ?? ''}
                onChange={e => onChange({ ...filters, execution_unit: e.target.value })}
                InputProps={{ startAdornment: <InputAdornment position='start'><i className='ri-team-line text-sm' /></InputAdornment> }}
              >
                <MenuItem value=''>-- Tất cả đơn vị --</MenuItem>
                {units.length === 0 && <MenuItem disabled>Chưa có dữ liệu</MenuItem>}
                {units.map(unit => (
                  <MenuItem key={unit.name} value={unit.name ?? unit.unit_code}>{unit.unit_name || unit.unit_code || unit.name}</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                select
                disabled
                size='small'
                label='Trạng thái'
                value=''
                helperText='Chưa có API lọc dashboard theo trạng thái'
              >
                <MenuItem value=''>Chưa hỗ trợ</MenuItem>
              </TextField>
            </Grid>
          </Grid>
        </Collapse>
      </CardContent>
    </Card>
  );
};
