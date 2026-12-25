'use client';

import React, { useEffect } from 'react';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import { useProjectStore } from '@/lib/store/ProjectStore';

const ToastNotification: React.FC = () => {
  const { toastMessage, clearToast } = useProjectStore();

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(clearToast, 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage, clearToast]);

  if (!toastMessage) return null;

  return (
    <Snackbar
      open={!!toastMessage}
      onClose={clearToast}
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      sx={{ mt: 8 }}
    >
      <Alert
        onClose={clearToast}
        severity={toastMessage.type}
        variant="filled"
        elevation={8}
        sx={{
          borderRadius: 2,
          fontWeight: 600,
          minWidth: 300,
          '& .MuiAlert-icon': { fontSize: '1.3rem' },
        }}
      >
        {toastMessage.text}
      </Alert>
    </Snackbar>
  );
};

export default ToastNotification;
