'use client'

import { useEffect, useMemo, useState } from 'react'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import MenuItem from '@mui/material/MenuItem'
import Switch from '@mui/material/Switch'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import FormControlLabel from '@mui/material/FormControlLabel'
import Checkbox from '@mui/material/Checkbox'
import Table from '@mui/material/Table'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import TableCell from '@mui/material/TableCell'
import TableBody from '@mui/material/TableBody'
import TableContainer from '@mui/material/TableContainer'
import Paper from '@mui/material/Paper'
import Tooltip from '@mui/material/Tooltip'
import Alert from '@mui/material/Alert'

import { adminUsersApi, ROLE_LABEL, ROLE_DESCRIPTION, PERMISSION_LABEL, type AdminUser } from '@/lib/services/adminUsersApi'
import { useUser } from '@/lib/store/UserContext'

const ROLE_COLOR: Record<string, 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'error'> = {
  // Tổng quản trị
  'Streetlight Admin': 'error',
  // Per-section admins
  'Streetlight Asset Admin': 'primary',
  'Streetlight Incident Admin': 'warning',
  'Streetlight Inspection Admin': 'info',
  'Streetlight Plan Admin': 'primary',
  'Streetlight Work Order Admin': 'primary',
  'Streetlight Acceptance Admin': 'success',
  'Streetlight Org Admin': 'info',
  'Streetlight Reports Admin': 'secondary',
  // Operational
  'Streetlight Manager': 'warning',
  'Streetlight Dispatcher': 'primary',
  'Streetlight Inspector': 'info',
  'Streetlight Operator': 'success',
  'Streetlight Acceptance Officer': 'success',
  'Streetlight Viewer': 'secondary',
  'Streetlight Citizen': 'secondary',
}

