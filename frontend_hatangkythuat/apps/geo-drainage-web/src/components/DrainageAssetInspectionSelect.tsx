'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { drainageAssetApi, drainageDirectoryApi } from '@/lib/services/drainageApi';
import { areaApi, routeApi } from '@/lib/services/greenTreeApi';
import type { DrainageAsset } from '@/models/drainage-asset';
import { DRAIN_ASSET_SUBTYPE_OPTIONS } from '@/utils/undergroundOptions';

type Props = {
  value: DrainageAsset[];
  onChange: (assets: DrainageAsset[]) => void;
  disabled?: boolean;
  lockedNames?: Set<string>;
};

const formatAssetLabel = (asset: DrainageAsset) => {
  return asset.asset_name || asset.name || asset.asset_code || asset.gis_id || '';
};

export default function DrainageAssetInspectionSelect({ value, onChange, disabled, lockedNames }: Props) {
  const [layer, setLayer] = useState('');
  const [layers, setLayers] = useState<Array<{ id: string; name: string }>>([]);
  const [areaFilter, setAreaFilter] = useState('');
  const [roadFilter, setRoadFilter] = useState('');
  const [areas, setAreas] = useState<Array<{ name: string; area_name?: string; area_code?: string }>>([]);
  const [routes, setRoutes] = useState<Array<{ name: string; route_name?: string }>>([]);
  const [assetOptions, setAssetOptions] = useState<DrainageAsset[]>([]);
  const [assetSearchText, setAssetSearchText] = useState('');
  const [layerLoading, setLayerLoading] = useState(false);
  const [assetLoading, setAssetLoading] = useState(false);
  const [assetPage, setAssetPage] = useState(0);
  const [hasMoreAssets, setHasMoreAssets] = useState(true);

  useEffect(() => {
    const fetchLayers = async () => {
      setLayerLoading(true);
      try {
        const directories = await drainageDirectoryApi.list();
        setLayers(directories);
      } catch (err) {
        console.error('Lỗi tải danh sách lớp thoát nước:', err);
      } finally {
        setLayerLoading(false);
      }
    };
    fetchLayers();
  }, []);

  useEffect(() => {
    const fetchAreas = async () => {
      try {
        const data = await areaApi.list({ fields: ['name', 'area_name', 'area_code'], limit_page_length: 200 });
        setAreas(data);
      } catch (err) {
        console.error('Lỗi tải danh sách khu vực:', err);
      }
    };
    const fetchRoutes = async () => {
      try {
        const data = await routeApi.list({ fields: ['name', 'route_name'], limit_page_length: 200 });
        setRoutes(data);
      } catch (err) {
        console.error('Lỗi tải danh sách tuyến đường:', err);
      }
    };
    fetchAreas();
    fetchRoutes();
  }, []);

  const getLayerLabel = (id?: string) => {
    if (!id) return '';
    return layers.find(item => String(item.id) === String(id))?.name || id;
  };

  const formatAssetWithLayer = (asset: DrainageAsset) => {
    const assetName = formatAssetLabel(asset);
    const layerName = getLayerLabel(asset.id_directory);
    return layerName ? `${assetName} - ${layerName}` : assetName;
  };

  const fetchAssets = async (search: string, start: number) => {
    setAssetLoading(true);
    try {
      const filters: any[][] = [];
      if (layer) filters.push(['id_directory', '=', layer]);
      if (areaFilter) filters.push(['area_code', '=', areaFilter]);
      if (roadFilter) filters.push(['road_id', '=', roadFilter]);
      if (search) filters.push(['asset_name', 'like', `%${search}%`]);
      const assets = await drainageAssetApi.list({
        fields: ['name', 'gis_id', 'id_directory', 'asset_code', 'asset_name', 'asset_subtype', 'catchment_zone', 'drainage_subzone', 'area_code', 'road_id'],
        filters,
        order_by: 'asset_code asc',
        limit_start: start,
        limit_page_length: 20,
      });
      setHasMoreAssets(assets.length === 20);
      setAssetOptions(prev => {
        const base = start === 0 ? value : prev;
        const existing = new Set(base.map(a => a.name));
        return [...base, ...assets.filter(a => !existing.has(a.name))];
      });
    } catch (err) {
      console.error('Lỗi tải danh sách công trình thoát nước:', err);
    } finally {
      setAssetLoading(false);
    }
  };

  useEffect(() => {
    setAssetPage(0);
    const timer = setTimeout(() => fetchAssets(assetSearchText, 0), 400);
    return () => clearTimeout(timer);
  }, [assetSearchText, layer, areaFilter, roadFilter]);

  const handleAssetScroll = (event: React.SyntheticEvent) => {
    const node = event.currentTarget;
    const isAtBottom = node.scrollTop + node.clientHeight >= node.scrollHeight - 10;
    if (isAtBottom && !assetLoading && hasMoreAssets) {
      const next = assetPage + 1;
      setAssetPage(next);
      fetchAssets(assetSearchText, next * 20);
    }
  };

  const selectedLayerLabel = useMemo(() => {
    if (!layer) return '';
    const count = value.filter(a => a.id_directory === layer).length;
    return count > 0 ? `Đã chọn ${count} đối tượng trong lớp này` : '';
  }, [layer, value]);

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <TextField
          fullWidth
          select
          label="Khu vực"
          value={areaFilter}
          onChange={e => setAreaFilter(e.target.value)}
          disabled={disabled}
        >
          <MenuItem value=""><em>Tất cả khu vực</em></MenuItem>
          {areas.map(a => <MenuItem key={a.name} value={a.area_code || a.name}>{a.area_name || a.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} md={4}>
        <TextField
          fullWidth
          select
          label="Tuyến đường"
          value={roadFilter}
          onChange={e => setRoadFilter(e.target.value)}
          disabled={disabled}
        >
          <MenuItem value=""><em>Tất cả tuyến đường</em></MenuItem>
          {routes.map(r => <MenuItem key={r.name} value={r.name}>{r.route_name || r.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} md={4}>
        <TextField
          fullWidth
          select
          label="Lớp thoát nước"
          value={layer}
          onChange={e => setLayer(e.target.value)}
          disabled={disabled || layerLoading}
        >
          <MenuItem value=""><em>Tất cả lớp</em></MenuItem>
          {layers.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} md={12}>
        <Autocomplete
          multiple
          fullWidth
          disabled={disabled}
          options={assetOptions}
          value={value}
          getOptionLabel={formatAssetWithLayer}
          isOptionEqualToValue={(option, selected) => option.name === selected.name}
          onInputChange={(_, newInputValue, reason) => {
            if (reason === 'input' || reason === 'clear') setAssetSearchText(newInputValue);
          }}
          onChange={(_, newValue) => onChange(newValue)}
          ListboxProps={{ onScroll: handleAssetScroll, style: { maxHeight: 280 } }}
          loading={assetLoading}
          renderTags={(selected, getTagProps) =>
            selected.map((option, index) => {
              const isLocked = lockedNames?.has(option.name);
              const tagProps = getTagProps({ index });
              return (
                <Chip
                  size="small"
                  label={formatAssetWithLayer(option)}
                  {...tagProps}
                  onDelete={isLocked ? undefined : tagProps.onDelete}
                  color={isLocked ? 'primary' : 'default'}
                  key={option.name}
                />
              );
            })
          }
          renderOption={(props, option) => (
            <Box component="li" {...props} key={option.name}>
              <Box>
                <Typography variant="body2">{formatAssetWithLayer(option)}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {[DRAIN_ASSET_SUBTYPE_OPTIONS.find(o => o.value === option.asset_subtype)?.label || option.asset_subtype, option.drainage_subzone].filter(Boolean).join(' • ')}
                </Typography>
              </Box>
            </Box>
          )}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Đối tượng kiểm tra"
              placeholder="Tìm theo tên đối tượng"
              helperText={selectedLayerLabel || (value.length ? `Phiếu này kiểm tra ${value.length} đối tượng` : '')}
              InputProps={{
                ...params.InputProps,
                endAdornment: (
                  <>
                    {assetLoading ? <CircularProgress color="inherit" size={20} /> : null}
                    {params.InputProps.endAdornment}
                  </>
                ),
              }}
            />
          )}
        />
      </Grid>
    </Grid>
  );
}
