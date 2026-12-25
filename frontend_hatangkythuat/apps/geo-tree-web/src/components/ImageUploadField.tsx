'use client';

import React, { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import Tooltip from '@mui/material/Tooltip';
import { api } from '@/lib/services/api';

interface ImageUploadFieldProps {
  label: string;
  value: string;          // URL hiện tại
  onChange: (url: string) => void;
  appName?: string;       // app_name gửi lên Frappe S3 API (mặc định 'geo-tree-web')
  disabled?: boolean;
}

export default function ImageUploadField({ label, value, onChange, appName = 'geo-tree-web', disabled }: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setUploading(true);

    try {
      const url = await api.uploadModelToS3(file, appName);
      onChange(url);
    } catch (err: any) {
      setError(err.message || 'Lỗi upload ảnh');
    } finally {
      setUploading(false);
      // Reset input để cho phép chọn lại cùng file
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <Box>
      <Typography variant="caption" color="text.secondary" display="block" mb={0.5}>
        {label}
      </Typography>

      {/* Xem trước ảnh */}
      {value && (
        <Box
          sx={{
            position: 'relative',
            display: 'inline-block',
            mb: 1,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            overflow: 'hidden',
          }}
        >
          <img
            src={value}
            alt={label}
            style={{ display: 'block', maxWidth: '100%', maxHeight: 180, objectFit: 'contain' }}
          />
          {!disabled && (
            <Tooltip title="Xóa ảnh">
              <IconButton
                size="small"
                onClick={() => onChange('')}
                sx={{
                  position: 'absolute',
                  top: 4,
                  right: 4,
                  bgcolor: 'rgba(0,0,0,0.5)',
                  color: '#fff',
                  '&:hover': { bgcolor: 'rgba(0,0,0,0.75)' },
                }}
              >
                <i className="ri-close-line" style={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}

      {/* Nút chọn ảnh */}
      {!disabled && (
        <Box display="flex" alignItems="center" gap={1}>
          <Button
            variant="outlined"
            size="small"
            startIcon={
              uploading ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <i className="ri-image-add-line" />
              )
            }
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploading ? 'Đang tải...' : value ? 'Đổi ảnh' : 'Chọn ảnh'}
          </Button>
          {value && (
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={value}
            >
              {value.split('/').pop()}
            </Typography>
          )}
        </Box>
      )}

      {/* Error */}
      {error && (
        <Typography variant="caption" color="error" display="block" mt={0.5}>
          {error}
        </Typography>
      )}

      {/* Input ẩn */}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />
    </Box>
  );
}
