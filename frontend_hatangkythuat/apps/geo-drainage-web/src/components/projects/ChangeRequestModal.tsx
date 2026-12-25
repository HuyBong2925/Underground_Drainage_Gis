'use client';

import React, { useEffect, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import InputAdornment from '@mui/material/InputAdornment';
import type { Project, CreateChangeRequestPayload } from '@/lib/types/project';

interface ChangeRequestModalProps {
  open: boolean;
  onClose: () => void;
  project: Project;
  type: 'UPDATE' | 'DELETE';
  onSubmit: (payload: CreateChangeRequestPayload) => void;
  submitting?: boolean;
}

const ChangeRequestModal: React.FC<ChangeRequestModalProps> = ({
  open,
  onClose,
  project,
  type,
  onSubmit,
  submitting = false,
}) => {
  // UPDATE fields
  const [title, setTitle] = useState(project.title || '');
  const [description, setDescription] = useState(project.description || '');
  const [treesCount, setTreesCount] = useState(project.trees_count ?? 0);

  // DELETE fields
  const [deleteReason, setDeleteReason] = useState('');

  // Đồng bộ lại state khi modal mở với một project khác (component không unmount giữa các lần mở)
  useEffect(() => {
    if (open) {
      setTitle(project.title || '');
      setDescription(project.description || '');
      setTreesCount(project.trees_count ?? 0);
      setDeleteReason('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project.id]);

  const handleSubmit = () => {
    if (type === 'UPDATE') {
      const payload: Record<string, any> = {};
      if (title !== (project.title || '')) payload.title = title;
      if (description !== (project.description || '')) payload.description = description;
      if (treesCount !== (project.trees_count ?? 0)) payload.trees_count = treesCount;

      if (Object.keys(payload).length === 0) {
        return; // No changes
      }

      onSubmit({
        project_id: project.id,
        type: 'UPDATE',
        payload,
      });
    } else {
      onSubmit({
        project_id: project.id,
        type: 'DELETE',
        payload: { reason: deleteReason },
      });
    }
  };

  const isUpdate = type === 'UPDATE';

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" gap={1.5}>
          <Box
            sx={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: isUpdate ? 'primary.lighter' : 'error.lighter',
            }}
          >
            <i
              className={isUpdate ? 'ri-edit-line' : 'ri-delete-bin-line'}
              style={{
                fontSize: '1.2rem',
                color: isUpdate ? 'var(--mui-palette-primary-main)' : 'var(--mui-palette-error-main)',
              }}
            />
          </Box>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              {isUpdate ? 'Yêu cầu cập nhật dự án' : 'Yêu cầu xóa dự án'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Dự án: <Chip label={project.id} size="small" variant="outlined" sx={{ fontFamily: 'monospace' }} />
            </Typography>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent dividers>
        {isUpdate ? (
          <Box display="flex" flexDirection="column" gap={3} pt={1}>
            <Alert severity="info" sx={{ borderRadius: 2 }}>
              Chỉ thay đổi các trường cần cập nhật. Các trường không thay đổi sẽ được giữ nguyên.
            </Alert>

            <TextField
              label="Tên dự án"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              fullWidth
              helperText={title !== (project.title || '') ? '✏️ Đã thay đổi' : ''}
            />

            <TextField
              label="Mô tả"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
              multiline
              rows={3}
              helperText={description !== (project.description || '') ? '✏️ Đã thay đổi' : ''}
            />

            <TextField
              label="Số lượng cây"
              type="number"
              value={treesCount}
              onChange={(e) => setTreesCount(parseInt(e.target.value) || 0)}
              fullWidth
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">🌳</InputAdornment>
                ),
              }}
              helperText={treesCount !== (project.trees_count ?? 0) ? '✏️ Đã thay đổi' : ''}
            />
          </Box>
        ) : (
          <Box display="flex" flexDirection="column" gap={3} pt={1}>
            <Alert severity="warning" sx={{ borderRadius: 2 }}>
              Bạn đang yêu cầu xóa dự án <strong>{project.title || project.id}</strong>. Hành động này cần được phê duyệt.
            </Alert>

            <TextField
              label="Lý do xóa *"
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              fullWidth
              multiline
              rows={3}
              placeholder="Nhập lý do yêu cầu xóa dự án..."
            />
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Hủy
        </Button>
        <Button
          variant="contained"
          color={isUpdate ? 'primary' : 'error'}
          onClick={handleSubmit}
          disabled={submitting || (type === 'DELETE' && !deleteReason.trim())}
          startIcon={
            submitting ? (
              <i className="ri-loader-4-line" style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <i className={isUpdate ? 'ri-send-plane-line' : 'ri-delete-bin-line'} />
            )
          }
        >
          {submitting ? 'Đang gửi...' : 'Gửi yêu cầu'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ChangeRequestModal;
