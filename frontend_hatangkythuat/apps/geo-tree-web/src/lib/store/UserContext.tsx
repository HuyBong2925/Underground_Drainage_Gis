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

// ─── Types (nguồn gốc, re-exported từ useFrappeAuth) ─────────────────────────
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

// ─── Context shape ────────────────────────────────────────────────────────────
interface UserContextValue extends FrappeUser {
  loading: boolean
  error: string | null
  logout: () => Promise<void>
  /** Kiểm tra quyền cụ thể trên một DocType */
  can: (doctype: string, action: keyof FrappePermission) => boolean
  /** Quyền nguyên tử do API get_my_permissions trả về */
  permKeys: string[]
  isGreenTreeAdmin: boolean
  /** Kiểm tra một permission key (vd 'incidents:report', 'plans:manage') */
  hasPerm: (key: string) => boolean
}

// ─── Context ──────────────────────────────────────────────────────────────────
const UserContext = createContext<UserContextValue | null>(null)

// ─── Provider ─────────────────────────────────────────────────────────────────
const initialUser: FrappeUser = {
  authenticated: false,
  user: '',
  full_name: '',
  roles: [],
  permissions: {},
}

/**
 * UserProvider — bọc toàn bộ dashboard layout.
 * Gọi /api/auth/me 1 lần duy nhất, chia sẻ thông tin user + permissions
 * cho tất cả component con thông qua useUser().
 */
export function UserProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const hasFetchedUser = useRef(false)
  const [data, setData] = useState<FrappeUser>(initialUser)
  const [permKeys, setPermKeys] = useState<string[]>([])
  const [isGreenTreeAdmin, setIsGreenTreeAdmin] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const redirectToLogin = async () => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''
    await Promise.allSettled([
      fetch(`${basePath}/api/auth/logout`, { method: 'POST' }),
      signOut({ redirect: false }),
    ]).catch(() => {})
    window.location.replace(`${basePath}/login`)
  }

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

        // Fallback: nếu user có role admin thì luôn coi là green tree admin,
        // dù get_my_permissions có lỗi hay không.
        const adminRoles = ['System Manager', 'Administrator', 'Green Tree Admin']
        const userRoles: string[] = json.roles || []
        const isAdminByRole = userRoles.some(r => adminRoles.includes(r))
        if (isAdminByRole) {
          setIsGreenTreeAdmin(true)
        }

        try {
          const r = await fetch(
            `${basePath}/api/frappe/method/appgeo.tree_management.api.users.get_my_permissions`,
            { cache: 'no-store' },
          )
          if (r.ok) {
            const pj = await r.json()
            const msg = pj?.message || {}
            setPermKeys(Array.isArray(msg.permissions) ? msg.permissions : [])
            setIsGreenTreeAdmin(!!msg.is_admin || isAdminByRole)
          } else {
            const errText = await r.text().catch(() => '')
            console.warn('[UserContext] get_my_permissions failed:', r.status, errText)
          }
        } catch (err) {
          console.warn('[UserContext] get_my_permissions error:', err)
          /* leave permKeys empty, isGreenTreeAdmin already set above if admin */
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
    if (isGreenTreeAdmin) return true
    return permKeys.includes(key)
  }

  return (
    <UserContext.Provider
      value={{ ...data, loading, error, logout, can, permKeys, isGreenTreeAdmin, hasPerm }}
    >
      {children}
    </UserContext.Provider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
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
