'use client';

import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useRouter } from 'next/navigation';

export default function ProjectTypesPage() {
  const router = useRouter();

  return (
    <Box>
      <Typography variant="h4" fontWeight={700} mb={3}>
        Loại dự án
      </Typography>
      <Alert
        severity="info"
        action={
          <Button color="inherit" size="small" onClick={() => router.push('/projects')}>
            Quản lý dự án
          </Button>
        }
      >
        Danh mục loại dự án chưa được cấu hình cho AppGeo Project. Vui lòng tạo và quản lý dự án
        bằng các trường hiện có.
      </Alert>
    </Box>
  );
}
