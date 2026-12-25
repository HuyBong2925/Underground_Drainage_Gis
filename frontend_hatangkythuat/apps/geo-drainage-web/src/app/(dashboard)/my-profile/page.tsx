'use client'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Divider from '@mui/material/Divider'
import Avatar from '@mui/material/Avatar'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Tooltip from '@mui/material/Tooltip'
import Stack from '@mui/material/Stack'
import Skeleton from '@mui/material/Skeleton'

import type { JSX } from 'react'
import { useUser } from '@/lib/store/UserContext'
import { ROLE_LABEL, ROLE_DESCRIPTION } from '@/lib/services/adminUsersApi'

export default function MyProfilePage(): JSX.Element {
  const { full_name, user, roles, loading } = useUser()

  const displayName = full_name || user || 'User'
  const avatarInitial = displayName.charAt(0).toUpperCase()
  // Chỉ hiển thị vai trò nghiệp vụ của hệ thống (có trong ROLE_LABEL) — ẩn các role
  // khung Frappe không liên quan đến người dùng cuối (System Manager, Administrator, All...).
  const systemRoles = (roles || []).filter(r => ROLE_LABEL[r])

  if (loading) {
    return (
      <Box>
        <Skeleton variant="text" width={220} height={40} sx={{ mb: 2.5 }} />
        <Card><CardContent><Skeleton variant="rectangular" height={200} /></CardContent></Card>
      </Box>
    )
  }

  return (
    <Box>
      <Typography variant="h5" fontWeight="600" mb={2.5}>Hồ sơ của tôi</Typography>

      <Card>
        <CardHeader
          avatar={<Avatar sx={{ width: 56, height: 56 }}>{avatarInitial}</Avatar>}
          title={displayName}
        />
        <Divider />
        <CardContent>
          <Stack spacing={2}>
            <Box>
              <Typography variant="body2" color="text.secondary">Họ và tên</Typography>
              <Typography variant="body1">{displayName}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary">Email đăng nhập</Typography>
              <Typography variant="body1">{user || '—'}</Typography>
            </Box>
            <Box>
              <Typography variant="body2" color="text.secondary" mb={0.5}>Vai trò</Typography>
              {systemRoles.length ? (
                <Stack direction="row" flexWrap="wrap" gap={1}>
                  {systemRoles.map(r => (
                    <Tooltip key={r} title={ROLE_DESCRIPTION[r] || ''} arrow>
                      <Chip size="small" color="primary" variant="outlined" label={ROLE_LABEL[r] || r} />
                    </Tooltip>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body1">—</Typography>
              )}
            </Box>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  )
}
