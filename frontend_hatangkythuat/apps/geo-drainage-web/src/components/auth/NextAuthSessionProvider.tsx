'use client'

import { SessionProvider } from 'next-auth/react'

/**
 * NextAuthSessionProvider — bọc SessionProvider để dùng useSession() trong client components.
 * Cần thiết cho FrappeLogin (signIn/signOut) và các component cần truy cập Keycloak session.
 */
export default function NextAuthSessionProvider({
  children,
}: {
  children: React.ReactNode
}): React.JSX.Element {
  return <SessionProvider>{children}</SessionProvider>
}
