'use client';

import React from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import IconButton from '@mui/material/IconButton';
import Divider from '@mui/material/Divider';
import { useRouter } from 'next/navigation';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface FormPageLayoutProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export default function FormPageLayout({
  title,
  subtitle,
  breadcrumbs,
  actions,
  children,
}: FormPageLayoutProps) {
  const router = useRouter();

  return (
    <Box p={3}>
      {/* Breadcrumbs */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs sx={{ mb: 1.5 }} aria-label="breadcrumb">
          {breadcrumbs.map((b, i) =>
            b.href ? (
              <Typography
                key={i}
                color="inherit"
                sx={{ cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                onClick={() => router.push(b.href!)}
              >
                {b.label}
              </Typography>
            ) : (
              <Typography key={i} color="text.primary" fontWeight={500}>
                {b.label}
              </Typography>
            )
          )}
        </Breadcrumbs>
      )}

      {/* Page header */}
      <Box display="flex" alignItems="center" gap={1} mb={3}>
        <IconButton onClick={() => router.back()} size="small" sx={{ mr: 0.5 }}>
          <i className="ri-arrow-left-line" />
        </IconButton>
        <Box flex={1}>
          <Typography variant="h5" fontWeight={700} lineHeight={1.2}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" mt={0.25}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {actions && <Box display="flex" gap={1}>{actions}</Box>}
      </Box>

      {/* Content */}
      {children}
    </Box>
  );
}
