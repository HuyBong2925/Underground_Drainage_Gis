'use client';
import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';

interface KpiCardProps {
  title: string;
  value: string | number;
  icon: string;
  color: string;
  loading?: boolean;
  subtitle?: string;
  onClick?: () => void;
}

export const KpiCard = ({ title, value, icon, color, loading, subtitle, onClick }: KpiCardProps) => (
  <Card
    sx={{
      cursor: onClick ? 'pointer' : 'default',
      transition: 'box-shadow 0.2s',
      '&:hover': onClick ? { boxShadow: 6 } : {},
    }}
    onClick={onClick}
  >
    <CardContent className='flex items-center gap-4'>
      <Box
        className='flex items-center justify-center rounded-xl flex-shrink-0'
        sx={{ width: 56, height: 56, backgroundColor: `${color}20` }}
      >
        <i className={`${icon} text-2xl`} style={{ color }} />
      </Box>
      <div className='flex-1 min-w-0'>
        {loading ? (
          <>
            <Skeleton variant='text' width={60} height={40} />
            <Skeleton variant='text' width={100} height={20} />
          </>
        ) : (
          <>
            <Typography variant='h5' className='font-bold' sx={{ color, lineHeight: 1.2 }}>
              {value}
            </Typography>
            <Typography variant='body2' color='text.secondary' className='font-medium'>
              {title}
            </Typography>
            {subtitle && (
              <Typography variant='caption' color='text.disabled'>
                {subtitle}
              </Typography>
            )}
          </>
        )}
      </div>
    </CardContent>
  </Card>
);
