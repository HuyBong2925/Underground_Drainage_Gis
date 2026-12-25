'use client';
import React, { useEffect } from 'react';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Slider from '@mui/material/Slider';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { MediaPickerField } from '@/components/media';
import type { MediaItem } from '@/lib/types/media';

interface Model3DViewerPanelProps {
  modelUrl: string;
  bearing: number;
  scale: number;
  height: number;
  onBearingChange: (val: number) => void;
  onScaleChange: (val: number) => void;
  onHeightChange: (val: number) => void;
  /** Gọi khi user chọn/xóa file 3D từ media picker */
  onModelUrlChange: (url: string, item?: MediaItem) => void;
  imageUrl: string;
  /** Gọi khi user chọn/xóa ảnh 2D từ media picker */
  onImageUrlChange: (url: string, item?: MediaItem) => void;
  /** Chế độ chỉ xem (ẩn picker, ẩn sliders) */
  readOnly?: boolean;
  // Legacy props kept for backward-compat (ignored)
  isUploading3D?: boolean;
  isUploading2D?: boolean;
  onModelUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onImageUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

export default function Model3DViewerPanel({
  modelUrl, bearing, scale, height,
  onBearingChange, onScaleChange, onHeightChange,
  onModelUrlChange, imageUrl, onImageUrlChange,
  readOnly = false,
}: Model3DViewerPanelProps) {

  // Load model-viewer from CDN to avoid webpack trying to bundle its binary assets
  useEffect(() => {
    const SCRIPT_ID = '__model_viewer_cdn__';
    if (document.getElementById(SCRIPT_ID)) return;
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.type = 'module';
    script.src = 'https://unpkg.com/@google/model-viewer@4.2.0/dist/model-viewer.min.js';
    document.head.appendChild(script);
  }, []);

  const hasModel = !!modelUrl;

  return (
    <Grid container spacing={3}>
      {/* ---- Left: Picker + sliders ---- */}
      <Grid item xs={12} md={5}>
        {/* 3D Model Picker */}
        <Box mb={2}>
          <MediaPickerField
            label="Mô hình 3D (.glb / .gltf)"
            value={modelUrl}
            accept={['model_3d']}
            onChange={(url, item) => onModelUrlChange(url, item)}
            onClear={() => onModelUrlChange('')}
            disabled={readOnly}
            placeholder="Chọn hoặc upload file .glb / .gltf..."
          />
        </Box>

        {/* Sliders — dimmed when no model */}
        <Box sx={{ opacity: hasModel ? 1 : 0.45, pointerEvents: (!readOnly && hasModel) ? 'auto' : 'none', transition: 'opacity .2s' }}>
          {/* Bearing */}
          <Box mb={2}>
            <Box display="flex" justifyContent="space-between" alignItems="baseline">
              <Typography variant="caption" color="text.secondary">Góc quay (Bearing)</Typography>
              <Typography variant="caption" fontWeight={600}>{bearing}°</Typography>
            </Box>
            <Box display="flex" alignItems="center" gap={1.5}>
              <Slider
                value={bearing}
                min={-180} max={180} step={1}
                onChange={(_, v) => onBearingChange(Array.isArray(v) ? v[0] : v)}
                sx={{ flex: 1 }}
              />
              <TextField
                size="small" type="number" value={bearing}
                onChange={e => onBearingChange(parseFloat(e.target.value) || 0)}
                inputProps={{ step: 1, min: -180, max: 180 }}
                sx={{ width: 82 }}
              />
            </Box>
          </Box>

          {/* Scale */}
          <Box mb={2}>
            <Box display="flex" justifyContent="space-between" alignItems="baseline">
              <Typography variant="caption" color="text.secondary">Kích thước (Scale)</Typography>
              <Typography variant="caption" fontWeight={600}>{scale}x</Typography>
            </Box>
            <Box display="flex" alignItems="center" gap={1.5}>
              <Slider
                value={scale}
                min={0.1} max={10} step={0.1}
                onChange={(_, v) => onScaleChange(Array.isArray(v) ? v[0] : v)}
                sx={{ flex: 1 }}
              />
              <TextField
                size="small" type="number" value={scale}
                onChange={e => onScaleChange(Math.max(0.01, parseFloat(e.target.value) || 1))}
                inputProps={{ step: 0.1, min: 0.01 }}
                sx={{ width: 82 }}
              />
            </Box>
          </Box>

          {/* Height */}
          <Box mb={1}>
            <Box display="flex" justifyContent="space-between" alignItems="baseline">
              <Typography variant="caption" color="text.secondary">Độ cao (Height)</Typography>
              <Typography variant="caption" fontWeight={600}>{height} m</Typography>
            </Box>
            <Box display="flex" alignItems="center" gap={1.5}>
              <Slider
                value={height}
                min={-10} max={30} step={0.5}
                onChange={(_, v) => onHeightChange(Array.isArray(v) ? v[0] : v)}
                sx={{ flex: 1 }}
              />
              <TextField
                size="small" type="number" value={height}
                onChange={e => onHeightChange(parseFloat(e.target.value) || 0)}
                inputProps={{ step: 0.5 }}
                sx={{ width: 82 }}
              />
            </Box>
          </Box>
        </Box>

        <Divider sx={{ my: 2 }} />

        {/* 2D Image Picker */}
        <MediaPickerField
          label="Hình ảnh 2D"
          value={imageUrl}
          accept={['image']}
          onChange={(url, item) => onImageUrlChange(url, item)}
          onClear={() => onImageUrlChange('')}
          disabled={readOnly}
          placeholder="Chọn hoặc upload ảnh 2D..."
        />
      </Grid>

      {/* ---- Right: 3D + 2D preview ---- */}
      <Grid item xs={12} md={7}>
        <Typography variant="subtitle2" gutterBottom>Xem trước 3D</Typography>
        <Box
          sx={{
            border: '1px solid', borderColor: 'divider', borderRadius: 1,
            bgcolor: '#1a1a2e', minHeight: 320, position: 'relative', overflow: 'hidden',
          }}
        >
          {hasModel ? (
            <>
              {React.createElement('model-viewer', {
                key: modelUrl,
                src: modelUrl,
                alt: '3D model preview',
                'camera-controls': true,
                'shadow-intensity': '1',
                orientation: `0deg ${bearing}deg 0deg`,
                scale: `${scale} ${scale} ${scale}`,
                style: { width: '100%', height: '340px', display: 'block' },
              })}
              {/* Info overlay */}
              <Box
                sx={{
                  position: 'absolute', bottom: 10, left: 10,
                  bgcolor: 'rgba(0,0,0,0.6)', color: '#fff',
                  borderRadius: 1, px: 1.2, py: 0.4, fontSize: 12,
                  display: 'flex', gap: 1.5,
                }}
              >
                <span>↻ {bearing}°</span>
                <span>⇱ {scale}×</span>
                <span>↑ {height} m</span>
              </Box>
              {/* Drag hint */}
              <Box
                sx={{
                  position: 'absolute', top: 10, right: 10,
                  bgcolor: 'rgba(0,0,0,0.5)', color: '#ccc',
                  borderRadius: 1, px: 1, py: 0.3, fontSize: 11,
                }}
              >
                Kéo để xoay · Cuộn để zoom
              </Box>
            </>
          ) : (
            <Box sx={{ height: 340, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'grey.500' }}>
              <i className="ri-box-3-line" style={{ fontSize: 52 }} />
              <Typography variant="body2" mt={1}>Chưa có mô hình 3D</Typography>
              <Typography variant="caption">Tải lên file .glb / .gltf để xem trước</Typography>
            </Box>
          )}
        </Box>

        {/* 2D preview below */}
        {imageUrl && (
          <Box mt={2}>
            <Typography variant="subtitle2" gutterBottom>Hình ảnh 2D</Typography>
            <Box
              component="img"
              src={imageUrl}
              alt="2D preview"
              sx={{
                width: '100%', maxHeight: 200, objectFit: 'contain',
                borderRadius: 1, border: '1px solid', borderColor: 'divider', bgcolor: '#fafafa',
              }}
            />
          </Box>
        )}
      </Grid>
    </Grid>
  );
}
