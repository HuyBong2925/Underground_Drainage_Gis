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
import { undergroundApi, InfrastructureTypeCode } from '@/lib/services/undergroundApi';
import { areaApi, routeApi } from '@/lib/services/greenTreeApi';
import {
  DRAIN_ASSET_SUBTYPE_OPTIONS,
  WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS,
  ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS,
  TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS,
} from '@/utils/undergroundOptions';

type Props = {
  infrastructureType: InfrastructureTypeCode;
  value: any[];
  onChange: (assets: any[]) => void;
  disabled?: boolean;
  lockedNames?: Set<string>;
};

const formatAssetLabel = (asset: any) => {
  return asset.asset_name || asset.name || asset.asset_code || asset.gis_id || '';
};

const SUBTYPE_OPTIONS_MAP: Record<InfrastructureTypeCode, Array<{ value: string; label: string }>> = {
  DRAINAGE: DRAIN_ASSET_SUBTYPE_OPTIONS,
  WATER_SUPPLY: WATER_SUPPLY_ASSET_SUBTYPE_OPTIONS,
  ELECTRIC_CABLE: ELECTRIC_CABLE_ASSET_SUBTYPE_OPTIONS,
  TELECOM_CABLE: TELECOM_CABLE_ASSET_SUBTYPE_OPTIONS,
};

