'use client';

import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';

interface CopyableCodeProps {
  code: string;
  maxWidth?: number;
  onClick?: (e: React.MouseEvent) => void;
}

/**
 * Reusable component: hiển thị mã số dạng monospace màu đen,
 * với tooltip hiển thị đầy đủ và nút copy nhanh khi hover.
 */
const CopyableCode: React.FC<CopyableCodeProps> = ({ code, maxWidth = 110, onClick }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Box
      display="flex"
      alignItems="center"
      gap={0.5}
      onClick={onClick ?? ((e) => e.stopPropagation())}
    >
      <Tooltip title={code} arrow>
        <Typography
          variant="body2"
          fontWeight={600}
          color="text.primary"
          sx={{
            fontFamily: 'monospace',
            fontSize: '0.85rem',
            maxWidth: `${maxWidth}px`,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            cursor: 'help',
          }}
        >
          {code}
        </Typography>
      </Tooltip>
      <Tooltip title={copied ? 'Đã copy!' : 'Copy mã'}>
        <IconButton
          size="small"
          onClick={handleCopy}
          sx={{ p: 0.25, color: copied ? 'success.main' : 'text.secondary' }}
        >
          <i
            className={copied ? 'ri-checkbox-circle-fill' : 'ri-file-copy-line'}
            style={{ fontSize: '0.85rem' }}
          />
        </IconButton>
      </Tooltip>
    </Box>
  );
};

export default CopyableCode;
