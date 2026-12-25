'use client'

import { useEffect, useMemo, useState } from 'react'

import { toast } from 'react-toastify'
import { validatePhone } from '@/utils/validators'

import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CardHeader from '@mui/material/CardHeader'
import Grid from '@mui/material/Grid'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import Chip from '@mui/material/Chip'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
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
import Avatar from '@mui/material/Avatar'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Accordion from '@mui/material/Accordion'
import AccordionSummary from '@mui/material/AccordionSummary'
import AccordionDetails from '@mui/material/AccordionDetails'
import InputAdornment from '@mui/material/InputAdornment'
import { useTheme, alpha } from '@mui/material/styles'

import { adminUsersApi, ROLE_LABEL, ROLE_DESCRIPTION, PERMISSION_LABEL, type AdminUser } from '@/lib/services/adminUsersApi'
import { useUser } from '@/lib/store/UserContext'

// Màu chip theo cấp vai trò — role tên "<Prefix> Manager/Operator/..." của MỌI
// phân hệ dùng chung 1 bảng màu theo suffix, không cần liệt kê từng role.
const ROLE_SUFFIX_COLOR: Record<string, 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'error'> = {
  Manager: 'warning',
  Operator: 'primary',
  'Acceptance Officer': 'success',
  Viewer: 'secondary',
}

const getRoleColor = (role: string): 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'error' | 'default' => {
  if (role === 'App Super Admin') return 'error'
  if (role === 'Infrastructure Viewer') return 'info'
  const suffix = Object.keys(ROLE_SUFFIX_COLOR).find(s => role.endsWith(` ${s}`))
  return suffix ? ROLE_SUFFIX_COLOR[suffix] : 'default'
}

// 4 phân hệ hạ tầng ngầm — khớp INFRASTRUCTURE_TYPES backend
// (role_prefix xác định domain của mỗi role qua tiền tố tên).
type Domain = 'drainage' | 'water' | 'electric_cable' | 'telecom_cable'

const SYSTEM_ROLES = ['App Super Admin', 'Infrastructure Viewer']
const isSystemRole = (role: string) => SYSTEM_ROLES.includes(role)

const SUPER_ADMIN_ROLES = ['Drainage Manager', 'Water Supply Manager', 'Electric Cable Manager', 'Telecom Cable Manager']

const DOMAIN_META: Record<Domain, { label: string; icon: string; color: string; rolePrefix: string }> = {
  drainage: { label: 'Thoát nước', icon: 'ri-rainy-line', color: '#2e7d32', rolePrefix: 'Drainage' },
  water: { label: 'Cấp nước', icon: 'ri-drop-line', color: '#0288d1', rolePrefix: 'Water Supply' },
  electric_cable: { label: 'Cáp điện ngầm', icon: 'ri-flashlight-line', color: '#f9a825', rolePrefix: 'Electric Cable' },
  telecom_cable: { label: 'Cáp viễn thông', icon: 'ri-signal-tower-line', color: '#8e24aa', rolePrefix: 'Telecom Cable' },
}

const ALL_DOMAINS = Object.keys(DOMAIN_META) as Domain[]

const getDomain = (role: string): Domain => {
  const found = ALL_DOMAINS.find(d => role.startsWith(DOMAIN_META[d].rolePrefix))
  return found || 'drainage'
}

const SYSTEM_ICON = 'ri-shield-star-line'

const roleTier = (role: string): 'super' | 'cluster' | 'operational' =>
  SUPER_ADMIN_ROLES.includes(role) ? 'super' : role.endsWith(' Admin') ? 'cluster' : 'operational'

const TIER_LABEL: Record<'super' | 'cluster' | 'operational', string> = {
  super: 'Tổng quản trị',
  cluster: 'Quản trị theo cụm',
  operational: 'Vai trò nghiệp vụ',
}

const RoleChip = ({ role, label, size = 'small' as 'small' | 'medium' }: { role: string; label: string; size?: 'small' | 'medium' }) => {
  const icon = isSystemRole(role) ? SYSTEM_ICON : DOMAIN_META[getDomain(role)].icon
  return (
    <Chip
      size={size}
      color={getRoleColor(role)}
      sx={{ height: size === 'small' ? 22 : 26, fontWeight: 600 }}
      label={
        <Stack direction='row' gap={0.5} alignItems='center'>
          <i className={icon} style={{ fontSize: 12 }} />
          <span>{label}</span>
        </Stack>
      }
    />
  )
}

