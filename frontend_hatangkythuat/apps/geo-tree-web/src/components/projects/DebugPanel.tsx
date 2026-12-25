'use client';

import React from 'react';
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import { useProjectStore } from '@/lib/store/ProjectStore';
import { projectService } from '@/lib/services/projectService';

const DebugPanel: React.FC = () => {
  const { showDebugPanel, toggleDebugPanel, projects, currentProject, changeRequests } =
    useProjectStore();

  return (
    <Card
      variant="outlined"
      sx={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        width: showDebugPanel ? 500 : 'auto',
        maxHeight: showDebugPanel ? '60vh' : 'auto',
        zIndex: 1300,
        borderColor: 'warning.main',
        boxShadow: showDebugPanel ? 8 : 2,
        transition: 'all 0.3s ease',
      }}
    >
      <CardHeader
        title={
          <Box display="flex" alignItems="center" gap={1}>
            <i className="ri-bug-line" style={{ fontSize: '1.1rem' }} />
            <Typography variant="subtitle2" fontWeight={700}>
              Debug Panel
            </Typography>
            <Chip
              label={projectService.isMockMode() ? 'MOCK' : 'REAL'}
              size="small"
              color={projectService.isMockMode() ? 'warning' : 'success'}
              variant="tonal"
            />
          </Box>
        }
        action={
          <IconButton size="small" onClick={toggleDebugPanel}>
            <i className={showDebugPanel ? 'ri-close-line' : 'ri-code-s-slash-line'} />
          </IconButton>
        }
        sx={{ py: 1 }}
      />
      <Collapse in={showDebugPanel}>
        <Divider />
        <CardContent
          sx={{
            maxHeight: '50vh',
            overflow: 'auto',
            p: 2,
            '& pre': {
              fontSize: '0.7rem',
              fontFamily: 'monospace',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
              backgroundColor: 'grey.900',
              color: 'success.light',
              p: 2,
              borderRadius: 1,
              maxHeight: 300,
              overflow: 'auto',
            },
          }}
        >
          <Typography variant="caption" fontWeight={700} display="block" mb={1}>
            📦 Projects in Store: {projects.length}
          </Typography>
          <pre>{JSON.stringify(projects.slice(0, 3), null, 2)}</pre>

          {currentProject && (
            <>
              <Typography variant="caption" fontWeight={700} display="block" mt={2} mb={1}>
                🔍 Current Project:
              </Typography>
              <pre>{JSON.stringify(currentProject, null, 2)}</pre>
            </>
          )}

          {changeRequests.length > 0 && (
            <>
              <Typography variant="caption" fontWeight={700} display="block" mt={2} mb={1}>
                📝 Change Requests: {changeRequests.length}
              </Typography>
              <pre>{JSON.stringify(changeRequests, null, 2)}</pre>
            </>
          )}
        </CardContent>
      </Collapse>
    </Card>
  );
};

export default DebugPanel;
