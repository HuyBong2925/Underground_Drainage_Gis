'use client';
import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import CircularProgress from '@mui/material/CircularProgress';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

interface FormMapLayoutProps {
  /** Tiêu đề trang */
  title: string;
  /** Subtitle hiển thị dưới title (tùy chọn) */
  subtitle?: React.ReactNode;
  /** Form bên trái */
  form: React.ReactNode;
  /** Bản đồ bên phải */
  map: React.ReactNode;
  /** Tên/label nút Lưu */
  submitLabel?: string;
  /** Tên/label nút Hủy */
  cancelLabel?: string;
  /** Đang submit */
  isSubmitting?: boolean;
  /** Handler nút Lưu/Submit */
  onSubmit?: () => void;
  /** Handler nút Hủy */
  onCancel?: () => void;
  /** Cho phép dùng dạng <form> với onSubmit event */
  formOnSubmit?: (e: React.FormEvent) => void;
  /** Hiện thêm button action (vd: nút Xóa, Chỉnh sửa ở detail page) */
  headerActions?: React.ReactNode;
  /** Toast notification config */
  toast?: { open: boolean; message: string; severity: 'success' | 'error' };
  onToastClose?: () => void;
  /** Hiển thị back button */
  showBack?: boolean;
  onBack?: () => void;
  /** Màu header border-left highlight */
  accentColor?: string;
}

/**
 * Shared layout: form nhập bên trái + bản đồ bên phải
 * Dùng cho tất cả trang thêm/sửa: lưu vực, tiểu lưu vực, khu vực.
 * Design tương đồng với trang "Thêm tài sản".
 */
export default function FormMapLayout({
  title,
  subtitle,
  form,
  map,
  submitLabel = 'Lưu',
  cancelLabel = 'Hủy',
  isSubmitting = false,
  onSubmit,
  onCancel,
  formOnSubmit,
  headerActions,
  toast,
  onToastClose,
  showBack = false,
  onBack,
  accentColor = '#2F80ED',
}: FormMapLayoutProps) {
  const content = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        gap: 2.5,
        alignItems: 'flex-start',
        minHeight: 'calc(100vh - 120px)',
      }}
    >
      <Box
        sx={{
          width: { xs: '100%', lg: '40%' },
          minWidth: { lg: 380 },
          maxWidth: { lg: 540 },
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: 0,
        }}
      >
        <Card
          elevation={0}
          sx={{
            borderRadius: 2,
            border: '1px solid',
            borderColor: 'divider',
            borderLeft: `4px solid ${accentColor}`,
            boxShadow: '0 1px 4px rgba(15, 23, 42, 0.05)',
            overflow: 'visible',
          }}
        >
          {/* Header */}
          <Box
            sx={{
              px: 2.5,
              pt: 2,
              pb: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {showBack && (
                <IconButton size="small" onClick={onBack} sx={{ mr: 0.5 }}>
                  <i className="ri-arrow-left-line" />
                </IconButton>
              )}
              <Box>
                <Typography variant="subtitle1" fontWeight={700} lineHeight={1.3}>
                  {title}
                </Typography>
                {subtitle && (
                  <Typography variant="caption" color="text.secondary">
                    {subtitle}
                  </Typography>
                )}
              </Box>
            </Box>

            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              {onCancel && (
                <Button variant="outlined" size="small" onClick={onCancel} disabled={isSubmitting}>
                  {cancelLabel}
                </Button>
              )}
              {(onSubmit || formOnSubmit) && (
                <Button
                  type={formOnSubmit ? 'submit' : 'button'}
                  variant="contained"
                  size="small"
                  onClick={onSubmit}
                  disabled={isSubmitting}
                  startIcon={isSubmitting ? <CircularProgress size={14} color="inherit" /> : undefined}
                >
                  {isSubmitting ? 'Đang lưu...' : submitLabel}
                </Button>
              )}
              {headerActions && <Box sx={{ display: 'flex', gap: 1 }}>{headerActions}</Box>}
            </Box>
          </Box>

          <Divider />

          {/* Form fields */}
          <CardContent sx={{ pt: 2, pb: '20px !important' }}>
            {form}
          </CardContent>
        </Card>
      </Box>

      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          width: { xs: '100%', lg: 'auto' },
          position: { lg: 'sticky' },
          top: { lg: 16 },
          borderRadius: 2,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          boxShadow: '0 1px 4px rgba(15, 23, 42, 0.05)',
          minHeight: 600,
          height: { xs: 600, lg: 'auto' },
          alignSelf: { lg: 'stretch' },
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.paper',
        }}
      >
        <Box sx={{ px: 2.5, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Typography variant="subtitle2" fontWeight={700} lineHeight={1.3}>
            Vị trí trên bản đồ
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Chọn vị trí hoặc vẽ ranh giới trên bản đồ
          </Typography>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {map}
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      {formOnSubmit ? (
        <form onSubmit={formOnSubmit} style={{ width: '100%' }}>
          {content}
        </form>
      ) : (
        content
      )}

      {toast && onToastClose && (
        <Snackbar
          open={toast.open}
          autoHideDuration={4000}
          onClose={onToastClose}
          anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Alert severity={toast.severity} onClose={onToastClose} variant="filled">
            {toast.message}
          </Alert>
        </Snackbar>
      )}
    </Box>
  );
}