const StatCard = ({ label, value, icon, color }: { label: string; value: number | string; icon: string; color: string }) => (
  <Card variant='outlined' sx={{ height: '100%' }}>
    <CardContent sx={{ py: 1.75 }}>
      <Stack direction='row' alignItems='center' justifyContent='space-between'>
        <Box>
          <Typography variant='caption' color='text.secondary'>
            {label}
          </Typography>
          <Typography variant='h5' fontWeight={700}>
            {value}
          </Typography>
        </Box>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: alpha(color, 0.12),
            color,
            fontSize: 20,
          }}
        >
          <i className={icon} />
        </Box>
      </Stack>
    </CardContent>
  </Card>
)

const initials = (name?: string) => {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  const first = parts[0]?.[0] || ''
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] || '' : ''
  return (first + last).toUpperCase() || '?'
}

const AdminUsersPage = () => {
  const theme = useTheme()
  const { roles: currentRoles, hasPerm } = useUser()
  const isAdmin = useMemo(
    () => hasPerm('admin:users') || currentRoles.includes('App Super Admin') || currentRoles.includes('System Manager'),
    [currentRoles, hasPerm],
  )

  const [tab, setTab] = useState(0)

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
  const [roleSearch, setRoleSearch] = useState('')
  const [roleDomainTab, setRoleDomainTab] = useState<Domain>('drainage')
  const [saving, setSaving] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    email: '',
    full_name: '',
    mobile_no: '',
    password: '',
    roles: [] as string[],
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
          drainage_only: 1,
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
    setRoleSearch('')
    setRoleDomainTab(getDomain(u.roles.find(r => availableRoles.includes(r)) || 'Drainage'))
  }

  const handleSaveRoles = async () => {
    if (!editingUser) return
    setSaving(true)
    try {
      await adminUsersApi.setRoles(editingUser.name, editingRoles)
      await load()
      setEditingUser(null)
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleEnabled = async (u: AdminUser) => {
    try {
      await adminUsersApi.setEnabled(u.name, u.enabled ? 0 : 1)
      await load()
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
    }
  }

  const handleCreate = async () => {
    if (!createForm.email.trim()) return
    const phoneError = validatePhone(createForm.mobile_no)
    if (phoneError) {
      toast.error(phoneError)
      return
    }
    setSaving(true)
    try {
      await adminUsersApi.createUser(createForm)
      setCreateOpen(false)
      setCreateForm({ email: '', full_name: '', mobile_no: '', password: '', roles: [] })
      await load()
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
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
      toast.success('Đã đặt lại mật khẩu')
    } catch (e: any) {
      toast.error(`Lỗi: ${e?.message || e}`)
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

  const stats = useMemo(() => {
    const total = users.length
    const enabled = users.filter(u => u.enabled).length
    const byDomain = Object.fromEntries(
      ALL_DOMAINS.map(d => [
        d,
        users.filter(u => u.roles?.some(r => !isSystemRole(r) && getDomain(r) === d)).length,
      ]),
    ) as Record<Domain, number>
    return { total, enabled, byDomain }
  }, [users])

  const systemRoles = useMemo(() => availableRoles.filter(isSystemRole), [availableRoles])

  const rolesByDomain = useMemo(() => {
    const grouped: Record<Domain, string[]> = { drainage: [], water: [], electric_cable: [], telecom_cable: [] }
    availableRoles.forEach(r => {
      if (!isSystemRole(r)) grouped[getDomain(r)].push(r)
    })
    return grouped
  }, [availableRoles])

  if (!isAdmin) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity='warning'>
          Bạn không có quyền truy cập trang này. Yêu cầu role <strong>System Manager</strong> hoặc{' '}
          <strong>App Super Admin</strong>.
        </Alert>
      </Box>
    )
  }

  const roleCard = (r: string) => {
    const perms = rolePerms[r] || []
    return (
      <Grid item xs={12} sm={6} lg={4} key={r}>
        <Card
          variant='outlined'
          sx={{
            height: '100%',
            borderLeft: '4px solid',
            borderLeftColor: `${getRoleColor(r) === 'default' ? 'info' : getRoleColor(r)}.main`,
          }}
        >
          <CardContent sx={{ py: 1.5 }}>
            <Stack direction='row' alignItems='center' gap={1} sx={{ mb: 0.75 }}>
              <RoleChip role={r} label={roleLabels[r] || ROLE_LABEL[r] || r} />
              <Typography variant='caption' color='text.secondary'>
                {perms.length} quyền
              </Typography>
            </Stack>
            <Typography variant='caption' color='text.secondary' display='block' sx={{ minHeight: 32 }}>
              {roleDescriptions[r] || ROLE_DESCRIPTION[r] || ''}
            </Typography>
            <Stack direction='row' flexWrap='wrap' gap={0.5} sx={{ mt: 1 }}>
              {perms.slice(0, 6).map(p => (
                <Chip key={p} size='small' variant='outlined' label={PERMISSION_LABEL[p] || p} sx={{ height: 18, fontSize: 10 }} />
              ))}
              {perms.length > 6 && (
                <Tooltip title={perms.slice(6).map(p => PERMISSION_LABEL[p] || p).join(', ')}>
                  <Chip size='small' variant='outlined' label={`+${perms.length - 6}`} sx={{ height: 18, fontSize: 10 }} />
                </Tooltip>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Grid>
    )
  }

  return (
    <Box>
      <Stack direction='row' alignItems='center' justifyContent='space-between' sx={{ mb: 2 }}>
        <Box>
          <Typography
            variant='h5'
            fontWeight={600}
            sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}
          >
            Người dùng & Phân quyền
          </Typography>
          <Typography variant='body2' color='text.secondary'>
            Quản lý tài khoản và gán vai trò cho các phân hệ hạ tầng ngầm
          </Typography>
        </Box>
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={2}>
          <StatCard label='Tổng người dùng' value={stats.total} icon='ri-team-line' color={theme.palette.primary.main} />
        </Grid>
        <Grid item xs={6} md={2}>
          <StatCard label='Đang hoạt động' value={stats.enabled} icon='ri-checkbox-circle-line' color={theme.palette.success.main} />
        </Grid>
        {ALL_DOMAINS.map(d => (
          <Grid item xs={6} md={2} key={d}>
            <StatCard label={`Có quyền ${DOMAIN_META[d].label}`} value={stats.byDomain[d]} icon={DOMAIN_META[d].icon} color={DOMAIN_META[d].color} />
          </Grid>
        ))}
      </Grid>

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab label='Người dùng' />
          <Tab label={`Vai trò & Phân quyền (${availableRoles.length})`} />
        </Tabs>

        {tab === 0 && (
          <>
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
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position='start'>
                          <i className='ri-search-line' style={{ fontSize: 16 }} />
                        </InputAdornment>
                      ),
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
                      <TableRow sx={{ bgcolor: 'action.hover' }}>
                        <TableCell>Người dùng</TableCell>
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
                            <Stack direction='row' gap={1.25} alignItems='center'>
                              <Avatar sx={{ width: 32, height: 32, fontSize: 13, bgcolor: 'primary.main' }}>
                                {initials(u.full_name || u.name)}
                              </Avatar>
                              <Box>
                                <Typography variant='body2' fontWeight={500}>
                                  {u.full_name || u.name}
                                </Typography>
                                <Typography variant='caption' color='text.secondary'>
                                  {u.email || u.name}
                                </Typography>
                              </Box>
                            </Stack>
                          </TableCell>
                          <TableCell>{u.mobile_no || u.phone || '—'}</TableCell>
                          <TableCell>
                            <Stack direction='row' gap={0.5} flexWrap='wrap' alignItems='center'>
                              {u.roles?.length ? (
                                u.roles.map(r => (
                                  <RoleChip key={r} role={r} label={roleLabels[r] || ROLE_LABEL[r] || r} />
                                ))
                              ) : (
                                <Typography variant='caption' color='text.secondary'>
                                  Chưa có quyền
                                </Typography>
                              )}
                              {u.other_roles_count ? (
                                <Tooltip title={`Có ${u.other_roles_count} quyền hệ thống khác (không thuộc geo-drainage, không hiển thị)`}>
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
                          <TableCell colSpan={5} align='center' sx={{ py: 4, color: 'text.secondary' }}>
                            Không có người dùng nào
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </>
        )}

        {tab === 1 && (
          <CardContent>
            {systemRoles.length > 0 && (
              <Box sx={{ mb: 2.5 }}>
                <Stack direction='row' alignItems='center' gap={1} sx={{ mb: 1 }}>
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: alpha(theme.palette.error.main, 0.12),
                      color: 'error.main',
                    }}
                  >
                    <i className={SYSTEM_ICON} />
                  </Box>
                  <Typography variant='subtitle1' fontWeight={600}>
                    Hệ thống (xuyên suốt mọi phân hệ)
                  </Typography>
                </Stack>
                <Grid container spacing={1.5}>
                  {systemRoles.map(roleCard)}
                </Grid>
              </Box>
            )}

            {ALL_DOMAINS.map(domain => {
              const roles = rolesByDomain[domain]
              if (!roles.length) return null
              const meta = DOMAIN_META[domain]
              const tiers: Array<'super' | 'cluster' | 'operational'> = ['super', 'cluster', 'operational']
              return (
                <Accordion key={domain} defaultExpanded sx={{ mb: 1.5, '&:before': { display: 'none' } }} variant='outlined'>
                  <AccordionSummary expandIcon={<i className='ri-arrow-down-s-line' />}>
                    <Stack direction='row' alignItems='center' gap={1}>
                      <Box
                        sx={{
                          width: 32,
                          height: 32,
                          borderRadius: 2,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          bgcolor: alpha(meta.color, 0.12),
                          color: meta.color,
                        }}
                      >
                        <i className={meta.icon} />
                      </Box>
                      <Typography variant='subtitle1' fontWeight={600}>
                        {meta.label}
                      </Typography>
                      <Chip size='small' label={`${roles.length} vai trò`} variant='outlined' />
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails>
                    {tiers.map(tier => {
                      const tierRoles = roles.filter(r => roleTier(r) === tier)
                      if (!tierRoles.length) return null
                      return (
                        <Box key={tier} sx={{ mb: 2 }}>
                          <Typography variant='overline' sx={{ fontWeight: 700, color: 'text.secondary', letterSpacing: 1 }}>
                            {TIER_LABEL[tier]}
                          </Typography>
                          <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
                            {tierRoles.map(roleCard)}
                          </Grid>
                        </Box>
                      )
                    })}
                  </AccordionDetails>
                </Accordion>
              )
            })}
          </CardContent>
        )}
      </Card>

      {/* Edit Roles Dialog */}
      <Dialog open={!!editingUser} onClose={() => !saving && setEditingUser(null)} maxWidth='md' fullWidth>
        <DialogTitle>
          Gán vai trò
          <Typography variant='caption' display='block' color='text.secondary'>
            {editingUser?.full_name} ({editingUser?.email || editingUser?.name})
          </Typography>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0 }}>
          {(() => {
            const matches = (r: string) => {
              if (!roleSearch.trim()) return true
              const q = roleSearch.toLowerCase()
              return r.toLowerCase().includes(q) || (roleLabels[r] || ROLE_LABEL[r] || '').toLowerCase().includes(q)
            }

            const tiers: Array<'super' | 'cluster' | 'operational'> = ['super', 'cluster', 'operational']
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
                          <RoleChip role={r} label={roleLabels[r] || ROLE_LABEL[r] || r} />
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

            return (
              <>
                {systemRoles.length > 0 && (
                  <Box sx={{ p: 2, pb: 0 }}>
                    <Stack spacing={1}>{systemRoles.map(renderRole)}</Stack>
                  </Box>
                )}
                <Box sx={{ p: 2, pb: 1 }}>
                  <TextField
                    fullWidth
                    size='small'
                    placeholder='Tìm vai trò...'
                    value={roleSearch}
                    onChange={e => setRoleSearch(e.target.value)}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position='start'>
                          <i className='ri-search-line' style={{ fontSize: 16 }} />
                        </InputAdornment>
                      ),
                    }}
                  />
                </Box>
                <Tabs
                  value={roleDomainTab}
                  onChange={(_, v) => setRoleDomainTab(v)}
                  variant='fullWidth'
                  sx={{ borderBottom: 1, borderColor: 'divider' }}
                >
                  {ALL_DOMAINS.map(domain => {
                    const count = rolesByDomain[domain].filter(r => editingRoles.includes(r)).length
                    return (
                      <Tab
                        key={domain}
                        value={domain}
                        label={
                          <Stack direction='row' gap={0.75} alignItems='center'>
                            <i className={DOMAIN_META[domain].icon} />
                            <span>{DOMAIN_META[domain].label}</span>
                            {count > 0 && <Chip size='small' label={count} sx={{ height: 18, fontSize: 10 }} />}
                          </Stack>
                        }
                      />
                    )
                  })}
                </Tabs>
                <Box sx={{ p: 2 }}>
                  {tiers.map(tier => {
                    const tierRoles = rolesByDomain[roleDomainTab].filter(r => roleTier(r) === tier && matches(r))
                    if (!tierRoles.length) return null
                    return (
                      <Box key={tier} sx={{ mb: 2 }}>
                        <Typography
                          variant='overline'
                          sx={{ display: 'block', fontWeight: 700, color: 'text.secondary', mb: 0.5, letterSpacing: 1 }}
                        >
                          {TIER_LABEL[tier]}
                        </Typography>
                        <Stack spacing={1}>{tierRoles.map(renderRole)}</Stack>
                      </Box>
                    )
                  })}
                  {rolesByDomain[roleDomainTab].filter(matches).length === 0 && (
                    <Typography variant='body2' color='text.secondary' textAlign='center' sx={{ py: 3 }}>
                      Không tìm thấy vai trò phù hợp.
                    </Typography>
                  )}
                </Box>
              </>
            )
          })()}
        </DialogContent>
        <DialogActions>
          <Stack direction='row' alignItems='center' gap={1} sx={{ flex: 1, pl: 1 }}>
            <Typography variant='caption' color='text.secondary'>
              Đã chọn {editingRoles.length} vai trò
            </Typography>
          </Stack>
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
              error={!!validatePhone(createForm.mobile_no)}
              helperText={validatePhone(createForm.mobile_no)}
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
              <Stack spacing={1.5}>
                {systemRoles.length > 0 && (
                  <Box>
                    <Stack direction='row' alignItems='center' gap={0.75} sx={{ mb: 0.5 }}>
                      <i className={SYSTEM_ICON} style={{ color: 'error.main' }} />
                      <Typography variant='caption' fontWeight={700} color='text.secondary'>
                        Hệ thống
                      </Typography>
                    </Stack>
                    <Stack spacing={0.25} sx={{ pl: 1 }}>
                      {systemRoles.map(r => (
                        <FormControlLabel
                          key={r}
                          control={
                            <Checkbox
                              size='small'
                              checked={createForm.roles.includes(r)}
                              onChange={(_, c) =>
                                setCreateForm({
                                  ...createForm,
                                  roles: c ? [...createForm.roles, r] : createForm.roles.filter(x => x !== r),
                                })
                              }
                            />
                          }
                          label={<Typography variant='body2'>{roleLabels[r] || ROLE_LABEL[r] || r}</Typography>}
                        />
                      ))}
                    </Stack>
                  </Box>
                )}
                {ALL_DOMAINS.map(domain => (
                  <Box key={domain}>
                    <Stack direction='row' alignItems='center' gap={0.75} sx={{ mb: 0.5 }}>
                      <i className={DOMAIN_META[domain].icon} style={{ color: DOMAIN_META[domain].color }} />
                      <Typography variant='caption' fontWeight={700} color='text.secondary'>
                        {DOMAIN_META[domain].label}
                      </Typography>
                    </Stack>
                    <Stack spacing={0.25} sx={{ pl: 1 }}>
                      {rolesByDomain[domain].map(r => (
                        <FormControlLabel
                          key={r}
                          control={
                            <Checkbox
                              size='small'
                              checked={createForm.roles.includes(r)}
                              onChange={(_, c) =>
                                setCreateForm({
                                  ...createForm,
                                  roles: c ? [...createForm.roles, r] : createForm.roles.filter(x => x !== r),
                                })
                              }
                            />
                          }
                          label={<Typography variant='body2'>{roleLabels[r] || ROLE_LABEL[r] || r}</Typography>}
                        />
                      ))}
                    </Stack>
                  </Box>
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
