'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useUser } from '@/lib/store/UserContext'

const FrappeAuthGuard = ({ children }: { children: React.ReactNode }) => {
  const { authenticated, loading } = useUser()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !authenticated) {
      router.replace('/login')
    }
  }, [authenticated, loading, router])

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f9fafb' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: 40, height: 40, border: '3px solid #e5e7eb',
            borderTopColor: '#b45309', borderRadius: '50%',
            animation: 'spin 0.8s linear infinite', margin: '0 auto 12px',
          }} />
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          <p style={{ color: '#6b7280', fontSize: 14, margin: 0 }}>Đang tải...</p>
        </div>
      </div>
    )
  }

  return authenticated ? <>{children}</> : null
}

export default FrappeAuthGuard
