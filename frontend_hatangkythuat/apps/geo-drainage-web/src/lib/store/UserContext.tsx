'use client'

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { toast } from 'react-toastify'

/** Các đường dẫn API nội bộ cần đăng nhập — 401 từ đây nghĩa là phiên đã hết hạn.
 *  KHÔNG bao gồm /api/auth/login (sai mật khẩu cũng trả 401, không phải hết phiên). */
const SESSION_PROTECTED_PATHS = ['/api/frappe/', '/api/erpnext/', '/api/auth/me']

export interface FrappePermission {
  read: boolean
  create: boolean
  write: boolean
  delete: boolean
}

export interface FrappeUser {
  authenticated: boolean
  user: string
  full_name: string
  roles: string[]
  permissions: Record<string, FrappePermission>
}

interface UserContextValue extends FrappeUser {
  loading: boolean
  error: string | null
  logout: () => Promise<void>
  /** Kiểm tra quyền cụ thể trên một DocType */
  can: (doctype: string, action: keyof FrappePermission) => boolean
  permKeys: string[]
  isDrainageAdmin: boolean
  hasPerm: (key: string) => boolean
}

const UserContext = createContext<UserContextValue | null>(null)

const initialUser: FrappeUser = {
  authenticated: false,
  user: '',
  full_name: '',
  roles: [],
  permissions: {},
}

export function UserProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const hasFetchedUser = useRef(false)
  const [data, setData] = useState<FrappeUser>(initialUser)
  const [permKeys, setPermKeys] = useState<string[]>([])
  const [isDrainageAdmin, setIsDrainageAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const sessionExpiredRef = useRef(false)

  /** Hết phiên đăng nhập: hiện thông báo 1 lần rồi thoát ra trang đăng nhập. */
  const redirectToLogin = async (showExpiredToast = false) => {
    if (sessionExpiredRef.current) return
    sessionExpiredRef.current = true
    if (showExpiredToast) {
      toast.error('Hết phiên đăng nhập, vui lòng đăng nhập lại')
    }
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
    await Promise.allSettled([
      fetch(`${basePath}/api/auth/logout`, { method: 'POST' }),
      signOut({ redirect: false }),
    ]).catch(() => {})
    window.location.replace(`${basePath}/login`)
  }

  // Bắt 401 từ mọi API nội bộ (kể cả các lần gọi sau khi đã đăng nhập, không chỉ lúc tải trang)
  // để hiện thông báo "Hết phiên đăng nhập" và thoát ra trang đăng nhập ngay khi phiên chết giữa lúc dùng.
  useEffect(() => {
    const originalFetch = window.fetch
    window.fetch = async (...args) => {
      const response = await originalFetch(...args)
      if (response.status === 401) {
        const input = args[0]
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url || ''
        if (SESSION_PROTECTED_PATHS.some(p => url.includes(p))) {
          redirectToLogin(true)
        }
      }
      return response
    }
    return () => {
      window.fetch = originalFetch
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (hasFetchedUser.current) return

    hasFetchedUser.current = true

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
    fetch(`${basePath}/api/auth/me`, { cache: 'no-store' })
      .then(async res => {
        if (res.status === 401) {
          await redirectToLogin()
          return
        }
        const json = await res.json()

        if (!json.authenticated) {
          await redirectToLogin()
          return
        }

        setData(json)

        const adminRoles = ['System Manager', 'Administrator', 'App Super Admin']
        const userRoles: string[] = json.roles || []
        const isAdminByRole = userRoles.some(r => adminRoles.includes(r))
        if (isAdminByRole) {
          setIsDrainageAdmin(true)
        }

        try {
          const r = await fetch(
            `${basePath}/api/frappe/method/appgeo.underground_infrastructure.api.users.get_my_permissions`,
            { cache: 'no-store' },
          )
          if (r.ok) {
            const pj = await r.json()
            const msg = pj?.message || {}
            let perms: string[] = Array.isArray(msg.permissions) ? msg.permissions : []
            const isSystemAdmin = !!msg.is_admin || isAdminByRole
            setPermKeys(perms)
            setIsDrainageAdmin(isSystemAdmin)
          }
        } catch (err) {
          console.warn('[UserContext] get_my_permissions error:', err)
        }
      })
      .catch(err => setError(String(err)))
      .finally(() => setLoading(false))
  }, [router])

  const logout = async () => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
    await fetch(`${basePath}/api/auth/logout`, { method: 'POST' }).catch(() => {})
    await signOut({ redirect: false })
    router.push(`${basePath}/login`)
    router.refresh()
  }

  const can = (
    doctype: string,
    action: keyof FrappePermission
  ): boolean => {
    return data.permissions?.[doctype]?.[action] ?? false
  }

  const hasPerm = (key: string): boolean => {
    if (isDrainageAdmin) return true

    const isIncidentKey = key.startsWith('incidents:') || key === 'categories:incident'

    if (isIncidentKey) {
      const userRoles = data.roles || []
      const isAllowed = userRoles.some(role => {
        if (role === 'System Manager' || role === 'Administrator' || role === 'App Super Admin') {
          return true
        }
        if (
          role === 'Drainage Manager' ||
          role === 'Drainage Operator' ||
          role === 'Drainage Acceptance Officer' ||
          role === 'Water Supply Manager' ||
          role === 'Water Supply Operator' ||
          role === 'Water Supply Acceptance Officer'
        ) {
          return true
        }
        if (role === 'Drainage Viewer' || role === 'Water Supply Viewer' || role === 'Infrastructure Viewer') {
          return key === 'incidents:view' || key === 'categories:incident'
        }
        return false
      })

      if (!isAllowed) return false
    }

    return permKeys.includes(key)
  }

  return (
    <UserContext.Provider
      value={{ ...data, loading, error, logout, can, permKeys, isDrainageAdmin, hasPerm }}
    >
      {children}
    </UserContext.Provider>
  )
}

/**
 * useUser — hook lấy thông tin user đã đăng nhập.
 *
 * @example
 * const { user, full_name, roles, permissions, loading, logout, can } = useUser()
 * const canCreateIncident = can('Green Tree Incident', 'create')
 */
export function useUser(): UserContextValue {
  const ctx = useContext(UserContext)
  if (!ctx) {
    throw new Error('useUser must be used within <UserProvider>')
  }
  return ctx
}
