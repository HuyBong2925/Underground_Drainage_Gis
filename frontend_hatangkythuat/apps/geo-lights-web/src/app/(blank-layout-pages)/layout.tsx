import Providers from '@components/Providers'
import BlankLayout from '@layouts/BlankLayout'
import NextAuthSessionProvider from '@/components/auth/NextAuthSessionProvider'

export const dynamic = 'force-dynamic'

const Layout = ({ children }: { children: React.ReactNode }) => {
  const direction = 'ltr'
  return (
    <NextAuthSessionProvider>
      <Providers direction={direction}>
        <BlankLayout>{children}</BlankLayout>
      </Providers>
    </NextAuthSessionProvider>
  )
}

export default Layout