export default function UndergroundAssetInspectionSelect({
  infrastructureType,
  value,
  onChange,
  disabled,
  lockedNames,
}: Props) {
  const [layer, setLayer] = useState('');
  const [layers, setLayers] = useState<Array<{ id: string; name: string }>>([]);
  const [areaFilter, setAreaFilter] = useState('');
  const [roadFilter, setRoadFilter] = useState('');
  const [areas, setAreas] = useState<Array<{ name: string; area_name?: string; area_code?: string }>>([]);
  const [routes, setRoutes] = useState<Array<{ name: string; route_name?: string }>>([]);
  const [assetOptions, setAssetOptions] = useState<any[]>([]);
  const [assetSearchText, setAssetSearchText] = useState('');
  const [layerLoading, setLayerLoading] = useState(false);
  const [assetLoading, setAssetLoading] = useState(false);
  const [assetPage, setAssetPage] = useState(0);
  const [hasMoreAssets, setHasMoreAssets] = useState(true);

  const subtypeOptions = useMemo(() => {
    return SUBTYPE_OPTIONS_MAP[infrastructureType] || [];
  }, [infrastructureType]);

  useEffect(() => {
    const fetchLayers = async () => {
      setLayerLoading(true);
      try {
        const directories = await undergroundApi.getDirectories(infrastructureType);
        setLayers(directories);
      } catch (err) {
        console.error('Lỗi tải danh sách lớp tài sản:', err);
      } finally {
        setLayerLoading(false);
      }
    };
    fetchLayers();
  }, [infrastructureType]);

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
    return layers.find((item) => String(item.id) === String(id))?.name || id;
  };

  const formatAssetWithLayer = (asset: any) => {
    const assetName = formatAssetLabel(asset);
    const layerName = getLayerLabel(asset.idDirectory || asset.id_directory);
    return layerName ? `${assetName} - ${layerName}` : assetName;
  };

  const fetchAssets = async (search: string, start: number) => {
    setAssetLoading(true);
    try {
      const filters: any = {
        idDirectories: layer ? [layer] : layers.map((l) => l.id),
        area_code: areaFilter || null,
        search: search || '',
        page: start,
        limit: 30,
      };
      const res = await undergroundApi.getAssets(filters, infrastructureType);
      const newAssets = res?.data || [];

      if (start === 0) {
        setAssetOptions(newAssets);
      } else {
        setAssetOptions((prev) => [...prev, ...newAssets]);
      }
      setHasMoreAssets(newAssets.length === 30);
    } catch (err) {
      console.error('Lỗi tải danh sách tài sản:', err);
    } finally {
      setAssetLoading(false);
    }
  };

  useEffect(() => {
    if (layers.length > 0) {
      setAssetPage(0);
      fetchAssets(assetSearchText, 0);
    }
  }, [layer, areaFilter, roadFilter, layers, assetSearchText]);

  const loadMoreAssets = () => {
    if (assetLoading || !hasMoreAssets) return;
    const nextPage = assetPage + 1;
    setAssetPage(nextPage);
    fetchAssets(assetSearchText, nextPage);
  };

  const getSubtypeLabel = (val?: string) => {
    if (!val) return '';
    return subtypeOptions.find((opt) => opt.value === val)?.label || val;
  };

  return (
    <Box>
      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} sm={4}>
          <TextField
            select
            fullWidth
            size="small"
            label="Lớp bản đồ"
            value={layer}
            onChange={(e) => setLayer(e.target.value)}
            disabled={disabled}
            InputProps={{
              endAdornment: layerLoading && <CircularProgress size={20} />,
            }}
          >
            <MenuItem value="">
              <em>Tất cả các lớp</em>
            </MenuItem>
            {layers.map((l) => (
              <MenuItem key={l.id} value={l.id}>
                {l.name}
              </MenuItem>
            ))}
          </TextField>
        </Grid>

        <Grid item xs={12} sm={4}>
          <TextField
            select
            fullWidth
            size="small"
            label="Khu vực"
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            disabled={disabled}
          >
            <MenuItem value="">
              <em>Tất cả</em>
            </MenuItem>
            {areas.map((a) => (
              <MenuItem key={a.name} value={a.area_code || a.name}>
                {a.area_name || a.area_code || a.name}
              </MenuItem>
            ))}
          </TextField>
        </Grid>

        <Grid item xs={12} sm={4}>
          <TextField
            select
            fullWidth
            size="small"
            label="Tuyến đường"
            value={roadFilter}
            onChange={(e) => setRoadFilter(e.target.value)}
            disabled={disabled}
          >
            <MenuItem value="">
              <em>Tất cả</em>
            </MenuItem>
            {routes.map((r) => (
              <MenuItem key={r.name} value={r.name}>
                {r.route_name || r.name}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
      </Grid>

      <Autocomplete
        multiple
        disabled={disabled}
        options={assetOptions}
        value={value}
        onChange={(event, newValue) => {
          onChange(newValue);
        }}
        inputValue={assetSearchText}
        onInputChange={(event, newInputValue) => {
          setAssetSearchText(newInputValue);
        }}
        getOptionLabel={(option) => option.name || option.asset_name || option.gis_id || ''}
        isOptionEqualToValue={(option, val) =>
          (option.name || option.id || option.gis_id) === (val.name || val.id || val.gis_id)
        }
        renderInput={(params) => (
          <TextField
            {...params}
            size="small"
            label="Chọn tài sản liên quan"
            placeholder={value.length === 0 ? 'Gõ tìm tên hoặc mã tài sản...' : ''}
            InputProps={{
              ...params.InputProps,
              endAdornment: (
                <>
                  {assetLoading && <CircularProgress color="inherit" size={20} />}
                  {params.InputProps.endAdornment}
                </>
              ),
            }}
          />
        )}
        renderOption={(props, option) => {
          const isSelected = value.some(
            (val) => (val.name || val.id || val.gis_id) === (option.name || option.id || option.gis_id)
          );
          return (
            <Box
              component="li"
              {...props}
              key={option.id || option.gis_id}
              sx={{
                display: 'flex',
                justifyContent: 'space-between',
                py: 1,
                px: 2,
                borderBottom: '1px solid',
                borderColor: 'divider',
                bgcolor: isSelected ? 'action.selected' : 'inherit',
              }}
            >
              <Box>
                <Typography variant="subtitle2" fontWeight="600">
                  {formatAssetLabel(option)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Lớp: {getLayerLabel(option.idDirectory || option.id_directory)}
                </Typography>
              </Box>
              <Box textAlign="right">
                {option.asset_subtype && (
                  <Chip label={getSubtypeLabel(option.asset_subtype)} size="small" variant="outlined" color="primary" />
                )}
              </Box>
            </Box>
          );
        }}
        renderTags={(tagValue, getTagProps) =>
          tagValue.map((option, index) => {
            const isLocked = lockedNames?.has(option.name || option.id || option.gis_id);
            return (
              <Chip
                label={formatAssetWithLayer(option)}
                {...getTagProps({ index })}
                key={option.id || option.gis_id}
                disabled={isLocked}
              />
            );
          })
        }
        ListboxProps={{
          onScroll: (e: React.SyntheticEvent) => {
            const listboxNode = e.currentTarget;
            if (listboxNode.scrollTop + listboxNode.clientHeight >= listboxNode.scrollHeight - 10) {
              loadMoreAssets();
            }
          },
        }}
      />
    </Box>
  );
}
