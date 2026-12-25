'use client';

import React, { useEffect, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { drainageAssetApi, drainageDirectoryApi } from '@/lib/services/drainageApi';
import type { DrainageAsset } from '@/models/drainage-asset';

type Props = {
  value?: string;
  onChange: (assetName: string) => void;
  disabled?: boolean;
  required?: boolean;
};

const formatAssetLabel = (asset: DrainageAsset) =>
  [asset.asset_code, asset.asset_name || asset.name].filter(Boolean).join(' - ');

export default function PumpStationSelect({ value, onChange, disabled, required }: Props) {
  const [layer, setLayer] = useState('');
  const [layers, setLayers] = useState<Array<{ id: string; name: string }>>([]);
  const [options, setOptions] = useState<DrainageAsset[]>([]);
  const [selected, setSelected] = useState<DrainageAsset | null>(null);
  const [searchText, setSearchText] = useState('');
  const [layerLoading, setLayerLoading] = useState(false);
  const [assetLoading, setAssetLoading] = useState(false);

  useEffect(() => {
    const fetchLayers = async () => {
      setLayerLoading(true);
      try {
        const directories = await drainageDirectoryApi.list();
        setLayers(directories);
      } catch (err) {
        console.error('Lỗi tải danh sách lớp trạm bơm:', err);
      } finally {
        setLayerLoading(false);
      }
    };
    fetchLayers();
  }, []);

  useEffect(() => {
    if (!value) {
      setSelected(null);
      return;
    }

    const existing = options.find(option => option.name === value);
    if (existing) {
      setSelected(existing);
      if (existing.id_directory && !layer) setLayer(existing.id_directory);
      return;
    }

    const fetchSelected = async () => {
      try {
        const asset = await drainageAssetApi.get(value);
        setSelected(asset);
        setOptions(prev => (prev.some(item => item.name === asset.name) ? prev : [asset, ...prev]));
        if (asset.id_directory) setLayer(asset.id_directory);
      } catch (err) {
        console.error('Lỗi tải trạm bơm đã chọn:', err);
      }
    };
    fetchSelected();
  }, [value, options, layer]);

  useEffect(() => {
    if (!layer) {
      setOptions(selected ? [selected] : []);
      return;
    }

    const fetchAssets = async () => {
      setAssetLoading(true);
      try {
        const filters: any[][] = [
          ['asset_subtype', '=', 'Pumping Station'],
          ['id_directory', '=', layer],
        ];
        if (searchText) filters.push(['asset_name', 'like', `%${searchText}%`]);

        const assets = await drainageAssetApi.list({
          fields: ['name', 'gis_id', 'id_directory', 'asset_code', 'asset_name', 'asset_subtype', 'drainage_subzone'],
          filters,
          order_by: 'asset_code asc',
          limit_page_length: 50,
        });
        setOptions(prev => {
          const base = selected ? [selected] : [];
          const existing = new Set(base.map(item => item.name));
          return [...base, ...assets.filter(item => !existing.has(item.name))];
        });
      } catch (err) {
        console.error('Lỗi tải danh sách trạm bơm:', err);
      } finally {
        setAssetLoading(false);
      }
    };

    const timer = setTimeout(fetchAssets, 300);
    return () => clearTimeout(timer);
  }, [layer, searchText, selected]);

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} sm={4}>
        <TextField
          fullWidth
          select
          label="Lớp trạm bơm"
          value={layer}
          onChange={event => {
            const nextLayer = event.target.value;
            setLayer(nextLayer);
            if (selected && selected.id_directory !== nextLayer) {
              setSelected(null);
              onChange('');
            }
          }}
          disabled={disabled || layerLoading}
          required={required}
        >
          <MenuItem value=""><em>Chọn lớp</em></MenuItem>
          {layers.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
        </TextField>
      </Grid>
      <Grid item xs={12} sm={8}>
        <Autocomplete
          fullWidth
          disabled={disabled || !layer}
          options={options}
          value={selected}
          getOptionLabel={formatAssetLabel}
          isOptionEqualToValue={(option, current) => option.name === current.name}
          onInputChange={(_, newInputValue, reason) => {
            if (reason === 'input' || reason === 'clear') setSearchText(newInputValue);
          }}
          onChange={(_, newValue) => {
            setSelected(newValue);
            onChange(newValue?.name || '');
          }}
          loading={assetLoading}
          renderOption={(props, option) => (
            <Box component="li" {...props} key={option.name}>
              <Box>
                <Typography variant="body2">{formatAssetLabel(option)}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {[option.gis_id, option.drainage_subzone].filter(Boolean).join(' • ')}
                </Typography>
              </Box>
            </Box>
          )}
          renderInput={params => (
            <TextField
              {...params}
              label="Đối tượng kiểm tra"
              placeholder={layer ? 'Tìm trạm bơm' : 'Chọn lớp trạm bơm trước'}
              required={required}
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
