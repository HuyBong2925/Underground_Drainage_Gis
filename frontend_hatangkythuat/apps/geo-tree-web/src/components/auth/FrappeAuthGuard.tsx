'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@/lib/store/UserContext'

/**
 * AuthGuard — bảo vệ route dashboard, dùng UserContext (fetch 1 lần duy nhất).
 * Redirect về /login nếu chưa xác thực.
 */
const FrappeAuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { authenticated, loading } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !authenticated) {
      router.replace('/login')
    }
  }, [authenticated, loading, router])

  if (loading) return null
  return authenticated ? <>{children}</> : null
}

export default FrappeAuthGuard
