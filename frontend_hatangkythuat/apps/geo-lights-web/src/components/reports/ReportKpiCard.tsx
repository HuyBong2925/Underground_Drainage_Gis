'use client'

import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'

interface ReportKpiCardProps {
  title: string
  value: string | number
  subtitle?: string
  /** 'danger' | 'warning' | 'success' | 'info' | 'default' */
  color?: 'danger' | 'warning' | 'success' | 'info' | 'default'
  icon?: string
  trend?: number       // positive = up, negative = down
  trendLabel?: string
}

const COLOR_MAP = {
  danger:  { bg: '#FFEBEE', text: '#D32F2F', chip: 'error'   },
  warning: { bg: '#FFF3E0', text: '#F57C00', chip: 'warning'  },
  success: { bg: '#E8F5E9', text: '#388E3C', chip: 'success'  },
  info:    { bg: '#E3F2FD', text: '#1976D2', chip: 'info'     },
  default: { bg: '#F5F5F5', text: '#616161', chip: 'default'  },
} as const

export default function ReportKpiCard({
  title,
  value,
  subtitle,
  color = 'default',
  icon,
  trend,
  trendLabel,
}: ReportKpiCardProps) {
  const c = COLOR_MAP[color]

  return (
    <Card sx={{ height: '100%', backgroundColor: c.bg }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          {icon && (
            <Box
              component="span"
              sx={{ fontSize: 20, color: c.text, lineHeight: 1 }}
            >
              <i className={icon} />
            </Box>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
            {title}
          </Typography>
        </Box>

        <Typography variant="h4" fontWeight={700} sx={{ color: c.text, lineHeight: 1.2 }}>
          {value}
        </Typography>

        {subtitle && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
            {subtitle}
          </Typography>
        )}

        {trend !== undefined && (
          <Box sx={{ mt: 1 }}>
            <Chip
              size="small"
              label={`${trend >= 0 ? '+' : ''}${trend}% ${trendLabel || ''}`}
              color={(trend >= 0 ? 'success' : 'error') as any}
              variant="outlined"
              icon={<i className={trend >= 0 ? 'ri-arrow-up-line' : 'ri-arrow-down-line'} />}
              sx={{ fontSize: 11 }}
            />
          </Box>
        )}
      </CardContent>
    </Card>
  )
}
