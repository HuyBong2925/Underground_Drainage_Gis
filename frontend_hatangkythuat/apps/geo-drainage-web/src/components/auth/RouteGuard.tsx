'use client'

import React, { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useUser } from '@/lib/store/UserContext'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CircularProgress from '@mui/material/CircularProgress'

import { ROUTE_PERMISSIONS } from '@/config/menuRoutes'

const matchesPrefix = (pathname: string, prefix: string) => {
  if (prefix === '/') {
    return pathname === '/'
  }
  return pathname === prefix || pathname.startsWith(prefix + '/')
}

export default function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { hasPerm, loading } = useUser()

  const sortedRoutes = React.useMemo(() => {
    return [...ROUTE_PERMISSIONS].sort((a, b) => b.prefix.length - a.prefix.length)
  }, [])

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '50vh' }}>
        <CircularProgress />
      </Box>
    )
  }

  const matchedRoute = sortedRoutes.find(r => matchesPrefix(pathname, r.prefix))

  if (matchedRoute && !hasPerm(matchedRoute.perm)) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '70vh',
          p: 3,
        }}
      >
        <Card
          sx={{
            maxWidth: 480,
            width: '100%',
            textAlign: 'center',
            boxShadow: '0 8px 32px 0 rgba(31, 38, 135, 0.08)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            borderRadius: 3,
            background: 'rgba(255, 255, 255, 0.6)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
          }}
        >
          <CardContent sx={{ px: 4, py: 5 }}>
            <Box
              sx={{
                width: 80,
                height: 80,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #ff4d4f 0%, #ff7875 100%)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                mb: 3,
                boxShadow: '0 8px 16px rgba(255, 77, 79, 0.2)',
              }}
            >
              <i className="ri-shield-keyhole-line" style={{ fontSize: '2.5rem' }} />
            </Box>

            <Typography variant="h5" fontWeight={700} color="text.primary" gutterBottom>
              Không có quyền truy cập
            </Typography>

            <Typography variant="body2" color="text.secondary" sx={{ mb: 4, lineHeight: 1.6 }}>
              Tài khoản của bạn không được phân quyền để truy cập trang này. Vui lòng liên hệ với quản trị viên hệ thống để yêu cầu cấp quyền.
            </Typography>

            <Button
              variant="contained"
              onClick={() => {
                if (hasPerm('incidents:report')) {
                  router.push('/incidents/create')
                } else if (hasPerm('tasks:my')) {
                  router.push('/my-tasks')
                } else if (hasPerm('incidents:view')) {
                  router.push('/incidents')
                } else {
                  router.push('/')
                }
              }}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                px: 4,
                py: 1,
                borderRadius: 2,
                boxShadow: '0 4px 12px rgba(115, 103, 240, 0.2)',
              }}
            >
              Quay lại trang chính
            </Button>
          </CardContent>
        </Card>
      </Box>
    )
  }

  return <>{children}</>
}