const AdminUsersPage = () => {
  const { roles: currentRoles, hasPerm } = useUser()
  // Streetlight Admin → full UI. System Manager → can bootstrap (has admin:users via get_my_permissions).
  const isAdmin = useMemo(
    () => hasPerm('admin:users') || currentRoles.includes('Streetlight Admin') || currentRoles.includes('System Manager'),
    [currentRoles, hasPerm],
  )

  const [users, setUsers] = useState<AdminUser[]>([])
  const [availableRoles, setAvailableRoles] = useState<string[]>([])
  const [rolePerms, setRolePerms] = useState<Record<string, string[]>>({})
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({})
  const [roleDescriptions, setRoleDescriptions] = useState<Record<string, string>>({})
  const [search, setSearch] = useState('')
  const [onlyEnabled, setOnlyEnabled] = useState(false)
  const [loading, setLoading] = useState(true)

  const [editingUser, setEditingUser] = useState<AdminUser | null>(null)
  const [editingRoles, setEditingRoles] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    email: '',
    full_name: '',
    mobile_no: '',
    password: '',
    roles: [] as string[],   // Mặc định KHÔNG có quyền nào
  })

  const [resetUser, setResetUser] = useState<AdminUser | null>(null)
  const [resetPwd, setResetPwd] = useState('')

  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [u, r] = await Promise.all([
        adminUsersApi.listUsers({
          search: search || undefined,
          only_enabled: onlyEnabled ? 1 : 0,
          streetlight_only: 1,
          limit: 500,
        }),
        adminUsersApi.listRoles(),
      ])
      setUsers(u.data || [])
      setAvailableRoles(r.roles || [])
      setRolePerms(r.permissions || {})
      setRoleLabels(r.labels || {})
      setRoleDescriptions(r.descriptions || {})
    } catch (e: any) {
      setError(e?.message || String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [onlyEnabled])

  const openEdit = (u: AdminUser) => {
    setEditingUser(u)
    setEditingRoles([...u.roles])
  }

  const handleSaveRoles = async () => {
    if (!editingUser) return
    setSaving(true)
    try {
      await adminUsersApi.setRoles(editingUser.name, editingRoles)
      await load()
      setEditingUser(null)
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleEnabled = async (u: AdminUser) => {
    try {
      await adminUsersApi.setEnabled(u.name, u.enabled ? 0 : 1)
      await load()
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
    }
  }

  const handleCreate = async () => {
    if (!createForm.email.trim()) return
    setSaving(true)
    try {
      await adminUsersApi.createUser(createForm)
      setCreateOpen(false)
      setCreateForm({ email: '', full_name: '', mobile_no: '', password: '', roles: [] })
      await load()
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handleResetPassword = async () => {
    if (!resetUser || resetPwd.length < 6) return
    setSaving(true)
    try {
      await adminUsersApi.resetPassword(resetUser.name, resetPwd)
      setResetUser(null)
      setResetPwd('')
      alert('Đã đặt lại mật khẩu')
    } catch (e: any) {
      alert(`Lỗi: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const filteredUsers = useMemo(() => {
    if (!search) return users
    const q = search.toLowerCase()
    return users.filter(
      u =>
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.full_name?.toLowerCase().includes(q),
    )
  }, [users, search])

  if (!isAdmin) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity='warning'>
          Bạn không có quyền truy cập trang này. Yêu cầu role <strong>System Manager</strong> hoặc{' '}
          <strong>Streetlight Admin</strong>.
        </Alert>
      </Box>
    )
  }

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardHeader title='Vai trò trong hệ thống' titleTypographyProps={{ variant: 'subtitle1' }} />
        <CardContent>
          <Stack direction='row' gap={1} flexWrap='wrap'>
            {availableRoles.map(r => (
              <Tooltip key={r} title={roleDescriptions[r] || ROLE_DESCRIPTION[r] || ''}>
                <Chip label={roleLabels[r] || ROLE_LABEL[r] || r} color={ROLE_COLOR[r] || 'default'} variant='outlined' />
              </Tooltip>
            ))}
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title='Danh sách người dùng'
          action={
            <Stack direction='row' gap={2} alignItems='center' flexWrap='wrap'>
              <TextField
                size='small'
                placeholder='Tìm theo tên / email...'
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') load()
                }}
              />
              <FormControlLabel
                control={<Switch checked={onlyEnabled} onChange={(_, c) => setOnlyEnabled(c)} />}
                label='Chỉ user đang hoạt động'
              />
              <IconButton onClick={load}>
                <i className='ri-refresh-line' />
              </IconButton>
              <Button
                variant='contained'
                startIcon={<i className='ri-user-add-line' />}
                onClick={() => setCreateOpen(true)}
              >
                Thêm người dùng
              </Button>
            </Stack>
          }
        />
        <CardContent sx={{ pt: 0 }}>
          {error && (
            <Alert severity='error' sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
              <CircularProgress />
            </Box>
          ) : (
            <TableContainer component={Paper} variant='outlined'>
              <Table size='small'>
                <TableHead>
                  <TableRow>
                    <TableCell>Tên</TableCell>
                    <TableCell>Email</TableCell>
                    <TableCell>SĐT</TableCell>
                    <TableCell>Vai trò</TableCell>
                    <TableCell align='center'>Kích hoạt</TableCell>
                    <TableCell align='right'>Hành động</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredUsers.map(u => (
                    <TableRow key={u.name} hover>
                      <TableCell>
                        <Typography variant='body2' fontWeight={500}>
                          {u.full_name || u.name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant='caption' color='text.secondary'>
                          {u.email || u.name}
                        </Typography>
                      </TableCell>
                      <TableCell>{u.mobile_no || u.phone || '—'}</TableCell>
                      <TableCell>
                        <Stack direction='row' gap={0.5} flexWrap='wrap' alignItems='center'>
                          {u.roles?.length ? (
                            u.roles.map(r => (
                              <Chip
                                key={r}
                                size='small'
                                label={roleLabels[r] || ROLE_LABEL[r] || r}
                                color={ROLE_COLOR[r] || 'default'}
                                sx={{ height: 20 }}
                              />
                            ))
                          ) : (
                            <Typography variant='caption' color='text.secondary'>
                              Chưa có quyền
                            </Typography>
                          )}
                          {u.other_roles_count ? (
                            <Tooltip title={`Có ${u.other_roles_count} quyền hệ thống khác (không thuộc geo-light, không hiển thị)`}>
                              <Chip
                                size='small'
                                variant='outlined'
                                label={`+${u.other_roles_count} khác`}
                                sx={{ height: 20, fontStyle: 'italic' }}
                              />
                            </Tooltip>
                          ) : null}
                        </Stack>
                      </TableCell>
                      <TableCell align='center'>
                        <Switch checked={!!u.enabled} onChange={() => handleToggleEnabled(u)} size='small' />
                      </TableCell>
                      <TableCell align='right'>
                        <Tooltip title='Gán quyền'>
                          <IconButton size='small' onClick={() => openEdit(u)}>
                            <i className='ri-shield-user-line' />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title='Đặt lại mật khẩu'>
                          <IconButton size='small' onClick={() => setResetUser(u)}>
                            <i className='ri-lock-password-line' />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredUsers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                        Không có người dùng nào
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {/* Edit Roles Dialog */}
      <Dialog open={!!editingUser} onClose={() => !saving && setEditingUser(null)} maxWidth='md' fullWidth>
        <DialogTitle>
          Gán vai trò
          <Typography variant='caption' display='block' color='text.secondary'>
            {editingUser?.full_name} ({editingUser?.email || editingUser?.name})
          </Typography>
        </DialogTitle>
        <DialogContent dividers>
          {(() => {
            // Group available roles into 3 visual groups
            const tongQuanTri = availableRoles.filter(r => r === 'Streetlight Admin')
            const cumAdmins = availableRoles.filter(r =>
              r !== 'Streetlight Admin' && r.endsWith(' Admin'),
            )
            const operational = availableRoles.filter(
              r => !r.endsWith(' Admin') && r !== 'Streetlight Admin',
            )
            const renderRole = (r: string) => {
              const perms = rolePerms[r] || []
              const checked = editingRoles.includes(r)
              return (
                <Box
                  key={r}
                  sx={{
                    border: '1px solid',
                    borderColor: checked ? 'primary.main' : 'divider',
                    borderRadius: 1.5,
                    p: 1.25,
                    bgcolor: checked ? 'action.hover' : 'transparent',
                  }}
                >
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={checked}
                        onChange={(_, c) =>
                          setEditingRoles(prev => (c ? [...prev, r] : prev.filter(x => x !== r)))
                        }
                      />
                    }
                    sx={{ alignItems: 'flex-start', m: 0 }}
                    label={
                      <Box sx={{ ml: 0.5 }}>
                        <Stack direction='row' alignItems='center' gap={1}>
                          <Chip
                            size='small'
                            label={roleLabels[r] || ROLE_LABEL[r] || r}
                            color={ROLE_COLOR[r] || 'default'}
                            sx={{ height: 22, fontWeight: 600 }}
                          />
                          <Typography variant='caption' color='text.secondary'>
                            {perms.length} quyền
                          </Typography>
                        </Stack>
                        <Typography variant='caption' color='text.secondary' display='block' sx={{ mt: 0.5 }}>
                          {roleDescriptions[r] || ROLE_DESCRIPTION[r] || ''}
                        </Typography>
                        <Stack direction='row' flexWrap='wrap' gap={0.5} sx={{ mt: 0.75 }}>
                          {perms.map(p => (
                            <Chip
                              key={p}
                              size='small'
                              variant='outlined'
                              label={PERMISSION_LABEL[p] || p}
                              sx={{ height: 18, fontSize: 10 }}
                            />
                          ))}
                        </Stack>
                      </Box>
                    }
                  />
                </Box>
              )
            }

            const Section = ({ title, items, color }: { title: string; items: string[]; color: string }) =>
              items.length === 0 ? null : (
                <Box sx={{ mb: 2 }}>
                  <Typography
                    variant='overline'
                    sx={{
                      display: 'block',
                      fontWeight: 700,
                      color,
                      mb: 0.5,
                      letterSpacing: 1,
                    }}
                  >
                    {title}
                  </Typography>
                  <Stack spacing={1}>{items.map(renderRole)}</Stack>
                </Box>
              )

            return (
              <>
                <Section title='Tổng quản trị' items={tongQuanTri} color='error.main' />
                <Section title='Quản trị theo cụm sidebar' items={cumAdmins} color='primary.main' />
                <Section title='Vai trò nghiệp vụ' items={operational} color='success.main' />
              </>
            )
          })()}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditingUser(null)} disabled={saving}>
            Hủy
          </Button>
          <Button variant='contained' onClick={handleSaveRoles} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Create User Dialog */}
      <Dialog open={createOpen} onClose={() => !saving && setCreateOpen(false)} maxWidth='sm' fullWidth>
        <DialogTitle>Tạo người dùng mới</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField
              label='Email'
              required
              size='small'
              value={createForm.email}
              onChange={e => setCreateForm({ ...createForm, email: e.target.value })}
            />
            <TextField
              label='Họ tên'
              size='small'
              value={createForm.full_name}
              onChange={e => setCreateForm({ ...createForm, full_name: e.target.value })}
            />
            <TextField
              label='Số điện thoại'
              size='small'
              value={createForm.mobile_no}
              onChange={e => setCreateForm({ ...createForm, mobile_no: e.target.value })}
            />
            <TextField
              label='Mật khẩu khởi tạo'
              type='password'
              size='small'
              value={createForm.password}
              onChange={e => setCreateForm({ ...createForm, password: e.target.value })}
              helperText='Tối thiểu 6 ký tự'
            />
            <Box>
              <Typography variant='body2' sx={{ mb: 1 }}>
                Vai trò
              </Typography>
              <Stack spacing={0.5}>
                {availableRoles.map(r => (
                  <FormControlLabel
                    key={r}
                    control={
                      <Checkbox
                        checked={createForm.roles.includes(r)}
                        onChange={(_, c) =>
                          setCreateForm({
                            ...createForm,
                            roles: c ? [...createForm.roles, r] : createForm.roles.filter(x => x !== r),
                          })
                        }
                      />
                    }
                    label={roleLabels[r] || ROLE_LABEL[r] || r}
                  />
                ))}
              </Stack>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)} disabled={saving}>
            Hủy
          </Button>
          <Button variant='contained' onClick={handleCreate} disabled={saving || !createForm.email.trim()}>
            {saving ? 'Đang tạo...' : 'Tạo'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={!!resetUser} onClose={() => !saving && setResetUser(null)} maxWidth='xs' fullWidth>
        <DialogTitle>Đặt lại mật khẩu</DialogTitle>
        <DialogContent dividers>
          <Typography variant='body2' color='text.secondary' sx={{ mb: 1 }}>
            User: <strong>{resetUser?.email || resetUser?.name}</strong>
          </Typography>
          <TextField
            label='Mật khẩu mới'
            type='password'
            fullWidth
            size='small'
            value={resetPwd}
            onChange={e => setResetPwd(e.target.value)}
            helperText='Tối thiểu 6 ký tự'
            error={!!resetPwd && resetPwd.length < 6}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetUser(null)} disabled={saving}>
            Hủy
          </Button>
          <Button variant='contained' onClick={handleResetPassword} disabled={saving || resetPwd.length < 6}>
            Đặt lại
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

export default AdminUsersPage
