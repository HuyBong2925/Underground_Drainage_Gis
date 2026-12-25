'use client'

import React from 'react'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import { useTheme } from '@mui/material/styles'

interface ReportKpiCardProps {
  title: string
  value: string | number
  subtitle?: string
  color?: 'danger' | 'warning' | 'success' | 'info' | 'default'
  icon?: string
  trend?: number
  trendLabel?: string
  /** Bản gọn: padding/icon/font nhỏ hơn, 1 dòng tiêu đề — dùng cho dải KPI ngắn gọn
   * (vd "Công việc của tôi"), không đổi mặc định để không ảnh hưởng các trang report khác. */
  dense?: boolean
}

export default function ReportKpiCard({
  title,
  value,
  subtitle,
  color = 'default',
  icon,
  trend,
  trendLabel,
  dense = false,
}: ReportKpiCardProps): React.JSX.Element {
  const theme = useTheme()
  const isDark = theme.palette.mode === 'dark'

  const currentMap = isDark ? {
    danger: { bg: 'rgba(211, 47, 47, 0.16)', text: '#FF8A80', chip: 'error' },
    warning: { bg: 'rgba(245, 124, 0, 0.16)', text: '#FFB74D', chip: 'warning' },
    success: { bg: 'rgba(56, 142, 60, 0.16)', text: '#81C784', chip: 'success' },
    info: { bg: 'rgba(25, 118, 210, 0.16)', text: '#64B5F6', chip: 'info' },
    default: { bg: 'rgba(255, 255, 255, 0.08)', text: '#E0E0E0', chip: 'default' },
  } : {
    danger: { bg: '#FFEBEE', text: '#D32F2F', chip: 'error' },
    warning: { bg: '#FFF3E0', text: '#F57C00', chip: 'warning' },
    success: { bg: '#E8F5E9', text: '#388E3C', chip: 'success' },
    info: { bg: '#E3F2FD', text: '#1976D2', chip: 'info' },
    default: { bg: '#F5F5F5', text: '#616161', chip: 'default' },
  }

  const c = currentMap[color]

  return (
    <Card
      sx={{
        height: '100%',
        backgroundColor: 'background.paper',
        border: '1px solid',
        borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
        boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.3)' : '0 4px 18px rgba(0,0,0,0.02)',
        borderRadius: dense ? '10px' : '12px',
        transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        '&:hover': {
          transform: 'translateY(-3px)',
          boxShadow: isDark ? '0 8px 24px rgba(0,0,0,0.45)' : '0 8px 24px rgba(0,0,0,0.06)',
          borderColor: isDark ? 'rgba(255, 255, 255, 0.15)' : 'rgba(0, 0, 0, 0.12)',
        }
      }}
    >
      <CardContent sx={{ p: dense ? '12px 14px !important' : '18px !important' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: dense ? 1 : 2 }}>
          <Typography
            variant="body2"
            fontWeight={600}
            color="text.secondary"
            title={title}
            sx={dense ? {
              fontSize: '0.72rem',
              letterSpacing: '0.2px',
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            } : {
              fontSize: '0.8rem',
              letterSpacing: '0.2px',
              lineHeight: 1.3,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              minHeight: '2.6em',
            }}
          >
            {title}
          </Typography>
          {icon && (
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: dense ? 26 : 32,
                height: dense ? 26 : 32,
                borderRadius: dense ? '7px' : '8px',
                backgroundColor: c.bg,
                color: c.text,
                fontSize: dense ? 14 : 16,
                flexShrink: 0,
              }}
            >
              <i className={icon} />
            </Box>
          )}
        </Box>

        <Typography
          variant={dense ? 'h5' : 'h4'}
          fontWeight={750}
          sx={{ color: 'text.primary', lineHeight: 1.1, mb: dense ? 0 : 1, letterSpacing: '-0.5px' }}
        >
          {value}
        </Typography>

        {subtitle && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {subtitle}
          </Typography>
        )}

        {trend !== undefined && (
          <Box sx={{ mt: 1.5 }}>
            <Chip
              size="small"
              label={`${trend >= 0 ? '+' : ''}${trend}% ${trendLabel || ''}`}
              color={(trend >= 0 ? 'success' : 'error') as any}
              variant="outlined"
              icon={<i className={trend >= 0 ? 'ri-arrow-up-line' : 'ri-arrow-down-line'} style={{ fontSize: '0.85rem' }} />}
              sx={{
                fontSize: '0.7rem',
                fontWeight: 600,
                border: 'none',
                backgroundColor: trend >= 0
                  ? (isDark ? 'rgba(56, 142, 60, 0.15)' : '#E8F5E9')
                  : (isDark ? 'rgba(211, 47, 47, 0.15)' : '#FFEBEE'),
                color: trend >= 0
                  ? (isDark ? '#81C784' : '#2E7D32')
                  : (isDark ? '#FF8A80' : '#C62828')
              }}
            />
          </Box>
        )}
      </CardContent>
    </Card>
  )
}
