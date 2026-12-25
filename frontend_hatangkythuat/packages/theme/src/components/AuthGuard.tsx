'use client'

// React Imports
import { useEffect, useState } from 'react'

// Next Imports
import { useRouter } from 'next/navigation'

// Keycloak Imports
import { initKeycloak } from '@lib/keycloak'

const AuthGuard = ({ children }: { children: React.ReactNode }) => {
  const [checked, setChecked] = useState(false)
  const router = useRouter()

  useEffect(() => {
    initKeycloak().then(authenticated => {
      if (!authenticated) {
        router.replace('/login')
      } else {
        setChecked(true)
      }
    })
  }, [router])

  return checked ? <>{children}</> : null
}

export default AuthGuard
